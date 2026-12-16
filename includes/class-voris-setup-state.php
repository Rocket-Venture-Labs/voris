<?php
/**
 * Setup state and its state-changing route.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Keeps the owner's setup choices in one non-autoloaded, per-site option
 * (`voris_setup_state`), and exposes the single state-changing route the guide
 * uses: `POST /voris/v1/setup`.
 *
 * Per site, for every administrator (C6): the choices are a site option, never
 * user meta, so a dismissal by one administrator reads as dismissed for the next.
 * Every write re-reads the row fresh from the database (`wp_cache_delete`) before
 * merging one key, so a write does not clobber another key with a stale
 * object-cache copy. This is a best-effort against a stale read within one
 * request, not a lock: it does not make two genuinely simultaneous cross-request
 * writes atomic.
 *
 * The route is gated on `manage_options` and on core's cookie `wp_rest` nonce
 * (constitution §7): a cookie request without a valid nonce never reaches the
 * handler. Its `action` is a closed list; `dismiss` takes a closed `kind` and a
 * `key`. The usage-threshold dismissals keep living in `voris_nudge_dismissals`
 * through `Voris_Nudge::dismiss()`; the dated notice dismissals live here, in
 * `dismissed` (kind → the served date, or `true` for `free_limits`).
 */
final class Voris_Setup_State {

	/**
	 * The option that holds the setup choices (non-autoloaded, per site).
	 *
	 * @var string
	 */
	const OPTION = 'voris_setup_state';

	/**
	 * The plugin's REST namespace.
	 *
	 * @var string
	 */
	const REST_NS = 'voris/v1';

	/**
	 * The closed list of route actions. The first four each record a boolean
	 * choice under their own key; `dismiss` is handled separately.
	 *
	 * @var string[]
	 */
	const ACTIONS = array( 'privacy_reviewed', 'plan_continued', 'ai_skipped', 'rocketcart_dismissed', 'dismiss' );

	/**
	 * The closed list of dismiss kinds. `usage` routes to the nudge store; every
	 * other kind is a dated notice stored in `dismissed`.
	 *
	 * @var string[]
	 */
	const DISMISS_KINDS = array( 'trial_days_left', 'trial_ended', 'cancelling', 'pausing', 'free_limits', 'usage' );

	/**
	 * Wire the route on `rest_api_init`.
	 *
	 * @return void
	 */
	public function register(): void {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
		add_action( 'voris_event_delivered', array( $this, 'on_event_delivered' ) );
	}

	/**
	 * Observe an accepted commerce event: the first `order_created` or
	 * `order_refunded` Voris accepts records that the store reports to Voris. Only
	 * the site tag and the time are kept, never an order id, an amount or any other
	 * payload field (constitution §14); a `pageview` records nothing.
	 *
	 * @param array $payload The delivered event.
	 * @return void
	 */
	public function on_event_delivered( array $payload ): void {
		$event_name = isset( $payload['event_name'] ) ? (string) $payload['event_name'] : '';

		if ( 'order_created' !== $event_name && 'order_refunded' !== $event_name ) {
			return;
		}

		self::record_store_report( isset( $payload['site_id'] ) ? (string) $payload['site_id'] : '' );
	}

	/**
	 * Register the POST-only setup route.
	 *
	 * @return void
	 */
	public function register_routes(): void {
		register_rest_route(
			self::REST_NS,
			'/setup',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'handle' ),
				'permission_callback' => array( $this, 'can_write' ),
				'args'                => array(
					'action' => array(
						'required'          => true,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_key',
					),
					'kind'   => array(
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_key',
					),
					'key'    => array(
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
			)
		);
	}

	/**
	 * Only an administrator of this site may change the setup state
	 * (constitution §7). The cookie `wp_rest` nonce is enforced by core.
	 *
	 * @return bool
	 */
	public function can_write(): bool {
		return current_user_can( 'manage_options' );
	}

