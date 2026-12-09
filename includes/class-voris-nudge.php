<?php
/**
 * Upsell / plan-state nudge engine (Phase 2, chunk 4).
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Turns the frozen plan read (`Voris_Plan::read()`, codes + numbers only, CL10)
 * into the plugin's own admin-facing copy. Every sentence is plugin-authored: a
 * served cap or site-limit number is NEVER restated verbatim (a plan change is
 * reflected from the read without a plugin release — AC11/AC14). The full
 * post-amendment transition table lives here:
 *
 *  - approaching (>= 80 %, dismissible per threshold),
 *  - at-cap (>= 100 %) trifurcated on the served acceptance state (C14/AC12):
 *      trial ⇒ still accepted (+ trial end), Free ⇒ not accepting, paid ⇒ overage,
 *  - soft_locked / locked (billing.lock) — non-dismissible,
 *  - past_due (billing.status) — non-dismissible,
 *  - second-site block (C10 normalized domain compare) — the bound site differs
 *    from the site this install runs on,
 *  - plan-state notices from the plan read's plan-state keys (§7a, C2): the two
 *    trial notices (suppressed by `planChosen`), trial-ended and the Free
 *    promotion (on the `free` plan code), cancelling, pausing and paused. The
 *    dated ones dismiss through Voris_Setup_State keyed on the served date, and
 *    `free_limits` dismisses for good. "What changes on Free" uses Free's served
 *    retention from the kept plan catalog, else generic numberless words,
 *  - stale (row 7) — Voris unreachable; show last-known, mutate no threshold state.
 *
 * Notices are returned most severe first (critical, warning, info); none hides
 * another.
 *
 * An unrecognised member of a switched-on code vocabulary falls back to the MOST
 * RESTRICTIVE state (never silently ignored) — a coordinated cross-repo release
 * lowers it later.
 */
final class Voris_Nudge {

	const DISMISS_OPTION = 'voris_nudge_dismissals';
	const WARN_PERCENT   = 80;  // C8 — warn threshold.
	const CAP_PERCENT    = 100; // C8 — escalate threshold.
	const AJAX_DISMISS   = 'voris_nudge_dismiss';
	const NONCE_ACTION   = 'voris_nudge';

