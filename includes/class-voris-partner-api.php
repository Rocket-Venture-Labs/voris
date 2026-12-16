<?php
/**
 * Partner read client (Phase 2, chunks 2–3).
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Bearer reads against the Voris partner surface on the Authorization-Server host
 * (`app.voris.ai`, NOT `mcp.voris.ai`).
 *
 * A read that returns `401 unauthorized` is a transiently-expired access token, not
 * a dead grant: the client refreshes once and retries. A credential is dropped ONLY
 * when the refresh itself is `invalid_grant` (dead) or the retry is still
 * unauthorized — reconnect is learned from renewal, never from a single denied read
 * (`partner-oauth-api.md`). Every other error is surfaced as a code the caller maps
 * to admin copy; nothing is logged (constitution §11).
 */
final class Voris_Partner_Api {

	const BASE    = 'https://app.voris.ai/api/partner';
	const TIMEOUT = 5;

	// The Agent Readiness re-check is the one call Voris answers only after it has
	// scanned the site, so it alone waits longer (VOR-2258): a down site already
	// takes Voris 15 s to give up on, and 25 s stays inside a host's usual 30 s
	// request limit. It is the owner's own click, sent from the admin screen in the
	// background, so it never holds up a page, the admin or checkout.
	const RECHECK_PATH    = 'analytics/agent-readiness/recheck';
	const RECHECK_TIMEOUT = 25;

	// The busy-refresh wait (R-18): when another request holds the refresh lock and is
	// rotating the token, poll the stored token for the rotation up to this many times,
	// this far apart — ~3 s bounded. A background REST proxy call, never a page render.
	const BUSY_POLL_TICKS       = 10;
	const BUSY_POLL_INTERVAL_US = 300000;

	// The only query keys a read may carry — allowlisted, in URL order. Everything
	// else the caller passes (e.g. `site_id`) is dropped before the request leaves.
	const QUERY_KEYS = array( 'window', 'country' );

	// The `Retry-After` clamp: a present header is pinned into [MIN, MAX] seconds.
	const RETRY_AFTER_MIN = 1;
	const RETRY_AFTER_MAX = 600;

	// The error codes a read may surface verbatim (the shared + analytics + readiness
	// envelope, `partner-oauth-api.md`). Anything else collapses to '' — the plugin
	// never echoes an unrecognised server string.
	const ERROR_CODES = array(
		'slow_down',
		'temporarily_unavailable',
		'feature_unavailable',
		'recheck_too_soon',
		'invalid_window',
		'denied_role',
		'denied_scope',
		'not_found',
		'unauthorized',
	);

	// Read outcomes (the `status` a caller switches on).
	const OK          = 'ok';
	const RECONNECT   = 'reconnect';   // Dead grant / still-unauthorized after renewal ⇒ reconnect.
	const DENIED_ROLE = 'denied_role'; // Below owner/admin ⇒ WAIT: restore the role, keep the credential.
	const NOT_FOUND   = 'not_found';   // Bound site gone ⇒ reconnect.
	const UNAVAILABLE = 'unavailable'; // slow_down / temporarily_unavailable / 5xx / transport ⇒ retry later.

	/**
	 * GET a partner endpoint, refreshing once on a 401.
	 *
	 * @param string $path  Endpoint path under /api/partner (e.g. 'plan', 'onboarding').
	 * @param array  $query Query args; only `window` and `country` are forwarded.
	 * @return array `{ status, body: array, code, retry_after: int, error: string }`.
	 */
	public static function get( string $path, array $query = array() ): array {
		return self::request( 'GET', $path, $query );
	}

	/**
	 * POST a partner endpoint (no body), refreshing once on a 401.
	 *
	 * @param string $path Endpoint path under /api/partner.
	 * @return array `{ status, body: array, code, retry_after: int, error: string }`.
	 */
	public static function post( string $path ): array {
		return self::request( 'POST', $path );
	}

