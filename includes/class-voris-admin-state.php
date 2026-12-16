<?php
/**
 * Inlined initial state for the overview app.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Builds the state the overview React app reads on its first paint, so the screen
 * renders without waiting on a single Voris call (AC-X4, spec §6). Everything here
 * is read from local storage or computed locally — the kept figures
 * (`Voris_Dashboard_Store`, so another site's entries are excluded and deleted),
 * the cached plan read with its notices, the setup step model, the site facts,
 * RocketCart's local state, the consent sentence — and never a fresh fetch.
 *
 * It holds no secret (constitution §11): never the access or refresh token, and
 * never the pending device code — only the user code, its connect URL and its
 * expiry, which the approval affordance needs. The outbound dashboard links are
 * host-pinned to `app.voris.ai` and carry no token or sign-in parameter.
 *
 * `Voris_Admin_Page::render_overview()` inlines the state with
 * `wp_add_inline_script( 'voris-admin', …, 'before' )`, hex-encoded so a served
 * `</script>` cannot close the tag.
 */
final class Voris_Admin_State {

	/**
	 * The Voris app's base URL. Every dashboard link is this host (C12, AC-D7).
	 *
	 * @var string
	 */
	const APP_BASE = 'https://app.voris.ai/';

	/**
	 * The per-card dashboard paths, by link key.
	 *
	 * The Voris app's real per-site pages live under `/[orgSlug]/sites/[siteId]/…`
	 * (the site dashboard; `/ai-visibility`; `/agent-commerce`; billing under
	 * `/[orgSlug]/settings/billing`). Building any of them needs the org slug, which
	 * this plugin does not hold — it knows only the bound site id. So the deepest
	 * path that works for every link is the app root, which routes a signed-in owner
	 * to their site (the single-site shortcut in `apps/web/app/page.tsx`). Recorded
	 * in `tests/fixtures/voris/SOURCE.md`.
	 *
	 * @var array<string,string>
	 */
	const APP_PATHS = array(
		'openFull'     => '',
		'aiVisibility' => '',
		'readiness'    => '',
		'revenue'      => '',
		'billing'      => '',
	);

	/**
	 * The one AI-shelf window inlined on first paint: the default period (30 days,
	 * `app.js` DEFAULT_PERIOD). The shelf's question text is free text that may
	 * carry personal data (A197 round 5), so only the window the dashboard opens on
	 * is placed in the page; the app reads another period fresh when the owner
	 * switches to it (R-28).
	 *
	 * @var string
	 */
	const AI_SHELF_INLINE_WINDOW = '30d';

	/**
	 * The whole initial state for the overview app. Makes zero outbound requests.
	 *
	 * @return array
	 */
	public static function build(): array {
		// Read the plan once and pass it to links() so the billing URL is not a
		// second plan fetch (plan() already read it).
		$plan = self::plan();

		return array(
			'entries'         => self::entries(),
			'plan'            => $plan,
			'steps'           => Voris_Setup_State::steps(),
			'opensOn'         => Voris_Setup_State::opens_on(),
			'finish'          => Voris_Setup_State::finish_setting_up(),
			'site'            => self::site(),
			'rocketcart'      => Voris_Rocketcart::state(),
			'collect'         => self::collect(),
			'consent'         => Voris_Admin_Page::consent_message( Voris_Consent::detect() ),
			'pending'         => self::pending(),
			'connected'       => Voris_Connection::is_connected(),
			'connectionEnded' => Voris_Setup_State::connection_ended(),
			'connectNonce'    => wp_create_nonce( Voris_Connect::NONCE_ACTION ),
			'ajaxUrl'         => admin_url( 'admin-ajax.php' ),
			'restRoot'        => esc_url_raw( rest_url() ),
			'restNonce'       => wp_create_nonce( 'wp_rest' ),
			'links'           => self::links( $plan['read'] ?? null ),
			'legal'           => self::legal(),
			'locale'          => self::locale(),
		);
	}