	/**
	 * Apply one setup choice. An action outside the closed list is a 400 and
	 * writes nothing.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function handle( WP_REST_Request $request ) {
		$action = (string) $request['action'];

		if ( ! in_array( $action, self::ACTIONS, true ) ) {
			return new WP_Error( 'voris_invalid_action', 'Unknown setup action.', array( 'status' => 400 ) );
		}

		if ( 'dismiss' === $action ) {
			return $this->handle_dismiss( $request );
		}

		self::set( $action, true );

		return new WP_REST_Response( array( 'ok' => true ), 200 );
	}

	/**
	 * Dismiss a notice. A kind outside the closed list is a 400 and writes
	 * nothing. `usage` passes its key to the existing nudge store; every other
	 * kind stores the served date (or `true` for `free_limits`) under its kind.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	private function handle_dismiss( WP_REST_Request $request ) {
		$kind = (string) $request['kind'];
		$key  = (string) $request['key'];

		if ( ! in_array( $kind, self::DISMISS_KINDS, true ) ) {
			return new WP_Error( 'voris_invalid_kind', 'Unknown dismissal kind.', array( 'status' => 400 ) );
		}

		if ( 'usage' === $kind ) {
			Voris_Nudge::dismiss( $key );

			return new WP_REST_Response( array( 'ok' => true ), 200 );
		}

		self::dismiss( $kind, 'free_limits' === $kind ? true : $key );

		return new WP_REST_Response( array( 'ok' => true ), 200 );
	}

	/**
	 * The whole setup state, or an empty array when nothing has been stored.
	 *
	 * @return array
	 */
	public static function get(): array {
		$state = get_option( self::OPTION, array() );

		return is_array( $state ) ? $state : array();
	}

	/**
	 * Merge one top-level key into the state. The row is re-read fresh before the
	 * merge, so the merge does not drop another key off a stale object-cache copy
	 * (best effort within one request, not a cross-request lock).
	 *
	 * @param string $key   The state key.
	 * @param mixed  $value The value.
	 * @return void
	 */
	public static function set( string $key, $value ): void {
		$state         = self::fresh();
		$state[ $key ] = $value;

		self::write( $state );
	}

	/**
	 * Record a dated notice dismissal under its kind (served date, or `true` for
	 * `free_limits`), merging into the fresh row.
	 *
	 * @param string $kind  The notice kind.
	 * @param mixed  $value The served date, or `true`.
	 * @return void
	 */
	public static function dismiss( string $kind, $value ): void {
		$state     = self::fresh();
		$dismissed = isset( $state['dismissed'] ) && is_array( $state['dismissed'] ) ? $state['dismissed'] : array();

		$dismissed[ $kind ] = $value;
		$state['dismissed'] = $dismissed;

		self::write( $state );
	}

	/**
	 * Whether a notice kind was dismissed for this exact key: a new served date
	 * (a different key) shows the notice again.
	 *
	 * @param string $kind The notice kind.
	 * @param mixed  $key  The served date, or `true` for `free_limits`.
	 * @return bool
	 */
	public static function is_dismissed( string $kind, $key ): bool {
		$state     = self::get();
		$dismissed = isset( $state['dismissed'] ) && is_array( $state['dismissed'] ) ? $state['dismissed'] : array();

		return array_key_exists( $kind, $dismissed ) && $dismissed[ $kind ] === $key;
	}

	/**
	 * The observed-progress facts (`tag_live_site`, `ai_tracked_site`,
	 * `store_report_site`, `store_report_at`), or an empty array when none yet.
	 *
	 * @return array
	 */
	public static function progress(): array {
		$state = self::get();

		return isset( $state['progress'] ) && is_array( $state['progress'] ) ? $state['progress'] : array();
	}

	/**
	 * Whether a site-tagged progress fact was observed for the currently bound
	 * site. A fact tagged with a different site no longer counts, so a change of
	 * site re-checks the step (§7b).
	 *
	 * @param string $key The progress fact key.
	 * @return bool
	 */
	public static function fact_for_current_site( string $key ): bool {
		$site = Voris_Connection::bound_site_id();

		if ( null === $site ) {
			return false;
		}

		$progress = self::progress();

		return isset( $progress[ $key ] ) && $progress[ $key ] === $site;
	}

	/**
	 * Whether the store has reported to Voris for the site that is currently
	 * tracking. The `store_report_site` fact is tagged with the delivered event's
	 * site id — Voris_Settings::site_id, the single source the WooCommerce path
	 * reports under — so it is read against that site, not the bound grant. This
	 * makes it hold for a manual-site-id install, where there is no OAuth grant and
	 * bound_site_id is null (F-9). A change of the tracking site re-checks the step.
	 *
	 * @return bool
	 */
	public static function store_reported(): bool {
		$site = Voris_Settings::site_id();

		if ( '' === $site ) {
			return false;
		}

		$progress = self::progress();

		return isset( $progress['store_report_site'] ) && $progress['store_report_site'] === $site;
	}