	/**
	 * Wire the dismiss ajax handler + the settings-screen dismiss script.
	 *
	 * @return void
	 */
	public function register(): void {
		add_action( 'wp_ajax_' . self::AJAX_DISMISS, array( __CLASS__, 'ajax_dismiss' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Load the dismiss script on the Voris settings screen only.
	 *
	 * @param string $hook The current admin page hook suffix.
	 * @return void
	 */
	public static function enqueue( string $hook ): void {
		if ( Voris_Admin_Page::HOOK_SUFFIX !== $hook ) {
			return;
		}

		wp_enqueue_script(
			'voris-nudge',
			plugins_url( 'assets/js/nudge.js', VORIS_PLUGIN_FILE ),
			array(),
			VORIS_VERSION,
			true
		);

		wp_localize_script(
			'voris-nudge',
			'vorisNudge',
			array(
				'ajaxUrl' => admin_url( 'admin-ajax.php' ),
				'nonce'   => wp_create_nonce( self::NONCE_ACTION ),
			)
		);
	}

	/**
	 * The nudges to show right now, most severe first.
	 *
	 * @return array List of { code, level, dismissible, threshold_key, title, body, action_url }.
	 */
	public static function active(): array {
		$read = Voris_Plan::read();
		if ( null === $read ) {
			return array();
		}

		// Row 7: a stale read shows only the "couldn't refresh" notice and never
		// mutates a threshold state on data we know is behind.
		if ( Voris_Plan::is_stale() ) {
			return array( self::stale_nudge() );
		}

		$nudges = array();

		self::add_billing_nudges( $nudges, $read );
		self::add_usage_nudges( $nudges, $read );
		self::add_plan_state_nudges( $nudges, $read );
		self::add_second_site_nudge( $nudges, $read );

		return self::sort_by_severity( array_values( $nudges ) );
	}

	/**
	 * Order notices most severe first (critical, then warning, then info), keeping
	 * insertion order within a level. Several notices can apply at once (for
	 * example paused and past due) and none hides another.
	 *
	 * @param array $nudges The active nudges.
	 * @return array
	 */
	private static function sort_by_severity( array $nudges ): array {
		$rank = array(
			'critical' => 0,
			'warning'  => 1,
			'info'     => 2,
		);

		// usort is stable on PHP 8.0+, so equal ranks keep their insertion order.
		usort(
			$nudges,
			static function ( $a, $b ) use ( $rank ) {
				return ( $rank[ $a['level'] ] ?? 3 ) <=> ( $rank[ $b['level'] ] ?? 3 );
			}
		);

		return $nudges;
	}

	/**
	 * Lock + past-due nudges (most severe).
	 *
	 * @param array $nudges Nudge accumulator (by reference).
	 * @param array $read   The plan read.
	 * @return void
	 */
	private static function add_billing_nudges( array &$nudges, array $read ): void {
		$lock   = isset( $read['billing']['lock'] ) ? (string) $read['billing']['lock'] : 'none';
		$status = isset( $read['billing']['status'] ) ? (string) $read['billing']['status'] : 'ok';
		$action = self::safe_action_url( isset( $read['upgrade']['url'] ) ? $read['upgrade']['url'] : '' );

		if ( 'none' !== $lock ) {
			// Unknown lock code ⇒ most restrictive (hard lock).
			$is_soft  = ( 'soft_locked' === $lock );
			$nudges[] = array(
				'code'          => $is_soft ? 'soft_locked' : 'locked',
				'level'         => 'critical',
				'dismissible'   => false,
				'threshold_key' => '',
				'title'         => $is_soft
					? __( 'Your Voris workspace is limited', 'voris-privacy-first-analytics' )
					: __( 'Your Voris workspace is locked', 'voris-privacy-first-analytics' ),
				'body'          => $is_soft
					? __( 'Some features are paused because of a billing issue. Resolve it to restore full access.', 'voris-privacy-first-analytics' )
					: __( 'Voris has paused data collection because of a billing issue. Resolve it to resume tracking.', 'voris-privacy-first-analytics' ),
				'action_url'    => $action,
			);
		}

		if ( 'ok' !== $status ) {
			// Unknown status ⇒ most restrictive (treat as past due).
			$nudges[] = array(
				'code'          => 'past_due',
				'level'         => 'critical',
				'dismissible'   => false,
				'threshold_key' => '',
				'title'         => __( 'A Voris payment is needed', 'voris-privacy-first-analytics' ),
				'body'          => __( 'Your payment is past due. Update your billing details in Voris to avoid interruption.', 'voris-privacy-first-analytics' ),
				'action_url'    => $action,
			);
		}
	}

	/**
	 * Approaching / at-cap usage nudges (only on a real measurement).
	 *
	 * A served ingest pause (`accepting: false` for any reason but the Free cap)
	 * short-circuits this step: its own notice replaces every usage notice at any
	 * usage level, measured or not, so a paused site is never told to upgrade
	 * (F-13, F-18). A197's `paused` key does the same, even when the ingest read
	 * has not caught up: its own notice (add_plan_state_nudges) names the pause
	 * (review round 4 L-1). The Free cap and overage fall through to at_cap_nudge().
	 *
	 * @param array $nudges Nudge accumulator (by reference).
	 * @param array $read   The plan read.
	 * @return void
	 */
	private static function add_usage_nudges( array &$nudges, array $read ): void {
		$pause = self::ingest_pause_nudge( $read );
		if ( null !== $pause ) {
			$nudges[] = $pause;
			return;
		}

		if ( ! empty( $read['paused'] ) && is_array( $read['paused'] ) ) {
			return;
		}

		$state = isset( $read['usage']['state'] ) ? (string) $read['usage']['state'] : '';
		$cap   = isset( $read['limits']['eventsPerMonth'] ) ? (int) $read['limits']['eventsPerMonth'] : 0;
		$used  = isset( $read['usage']['events'] ) ? (int) $read['usage']['events'] : 0;

		// not_yet_measured is a real zero, not staleness — nothing to compute.
		if ( 'measured' !== $state || $cap <= 0 ) {
			return;
		}

		$percent = ( $used / $cap ) * 100;
		$action  = self::safe_action_url( isset( $read['upgrade']['url'] ) ? $read['upgrade']['url'] : '' );

		if ( $percent >= self::CAP_PERCENT ) {
			$nudges[] = self::at_cap_nudge( $read, $action );
			return;
		}

		if ( $percent >= self::WARN_PERCENT ) {
			$key = self::threshold_key( $read, 'warn' );
			if ( self::is_dismissed( $key ) ) {
				return;
			}
			$nudges[] = array(
				'code'          => 'approaching',
				'level'         => 'warning',
				'dismissible'   => true,
				'threshold_key' => $key,
				// Floor, not round: rounding would show "100%" for 99.5-99.99% usage on
				// a sub-cap nudge whose body still says "if you reach your limit".
				/* translators: %d: whole-number percentage of the monthly event allowance used. */
				'title'         => sprintf( __( "You've used %d%% of your monthly event allowance", 'voris-privacy-first-analytics' ), (int) floor( $percent ) ),
				'body'          => __( 'Consider upgrading to avoid an interruption if you reach your limit this billing period.', 'voris-privacy-first-analytics' ),
				'action_url'    => $action,
			);
		}
	}

	/**
	 * The at-cap nudge, trifurcated on the served acceptance state (C14/AC12).
	 *
	 * @param array  $read   The plan read.
	 * @param string $action The host-pinned action URL.
	 * @return array
	 */
	private static function at_cap_nudge( array $read, $action ): array {
		$trial_active = ! empty( $read['trial']['active'] );
		$accepting    = isset( $read['ingest']['accepting'] ) ? (bool) $read['ingest']['accepting'] : false;

		if ( $trial_active ) {
			$ends = isset( $read['trial']['endsAt'] ) ? self::format_date( $read['trial']['endsAt'] ) : '';
			$body = '' !== $ends
				/* translators: %s: human-readable trial end date. */
				? sprintf( __( 'Voris is still recording your events during your trial, which ends %s. Upgrade to keep full tracking afterward.', 'voris-privacy-first-analytics' ), $ends )
				: __( 'Voris is still recording your events during your trial. Upgrade to keep full tracking afterward.', 'voris-privacy-first-analytics' );

			return array(
				'code'          => 'at_cap_trial',
				'level'         => 'warning',
				'dismissible'   => false,
				'threshold_key' => '',
				'title'         => __( "You've reached your trial's event limit", 'voris-privacy-first-analytics' ),
				'body'          => $body,
				'action_url'    => $action,
			);
		}

		// Free at cap: the server has stopped accepting (most restrictive default
		// if the field is missing/unknown).
		if ( ! $accepting ) {
			return array(
				'code'          => 'at_cap_free',
				'level'         => 'critical',
				'dismissible'   => false,
				'threshold_key' => '',
				'title'         => __( "You've reached your plan's event limit", 'voris-privacy-first-analytics' ),
				'body'          => __( 'Voris is currently not accepting new events from your site. Upgrade to resume tracking.', 'voris-privacy-first-analytics' ),
				'action_url'    => $action,
			);
		}

		// Paid, still accepting past the cap ⇒ overage.
		return array(
			'code'          => 'at_cap_overage',
			'level'         => 'warning',
			'dismissible'   => false,
			'threshold_key' => '',
			'title'         => __( "You've passed your plan's event limit", 'voris-privacy-first-analytics' ),
			'body'          => __( 'Voris is still recording your events; usage beyond your plan may incur overage charges. Review your plan.', 'voris-privacy-first-analytics' ),
			'action_url'    => $action,
		);
	}

	/**
	 * The ingest-pause notice (F-13, F-18, VOR-1303). Voris serves
	 * `ingest.accepting: false` with `ingest.reason` naming the pause. A paused
	 * subscription or a site paused on the plan gets that code's own critical,
	 * non-dismissible notice worded from the contract (title only). The contract
	 * says an integration that does not know a code treats any `accepting: false`
	 * as paused (VOR-1100), so a missing or unknown reason gets a generic paused
	 * notice (`ingest_paused`, F-18). Each links to Voris billing, where a pause is
	 * resolved (F-19, Guideline 11), and none says "upgrade". Returns null for
	 * `free_cap_paused` (at_cap_nudge() words the Free cap), for `accepting: true`,
	 * and for a read that serves no `accepting` at all.
	 *
	 * @param array $read The plan read.
	 * @return array|null The paused notice, or null when no pause applies.
	 */
	private static function ingest_pause_nudge( array $read ): ?array {
		if ( ! isset( $read['ingest']['accepting'] ) || (bool) $read['ingest']['accepting'] ) {
			return null;
		}

		$reason = isset( $read['ingest']['reason'] ) ? (string) $read['ingest']['reason'] : '';

		if ( 'free_cap_paused' === $reason ) {
			return null;
		}

		if ( 'subscription_paused' === $reason ) {
			$title = __( 'Paused — your subscription is paused.', 'voris-privacy-first-analytics' );
		} elseif ( 'site_allowance_paused' === $reason ) {
			$title = __( 'Paused — this site is paused on your plan.', 'voris-privacy-first-analytics' );
		} else {
			$reason = 'ingest_paused';
			$title  = __( "Paused — Voris isn't accepting events from this site right now.", 'voris-privacy-first-analytics' );
		}

		return array(
			'code'          => $reason,
			'level'         => 'critical',
			'dismissible'   => false,
			'threshold_key' => '',
			'title'         => $title,
			'body'          => '',
			'action_url'    => self::safe_action_url( isset( $read['upgrade']['url'] ) ? $read['upgrade']['url'] : '' ),
		);
	}

	/**
	 * Second-site block: the bound site differs from the site this install runs
	 * on (C10 normalized host compare).
	 *
	 * @param array $nudges Nudge accumulator (by reference).
	 * @param array $read   The plan read.
	 * @return void
	 */
	private static function add_second_site_nudge( array &$nudges, array $read ): void {
		$bound = isset( $read['site']['domain'] ) ? self::normalize_host( $read['site']['domain'] ) : '';
		if ( '' === $bound ) {
			return;
		}

		$here = self::normalize_host( wp_parse_url( home_url(), PHP_URL_HOST ) );
		if ( $bound === $here ) {
			return;
		}

		$nudges[] = array(
			'code'          => 'second_site',
			'level'         => 'warning',
			'dismissible'   => false,
			'threshold_key' => '',
			'title'         => __( "This isn't the connected site", 'voris-privacy-first-analytics' ),
			'body'          => __( 'This plugin is connected to a different site in your Voris workspace. Your plan may allow only one site — upgrade to add another, or reconnect this install to this site.', 'voris-privacy-first-analytics' ),
			'action_url'    => self::safe_action_url( isset( $read['upgrade']['url'] ) ? $read['upgrade']['url'] : '' ),
		);
	}

	/**
	 * Account-state notices from the plan read's plan-state keys (§7a, C2). Each
	 * key appears only when it applies, so presence drives the notice; the dated
	 * ones dismiss through Voris_Setup_State keyed on the served date (a new date
	 * shows them again), and `free_limits` dismisses for good. The current plan is
	 * read from `plan` (never inferred); `planChosen` suppresses both trial notices.
	 *
	 * @param array $nudges Nudge accumulator (by reference).
	 * @param array $read   The plan read.
	 * @return void
	 */
	private static function add_plan_state_nudges( array &$nudges, array $read ): void {
		$action = self::safe_action_url( isset( $read['upgrade']['url'] ) ? $read['upgrade']['url'] : '' );
		$plan   = isset( $read['plan'] ) ? (string) $read['plan'] : '';
		$trial  = isset( $read['trial'] ) && is_array( $read['trial'] ) ? $read['trial'] : array();
		$ends   = ! empty( $trial['endsAt'] ) ? (string) $trial['endsAt'] : '';

		// Trial notices, suppressed entirely once a plan is chosen.
		if ( ! empty( $trial['active'] ) && empty( $read['planChosen'] ) && '' !== $ends ) {
			$ends_ts = strtotime( $ends );

			if ( $ends_ts && ( $ends_ts - time() ) > 3 * DAY_IN_SECONDS ) {
				if ( ! Voris_Setup_State::is_dismissed( 'trial_days_left', $ends ) ) {
					$days     = (int) ceil( ( $ends_ts - time() ) / DAY_IN_SECONDS );
					$nudges[] = array(
						'code'          => 'trial_days_left',
						'level'         => 'info',
						'dismissible'   => true,
						'threshold_key' => $ends,
						/* translators: %d: number of whole days left in the trial. */
						'title'         => sprintf( _n( '%d day left in your trial', '%d days left in your trial', $days, 'voris-privacy-first-analytics' ), $days ),
						'body'          => __( 'Choose a plan in Voris to keep full tracking once your trial ends.', 'voris-privacy-first-analytics' ),
						'action_url'    => $action,
					);
				}
			} elseif ( $ends_ts ) {
				$nudges[] = array(
					'code'          => 'trial_ending',
					'level'         => 'warning',
					'dismissible'   => false,
					'threshold_key' => '',
					/* translators: %s: human-readable trial end date. */
					'title'         => sprintf( __( 'Your trial ends %s', 'voris-privacy-first-analytics' ), self::format_date( $ends ) ),
					'body'          => self::free_change_text(),
					'action_url'    => $action,
				);
			}
		}

		// Trial ended onto Free: what changed, until dismissed (returns on a new end date).
		if ( 'free' === $plan && empty( $trial['active'] ) && '' !== $ends ) {
			$ends_ts = strtotime( $ends );
			if ( $ends_ts && $ends_ts < time() && ! Voris_Setup_State::is_dismissed( 'trial_ended', $ends ) ) {
				$nudges[] = array(
					'code'          => 'trial_ended',
					'level'         => 'info',
					'dismissible'   => true,
					'threshold_key' => $ends,
					'title'         => __( 'Your trial has ended', 'voris-privacy-first-analytics' ),
					'body'          => self::free_change_text(),
					'action_url'    => $action,
				);
			}
		}

		// Free promotion, dismissible for good.
		if ( 'free' === $plan && ! Voris_Setup_State::is_dismissed( 'free_limits', true ) ) {
			$nudges[] = array(
				'code'          => 'free_limits',
				'level'         => 'info',
				'dismissible'   => true,
				'threshold_key' => '',
				'title'         => __( "You're on the Free plan", 'voris-privacy-first-analytics' ),
				'body'          => self::free_limits_text(),
				'action_url'    => $action,
			);
		}

		// Cancelling at period end: dismissible until a new freeAt.
		$free_at = isset( $read['cancelling']['freeAt'] ) ? (string) $read['cancelling']['freeAt'] : '';
		if ( '' !== $free_at && ! Voris_Setup_State::is_dismissed( 'cancelling', $free_at ) ) {
			$nudges[] = array(
				'code'          => 'cancelling',
				'level'         => 'info',
				'dismissible'   => true,
				'threshold_key' => $free_at,
				/* translators: %s: human-readable date the account moves to Free. */
				'title'         => sprintf( __( 'Your plan moves to Free on %s', 'voris-privacy-first-analytics' ), self::format_date( $free_at ) ),
				'body'          => self::free_change_text(),
				'action_url'    => $action,
			);
		}

		// Pause scheduled for later: dismissible until a new pausesAt.
		$pauses_at = isset( $read['pausing']['pausesAt'] ) ? (string) $read['pausing']['pausesAt'] : '';
		if ( '' !== $pauses_at && ! Voris_Setup_State::is_dismissed( 'pausing', $pauses_at ) ) {
			$nudges[] = array(
				'code'          => 'pausing',
				'level'         => 'info',
				'dismissible'   => true,
				'threshold_key' => $pauses_at,
				/* translators: %s: human-readable date the pause begins. */
				'title'         => sprintf( __( 'Your plan pauses on %s', 'voris-privacy-first-analytics' ), self::format_date( $pauses_at ) ),
				'body'          => __( 'While paused, Voris stops collecting new data for this site. Your kept history stays, and collection resumes when you do.', 'voris-privacy-first-analytics' ),
				'action_url'    => $action,
			);
		}

		// A pause in effect: critical, not dismissible. It is the one notice for this
		// pause: the ingest read's `subscription_paused` notice (add_usage_nudges) names
		// the same pause without its dates, so it folds into this one (F-13), and so
		// does the generic `ingest_paused` (F-18).
		if ( ! empty( $read['paused'] ) && is_array( $read['paused'] ) ) {
			$nudges   = array_values(
				array_filter(
					$nudges,
					static function ( $nudge ) {
						return ! in_array( $nudge['code'], array( 'subscription_paused', 'ingest_paused' ), true );
					}
				)
			);
			$nudges[] = array(
				'code'          => 'paused',
				'level'         => 'critical',
				'dismissible'   => false,
				'threshold_key' => '',
				'title'         => __( 'Your Voris subscription is paused', 'voris-privacy-first-analytics' ),
				'body'          => self::paused_text( $read['paused'] ),
				'action_url'    => $action,
			);
		}
	}

	/**
	 * The "what changes on Free" sentence (trial ending/ended, cancelling): history
	 * older than Free's served retention is removed, engines and questions above
	 * Free are paused, nothing deleted, all back on upgrade (C2). Generic, numberless
	 * words when the catalog's retention is not kept.
	 *
	 * @return string
	 */
	private static function free_change_text(): string {
		$days = self::free_retention_days();

		return $days > 0
			/* translators: %d: number of days of history the Free plan keeps. */
			? sprintf( __( 'On Free, history older than %d days is removed, and AI engines and questions above Free are paused. Nothing is deleted — it all comes back if you upgrade.', 'voris-privacy-first-analytics' ), $days )
			: __( 'On Free, older history is removed, and AI engines and questions above Free are paused. Nothing is deleted — it all comes back if you upgrade.', 'voris-privacy-first-analytics' );
	}

	/**
	 * The Free promotion body: "History beyond N days is removed on Free; a paid plan
	 * keeps it", with N from the kept catalog, else generic numberless words.
	 *
	 * @return string
	 */
	private static function free_limits_text(): string {
		$days = self::free_retention_days();

		return $days > 0
			/* translators: %d: number of days of history the Free plan keeps. */
			? sprintf( __( 'History beyond %d days is removed on Free; a paid plan keeps it.', 'voris-privacy-first-analytics' ), $days )
			: __( 'Older history is removed on Free; a paid plan keeps it.', 'voris-privacy-first-analytics' );
	}

	/**
	 * The paused body: since when, when Free applies, and that it resumes in Voris
	 * billing. Each date is shown only when served.
	 *
	 * @param array $paused The `paused { since, freeAt }` key.
	 * @return string
	 */
	private static function paused_text( array $paused ): string {
		$since = isset( $paused['since'] ) ? self::format_date( $paused['since'] ) : '';
		$free  = isset( $paused['freeAt'] ) ? self::format_date( $paused['freeAt'] ) : '';

		if ( '' !== $since && '' !== $free ) {
			return sprintf(
				/* translators: 1: date the pause began. 2: date the account moves to Free. */
				__( 'Collection has been paused since %1$s, and your account moves to Free on %2$s. Resume any time in Voris billing.', 'voris-privacy-first-analytics' ),
				$since,
				$free
			);
		}

		if ( '' !== $since ) {
			/* translators: %s: date the pause began. */
			return sprintf( __( 'Collection has been paused since %s. Resume any time in Voris billing.', 'voris-privacy-first-analytics' ), $since );
		}

		return __( 'Collection is paused. Resume any time in Voris billing.', 'voris-privacy-first-analytics' );
	}

	/**
	 * Free's retention in days from the kept plan catalog (the `plans` dashboard
	 * entry), or 0 when it is not kept.
	 *
	 * @return int
	 */
	private static function free_retention_days(): int {
		$entry = Voris_Dashboard_Store::get( 'plans' );
		if ( ! is_array( $entry ) || ! isset( $entry['body']['plans'] ) || ! is_array( $entry['body']['plans'] ) ) {
			return 0;
		}

		foreach ( $entry['body']['plans'] as $plan ) {
			if ( is_array( $plan ) && isset( $plan['plan'] ) && 'free' === $plan['plan'] ) {
				return isset( $plan['limits']['max_retention_days'] ) ? (int) $plan['limits']['max_retention_days'] : 0;
			}
		}

		return 0;
	}

	/**
	 * The stale "couldn't refresh" notice (row 7).
	 *
	 * @return array
	 */
	private static function stale_nudge(): array {
		$as_of = self::format_datetime( Voris_Plan::fetched_at() );

		return array(
			'code'          => 'stale',
			'level'         => 'info',
			'dismissible'   => false,
			'threshold_key' => '',
			'title'         => __( 'Your Voris usage may be out of date', 'voris-privacy-first-analytics' ),
			'body'          => '' !== $as_of
				/* translators: %s: human-readable date and time of the last successful refresh. */
				? sprintf( __( "Voris couldn't be reached to refresh your usage. Showing the last known figures from %s.", 'voris-privacy-first-analytics' ), $as_of )
				: __( "Voris couldn't be reached to refresh your usage yet.", 'voris-privacy-first-analytics' ),
			'action_url'    => '',
		);
	}

	/**
	 * Record a dismissal, pruning dismissals from a different window/cap.
	 *
	 * @param string $key The nudge's threshold_key.
	 * @return void
	 */
	public static function dismiss( $key ): void {
		$key = (string) $key;
		if ( '' === $key ) {
			return;
		}

		$prefix = self::key_prefix( $key );
		$store  = get_option( self::DISMISS_OPTION, array() );
		$store  = is_array( $store ) ? $store : array();

		foreach ( array_keys( $store ) as $existing ) {
			if ( self::key_prefix( (string) $existing ) !== $prefix ) {
				unset( $store[ $existing ] );
			}
		}

		$store[ $key ] = true;
		update_option( self::DISMISS_OPTION, $store, false );
	}

	/**
	 * Forget every dismissal (disconnect / uninstall).
	 *
	 * Dismissals are per-account state: on disconnect they must not carry over to a
	 * connection to a different Voris account (VOR-306 / ADR-ACH004).
	 *
	 * @return void
	 */
	public static function clear_dismissals(): void {
		delete_option( self::DISMISS_OPTION );
	}

	/**
	 * Whether a threshold has been dismissed for the current window + cap.
	 *
	 * @param string $key The nudge's threshold_key.
	 * @return bool
	 */
	public static function is_dismissed( $key ): bool {
		$key   = (string) $key;
		$store = get_option( self::DISMISS_OPTION, array() );

		return is_array( $store ) && ! empty( $store[ $key ] );
	}

	/**
	 * Ajax: dismiss a threshold (admin only, nonce-checked).
	 *
	 * @return void
	 */
	public static function ajax_dismiss(): void {
		check_ajax_referer( self::NONCE_ACTION, 'nonce' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'message' => 'forbidden' ), 403 );
		}

		$key = isset( $_POST['key'] ) ? sanitize_text_field( wp_unslash( $_POST['key'] ) ) : '';
		self::dismiss( $key );
		wp_send_json_success();
	}

	/**
	 * The dismissal key: window start, effective cap, threshold. Any change to
	 * the window or the cap yields a new key ⇒ the dismissal naturally resets
	 * (C13 / amendments §1).
	 *
	 * @param array  $read      The plan read.
	 * @param string $threshold The threshold name.
	 * @return string
	 */
	private static function threshold_key( array $read, $threshold ): string {
		$period = isset( $read['period']['start'] ) ? (string) $read['period']['start'] : '';
		$cap    = isset( $read['limits']['eventsPerMonth'] ) ? (int) $read['limits']['eventsPerMonth'] : 0;

		return $period . '|' . $cap . '|' . $threshold;
	}

	/**
	 * The window+cap prefix of a threshold key (everything but the threshold).
	 *
	 * @param string $key The threshold key.
	 * @return string
	 */
	private static function key_prefix( $key ): string {
		$parts = explode( '|', (string) $key );

		return isset( $parts[0], $parts[1] ) ? $parts[0] . '|' . $parts[1] . '|' : (string) $key;
	}

	/**
	 * Return the URL only if it is hosted on app.voris.ai, else '' (AC15: the
	 * plugin never renders a foreign or checkout URL).
	 *
	 * @param mixed $url The served upgrade URL.
	 * @return string
	 */
	private static function safe_action_url( $url ): string {
		$url = (string) $url;
		if ( '' === $url ) {
			return '';
		}

		$host = strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) );

