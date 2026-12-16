<?php
/**
 * Kept-figures store.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Keeps each dashboard read/window pair in its own non-autoloaded option, tagged
 * with the bound site (ADR-A202 D3, spec §6).
 *
 * One option per pair, never a shared blob: at open the browser fires up to seven
 * reads as parallel PHP requests, and a single shared option would be read,
 * changed and written by each of them, so the last writer would silently drop the
 * others' entries (the read-modify-write race ADR-ACH001 accepted for the queue).
 * Disjoint options make those writes independent.
 *
 * Each entry holds `{ site_id, body, fetched_at, backoff_until, last_status }`,
 * where `site_id` is the site bound at fetch time. An entry read under a different
 * site is deleted and never returned (§6), and deleting the connection wipes every
 * entry through core's `delete_option_voris_connection` action.
 */
final class Voris_Dashboard_Store {

	/**
	 * The closed map of reads: each read's Voris path and its window list (empty
	 * for a windowless read). It expands to exactly twelve options.
	 *
	 * @var array<string,array{path:string,windows:array<int,string>}>
	 */
	const ENTRIES = array(
		'figures'         => array(
			'path'    => 'analytics/figures',
			'windows' => array( 'today', '7d', '30d' ),
		),
		'revenue'         => array(
			'path'    => 'analytics/revenue',
			'windows' => array( 'today', '7d', '30d' ),
		),
		'ai_shelf'        => array(
			'path'    => 'analytics/ai-shelf',
			'windows' => array( '7d', '30d' ),
		),
		'agent_readiness' => array(
			'path'    => 'analytics/agent-readiness',
			'windows' => array(),
		),
		'plans'           => array(
			'path'    => 'analytics/plans',
			'windows' => array(),
		),
		'ai_setup'        => array(
			'path'    => 'analytics/ai-setup',
			'windows' => array(),
		),
		'onboarding'      => array(
			'path'    => 'onboarding',
			'windows' => array(),
		),
	);

	/**
	 * The one ungated entry: it is not wiped when Voris turns the gated reads off
	 * (`feature_unavailable`), because the guide still needs it.
	 *
	 * @var string
	 */
	const UNGATED = 'onboarding';

	/**
	 * The longest a kept AI-shelf entry is served or inlined (R-28). Its
	 * `questions[].text` is the tracked prompt, which may carry personal data
	 * (A197 round 5): keep it no longer than the display cache needs. A `get()`
	 * past this age drops the entry on read, so an unrefreshed window never holds
	 * stale prompts, and the proxy fetches it afresh. AI_SHELF_EXPIRE_HOOK drops it
	 * at this age without a read (F-20).
	 *
	 * @var int
	 */
	const AI_SHELF_MAX_AGE = DAY_IN_SECONDS;

	/**
	 * The one-off WP-Cron event that removes kept AI-shelf entries once they reach
	 * AI_SHELF_MAX_AGE, so a site whose dashboard nobody opens does not keep the
	 * prompts until the next view (F-20). Scheduled only while an entry is kept.
	 *
	 * @var string
	 */
	const AI_SHELF_EXPIRE_HOOK = 'voris_dash_ai_shelf_expire';

	/**
	 * Wire the connection-deleted listener.
	 *
	 * Core fires `delete_option_voris_connection` whenever the credential option is
	 * deleted — disconnect, a reconnect-class read, or a re-bind — so every path
	 * that drops the connection wipes the kept figures, with no caller needed.
	 *
	 * @return void
	 */
	public function register(): void {
		add_action( 'delete_option_' . Voris_Connection::OPTION, array( __CLASS__, 'wipe_all' ) );
		add_action( self::AI_SHELF_EXPIRE_HOOK, array( __CLASS__, 'expire_ai_shelf' ) );
	}