	/**
	 * Perform a bearer request with a single refresh-and-retry on 401.
	 *
	 * @param string $method HTTP method.
	 * @param string $path   Endpoint path.
	 * @param array  $query  Query args (GET only); filtered to the allowlist.
	 * @return array
	 */
	private static function request( string $method, string $path, array $query = array() ): array {
		$token = Voris_Connection::access_token();

		if ( null === $token ) {
			return self::pre_http( self::RECONNECT );
		}

		$res = self::send( $method, $path, $token, $query );

		if ( 401 === $res['code'] ) {
			$refresh = Voris_Oauth::refresh();

			if ( ! empty( $refresh['dead'] ) ) {
				return self::pre_http( self::RECONNECT ); // Renewal says the grant is dead.
			}

			// Another request holds the refresh lock and is rotating the token (R-18):
			// wait for that winning refresh to land — polling the stored token for the
			// rotation, bounded to ~3 s — then retry the read once with the new token,
			// so parallel reads at first open succeed instead of cards showing
			// "Couldn't load". A still-401 after the wait is a busy miss: retry-later
			// with NO backoff recorded (lock contention is not a Voris failure), never a
			// reconnect on a single lock-contended denial.
			if ( ! empty( $refresh['busy'] ) ) {
				$token = self::await_rotated_token( $token );

				if ( null === $token ) {
					return self::pre_http( self::RECONNECT ); // The grant vanished while we waited.
				}

				$res = self::send( $method, $path, $token, $query );

				return 401 === (int) $res['code'] ? self::busy_miss() : self::classify( $res );
			}

			if ( empty( $refresh['ok'] ) ) {
				return self::pre_http( self::UNAVAILABLE ); // Couldn't refresh (transient) — retry later, keep the credential.
			}

			$token = Voris_Connection::access_token();
			if ( null === $token ) {
				return self::pre_http( self::RECONNECT );
			}

			$res = self::send( $method, $path, $token, $query );
		}

		return self::classify( $res );
	}

	/**
	 * A result for an outcome decided before (or instead of) an HTTP answer.
	 *
	 * @param string $status Read outcome.
	 * @return array
	 */
	private static function pre_http( string $status ): array {
		return array(
			'status'      => $status,
			'body'        => array(),
			'retry_after' => 0,
			'error'       => '',
		);
	}

	/**
	 * A busy-miss result: a concurrent refresh never landed a new token within the
	 * bounded wait. Surfaced as UNAVAILABLE (retry later), but flagged `busy` so the
	 * caller records no backoff — lock contention at first open is not a Voris failure.
	 *
	 * @return array
	 */
	private static function busy_miss(): array {
		$res         = self::pre_http( self::UNAVAILABLE );
		$res['busy'] = true;

		return $res;
	}

	/**
	 * Poll the stored access token until a concurrent refresh rotates it (or the grant
	 * vanishes), bounded to BUSY_POLL_TICKS × BUSY_POLL_INTERVAL_US. Each tick busts
	 * this request's object cache before re-reading: the lock holder updated the row
	 * (and the shared cache) but never invalidated OUR runtime cache, so a plain
	 * re-read would return the superseded token (see Voris_Oauth::refresh()).
	 *
	 * @param string $stale The token the first read presented (and that 401'd).
	 * @return string|null The rotated (or unchanged) token, or null if the grant is gone.
	 */
	private static function await_rotated_token( string $stale ): ?string {
		$token = $stale;

		for ( $tick = 1; $tick <= self::BUSY_POLL_TICKS; $tick++ ) {
			self::busy_wait( $tick );

			wp_cache_delete( Voris_Connection::OPTION, 'options' );
			$token = Voris_Connection::access_token();

			if ( null === $token || $token !== $stale ) {
				break; // The grant vanished, or the winning refresh rotated the token.
			}
		}

		return $token;
	}

	/**
	 * Wait one busy-poll tick. Production sleeps BUSY_POLL_INTERVAL_US; a test that
	 * hooks `voris_partner_busy_wait` drives the race itself (rotating the token on a
	 * chosen tick) without the real sleep.
	 *
	 * @param int $tick The 1-based poll tick.
	 * @return void
	 */
	private static function busy_wait( int $tick ): void {
		if ( has_action( 'voris_partner_busy_wait' ) ) {
			/**
			 * Fires once per busy-poll tick while a read waits for the winning refresh.
			 *
			 * @param int $tick The 1-based poll tick.
			 */
			do_action( 'voris_partner_busy_wait', $tick );
			return;
		}

		usleep( self::BUSY_POLL_INTERVAL_US );
	}

	/**
	 * Map an HTTP result to a read outcome. Every result carries the decoded body,
	 * the clamped `retry_after` and the known `error` code.
	 *
	 * @param array $res A `send` result.
	 * @return array
	 */
	private static function classify( array $res ): array {
		$code  = (int) $res['code'];
		$body  = is_array( $res['body'] ) ? $res['body'] : array();
		$error = self::known_error( $body );

		return array(
			'status'      => self::status_for( $code, $error ),
			'body'        => $body,
			'code'        => $code,
			'retry_after' => (int) $res['retry_after'],
			'error'       => $error,
		);
	}