		return ( 'app.voris.ai' === $host ) ? $url : '';
	}

	/**
	 * Normalize a host for comparison: strip scheme/port/path, lowercase, drop a
	 * leading `www.` and a trailing dot, best-effort IDN→ASCII (C10).
	 *
	 * @param mixed $host A host or URL.
	 * @return string
	 */
	private static function normalize_host( $host ): string {
		$host = strtolower( trim( (string) $host ) );
		if ( '' === $host ) {
			return '';
		}

		// Accept a full URL too.
		if ( false !== strpos( $host, '/' ) ) {
			$parsed = wp_parse_url( $host, PHP_URL_HOST );
			$host   = $parsed ? strtolower( $parsed ) : $host;
		}

		$host = preg_replace( '/:\d+$/', '', $host ); // Port.
		$host = rtrim( $host, '.' );                  // Trailing dot.
		$host = preg_replace( '/^www\./', '', $host ); // Leading www.

		if ( function_exists( 'idn_to_ascii' ) ) {
			$ascii = idn_to_ascii( $host );
			if ( is_string( $ascii ) && '' !== $ascii ) {
				$host = $ascii;
			}
		}

		return $host;
	}

	/**
	 * Format an ISO-8601 instant as a localized date, or '' if unparseable.
	 *
	 * @param mixed $iso The instant.
	 * @return string
	 */
	private static function format_date( $iso ): string {
		$ts = strtotime( (string) $iso );

		return $ts ? date_i18n( (string) get_option( 'date_format', 'Y-m-d' ), $ts ) : '';
	}

	/**
	 * Format a unix timestamp as a localized date + time, or '' if empty.
	 *
	 * @param int $ts The timestamp.
	 * @return string
	 */
	private static function format_datetime( $ts ): string {
		$ts = (int) $ts;
		if ( 0 === $ts ) {
			return '';
		}

		$format = get_option( 'date_format', 'Y-m-d' ) . ' ' . get_option( 'time_format', 'H:i' );

		return date_i18n( (string) $format, $ts );
	}
}