	/**
	 * The option name for a read/window pair, or null when the pair is not in the
	 * closed map (an unknown read, or a window the read does not serve — there is
	 * no `ai_shelf_today`, for instance).
	 *
	 * @param string $read   The read key.
	 * @param string $window The window, or '' for a windowless read.
	 * @return string|null
	 */
	public static function option_name( string $read, string $window = '' ): ?string {
		if ( ! isset( self::ENTRIES[ $read ] ) ) {
			return null;
		}

		$windows = self::ENTRIES[ $read ]['windows'];

		if ( array() === $windows ) {
			return '' === $window ? 'voris_dash_' . $read : null;
		}

		if ( ! in_array( $window, $windows, true ) ) {
			return null;
		}

		return 'voris_dash_' . $read . '_' . $window;
	}

	/**
	 * Every option name in the closed map — the twelve kept-figure entries.
	 *
	 * @return string[]
	 */
	public static function option_names(): array {
		$names = array();

		foreach ( self::ENTRIES as $read => $def ) {
			if ( array() === $def['windows'] ) {
				$names[] = 'voris_dash_' . $read;
				continue;
			}

			foreach ( $def['windows'] as $window ) {
				$names[] = 'voris_dash_' . $read . '_' . $window;
			}
		}

		return $names;
	}

	/**
	 * Store the kept entry for a pair, tagged with the current bound site.
	 *
	 * A no-op for a pair outside the closed map. The entry is always written
	 * non-autoloaded — `add_option( …, false )` on the first write (so a figures
	 * bundle never joins the autoloaded set), `update_option( …, false )` after.
	 *
	 * @param string $read   The read key.
	 * @param string $window The window, or '' for a windowless read.
	 * @param array  $data   `{ body, fetched_at, backoff_until, last_status }`.
	 * @return void
	 */
	public static function put( string $read, string $window, array $data ): void {
		$name = self::option_name( $read, $window );

		if ( null === $name ) {
			return;
		}

		$entry = array(
			'site_id'       => (string) Voris_Connection::bound_site_id(),
			'body'          => $data['body'] ?? null,
			'fetched_at'    => isset( $data['fetched_at'] ) ? (int) $data['fetched_at'] : 0,
			'backoff_until' => isset( $data['backoff_until'] ) ? (int) $data['backoff_until'] : 0,
			'last_status'   => isset( $data['last_status'] ) ? (string) $data['last_status'] : '',
		);

		if ( false === get_option( $name, false ) ) {
			add_option( $name, $entry, '', false );
		} else {
			update_option( $name, $entry, false );
		}

		if ( 'ai_shelf' === $read ) {
			self::schedule_ai_shelf_expiry();
		}
	}

	/**
	 * The kept entry for a pair, or null.
	 *
	 * Returns the entry only when its `site_id` is the current bound site. On a
	 * mismatch it deletes the option (another site's figures are never shown, §6)
	 * and returns null. With no bound site it returns null.
	 *
	 * @param string $read   The read key.
	 * @param string $window The window, or '' for a windowless read.
	 * @return array|null
	 */
	public static function get( string $read, string $window = '' ): ?array {
		$name = self::option_name( $read, $window );

		if ( null === $name ) {
			return null;
		}

		$entry = get_option( $name, null );

		if ( ! is_array( $entry ) ) {
			return null;
		}

		$bound = Voris_Connection::bound_site_id();

		if ( null === $bound ) {
			return null;
		}

		if ( ! isset( $entry['site_id'] ) || (string) $entry['site_id'] !== $bound ) {
			delete_option( $name );
			return null;
		}

		// The AI shelf's question text is free text that may carry personal data
		// (A197 round 5): an entry past AI_SHELF_MAX_AGE is dropped on read, so an
		// unrefreshed window never serves or inlines stale prompts (R-28).
		if ( 'ai_shelf' === $read && self::is_ai_shelf_expired( $entry ) ) {
			delete_option( $name );
			return null;
		}

		return $entry;
	}

	/**
	 * Whether an AI-shelf entry is older than AI_SHELF_MAX_AGE (R-28).
	 *
	 * @param array $entry The kept entry.
	 * @return bool
	 */
	private static function is_ai_shelf_expired( array $entry ): bool {
		$fetched_at = (int) ( $entry['fetched_at'] ?? 0 );

		return $fetched_at > 0 && self::now() - $fetched_at >= self::AI_SHELF_MAX_AGE;
	}