	/**
	 * The signed-in user's WordPress locale as a BCP 47 language-region tag, so the
	 * overview app formats numbers and dates ( every `Intl.NumberFormat` and
	 * `Intl.DateTimeFormat` in `src/admin` ) in the user's own locale, not the
	 * browser's guess (R-34). WordPress joins the subtags with an underscore and may
	 * append a variant or ruleset ("pt_PT_ao90", "de_DE_formal"); BCP 47 keeps the
	 * language and a 2-letter / 3-digit region only ("pt_PT_ao90" → "pt-PT", "ja" →
	 * "ja"), so a trailing suffix never reaches `Intl` — which would throw on it and,
	 * with no error boundary, blank the screen (N-01).
	 *
	 * @return string
	 */
	private static function locale(): string {
		$parts    = explode( '_', get_user_locale() );
		$language = $parts[0];
		$region   = isset( $parts[1] ) && 1 === preg_match( '/^(?:[A-Za-z]{2}|[0-9]{3})\z/', $parts[1] )
			? '-' . $parts[1]
			: '';

		return $language . $region;
	}

	/**
	 * Every kept entry for the current bound site, keyed by read (and window).
	 *
	 * Each entry is read through `Voris_Dashboard_Store::get()`, so an entry tagged
	 * with another site is never returned — it is deleted on sight (§6). A row with
	 * no body (a backoff recorded before any success) is still inlined so its
	 * `last_status` reaches the app: the app paints it as "couldn't load" and does
	 * not immediately re-request a backing-off read, honouring the zero-call first
	 * paint (R-04). Only a read that was never fetched (no row) is skipped.
	 *
	 * @return array<string,array>
	 */
	private static function entries(): array {
		$entries = array();

		foreach ( Voris_Dashboard_Store::ENTRIES as $read => $def ) {
			$windows = array() === $def['windows'] ? array( '' ) : $def['windows'];

			// The AI shelf carries free-text prompts (A197 round 5): inline only the
			// default period's window, so an unviewed window's prompts are not placed
			// in the page on every load (R-28). The other window is read fresh.
			if ( 'ai_shelf' === $read ) {
				$windows = array( self::AI_SHELF_INLINE_WINDOW );
			}

			foreach ( $windows as $window ) {
				$entry = Voris_Dashboard_Store::get( $read, $window );

				// A never-fetched read (no row) is skipped. A fetched row with no body
				// (a backoff before any success) is still inlined so the app sees its
				// last_status and does not re-request it on first paint (R-04).
				if ( null === $entry ) {
					continue;
				}

				$key             = '' === $window ? $read : $read . '_' . $window;
				$entries[ $key ] = $entry;
			}
		}

		return $entries;
	}

	/**
	 * The cached plan read with its active notices — the same shape the plan route
	 * serves, but read straight from the cache, with no refresh and no call. When
	 * the site is not connected, no plan is inlined (R-15): a Voris-side end clears
	 * the cache, and no old account's plan, notice or billing link is ever shown.
	 *
	 * @return array
	 */
	private static function plan(): array {
		if ( ! Voris_Connection::is_connected() ) {
			return array(
				'read'       => null,
				'nudges'     => array(),
				'fetched_at' => 0,
				'stale'      => true,
			);
		}

		return array(
			'read'       => Voris_Plan::read(),
			'nudges'     => Voris_Nudge::active(),
			'fetched_at' => Voris_Plan::fetched_at(),
			'stale'      => Voris_Plan::is_stale(),
		);
	}

	/**
	 * The local site facts the overview needs: whether WooCommerce is active,
	 * whether tracking is on, whether store reporting is configured, whether Voris
	 * has accepted the first order or refund for the tracking site (the
	 * `store_report_site` fact — step 3's store row), whether a site ID is
	 * saved (such a site keeps the guide rather than the welcome screen), the
	 * home host, the bound Voris domain and the link to the Settings tab.
	 *
	 * @return array
	 */
	private static function site(): array {
		$woocommerce = class_exists( 'WooCommerce' );

		return array(
			'woocommerce'    => $woocommerce,
			'tracking'       => Voris_Settings::is_tracking_enabled(),
			'siteIdSaved'    => Voris_Settings::is_connected(),
			'storeReporting' => $woocommerce
				&& Voris_Settings::is_connected()
				&& Voris_Settings::is_tracking_enabled(),
			'storeReported'  => Voris_Setup_State::store_reported(),
			'host'           => (string) wp_parse_url( home_url(), PHP_URL_HOST ),
			'domain'         => (string) Voris_Connection::bound_domain(),
			'settingsUrl'    => esc_url_raw(
				admin_url( 'tools.php?page=' . Voris_Admin_Page::MENU_SLUG . '&tab=settings' )
			),
		);
	}

