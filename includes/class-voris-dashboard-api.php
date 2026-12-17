<?php
/**
 * REST read proxy.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * The browser's only way to a Voris partner read: one `GET /voris/v1/read/<read>`
 * route, gated on `manage_options` (cookie auth plus the `wp_rest` nonce core
 * applies — constitution §9), never a path or query the browser chooses.
 *
 * The seven reads are the store's closed map (`Voris_Dashboard_Store::ENTRIES`):
 * the route pattern lists them, so an unknown read is a 404 from core and never
 * an outbound call. The window is validated against that read's own window list,
 * and only the mapped path and the validated window reach `Voris_Partner_Api` —
 * a browser-supplied `site_id`, `filter` or `country` is dropped.
 *
 * A served answer is `{ status, entry, retry_after }` (plan §4). The outcome
 * policy: an entry under 60 s old or still in backoff is reused as `kept` with
 * no call; a fresh OK answer is `fresh`; `feature_unavailable` is
 * `off` (the gated entries are wiped, onboarding kept); a denied scope, a 401
 * after a good refresh or a vanished site is `reconnect` (the connection is
 * cleared, which wipes the store through the store's listener); a denied role is
 * `needs_role` (the credential is kept); an `invalid_window` is `invalid` and is
 * never retried in a loop; every other failure is `failed`, backing off 30 s or
 * the served `Retry-After`. Every handled outcome is HTTP 200, so a card never
 * throws.
 *
 * A second route, `POST /voris/v1/agent-readiness/recheck`, is the user-initiated
 * Agent Readiness re-check (AC-D4, C11): it reads no input and sends a body-less
 * POST, so Voris only ever checks the bound site, and it keeps the served
 * `available_at` so a second click before then is refused locally with no call.
 */
final class Voris_Dashboard_Api {

	/**
	 * The plugin's REST namespace.
	 *
	 * @var string
	 */
	const REST_NS = 'voris/v1';

	/**
	 * A kept entry under this many seconds old is served without a call (plan §4).
	 *
	 * @var int
	 */
	const REUSE_SECONDS = 60;

	/**
	 * The backoff after a transport failure or a 5xx with no `Retry-After` header;
	 * a served `Retry-After` overrides it (plan §4).
	 *
	 * @var int
	 */
	const BACKOFF_SECONDS = 30;

	/**
	 * The off marker: the Unix time until which Voris has turned the gated reads off
	 * (R-17). A gated read inside it answers `off` locally — no call, no repeat wipe.
	 *
	 * @var string
	 */
	const OFF_OPTION = 'voris_dash_off_until';

	/**
	 * Wire the route on `rest_api_init`, and clear the off marker whenever the
	 * credential is deleted, so a reconnection to a different account does not
	 * inherit the old one's "off" state (R-15, R-17).
	 *
	 * @return void
	 */
	public function register(): void {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
		add_action( 'delete_option_' . Voris_Connection::OPTION, array( __CLASS__, 'clear_off_marker' ) );
	}