	/**
	 * Whether the plugin's connection to Voris ended on Voris's side (a dead grant
	 * or a vanished site). The owner's own disconnect does not set this.
	 *
	 * @return bool
	 */
	public static function connection_ended(): bool {
		return (bool) ( self::get()['connection_ended'] ?? false );
	}

	/**
	 * Record that the tag is live for the bound site, once per site (the live tag
	 * was seen on a fresh onboarding read).
	 *
	 * @return void
	 */
	public static function record_tag_live(): void {
		self::record_site_fact( 'tag_live_site' );
	}

	/**
	 * Record that AI tracking is under way for the bound site, once per site (a
	 * fresh ai-setup read carried at least one tracked question).
	 *
	 * @return void
	 */
	public static function record_ai_tracked(): void {
		self::record_site_fact( 'ai_tracked_site' );
	}

	/**
	 * Record that the store reports to Voris, once per site: the site the event was
	 * delivered for and the time, never a payload field. A second delivery for the
	 * same site leaves the first record in place.
	 *
	 * @param string $site_id The delivered event's site id.
	 * @return void
	 */
	public static function record_store_report( string $site_id ): void {
		if ( '' === $site_id ) {
			return;
		}

		$progress = self::progress();

		if ( isset( $progress['store_report_site'] ) && $progress['store_report_site'] === $site_id ) {
			return;
		}

		self::merge_progress(
			array(
				'store_report_site' => $site_id,
				'store_report_at'   => time(),
			)
		);
	}

	/**
	 * Record that RocketCart has been active at least once, so its card is offered
	 * only once and never returns (decision 18). A plain, site-independent flag:
	 * RocketCart's own terms govern what it does afterwards. Idempotent.
	 *
	 * @return void
	 */
	public static function record_rocketcart_seen(): void {
		if ( ! empty( self::progress()['rocketcart_seen'] ) ) {
			return;
		}

		self::merge_progress( array( 'rocketcart_seen' => true ) );
	}

	/**
	 * The six setup steps for this site, each `{ id, applies, state }` where state
	 * is `done`, `open` or `skipped` (AC-S1, AC-S2, spec §7b). The guide's brain,
	 * computed from facts — the connection, the cached plan read, the observed
	 * progress, the owner's choices, RocketCart and WooCommerce — never from clicks.
	 *
	 * @return array<int,array{id:int,applies:bool,state:string}>
	 */
	public static function steps(): array {
		return self::steps_from( self::collect_facts() );
	}

	/**
	 * Where Tools → Voris opens: `dashboard` once steps 1–4 are done or the install
	 * is an existing one (AC-S1, AC-S8, F-9), otherwise `guide`.
	 *
	 * @return string
	 */
	public static function opens_on(): string {
		return self::opens_on_from( self::collect_facts() );
	}

	/**
	 * The still-open applicable steps a dashboard carries under "Finish setting up":
	 * the open applicable steps among 1, 2, 4, 5 and 6, and only when the screen
	 * opens on the dashboard (AC-S1).
	 *
	 * @return int[]
	 */
	public static function finish_setting_up(): array {
		return self::finish_setting_up_from( self::collect_facts() );
	}