	/**
	 * Schedule the AI-shelf expiry event for the earliest kept entry's expiry, when
	 * an entry is kept and nothing is scheduled yet (F-20). A refresh only moves an
	 * entry's expiry later, so an event already scheduled is never too late; when it
	 * runs, expire_ai_shelf() schedules the next one for what remains. Also called on
	 * activation, since deactivation clears the event and keeps the entries (C4).
	 *
	 * @return void
	 */
	public static function schedule_ai_shelf_expiry(): void {
		if ( wp_next_scheduled( self::AI_SHELF_EXPIRE_HOOK ) ) {
			return;
		}

		$next = null;

		foreach ( self::ENTRIES['ai_shelf']['windows'] as $window ) {
			$entry      = get_option( (string) self::option_name( 'ai_shelf', $window ), null );
			$fetched_at = is_array( $entry ) ? (int) ( $entry['fetched_at'] ?? 0 ) : 0;

			if ( $fetched_at > 0 ) {
				$expires = $fetched_at + self::AI_SHELF_MAX_AGE;
				$next    = null === $next ? $expires : min( $next, $expires );
			}
		}

		if ( null !== $next ) {
			wp_schedule_single_event( $next, self::AI_SHELF_EXPIRE_HOOK );
		}
	}

	/**
	 * The expiry event: delete every kept AI-shelf entry past AI_SHELF_MAX_AGE
	 * without waiting for a read, then schedule the next expiry if an entry remains.
	 * Nothing stays scheduled once no entry is kept (ADR-ACH001).
	 *
	 * @return void
	 */
	public static function expire_ai_shelf(): void {
		foreach ( self::ENTRIES['ai_shelf']['windows'] as $window ) {
			$name  = (string) self::option_name( 'ai_shelf', $window );
			$entry = get_option( $name, null );

			if ( is_array( $entry ) && self::is_ai_shelf_expired( $entry ) ) {
				delete_option( $name );
			}
		}

		wp_clear_scheduled_hook( self::AI_SHELF_EXPIRE_HOOK );
		self::schedule_ai_shelf_expiry();
	}

	/**
	 * A fresh AI-shelf read keeps only the window just read: delete every other
	 * AI-shelf window's kept entry, so an unviewed window's prompts are dropped now
	 * rather than kept until the next disconnect (R-28).
	 *
	 * @param string $kept_window The window just stored.
	 * @return void
	 */
	public static function wipe_ai_shelf_sibling( string $kept_window ): void {
		foreach ( self::ENTRIES['ai_shelf']['windows'] as $window ) {
			if ( $window === $kept_window ) {
				continue;
			}

			$name = self::option_name( 'ai_shelf', $window );

			if ( null !== $name ) {
				delete_option( $name );
			}
		}
	}

	/**
	 * The current time, filterable so the AI-shelf age rule is testable, and read
	 * through the same `voris_dashboard_now` seam the proxy's policy clock uses.
	 *
	 * @return int
	 */
	private static function now(): int {
		return (int) apply_filters( 'voris_dashboard_now', time() );
	}

	/**
	 * Delete every kept entry. Hooked to the connection-deleted action.
	 *
	 * @return void
	 */
	public static function wipe_all(): void {
		foreach ( self::option_names() as $name ) {
			delete_option( $name );
		}
	}

	/**
	 * Delete every gated entry, keeping the ungated onboarding one.
	 *
	 * Used on `503 feature_unavailable` (kill switch or rollout off): the figures
	 * are hidden, but the guide's onboarding read survives (decision 17).
	 *
	 * @return void
	 */
	public static function wipe_gated(): void {
		foreach ( self::option_names() as $name ) {
			if ( 'voris_dash_' . self::UNGATED === $name ) {
				continue;
			}

			delete_option( $name );
		}
	}
}