	/**
	 * What Voris collects from this site and what it never collects, for setup
	 * step 4's CollectList (AC-S6). These are the exact sentences the Settings
	 * tab's privacy section renders (`Voris_Admin_Page::render_transparency()`):
	 * the same msgids, translated server-side and handed to the React step, so the
	 * wording is never re-authored in JS. The WooCommerce line is served only when
	 * WooCommerce is active, as on the Settings tab. The "never" sentence carries
	 * an HTML entity for the possessive apostrophe (it is `esc_html`-safe on the
	 * PHP page); it is decoded here because React renders a plain string, not markup.
	 *
	 * @return array{tracking:string,woocommerce:string,never:string}
	 */
	private static function collect(): array {
		$collect = array(
			'tracking'    => __( 'From the tracking tag: page views and Core Web Vitals (loading-speed measurements). With page views only, these set no cookies and carry no identifier.', 'voris-privacy-first-analytics' ),
			'woocommerce' => '',
			'never'       => html_entity_decode(
				__( 'Never sent: customer names, email or postal addresses, or any other personal data; product or line-item details; your visitors&#8217; IP addresses; and no visitor, session, or user identifier.', 'voris-privacy-first-analytics' ),
				ENT_QUOTES,
				'UTF-8'
			),
		);

		if ( class_exists( 'WooCommerce' ) ) {
			$collect['woocommerce'] = __( 'From WooCommerce, for each completed order: the order total, its currency, and the number of items, with the order ID as a reference. For each refund: the refunded amount, its currency, and whether it was partial, with the order and refund IDs as references.', 'voris-privacy-first-analytics' );
		}

		return $collect;
	}

	/**
	 * The pending device approval, or null. Carries only what the approval UI needs
	 * — the user code, its connect URL and its expiry — never the device code
	 * (constitution §11).
	 *
	 * @return array|null
	 */
	private static function pending(): ?array {
		$pending = Voris_Oauth::get_pending();

		if ( null === $pending || empty( $pending['user_code'] ) || Voris_Oauth::is_pending_expired() ) {
			return null;
		}

		return array(
			'userCode'   => (string) $pending['user_code'],
			'connectUrl' => Voris_Connect::connect_url( (string) $pending['user_code'] ),
			'expiresAt'  => isset( $pending['expires_at'] ) ? (int) $pending['expires_at'] : 0,
		);
	}

	/**
	 * The welcome screen's footer links (VOR-2004): Voris's Terms of Service and
	 * Privacy Policy and the WordPress help page. They are the destinations the
	 * Settings tab already prints, served from here because the admin bundle may
	 * carry no URL outside the Voris app and docs hosts. Plain links the owner
	 * may click; the plugin never requests them.
	 *
	 * @return array{terms:string,privacy:string,help:string}
	 */
	private static function legal(): array {
		return array(
			'terms'   => 'https://voris.ai/legal/terms/',
			'privacy' => 'https://voris.ai/legal/privacy/',
			'help'    => 'https://docs.voris.ai/wordpress-connect',
		);
	}

	/**
	 * The host-pinned dashboard links, built from APP_PATHS. Every one is on the
	 * Voris app host; none can carry a token or a sign-in parameter.
	 *
	 * @param array|null $plan_read The already-read plan (for the billing link), or null.
	 * @return array<string,string>
	 */
	private static function links( $plan_read = null ): array {
		$links = array();

		foreach ( self::APP_PATHS as $key => $path ) {
			$links[ $key ] = self::APP_BASE . $path;
		}

		// Billing is the one per-account page Voris already serves in full: the plan
		// read's `upgrade.url` (always Voris's own signed-in billing page). Pin it to
		// the Voris app host with the shared helper the nudges use, so the two checks
		// cannot diverge; anything else falls back to the app root.
		$url     = ( is_array( $plan_read ) && isset( $plan_read['upgrade']['url'] ) ) ? (string) $plan_read['upgrade']['url'] : '';
		$billing = Voris_Nudge::safe_action_url( $url );

		if ( '' !== $billing ) {
			$links['billing'] = esc_url_raw( $billing );
		}

		return $links;
	}
}