	/**
	 * Register the read-proxy route, its pattern listing exactly the seven reads.
	 *
	 * @return void
	 */
	public function register_routes(): void {
		register_rest_route(
			self::REST_NS,
			'/read/(?P<read>' . self::read_pattern() . ')',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'handle_read' ),
				'permission_callback' => array( $this, 'can_read' ),
				'args'                => array(
					'window' => array(
						'validate_callback' => array( $this, 'validate_window' ),
					),
				),
			)
		);

		register_rest_route(
			self::REST_NS,
			'/plan',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'handle_plan' ),
				'permission_callback' => array( $this, 'can_read' ),
			)
		);

		register_rest_route(
			self::REST_NS,
			'/agent-readiness/recheck',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'handle_recheck' ),
				'permission_callback' => array( $this, 'can_read' ),
			)
		);
	}

	/**
	 * The route read names (hyphenated), alternated for the path pattern.
	 *
	 * @return string
	 */
	private static function read_pattern(): string {
		$reads = array();

		foreach ( array_keys( Voris_Dashboard_Store::ENTRIES ) as $key ) {
			$reads[] = str_replace( '_', '-', $key );
		}

		return implode( '|', $reads );
	}

	/**
	 * The store key for a route read segment (`ai-shelf` → `ai_shelf`).
	 *
	 * @param string $read The hyphenated route read segment.
	 * @return string
	 */
	private static function read_key( string $read ): string {
		return str_replace( '-', '_', $read );
	}

	/**
	 * The requested read's store key, taken ONLY from the matched URL path segment
	 * and lowercased (R-01). Core gives a `?read=` query param priority over the URL
	 * param and matches routes case-insensitively, so reading `$request['read']`
	 * would let the browser pick the read (or send an unmapped case variant that
	 * indexes the closed map out of bounds). An unknown key is '' — the caller
	 * bounds-checks it against the closed map.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return string The store key, or '' when it is not in the closed map.
	 */
	private static function requested_read( WP_REST_Request $request ): string {
		$segment = (string) ( $request->get_url_params()['read'] ?? '' );
		$key     = self::read_key( strtolower( $segment ) );

		return isset( Voris_Dashboard_Store::ENTRIES[ $key ] ) ? $key : '';
	}

	/**
	 * Only an administrator of this site may reach a read (constitution §7, §9).
	 *
	 * @return bool
	 */
	public function can_read(): bool {
		return current_user_can( 'manage_options' );
	}

	/**
	 * Validate `window` against the requested read's own window list.
	 *
	 * A windowless read serves no window, so any value is ignored (accepted here
	 * and dropped in the handler). A windowed read rejects a window it does not
	 * serve — `ai-shelf` has no `today` — which core answers 400
	 * `rest_invalid_param`, before any outbound call.
	 *
	 * @param mixed           $value   The submitted window.
	 * @param WP_REST_Request $request The request.
	 * @return bool
	 */
	public function validate_window( $value, $request ): bool {
		$read = self::requested_read( $request );

		if ( '' === $read ) {
			return false;
		}

		$windows = Voris_Dashboard_Store::ENTRIES[ $read ]['windows'];

		if ( array() === $windows ) {
			return true;
		}

		return is_string( $value ) && in_array( $value, $windows, true );
	}

	/**
	 * Proxy one read: call Voris, store an OK answer, and return the read-answer
	 * shape `{ status, entry, retry_after }` (plan §4). Every handled outcome is
	 * HTTP 200, so a card never throws.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response
	 */
	public function handle_read( WP_REST_Request $request ): WP_REST_Response {
		$read = self::requested_read( $request );

		// The route pattern lists only the seven reads, so a matched (and lowercased)
		// segment is always in the closed map; a '' here would be a route core should
		// never have matched. Answer invalid rather than index the map out of bounds.
		if ( '' === $read ) {
			return new WP_REST_Response( $this->invalid( null ), 200 );
		}

		$windows = Voris_Dashboard_Store::ENTRIES[ $read ]['windows'];
		$window  = array() === $windows ? '' : (string) $request['window'];

		// Core skips `validate_callback` for an absent param, so a windowed read
		// sent with no window reaches here. It names no figures to serve or fetch:
		// answer `invalid`, never a windowless call to Voris.
		if ( array() !== $windows && '' === $window ) {
			return new WP_REST_Response( $this->invalid( null ), 200 );
		}

		return new WP_REST_Response( $this->read( $read, $window ), 200 );
	}

	/**
	 * The plan route: refresh the plan read when the cache is 60 s old, then answer
	 * `{ read, nudges, fetched_at, stale }` (spec §7a "upgrades unlock in place",
	 * AC-X4). It reuses `Voris_Plan`'s single cache and its background write path —
	 * never a second cache — and the nudges are exactly `Voris_Nudge::active()`
	 * returns (translated in the user's locale, with a host-pinned `action_url`).
	 *
	 * A RECONNECT or NOT_FOUND on the plan read is handled inside
	 * `Voris_Plan::refresh()`, which clears the credential; the cleared connection
	 * is what this route answers `reconnect` on.
	 *
	 * @return WP_REST_Response
	 */
	public function handle_plan(): WP_REST_Response {
		$fetched = Voris_Plan::fetched_at();

		if ( 0 === $fetched || ( time() - $fetched ) >= self::REUSE_SECONDS ) {
			Voris_Plan::refresh();
		}

		// Voris_Plan::refresh() clears the credential on RECONNECT / NOT_FOUND.
		if ( ! Voris_Connection::is_connected() ) {
			return new WP_REST_Response( array( 'status' => 'reconnect' ), 200 );
		}

		return new WP_REST_Response(
			array(
				'read'       => Voris_Plan::read(),
				'nudges'     => Voris_Nudge::active(),
				'fetched_at' => Voris_Plan::fetched_at(),
				'stale'      => Voris_Plan::is_stale(),
			),
			200
		);
	}

	/**
	 * The Agent Readiness re-check (AC-D4, C11, spec §6 "Re-check is self-only"): a
	 * POST that reads no body and no parameter and makes a body-less `POST` to the
	 * fixed re-check endpoint, so Voris checks the bound site from the grant, never a
	 * URL the browser sends. It is user-initiated only — the plugin never schedules
	 * one (A197 contract).
	 *
	 * To stop a storm of clicks, the plugin keeps the `available_at` Voris served: a
	 * second click before that time is answered `too_soon` locally, with no call. A
	 * fresh `ran` replaces the kept readiness entry (the read then serves it); a
	 * `couldnt_check` returns its `error_code` and the last good result, untouched; a
	 * `429 recheck_too_soon` returns `available_at` and the `Retry-After`; everything
	 * else follows the shared read policy (off, reconnect, needs_role, failed). Every
	 * handled outcome is HTTP 200.
	 *
	 * @return WP_REST_Response
	 */
	public function handle_recheck(): WP_REST_Response {
		// No stored grant: answer locally, make no call and write nothing — a
		// never-connected site is never told its connection ended (R-03).
		if ( ! Voris_Connection::is_connected() ) {
			return new WP_REST_Response( $this->not_connected(), 200 );
		}

		$now  = self::now();
		$kept = Voris_Dashboard_Store::get( 'agent_readiness', '' );

		// C11: a click before the kept available_at is refused locally, no call.
		$available_at = self::kept_available_at( $kept );
		if ( '' !== $available_at ) {
			// Parse against UTC: an offset-qualified string keeps its own zone, a
			// naive one is read as UTC to match self::now()'s UTC epoch (never the
			// server's local zone). Holds under the filtered test clock too.
			$dt = date_create( $available_at, new DateTimeZone( 'UTC' ) );
			$ts = ( false !== $dt ) ? (int) $dt->format( 'U' ) : false;

			if ( false !== $ts && $ts > $now ) {
				return new WP_REST_Response( $this->too_soon( $available_at, 0 ), 200 );
			}
		}

		$result = Voris_Partner_Api::post( 'analytics/agent-readiness/recheck' );

		return new WP_REST_Response( $this->decide_recheck( $kept, $result, $now ), 200 );
	}

	/**
	 * The `recheck.available_at` kept with the readiness entry (ISO 8601), or '' when
	 * there is no entry or none is on cooldown.
	 *
	 * @param array|null $kept The kept agent_readiness entry, or null.
	 * @return string
	 */
	private static function kept_available_at( ?array $kept ): string {
		$body = ( null === $kept ) ? null : ( $kept['body'] ?? null );

		if ( ! is_array( $body ) ) {
			return '';
		}

		// A /read body nests the cooldown under `recheck`; a /recheck ("ran") body,
		// which ran() stores verbatim, carries `available_at` at the top level. Accept
		// either shape so the local C11 cooldown holds after a re-check as well as
		// after a read — otherwise a second click would fall through to an outbound call.
		if ( isset( $body['recheck'] ) && is_array( $body['recheck'] ) && isset( $body['recheck']['available_at'] ) ) {
			return (string) $body['recheck']['available_at'];
		}

		return isset( $body['available_at'] ) ? (string) $body['available_at'] : '';
	}

	/**
	 * Map a re-check result to its answer (plan §4, AC-D4).
	 *
	 * A 200 splits on the body's `outcome`: `ran` stores and serves the new result,
	 * `couldnt_check` reports its code and keeps the last good one. A
	 * `recheck_too_soon` becomes `too_soon`. The feature-off, reconnect and role
	 * outcomes are the shared read policy's. Anything else — a 503, a 5xx or a
	 * transport failure — is `failed` with the served `Retry-After` (try again shortly).
	 *
	 * @param array|null $kept   The kept entry, or null.
	 * @param array      $result The `Voris_Partner_Api::post` result.
	 * @param int        $now    The current time.
	 * @return array
	 */
	private function decide_recheck( ?array $kept, array $result, int $now ): array {
		$status = (string) $result['status'];
		$error  = isset( $result['error'] ) ? (string) $result['error'] : '';
		$body   = is_array( $result['body'] ) ? $result['body'] : array();

		if ( Voris_Partner_Api::OK === $status ) {
			return 'ran' === ( $body['outcome'] ?? '' )
				? $this->ran( $body, $now )
				: $this->couldnt_check( $kept, $body );
		}

		// Checked too recently — the server's own cooldown; entry untouched.
		if ( 'recheck_too_soon' === $error ) {
			return $this->too_soon(
				isset( $body['available_at'] ) ? (string) $body['available_at'] : '',
				(int) $result['retry_after']
			);
		}

		$shared = $this->shared_outcome( $status, $error, $kept, (int) $result['retry_after'], $now );
		if ( null !== $shared ) {
			return $shared;
		}

		// temporarily_unavailable (no scan slot), a 5xx or a transport failure.
		return array(
			'status'      => 'failed',
			'retry_after' => (int) $result['retry_after'],
		);
	}

	/**
	 * A fresh re-check landed: replace the kept readiness entry with it (the read now
	 * serves it) and answer `ran` with its `available_at`.
	 *
	 * @param array $body The served re-check body.
	 * @param int   $now  The fetch time.
	 * @return array
	 */
	private function ran( array $body, int $now ): array {
		Voris_Dashboard_Store::put(
			'agent_readiness',
			'',
			array(
				'body'          => $body,
				'fetched_at'    => $now,
				'backoff_until' => 0,
				'last_status'   => 'fresh',
			)
		);

		return array(
			'status'       => 'ran',
			'entry'        => array(
				'body'       => $body,
				'fetched_at' => $now,
			),
			'available_at' => isset( $body['available_at'] ) ? (string) $body['available_at'] : '',
		);
	}

	/**
	 * The re-check could not complete: answer `couldnt_check` with its `error_code`
	 * and the last good result, leaving the kept entry untouched.
	 *
	 * @param array|null $kept The kept entry (the last good result), or null.
	 * @param array      $body The served re-check body.
	 * @return array
	 */
	private function couldnt_check( ?array $kept, array $body ): array {
		return array(
			'status'       => 'couldnt_check',
			'error_code'   => isset( $body['error_code'] ) ? (string) $body['error_code'] : '',
			'entry'        => $this->entry_view( $kept ),
			'available_at' => isset( $body['available_at'] ) ? (string) $body['available_at'] : '',
		);
	}

	/**
	 * Answer `too_soon` with the time the next re-check may run and the wait.
	 *
	 * @param string $available_at When the next re-check may run (ISO 8601).
	 * @param int    $retry_after  The seconds to wait (0 when none was served).
	 * @return array
	 */
	private function too_soon( string $available_at, int $retry_after ): array {
		return array(
			'status'       => 'too_soon',
			'available_at' => $available_at,
			'retry_after'  => $retry_after,
		);
	}

	/**
	 * Fetch a read under the outcome policy, and answer with the read-answer shape.
	 *
	 * Answers from local state without a call when it can (plan §4): a never-connected
	 * site is told `not_connected`; a gated read still inside the `off` marker is
	 * answered `off`; a kept entry under 60 s old is served `kept`, and one still
	 * inside a failure's recorded backoff is re-served `failed` (never `kept`) for the
	 * backoff's length. Otherwise one bearer read is made and its outcome decided.
	 *
	 * @param string $read   The store read key.
	 * @param string $window The validated window, or '' for a windowless read.
	 * @return array `{ status, entry: { body, fetched_at } | null, retry_after }`.
	 */
	private function read( string $read, string $window ): array {
		// No stored grant: answer locally, make no call and write nothing — a
		// never-connected site is never told its connection ended (R-03).
		if ( ! Voris_Connection::is_connected() ) {
			return $this->not_connected();
		}

		$now = self::now();

		// Voris turned the gated reads off and the marker has not expired: answer
		// `off` locally, with no call and no repeat `wipe_gated()` (R-17). onboarding
		// is the one ungated read, so it is never suppressed.
		$off_until = self::off_until();
		if ( 'onboarding' !== $read && $now < $off_until ) {
			return $this->off_answer( $off_until - $now );
		}

		$kept = Voris_Dashboard_Store::get( $read, $window );

		if ( null !== $kept && self::is_reusable( $kept, $now ) ) {
			return $this->reuse( $kept, $now );
		}

		$path  = Voris_Dashboard_Store::ENTRIES[ $read ]['path'];
		$query = array( 'window' => $window );

		// C5 / AC-X8: only the plans read carries the shop's billing country, so
		// Voris prices the plans in it. It is worked out in PHP, never sent by the
		// browser (a browser `country` is dropped by Voris_Partner_Api regardless).
		if ( 'plans' === $read ) {
			$country = self::price_country();

			if ( '' !== $country ) {
				$query['country'] = $country;
			}
		}

		$result = Voris_Partner_Api::get( $path, $query );

		return $this->decide( $read, $window, $kept, $result, $now );
	}

	/**
	 * Whether a kept entry may be served without calling Voris: fetched under
	 * REUSE_SECONDS ago, or still inside its recorded backoff.
	 *
	 * @param array $kept The kept entry.
	 * @param int   $now  The current time.
	 * @return bool
	 */
	private static function is_reusable( array $kept, int $now ): bool {
		$fetched_at    = (int) ( $kept['fetched_at'] ?? 0 );
		$backoff_until = (int) ( $kept['backoff_until'] ?? 0 );

		if ( $fetched_at > 0 && $now - $fetched_at < self::REUSE_SECONDS ) {
			return true;
		}

		return $now < $backoff_until;
	}

	/**
	 * Serve a reusable entry without calling Voris. A row still inside a backoff that
	 * a failure recorded keeps answering `failed` — with its kept entry (or null) and
	 * the remaining backoff — so "Couldn't load" never turns into "Loading…" for the
	 * length of the backoff (R-04). Any other reusable row is a genuine `kept`.
	 *
	 * @param array $kept The kept entry.
	 * @param int   $now  The current time.
	 * @return array
	 */
	private function reuse( array $kept, int $now ): array {
		$backoff_until = (int) ( $kept['backoff_until'] ?? 0 );

		if ( $now < $backoff_until && 'failed' === (string) ( $kept['last_status'] ?? '' ) ) {
			return array(
				'status'      => 'failed',
				'entry'       => $this->entry_view( $kept ),
				'retry_after' => $backoff_until - $now,
			);
		}

		return $this->kept( $kept );
	}

	/**
	 * Map a partner read result to a read answer (plan §4).
	 *
	 * @param string     $read   The store read key.
	 * @param string     $window The window.
	 * @param array|null $kept   The kept entry, or null.
	 * @param array      $result The `Voris_Partner_Api::get` result.
	 * @param int        $now    The current time.
	 * @return array
	 */
	private function decide( string $read, string $window, ?array $kept, array $result, int $now ): array {
		$status = (string) $result['status'];
		$error  = isset( $result['error'] ) ? (string) $result['error'] : '';

		if ( Voris_Partner_Api::OK === $status ) {
			return $this->fresh( $read, $window, $result['body'], $now );
		}

		$shared = $this->shared_outcome( $status, $error, $kept, (int) $result['retry_after'], $now );
		if ( null !== $shared ) {
			return $shared;
		}

		// A window Voris will not serve — never retried in a loop; entry untouched.
		if ( 'invalid_window' === $error ) {
			return $this->invalid( $kept );
		}

		// A busy miss: a concurrent refresh never landed a new token within the bounded
		// wait. Answer `failed`, but record NO backoff — it is lock contention at first
		// open, not a Voris failure, so a parallel read may retry at once (R-18).
		if ( ! empty( $result['busy'] ) ) {
			return $this->failed_no_backoff( $kept );
		}

		// slow_down, temporarily_unavailable, a 5xx or a transport failure.
		return $this->failed( $read, $window, $kept, (int) $result['retry_after'], $now );
	}

	/**
	 * The connection-level outcomes shared by every read and the re-check: Voris
	 * turned the feature off, the grant must reconnect, or the role lost access.
	 * Returns null when none of them applies, so the caller decides the rest.
	 *
	 * @param string     $status      The partner-client status.
	 * @param string     $error       The known error code.
	 * @param array|null $kept        The kept entry, or null.
	 * @param int        $retry_after The server's clamped Retry-After (0 when none).
	 * @param int        $now         The current time.
	 * @return array|null
	 */
	private function shared_outcome( string $status, string $error, ?array $kept, int $retry_after, int $now ): ?array {
		// Voris turned the gated reads off — hide the figures, keep onboarding.
		if ( 'feature_unavailable' === $error ) {
			return $this->off( $retry_after, $now );
		}

		// A dead grant, a denied scope or a vanished site: clear the connection.
		if ( Voris_Partner_Api::RECONNECT === $status || Voris_Partner_Api::NOT_FOUND === $status ) {
			return $this->reconnect();
		}

		// The role lost its access — keep the credential and the kept figures.
		if ( Voris_Partner_Api::DENIED_ROLE === $status ) {
			return $this->needs_role( $kept );
		}

		return null;
	}

	/**
	 * Store the fresh figures and answer `fresh`.
	 *
	 * @param string $read   The store read key.
	 * @param string $window The window.
	 * @param array  $body   The served body.
	 * @param int    $now    The fetch time.
	 * @return array
	 */
	private function fresh( string $read, string $window, array $body, int $now ): array {
		Voris_Dashboard_Store::put(
			$read,
			$window,
			array(
				'body'          => $body,
				'fetched_at'    => $now,
				'backoff_until' => 0,
				'last_status'   => 'fresh',
			)
		);

		// The AI shelf keeps only the window just read: its question text is free
		// text (A197 round 5), so the sibling window's older copy is dropped now (R-28).
		if ( 'ai_shelf' === $read ) {
			Voris_Dashboard_Store::wipe_ai_shelf_sibling( $window );
		}

		$this->observe( $read, $body );

		return array(
			'status'      => 'fresh',
			'entry'       => array(
				'body'       => $body,
				'fetched_at' => $now,
			),
			'retry_after' => 0,
		);
	}

	/**
	 * Observe a setup fact a fresh read reveals, tagged with the bound site (§7b,
	 * F-3): a live tag on the onboarding read, or at least one tracked question on
	 * the ai-setup read. Each is recorded at most once per site. The onboarding
	 * read is also kept as the settings screen's evidence that data arrives.
	 *
	 * @param string $read The store read key.
	 * @param array  $body The served body.
	 * @return void
	 */
	private function observe( string $read, array $body ): void {
		if ( 'onboarding' === $read ) {
			Voris_Onboarding::record( $body );
		}

		if ( 'onboarding' === $read && ! empty( $body['trackingLive'] ) ) {
			Voris_Setup_State::record_tag_live();
		}

		if ( 'ai_setup' === $read && ! empty( $body['tracked'] ) && is_array( $body['tracked'] ) ) {
			Voris_Setup_State::record_ai_tracked();
		}
	}

	/**
	 * Serve the kept entry without calling Voris.
	 *
	 * @param array $kept The kept entry.
	 * @return array
	 */
	private function kept( array $kept ): array {
		return array(
			'status'      => 'kept',
			'entry'       => $this->entry_view( $kept ),
			'retry_after' => 0,
		);
	}

	/**
	 * Voris turned the gated reads off: wipe them (onboarding survives), record the
	 * off marker with its Retry-After (else 30 s) so the step pollers stop hammering
	 * Voris every 60 s, and answer `off` with no entry (decision 17, R-17).
	 *
	 * @param int $retry_after The server's clamped Retry-After (0 when none).
	 * @param int $now         The current time.
	 * @return array
	 */
	private function off( int $retry_after, int $now ): array {
		Voris_Dashboard_Store::wipe_gated();
		update_option( self::OFF_OPTION, $now + ( $retry_after > 0 ? $retry_after : self::BACKOFF_SECONDS ), false );

		return $this->off_answer( $retry_after );
	}

	/**
	 * The `off` read-answer shape, with no entry.
	 *
	 * @param int $retry_after The seconds until the marker expires.
	 * @return array
	 */
	private function off_answer( int $retry_after ): array {
		return array(
			'status'      => 'off',
			'entry'       => null,
			'retry_after' => $retry_after,
		);
	}

	/**
	 * The Unix time until which the gated reads are off (0 when none is recorded).
	 *
	 * @return int
	 */
	private static function off_until(): int {
		return (int) get_option( self::OFF_OPTION, 0 );
	}

	/**
	 * Clear the off marker. Hooked on `delete_option_voris_connection`, so ending or
	 * switching the connection never leaves an old account's "off" state behind.
	 *
	 * @return void
	 */
	public static function clear_off_marker(): void {
		delete_option( self::OFF_OPTION );
	}

	/**
	 * End the connection the one Voris-side way (R-15): `Voris_Connect::ended_by_voris()`
	 * clears the credential (which wipes the store through its listener), the plan
	 * cache and the dismissals, and records the ended connection so step 1 reopens
	 * "saying so" (§7b). Reached only on a real grant — `read()` and `handle_recheck()`
	 * answer `not_connected` before here — so a never-connected site is never told its
	 * connection ended (R-03). Answers `reconnect`.
	 *
	 * @return array
	 */
	private function reconnect(): array {
		Voris_Connect::ended_by_voris();

		return array(
			'status'      => 'reconnect',
			'entry'       => null,
			'retry_after' => 0,
		);
	}

	/**
	 * Answer `not_connected`: there is no stored grant, so the browser is told to
	 * connect without a call or a write, and without a "connection ended" marker that
	 * a never-connected site has no business seeing (R-03).
	 *
	 * @return array
	 */
	private function not_connected(): array {
		return array(
			'status'      => 'not_connected',
			'entry'       => null,
			'retry_after' => 0,
		);
	}

	/**
	 * Answer `needs_role`, keeping the credential and any kept entry.
	 *
	 * @param array|null $kept The kept entry, or null.
	 * @return array
	 */
	private function needs_role( ?array $kept ): array {
		return array(
			'status'      => 'needs_role',
			'entry'       => $this->entry_view( $kept ),
			'retry_after' => 0,
		);
	}

	/**
	 * Answer `invalid`, leaving any kept entry untouched (never retried in a loop).
	 *
	 * @param array|null $kept The kept entry, or null.
	 * @return array
	 */
	private function invalid( ?array $kept ): array {
		return array(
			'status'      => 'invalid',
			'entry'       => $this->entry_view( $kept ),
			'retry_after' => 0,
		);
	}

	/**
	 * Record the failure (keeping any kept figures), set the backoff, and answer
	 * `failed` with the kept entry, or null when there is none. The backoff is the
	 * served `Retry-After`, or BACKOFF_SECONDS when none was served.
	 *
	 * @param string     $read        The store read key.
	 * @param string     $window      The window.
	 * @param array|null $kept        The kept entry, or null.
	 * @param int        $retry_after The server's clamped Retry-After (0 when none).
	 * @param int        $now         The current time.
	 * @return array
	 */
	private function failed( string $read, string $window, ?array $kept, int $retry_after, int $now ): array {
		$backoff = $retry_after > 0 ? $retry_after : self::BACKOFF_SECONDS;

		Voris_Dashboard_Store::put(
			$read,
			$window,
			array(
				'body'          => $kept['body'] ?? null,
				'fetched_at'    => $kept['fetched_at'] ?? 0,
				'backoff_until' => $now + $backoff,
				'last_status'   => 'failed',
			)
		);

		return array(
			'status'      => 'failed',
			'entry'       => $this->entry_view( $kept ),
			'retry_after' => $retry_after,
		);
	}

	/**
	 * Answer `failed` for a busy miss WITHOUT recording a backoff (R-18): the read
	 * only lost a refresh-lock race at first open, so the store is left untouched and
	 * the next read may call Voris again at once, rather than being held off for 30 s.
	 *
	 * @param array|null $kept The kept entry, or null.
	 * @return array
	 */
	private function failed_no_backoff( ?array $kept ): array {
		return array(
			'status'      => 'failed',
			'entry'       => $this->entry_view( $kept ),
			'retry_after' => 0,
		);
	}

	/**
	 * The `{ body, fetched_at }` view of a kept entry, or null when there is no
	 * entry or it holds no body (a backoff recorded before any success).
	 *
	 * @param array|null $kept The kept entry, or null.
	 * @return array|null
	 */
	private function entry_view( ?array $kept ): ?array {
		if ( null === $kept || null === ( $kept['body'] ?? null ) ) {
			return null;
		}

		return array(
			'body'       => $kept['body'],
			'fetched_at' => (int) ( $kept['fetched_at'] ?? 0 ),
		);
	}

	/**
	 * The shop's billing country for the plans read (C5, AC-X8): WooCommerce's base
	 * country when WooCommerce is active ("NL:NH" → "NL"), else the site locale's
	 * region ("nl_NL" → "NL"; a region-less locale → none). It must match
	 * `^[A-Z]{2}$`, else none is sent. Voris checks it against its own closed list,
	 * so the plugin keeps none. Worked out in PHP, never read from the browser, and
	 * never stored or logged.
	 *
	 * @return string A two-letter upper-case country, or '' when none is found.
	 */
	private static function price_country(): string {
		$country = '';

		if ( class_exists( 'WooCommerce' ) ) {
			$base    = explode( ':', (string) get_option( 'woocommerce_default_country', '' ) );
			$country = $base[0];
		}

		if ( '' === $country ) {
			$parts   = explode( '_', (string) get_locale() );
			$country = isset( $parts[1] ) ? strtoupper( $parts[1] ) : '';
		}

		return 1 === preg_match( '/^[A-Z]{2}\z/', $country ) ? $country : '';
	}

	/**
	 * The current time, filterable so the reuse and backoff policy is testable.
	 *
	 * @return int
	 */
	private static function now(): int {
		return (int) apply_filters( 'voris_dashboard_now', time() );
	}
}