	/**
	 * The status a caller switches on, decided from the served code — never from a
	 * bare HTTP status (R-14). A grant is dropped only on a code the contract pins:
	 * `denied_scope` (a missing scope), `not_found` (the bound site is gone) or a
	 * still-`unauthorized` 401 after a good refresh. A code-less 4xx — a WAF or CDN
	 * block with no envelope — is retry-later with the credential kept, never a
	 * reconnect.
	 *
	 * @param int    $code  HTTP status code.
	 * @param string $error Known error code (already filtered).
	 * @return string
	 */
	private static function status_for( int $code, string $error ): string {
		if ( 200 === $code ) {
			return self::OK;
		}

		// The role lost access — WAIT: keep the credential until it is restored.
		if ( 'denied_role' === $error ) {
			return self::DENIED_ROLE;
		}

		// A missing scope ⇒ reconnect (should not occur for analytics:read).
		if ( 'denied_scope' === $error ) {
			return self::RECONNECT;
		}

		// The bound site is gone ⇒ reconnect (frozen contract: "not_found ⇒ reconnect").
		if ( 'not_found' === $error ) {
			return self::NOT_FOUND;
		}

		// Still unauthorized after a good refresh (the request() retry path).
		if ( 401 === $code ) {
			return self::RECONNECT;
		}

		// slow_down / temporarily_unavailable / a code-less 4xx / 5xx / transport.
		return self::UNAVAILABLE;
	}

	/**
	 * The body's `error`, but only when it is a code the plugin recognises.
	 *
	 * @param array $body Decoded response body.
	 * @return string
	 */
	private static function known_error( array $body ): string {
		$error = isset( $body['error'] ) ? (string) $body['error'] : '';

		return in_array( $error, self::ERROR_CODES, true ) ? $error : '';
	}

	/**
	 * The `Retry-After` header clamped to [MIN, MAX]; 0 when the header is absent.
	 *
	 * @param string $raw The raw header value ('' when absent).
	 * @return int
	 */
	private static function clamp_retry_after( string $raw ): int {
		if ( '' === $raw ) {
			return 0;
		}

		return max( self::RETRY_AFTER_MIN, min( self::RETRY_AFTER_MAX, (int) $raw ) );
	}

	/**
	 * Build the request URL, appending only allowlisted query args, each through
	 * add_query_arg + rawurlencode (add_query_arg does not encode new values).
	 *
	 * @param string $path  Endpoint path.
	 * @param array  $query Caller query args.
	 * @return string
	 */
	private static function url_for( string $path, array $query ): string {
		$url = self::BASE . '/' . ltrim( $path, '/' );

		foreach ( self::QUERY_KEYS as $key ) {
			if ( isset( $query[ $key ] ) && '' !== $query[ $key ] ) {
				$url = add_query_arg( $key, rawurlencode( (string) $query[ $key ] ), $url );
			}
		}

		return $url;
	}

	/**
	 * Send one bearer request. Pinned TLS, no redirects, short timeout (longer only
	 * for the re-check), no logging.
	 *
	 * @param string $method HTTP method.
	 * @param string $path   Endpoint path.
	 * @param string $token  Access token.
	 * @param array  $query  Query args (GET only).
	 * @return array `{ code: int, body: array|null, retry_after: int }`.
	 */
	private static function send( string $method, string $path, string $token, array $query = array() ): array {
		Voris_Transport::pin_ssl_verification();

		$url  = self::url_for( $path, $query );
		$args = array(
			'method'      => $method,
			'timeout'     => self::RECHECK_PATH === $path ? self::RECHECK_TIMEOUT : self::TIMEOUT,
			'redirection' => 0,
			'headers'     => array(
				'Authorization' => 'Bearer ' . $token,
				'Accept'        => 'application/json',
			),
		);

		$response = ( 'POST' === $method ) ? wp_safe_remote_post( $url, $args ) : wp_safe_remote_get( $url, $args );

		if ( is_wp_error( $response ) ) {
			return array(
				'code'        => 0,
				'body'        => null,
				'retry_after' => 0,
			);
		}

		$decoded = json_decode( (string) wp_remote_retrieve_body( $response ), true );

		return array(
			'code'        => (int) wp_remote_retrieve_response_code( $response ),
			'body'        => is_array( $decoded ) ? $decoded : null,
			'retry_after' => self::clamp_retry_after( (string) wp_remote_retrieve_header( $response, 'retry-after' ) ),
		);
	}
}