	/**
	 * The pure step model: the six steps computed from a facts array, unit-testable
	 * without WordPress. See `collect_facts()` for the keys.
	 *
	 * @param array $facts The setup facts.
	 * @return array<int,array{id:int,applies:bool,state:string}>
	 */
	public static function steps_from( array $facts ): array {
		$existing = (string) ( $facts['existing_install'] ?? '' );

		// Step 1 (Account): the site is connected. An owner disconnect, or an ended
		// connection, drops the grant and so reopens this step (§7b "Owner
		// disconnects → back to step 1").
		$step1_done = ! empty( $facts['fully_connected'] );

		// Step 2 (Plan): recorded done the first time it held — the owner continued,
		// a plan was chosen, or a paid plan was live; `collect_facts()` folds those
		// into the sticky `plan_done` fact. Once done it stays done, so a later
		// cancellation does not reopen it (§7b "a done step stays done", R-05).
		$step2_done = ! empty( $facts['plan_done'] );

		// Step 3 (Tracking): the tag is live for the bound site (store reporting
		// never holds it), or this is a site-ID install still sending without an
		// account connection (F-9: tracking carries on, so the step counts as done).
		// For a connected existing install, the upgrade seeds `tag_live_site`, so the
		// first clause covers it and a later change of Voris site re-checks the step.
		$step3_done = ! empty( $facts['tag_live'] )
			|| ( 'site_id' === $existing && empty( $facts['connected'] ) );

		// Step 5 (AI visibility): a question is tracked for the bound site, or the
		// owner skipped it.
		$step5_state = ! empty( $facts['ai_tracked'] )
			? 'done'
			: ( ! empty( $facts['ai_skipped'] ) ? 'skipped' : 'open' );

		// Step 6 (RocketCart): applies only on an eligible WooCommerce site that has
		// not dismissed it; done when RocketCart is active or has been seen.
		$step6_dismissed = ! empty( $facts['rocketcart_dismissed'] );
		$step6_applies   = ! empty( $facts['rocketcart_eligible'] ) && ! $step6_dismissed;
		$step6_state     = ! empty( $facts['rocketcart_done'] )
			? 'done'
			: ( $step6_dismissed ? 'skipped' : 'open' );

		return array(
			array(
				'id'      => 1,
				'applies' => true,
				'state'   => $step1_done ? 'done' : 'open',
			),
			array(
				'id'      => 2,
				'applies' => true,
				'state'   => $step2_done ? 'done' : 'open',
			),
			array(
				'id'      => 3,
				'applies' => true,
				'state'   => $step3_done ? 'done' : 'open',
			),
			array(
				'id'      => 4,
				'applies' => true,
				'state'   => ! empty( $facts['privacy_reviewed'] ) ? 'done' : 'open',
			),
			array(
				'id'      => 5,
				'applies' => true,
				'state'   => $step5_state,
			),
			array(
				'id'      => 6,
				'applies' => $step6_applies,
				'state'   => $step6_state,
			),
		);
	}

	/**
	 * The pure open-on rule: `dashboard` once the essentials (steps 1–4) have been
	 * done or the install is an existing one, otherwise `guide`. `essentials_done`
	 * is the sticky fact `collect_facts()` records once steps 1–4 have all held, so
	 * a later reopened step (an owner disconnect reopening step 1) does not push the
	 * screen back into the guide (§7b, decision 16, R-05).
	 *
	 * @param array $facts The setup facts.
	 * @return string
	 */
	public static function opens_on_from( array $facts ): string {
		$existing = '' !== (string) ( $facts['existing_install'] ?? '' );

		return ( ! empty( $facts['essentials_done'] ) || $existing ) ? 'dashboard' : 'guide';
	}

	/**
	 * The pure "Finish setting up" list: the open applicable steps, in order, and only
	 * when the screen opens on the dashboard. Step 3 (tracking) is listed only once
	 * step 1 is done — before the account is connected, "connect" (step 1) is the step
	 * to finish — but a reopened step 3 (a reconnect to another Voris site whose tag
	 * isn't live yet) is then listed, not left invisible (N-04).
	 *
	 * @param array $facts The setup facts.
	 * @return int[]
	 */
	public static function finish_setting_up_from( array $facts ): array {
		if ( 'dashboard' !== self::opens_on_from( $facts ) ) {
			return array();
		}

		$steps      = self::steps_from( $facts );
		$step1_done = 'done' === $steps[0]['state'];

		$list = array();
		foreach ( $steps as $step ) {
			if ( ! $step['applies'] || 'open' !== $step['state'] ) {
				continue;
			}

			if ( 3 === $step['id'] && ! $step1_done ) {
				continue;
			}

			$list[] = $step['id'];
		}

		return $list;
	}

	/**
	 * Gather the step-model facts from the connection, the cached plan read, the
	 * observed progress, the owner's choices, RocketCart and WooCommerce — the thin
	 * collector around the pure step functions. It also records two sticky facts the
	 * first time they hold (`plan_done`, and `essentials_done` once steps 1–4 are
	 * all done), so a done step stays done (§7b, R-05).
	 *
	 * @return array
	 */
	private static function collect_facts(): array {
		$state = self::get();
		$read  = Voris_Plan::read();

		// Step 2 holds when the owner continued on the trial, the served plan read
		// says a plan is chosen, or the current plan is a paid one no longer on
		// trial (a subscriber who skipped the guide) — or when it has already been
		// recorded. Once done it stays done (§7b, R-05), so it is never recomputed
		// away by a later cancellation.
		$plan_done = ! empty( $state['plan_done'] )
			|| ! empty( $state['plan_continued'] )
			|| ( is_array( $read ) && ! empty( $read['planChosen'] ) )
			|| ( is_array( $read )
				&& isset( $read['plan'] )
				&& 'free' !== (string) $read['plan']
				&& '' !== (string) $read['plan']
				&& empty( $read['trial']['active'] ) );

		$facts = array(
			'fully_connected'      => Voris_Connection::is_fully_connected(),
			'connected'            => Voris_Connection::is_connected(),
			'existing_install'     => isset( $state['existing_install'] ) ? (string) $state['existing_install'] : '',
			'plan_done'            => $plan_done,
			'essentials_done'      => ! empty( $state['essentials_done'] ),
			'tag_live'             => self::fact_for_current_site( 'tag_live_site' ),
			'privacy_reviewed'     => ! empty( $state['privacy_reviewed'] ),
			'ai_tracked'           => self::fact_for_current_site( 'ai_tracked_site' ),
			'ai_skipped'           => ! empty( $state['ai_skipped'] ),
			'rocketcart_eligible'  => Voris_Rocketcart::eligible(),
			'rocketcart_dismissed' => ! empty( $state['rocketcart_dismissed'] ),
			'rocketcart_done'      => in_array( Voris_Rocketcart::state()['status'], array( 'active', 'seen' ), true ),
		);

		// Once steps 1-4 have all been done, the essentials are done for good: the
		// screen keeps opening on the dashboard whatever the plan or the connection
		// later becomes (§7b, R-05). Derived from the pure step model so the step-3
		// rule (tag live, or an F-9 site) is not duplicated here.
		if ( empty( $facts['essentials_done'] ) ) {
			$steps                    = self::steps_from( $facts );
			$facts['essentials_done'] = 'done' === $steps[0]['state']
				&& 'done' === $steps[1]['state']
				&& 'done' === $steps[2]['state']
				&& 'done' === $steps[3]['state'];
		}

		// Record the two sticky facts the first time they hold. They are written on
		// this read path — the one place that already computes them — and the write
		// is idempotent, a no-op once stored. Being stored in `voris_setup_state`,
		// they outlive the owner's disconnect and a Voris-side end (which clear the
		// grant and the plan cache, not the setup state); only uninstall drops them.
		if ( $plan_done && empty( $state['plan_done'] ) ) {
			self::set( 'plan_done', true );
		}
		if ( $facts['essentials_done'] && empty( $state['essentials_done'] ) ) {
			self::set( 'essentials_done', true );
		}

		return $facts;
	}

	/**
	 * Tag a progress fact with the bound site, once per site. A no-op without a
	 * bound site, or when the fact is already tagged with the current site.
	 *
	 * @param string $key The progress fact key.
	 * @return void
	 */
	private static function record_site_fact( string $key ): void {
		$site = Voris_Connection::bound_site_id();

		if ( null === $site || self::fact_for_current_site( $key ) ) {
			return;
		}

		self::merge_progress( array( $key => $site ) );
	}

	/**
	 * Merge fields into the `progress` sub-map, re-reading the row fresh first so the
	 * merge does not drop another key off a stale object-cache copy (best effort
	 * within one request, not a cross-request lock).
	 *
	 * @param array $fields The progress fields to merge.
	 * @return void
	 */
	private static function merge_progress( array $fields ): void {
		$state             = self::fresh();
		$progress          = isset( $state['progress'] ) && is_array( $state['progress'] ) ? $state['progress'] : array();
		$state['progress'] = array_merge( $progress, $fields );

		self::write( $state );
	}

	/**
	 * Re-read the row from storage, bypassing a stale object-cache copy, so a
	 * merge within one request does not drop a key it read staled.
	 *
	 * @return array
	 */
	private static function fresh(): array {
		wp_cache_delete( self::OPTION, 'options' );

		return self::get();
	}

	/**
	 * Write the state non-autoloaded: `add_option` on the first write, so it never
	 * joins the autoloaded set, `update_option` after.
	 *
	 * @param array $state The full state.
	 * @return void
	 */
	private static function write( array $state ): void {
		if ( false === get_option( self::OPTION, false ) ) {
			add_option( self::OPTION, $state, '', false );
			return;
		}

		update_option( self::OPTION, $state, false );
	}
}
