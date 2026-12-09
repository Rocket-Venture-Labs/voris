<?php
/**
 * Settings screen.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * The plugin's screen: Tools → Voris.
 *
 * The page callback routes two tabs: the default "Overview" (a React app on
 * `#voris-app`) and a "Settings" tab carrying the settings form. The settings
 * form posts to core's `options.php`, which handles its own nonce and capability,
 * so this screen registers no settings form handler of its own. Its REST routes
 * live elsewhere: the overview reads through `Voris_Dashboard_Api` (the `voris/v1`
 * read proxy and plan route) and `Voris_Setup_State` (the setup route), each gated
 * on `manage_options`. The one-click connect flow (`Voris_Connect`) registers
 * three admin-ajax endpoints and nudge dismissal (`Voris_Nudge`) one — each gated
 * on a nonce AND `manage_options` and driven by a script this screen enqueues.
 */
final class Voris_Admin_Page {

	/**
	 * Page slug.
	 *
	 * @var string
	 */
	const MENU_SLUG = 'voris';

	/**
	 * The closed set of tabs the page callback routes. The first is the default.
	 *
	 * @var string[]
	 */
	const TABS = array( 'overview', 'settings' );

	/**
	 * Who may see or change any of this (AC16).
	 *
	 * @var string
	 */
	const CAPABILITY = 'manage_options';

	/**
	 * The admin-page hook suffix WordPress derives for this screen under Tools
	 * (`add_management_page` → `tools_page_{slug}`). Single-sourced here so the
	 * script-enqueue guards and the background-refresh hook cannot drift from the
	 * menu location.
	 *
	 * @var string
	 */
	const HOOK_SUFFIX = 'tools_page_' . self::MENU_SLUG;

	/**
	 * Transient that carries the cache-purge advice to the next page load.
	 *
	 * @var string
	 */
	const CACHE_NOTICE_TRANSIENT = 'voris_cache_notice';

	/**
	 * Hook the screen up.
	 *
	 * @return void
	 */
	public function register(): void {
		add_action( 'admin_menu', array( $this, 'add_menu' ) );
		add_action( 'admin_init', array( $this, 'register_settings' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_app' ) );

		// A Settings link on the plugins.php row, so a just-activated site can
		// jump straight to setup (VOR-317).
		add_filter(
			'plugin_action_links_' . plugin_basename( VORIS_PLUGIN_FILE ),
			array( $this, 'add_settings_action_link' )
		);

		/*
		 * Both hooks: update_option() delegates to add_option() when the
		 * option does not exist yet, so a fresh install's first save fires
		 * add_option_* and never update_option_*.
		 */
		add_action( 'update_option_' . Voris_Settings::OPTION, array( $this, 'flag_cache_notice' ) );
		add_action( 'add_option_' . Voris_Settings::OPTION, array( $this, 'flag_cache_notice' ) );
		add_action( 'admin_notices', array( $this, 'render_cache_notice' ) );
	}

	/**
	 * Remember that the tag's configuration changed.
	 *
	 * A page-cache plugin will keep serving the old HTML — with the old site
	 * id, or with a tag that should now be gone — until its cache is purged.
	 *
	 * @return void
	 */
	public function flag_cache_notice(): void {
		set_transient( self::CACHE_NOTICE_TRANSIENT, 1, MINUTE_IN_SECONDS * 5 );
	}

	/**
	 * Show the cache-purge advice once, to administrators only.
	 *
	 * @return void
	 */
	public function render_cache_notice(): void {
		if ( ! current_user_can( self::CAPABILITY ) || ! get_transient( self::CACHE_NOTICE_TRANSIENT ) ) {
			return;
		}

		/*
		 * Keep the advice on our own screen, never the global admin stream
		 * (Guideline 11 — notices limited in scope). If the owner lands on
		 * another admin page first, leave the transient so the advice still
		 * appears the next time they open Tools → Voris.
		 */
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( null === $screen || self::HOOK_SUFFIX !== $screen->id ) {
			return;
		}

		delete_transient( self::CACHE_NOTICE_TRANSIENT );

		printf(
			'<div class="notice notice-info is-dismissible"><p>%s</p></div>',
			esc_html__( 'Voris settings saved. If your site uses a page cache, purge it so visitors get the updated tracking setup.', 'voris-privacy-first-analytics' )
		);
	}

	/**
	 * Enqueue the admin overview app on the Voris screen's overview tab only.
	 *
	 * The dependency list and cache-busting version come from the committed
	 * build's `index.asset.php` — never a hand-written list, which would drift
	 * from the bundle webpack produced. The entry guards its own mount, so it
	 * does no harm if the overview root is absent. Translations are registered
	 * for the plugin domain so the built strings can be localized (AC-X7).
	 *
	 * @param string $hook The current admin page hook suffix.
	 * @return void
	 */
	public function enqueue_app( string $hook ): void {
		if ( self::HOOK_SUFFIX !== $hook || 'overview' !== self::current_tab() ) {
			return;
		}

		$asset = require plugin_dir_path( VORIS_PLUGIN_FILE ) . 'assets/admin/dist/index.asset.php';

		wp_enqueue_script(
			'voris-admin',
			plugins_url( 'assets/admin/dist/index.js', VORIS_PLUGIN_FILE ),
			$asset['dependencies'],
			$asset['version'],
			true
		);

		wp_set_script_translations(
			'voris-admin',
			'voris-privacy-first-analytics',
			plugin_dir_path( VORIS_PLUGIN_FILE ) . 'languages'
		);

		// Self-hosted brand fonts — a static file versioned with the plugin, so a
		// release busts the cache. The @font-face url()s are relative, so nothing
		// leaves the site (no Google Fonts fetch).
		wp_enqueue_style(
			'voris-fonts',
			plugins_url( 'assets/fonts/fonts.css', VORIS_PLUGIN_FILE ),
			array(),
			VORIS_VERSION
		);

		// The design tokens, from the same build as the script, scoped under
		// .voris-app so nothing leaks into the rest of wp-admin. The build emits
		// index-rtl.css beside index.css; register it so a right-to-left locale
		// loads the flipped sheet instead.
		wp_enqueue_style(
			'voris-admin',
			plugins_url( 'assets/admin/dist/index.css', VORIS_PLUGIN_FILE ),
			array( 'voris-fonts' ),
			$asset['version']
		);
		wp_style_add_data( 'voris-admin', 'rtl', 'replace' );

		if ( 'guide' === Voris_Setup_State::opens_on() ) {
			$this->enqueue_setup_fullscreen();
		}
	}

	/**
	 * Let first-run setup take the whole window (VOR-2004).
	 *
	 * Prints one small inline script in the page head that puts a class on the
	 * html element before the first paint; the app's stylesheet hides wp-admin's
	 * chrome under that class. The owner's way out is "Exit setup" in the app,
	 * which removes the class and keeps that choice in this browser's local
	 * storage under one key; the script reads that key and then leaves the page
	 * as it is. Nothing is sent and nothing is stored on the server.
	 *
	 * The way out lives in the app, so the script also lets go on its own: if
	 * the app has drawn nothing three seconds after the page loaded (its script
	 * blocked or failed), the class is removed and wp-admin's page comes back.
	 *
	 * WordPress.org Guideline 11: the caller runs this on the plugin's own
	 * overview tab only, and only while the screen still opens on the setup
	 * guide, so no other admin page and no finished setup is ever affected.
	 *
	 * @return void
	 */
	private function enqueue_setup_fullscreen(): void {
		wp_register_script( 'voris-setup-fullscreen', false, array(), VORIS_VERSION, false );
		wp_add_inline_script(
			'voris-setup-fullscreen',
			"(function(){try{if('1'===window.localStorage.getItem('vorisSetupChrome')){return;}}catch(e){}var h=document.documentElement;h.classList.add('voris-setup-fullscreen');window.addEventListener('load',function(){window.setTimeout(function(){var r=document.getElementById('voris-app');if(!r||!r.firstElementChild){h.classList.remove('voris-setup-fullscreen');}},3000);});})();"
		);
		wp_enqueue_script( 'voris-setup-fullscreen' );
	}

	/**
	 * Add the page under Tools.
	 *
	 * @return void
	 */
	public function add_menu(): void {
		add_management_page(
			__( 'Voris', 'voris-privacy-first-analytics' ),
			__( 'Voris', 'voris-privacy-first-analytics' ),
			self::CAPABILITY,
			self::MENU_SLUG,
			array( $this, 'render_page' )
		);
	}

	/**
	 * Prepend a Settings link to the plugin's row on wp-admin/plugins.php (VOR-317).
	 *
	 * The link points at this screen under Tools. It is prepended so it sits
	 * before the core Deactivate link, the WordPress convention; the incoming
	 * links are preserved, never replaced.
	 *
	 * @param string[] $links Existing action links for this plugin's row.
	 * @return string[]
	 */
	public function add_settings_action_link( array $links ): array {
		$settings_link = sprintf(
			'<a href="%s">%s</a>',
			esc_url( admin_url( 'tools.php?page=' . self::MENU_SLUG ) ),
			esc_html__( 'Settings', 'voris-privacy-first-analytics' )
		);

		array_unshift( $links, $settings_link );

		return $links;
	}

	/**
	 * Register the option so `options.php` will accept it, sanitized.
	 *
	 * @return void
	 */
	public function register_settings(): void {
		add_settings_section(
			'voris_connection',
			__( 'Connection', 'voris-privacy-first-analytics' ),
			array( $this, 'render_connection_status' ),
			self::MENU_SLUG
		);

		add_settings_field(
			'voris_site_id',
			__( 'Site ID', 'voris-privacy-first-analytics' ),
			array( $this, 'render_site_id_field' ),
			self::MENU_SLUG,
			'voris_connection',
			array( 'label_for' => 'voris_site_id' )
		);

		add_settings_section(
			'voris_tracking',
			__( 'Tracking', 'voris-privacy-first-analytics' ),
			'__return_empty_string',
			self::MENU_SLUG
		);

		add_settings_field(
			'voris_tracking_enabled',
			__( 'Collect analytics', 'voris-privacy-first-analytics' ),
			array( $this, 'render_tracking_field' ),
			self::MENU_SLUG,
			'voris_tracking'
		);

		add_settings_section(
			'voris_data',
			__( 'Data', 'voris-privacy-first-analytics' ),
			'__return_empty_string',
			self::MENU_SLUG
		);

		add_settings_field(
			'voris_keep_data_on_uninstall',
			__( 'When uninstalling', 'voris-privacy-first-analytics' ),
			array( $this, 'render_keep_data_field' ),
			self::MENU_SLUG,
			'voris_data'
		);
	}

	/**
	 * Say whether this site is connected, above the field that decides it.
	 *
	 * "Receiving data" is claimed only on evidence: the cached onboarding
	 * `trackingLive` (VOR-276). A valid site id is configuration, and a
	 * hand-entered one has no way to get evidence, so it says so.
	 *
	 * @return void
	 */
	public function render_connection_status(): void {
		$site_connected  = Voris_Settings::is_connected();
		$grant_connected = Voris_Connection::is_connected();
		if ( $site_connected && ! Voris_Settings::is_tracking_enabled() ) {
			$status_line = __( 'Tracking is switched off, so this site is not sending data to Voris.', 'voris-privacy-first-analytics' );
		} elseif ( $site_connected && ! $grant_connected ) {
			$status_line = __( 'Site ID saved. Voris can\'t confirm from here whether data is arriving.', 'voris-privacy-first-analytics' );
		} elseif ( $site_connected ) {
			$status_line = $this->evidence_line( Voris_Onboarding::tracking_live() );
		} elseif ( $grant_connected ) {
			// A grant is held but the site is not fully bound yet — the connection is
			// still being finished (VOR-298), not a plain "not connected" state.
			$status_line = __( 'Finishing connecting to Voris…', 'voris-privacy-first-analytics' );
		} else {
			$status_line = __( 'Not connected. Connect your Voris account, or add a site ID below.', 'voris-privacy-first-analytics' );
		}

		printf( '<p><strong>%s</strong></p>', esc_html( $status_line ) );

		// VOR-318 — once there is any connection (an account grant or a configured site
		// id), give a way into the workspace: the admin screen otherwise dead-ended with
		// no link to app.voris.ai. Opens the dashboard home, which routes a signed-in user
		// to their workspace. Host-pinned literal — the same app host as Voris_Transport.
		if ( $site_connected || $grant_connected ) {
			printf(
				'<p><a href="%1$s" target="_blank" rel="noopener noreferrer">%2$s</a></p>',
				esc_url( 'https://app.voris.ai/' ),
				esc_html__( 'Open my Voris dashboard', 'voris-privacy-first-analytics' )
			);
		}

		// Third-party disclosure (wp.org Guideline 7): the data-sharing statement + the
		// Voris Terms + Privacy Policy, shown where the user activates the integration.
		printf(
			'<p class="description">%s</p>',
			wp_kses(
				sprintf(
					/* translators: 1: Privacy Policy link, 2: Terms of Service link. */
					__( 'Connecting sends this site&#8217;s analytics to Voris, an external service operated by Rocket Venture Labs B.V. See what is shared in the %1$s and %2$s.', 'voris-privacy-first-analytics' ),
					'<a href="' . esc_url( 'https://voris.ai/legal/privacy/' ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Privacy Policy', 'voris-privacy-first-analytics' ) . '</a>',
					'<a href="' . esc_url( 'https://voris.ai/legal/terms/' ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Terms of Service', 'voris-privacy-first-analytics' ) . '</a>'
				),
				array(
					'a' => array(
						'href'   => array(),
						'target' => array(),
						'rel'    => array(),
					),
				)
			)
		);

		$grant_held      = Voris_Connection::is_connected();
		$fully_connected = Voris_Connection::is_fully_connected();

		// One-click connect / resume (ADR-ACH003 + ADR-ACH004): shown until the
		// connection is FULLY established (bound + attested), not merely until a grant
		// exists — so an incomplete connection stays recoverable in-UI instead of
		// stranding with no control (VOR-298). The manual site-id field below is the
		// always-available fallback. The button, approval link, and aria-live status
		// are driven by assets/js/connect.js.
		if ( ! $fully_connected ) {
			printf(
				'<p><button type="button" class="button button-primary" id="voris-connect-btn">%s</button></p>',
				esc_html( $grant_held ? __( 'Resume connection', 'voris-privacy-first-analytics' ) : __( 'Connect to Voris', 'voris-privacy-first-analytics' ) )
			);

			// Persistent, keyboard-focusable approval link + the visible user code
			// (VOR-299): the reliable route whether or not a pop-up is allowed. The JS
			// fills the href/code and reveals it; it is never the case that the screen
			// claims a tab opened when it did not.
			printf(
				'<p id="voris-connect-approve" hidden>%1$s <a id="voris-connect-link" href="#" target="_blank" rel="noopener">%2$s</a> <code id="voris-connect-code"></code></p>',
				esc_html__( 'Approve this connection in Voris:', 'voris-privacy-first-analytics' ),
				esc_html__( 'Open the Voris approval page', 'voris-privacy-first-analytics' )
			);

			printf( '<p id="voris-connect-status" role="status" aria-live="polite"></p>' );
		}

		// Disconnect / switch account (VOR-306): available whenever a grant is held —
		// including an incomplete one, so a stuck owner can escape. Nonce + capability
		// are enforced by the ajax handler; this is only the control.
		if ( $grant_held ) {
			printf(
				'<p><button type="button" class="button" id="voris-connect-disconnect">%s</button></p>',
				esc_html__( 'Disconnect', 'voris-privacy-first-analytics' )
			);
		}

		$this->render_docs_link( 'wordpress-connect', __( 'Setting up the Voris connection', 'voris-privacy-first-analytics' ) );
	}

	/**
	 * The site id input.
	 *
	 * @return void
	 */
	public function render_site_id_field(): void {
		// While connected via a Voris account the id is managed by the grant, so
		// the manual field is read-only (C9 precedence); clearing the connection
		// makes it editable again.
		$readonly = Voris_Connection::is_connected() ? ' readonly' : '';

		printf(
			'<input type="text" id="voris_site_id" name="%1$s[site_id]" value="%2$s" class="regular-text" spellcheck="false" autocomplete="off" aria-describedby="voris_site_id_help"%3$s />',
			esc_attr( Voris_Settings::OPTION ),
			esc_attr( Voris_Settings::site_id() ),
			esc_attr( $readonly )
		);

		printf(
			'<p class="description" id="voris_site_id_help">%s</p>',
			esc_html(
				Voris_Connection::is_connected()
					? __( 'Managed by your connected Voris account. Disconnect to edit this manually.', 'voris-privacy-first-analytics' )
					: __( 'Find this in your site’s settings in app.voris.ai. It looks like 3f2504e0-4f89-41d3-9a0c-0305e82c3301. Leave it empty to disconnect.', 'voris-privacy-first-analytics' )
			)
		);
	}

	/**
	 * The tracking switch, in a fieldset so screen readers announce the group.
	 *
	 * @return void
	 */
	public function render_tracking_field(): void {
		$this->render_checkbox(
			'tracking_enabled',
			Voris_Settings::is_tracking_enabled(),
			__( 'Tracking', 'voris-privacy-first-analytics' ),
			__( 'Send pageviews and Core Web Vitals to Voris', 'voris-privacy-first-analytics' ),
			__( 'Turning this off removes the tracking tag from your site. Nothing is sent while it is off.', 'voris-privacy-first-analytics' )
		);
	}

	/**
	 * The uninstall data choice (C4 — remove by default).
	 *
	 * @return void
	 */
	public function render_keep_data_field(): void {
		$this->render_checkbox(
			'keep_data_on_uninstall',
			Voris_Settings::keeps_data_on_uninstall(),
			__( 'Uninstall behaviour', 'voris-privacy-first-analytics' ),
			__( 'Keep my settings if I uninstall Voris', 'voris-privacy-first-analytics' ),
			__( 'By default, uninstalling removes everything this plugin stored. Deactivating never deletes anything.', 'voris-privacy-first-analytics' )
		);
	}

	/**
	 * Render one checkbox as an accessible group.
	 *
	 * A checkbox cannot be the target of the table header's `label for`, so
	 * each group carries its own fieldset and legend instead (AC19).
	 *
	 * @param string $key         Settings key.
	 * @param bool   $checked     Current value.
	 * @param string $legend      Group name, visually hidden.
	 * @param string $label       Checkbox label.
	 * @param string $description Help text.
	 * @return void
	 */
	private function render_checkbox( string $key, bool $checked, string $legend, string $label, string $description ): void {
		$id      = 'voris_' . $key;
		$help_id = $id . '_help';

		echo '<fieldset>';
		printf( '<legend class="screen-reader-text"><span>%s</span></legend>', esc_html( $legend ) );

		printf(
			'<label for="%1$s"><input type="checkbox" id="%1$s" name="%2$s[%3$s]" value="1" %4$s aria-describedby="%5$s" /> %6$s</label>',
			esc_attr( $id ),
			esc_attr( Voris_Settings::OPTION ),
			esc_attr( $key ),
			checked( $checked, true, false ),
			esc_attr( $help_id ),
			esc_html( $label )
		);

		printf( '<p class="description" id="%1$s">%2$s</p>', esc_attr( $help_id ), esc_html( $description ) );
		echo '</fieldset>';
	}

	/**
	 * A link to a WordPress documentation page on docs.voris.ai.
	 *
	 * Single-sources the docs host, the new-tab attributes, and the escaping for
	 * the four section links (A125 / VOR-315), so the call sites cannot drift. The
	 * link is a static outbound anchor: it carries no site id, no query string, and
	 * no other site data, and the plugin itself never contacts docs.voris.ai — the
	 * admin's own browser follows the link on click.
	 *
	 * @param string $slug The docs page slug under https://docs.voris.ai/ (e.g. 'wordpress-connect').
	 * @param string $text The visible, descriptive link text (already translated).
	 * @return void
	 */
	private function render_docs_link( string $slug, string $text ): void {
		printf(
			'<p class="description"><a href="%1$s" target="_blank" rel="noopener noreferrer">%2$s</a></p>',
			esc_url( 'https://docs.voris.ai/' . $slug ),
			esc_html( $text )
		);
	}

	/**
	 * The page callback: gate on capability, then route the active tab.
	 *
	 * The capability is checked here (and again in `render()`): `add_management_page()`
	 * governs the menu, but the page callback can still be reached directly.
	 *
	 * @return void
	 */
	public function render_page(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			wp_die( esc_html__( 'You do not have permission to manage Voris settings.', 'voris-privacy-first-analytics' ) );
		}

		if ( 'settings' === self::current_tab() ) {
			$this->render();

			return;
		}

		$this->render_overview();
	}

	/**
	 * The active tab, read from the query string and validated against the closed
	 * list.
	 *
	 * `filter_input()` reads the request directly (not the `$_GET` superglobal), so
	 * the read needs no nonce — it changes nothing, and the value is re-validated
	 * against {overview, settings}. The result is filterable, a test seam like
	 * `voris_dashboard_now` for the proxy clock: the integration suite cannot set a
	 * GET param that `filter_input()` reads under the CLI SAPI, so routing and
	 * enqueue gating are driven through the filter. The value is re-resolved after,
	 * so a filter can never widen it past the closed list.
	 *
	 * @return string One of self::TABS.
	 */
	public static function current_tab(): string {
		$raw = filter_input( INPUT_GET, 'tab' );
		$tab = self::resolve_tab( is_string( $raw ) ? $raw : '' );

		/** This filter documented in the method docblock above. */
		$tab = (string) apply_filters( 'voris_admin_current_tab', $tab );

		return self::resolve_tab( $tab );
	}

	/**
	 * Sanitize a raw tab value and fall back to the default for anything outside
	 * the closed list.
	 *
	 * @param string $raw The raw `tab` value.
	 * @return string One of self::TABS.
	 */
	public static function resolve_tab( string $raw ): string {
		$tab = sanitize_key( $raw );

		return in_array( $tab, self::TABS, true ) ? $tab : self::TABS[0];
	}

	/**
	 * The overview tab: the branded heading, the tab bar, and the React root the
	 * admin app mounts on. The figures, notices and usage live in that app, computed
	 * by Voris — they are not rendered here in PHP.
	 *
	 * @return void
	 */
	public function render_overview(): void {
		echo '<div class="wrap">';

		$this->render_heading();
		$this->render_tabs( 'overview' );

		// The overview React app (src/admin) mounts here. It needs JavaScript, so a
		// no-JS admin is pointed straight at the settings tab, which renders in PHP.
		echo '<div id="voris-app" class="voris-app"></div>';

		$this->inline_state();

		printf(
			'<noscript><p><a href="%1$s">%2$s</a></p></noscript>',
			esc_url( admin_url( 'tools.php?page=' . self::MENU_SLUG . '&tab=settings' ) ),
			esc_html__( 'The Voris overview needs JavaScript. Open the Settings tab instead.', 'voris-privacy-first-analytics' )
		);

		echo '</div>';
	}

	/**
	 * Inline the overview app's initial state ahead of the bundle, so the first
	 * paint waits on zero Voris calls (AC-X4). Built only here, inside the
	 * capability-gated overview render — never on another screen.
	 *
	 * `wp_json_encode` runs with the HEX flags so a served `</script>` (or `&`,
	 * quote, apostrophe) cannot close the inline tag or break out of it. The state
	 * holds no secret (`Voris_Admin_State`): no token, no device code.
	 *
	 * @return void
	 */
	private function inline_state(): void {
		wp_add_inline_script(
			'voris-admin',
			'window.vorisAdmin = ' . wp_json_encode(
				Voris_Admin_State::build(),
				JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
			) . ';',
			'before'
		);
	}

	/**
	 * The settings tab's body: the connection, tracking and data form, the privacy
	 * transparency, and the delivery log.
	 *
	 * The plan-state notices and the usage bar are not here: they render in the
	 * overview React app (the dashboard and setup step 2), so they are not shown
	 * twice (spec §8). The capability is checked again here: the callback can be
	 * reached directly.
	 *
	 * @return void
	 */
	public function render(): void {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			wp_die( esc_html__( 'You do not have permission to manage Voris settings.', 'voris-privacy-first-analytics' ) );
		}

		echo '<div class="wrap">';

		$this->render_heading();
		$this->render_tabs( 'settings' );

		/*
		 * This screen lives under Tools, not Settings, so core's options-head.php
		 * does not auto-print the sanitizer's validation errors — render them here
		 * (once), keyed to the option the sanitizer registers them against.
		 */
		settings_errors( Voris_Settings::OPTION );

		echo '<form action="options.php" method="post">';
		settings_fields( Voris_Settings::GROUP );
		do_settings_sections( self::MENU_SLUG );
		submit_button();
		echo '</form>';

		$this->render_transparency();
		$this->render_delivery_log();

		echo '</div>';
	}

	/**
	 * The screen's level-1 heading: the brand logo, not a bare text heading
	 * (VOR-316). Kept inside the h1 so the accessible heading name is still exactly
	 * "Voris" (the alt text); the asset is an SVG, so it is crisp at any pixel ratio,
	 * and it makes no assumption about the admin colour scheme's foreground — the
	 * content area is light under every core scheme.
	 *
	 * @return void
	 */
	private function render_heading(): void {
		printf(
			'<h1><img src="%1$s" alt="%2$s" width="131" height="36" /></h1>',
			esc_url( plugins_url( 'assets/images/voris-logo.svg', VORIS_PLUGIN_FILE ) ),
			esc_attr__( 'Voris', 'voris-privacy-first-analytics' )
		);
	}

	/**
	 * The tab bar, in WordPress's own `nav-tab-wrapper` markup. The active tab
	 * carries `aria-current="page"` so it is announced, not signalled by colour
	 * alone.
	 *
	 * @param string $active The active tab slug.
	 * @return void
	 */
	private function render_tabs( string $active ): void {
		$tabs = array(
			'overview' => __( 'Overview', 'voris-privacy-first-analytics' ),
			'settings' => __( 'Settings', 'voris-privacy-first-analytics' ),
		);

		printf(
			'<nav class="nav-tab-wrapper" aria-label="%s">',
			esc_attr__( 'Voris sections', 'voris-privacy-first-analytics' )
		);

		foreach ( $tabs as $slug => $label ) {
			$url = 'overview' === $slug
				? admin_url( 'tools.php?page=' . self::MENU_SLUG )
				: admin_url( 'tools.php?page=' . self::MENU_SLUG . '&tab=' . $slug );

			if ( $slug === $active ) {
				printf(
					'<a href="%1$s" class="nav-tab nav-tab-active" aria-current="page">%2$s</a>',
					esc_url( $url ),
					esc_html( $label )
				);
			} else {
				printf(
					'<a href="%1$s" class="nav-tab">%2$s</a>',
					esc_url( $url ),
					esc_html( $label )
				);
			}
		}

		echo '</nav>';
	}

	/**
	 * Explain the privacy posture, consent situation, and exactly what is sent.
	 *
	 * Pure transparency (ACH003): reads no secret, writes no option, makes no
	 * request. The privacy-mode copy states the plugin's own always-true posture —
	 * the plugin never fetches a live mode from Voris (clarify C1). The consent
	 * copy is a pure function of `Voris_Consent::detect()`. The commerce list is
	 * shown only when WooCommerce is active.
	 *
	 * @return void
	 */
	private function render_transparency(): void {
		echo '<h2>' . esc_html__( 'Privacy &amp; data sharing', 'voris-privacy-first-analytics' ) . '</h2>';

		// Privacy mode (VOR-312).
		echo '<h3>' . esc_html__( 'Privacy mode', 'voris-privacy-first-analytics' ) . '</h3>';
		printf(
			'<p>%s</p>',
			esc_html__( 'By default, Voris counts page views only: it is cookieless, creates no visitor, session, or user identifier, and needs no cookie banner. Voris resolves the exact privacy mode server-side, per visitor region — the plugin never sets or changes it, and never sends anything mode-specific.', 'voris-privacy-first-analytics' )
		);
		printf(
			'<p>%s</p>',
			esc_html__( 'Page views only is strictly aggregated and cookie-free. Same-day visits add an identifier that Voris derives on its own servers, without cookies: visitors are told apart within a single day, never by name, and look new the next day. With same-day visits or any other setting beyond page views only, obtaining consent is part of your own legal setup, not something this plugin decides. Your setting is chosen in app.voris.ai.', 'voris-privacy-first-analytics' )
		);

		$this->render_docs_link( 'wordpress-privacy', __( 'Privacy and data sharing on WordPress', 'voris-privacy-first-analytics' ) );

		// Consent (VOR-313).
		echo '<h3>' . esc_html__( 'Consent', 'voris-privacy-first-analytics' ) . '</h3>';
		printf(
			'<p class="description">%s</p>',
			esc_html( self::consent_message( Voris_Consent::detect() ) )
		);

		// What Voris receives (VOR-314).
		echo '<h3>' . esc_html__( 'What Voris receives from this site', 'voris-privacy-first-analytics' ) . '</h3>';
		printf(
			'<p>%s</p>',
			esc_html__( 'From the tracking tag: page views and Core Web Vitals (loading-speed measurements). With page views only, these set no cookies and carry no identifier.', 'voris-privacy-first-analytics' )
		);

		if ( class_exists( 'WooCommerce' ) ) {
			printf(
				'<p>%s</p>',
				esc_html__( 'From WooCommerce, for each completed order: the order total, its currency, and the number of items, with the order ID as a reference. For each refund: the refunded amount, its currency, and whether it was partial, with the order and refund IDs as references.', 'voris-privacy-first-analytics' )
			);

			$this->render_docs_link( 'wordpress-woocommerce', __( 'How WooCommerce revenue tracking works', 'voris-privacy-first-analytics' ) );
		}

		printf(
			'<p>%s</p>',
			esc_html__( 'Never sent: customer names, email or postal addresses, or any other personal data; product or line-item details; your visitors&#8217; IP addresses; and no visitor, session, or user identifier.', 'voris-privacy-first-analytics' )
		);
	}

	/**
	 * The consent sentence for a detection result (VOR-313).
	 *
	 * Separated as a pure function so all four states are testable without a live
	 * consent manager installed. `detect()` supplies the argument in `render()`.
	 *
	 * @param array $detect `{ manager: string, consent_api: bool }` from `Voris_Consent::detect()`.
	 * @return string
	 */
	public static function consent_message( array $detect ): string {
		$manager     = isset( $detect['manager'] ) ? (string) $detect['manager'] : '';
		$consent_api = ! empty( $detect['consent_api'] );

		if ( $consent_api && '' !== $manager ) {
			return sprintf(
				/* translators: %s: the detected consent plugin's name. */
				__( '%s is active, and the WP Consent API is available. Voris is registered as a consent-aware plugin, so its tracking tag waits for statistics consent before it loads.', 'voris-privacy-first-analytics' ),
				$manager
			);
		}

		if ( $consent_api ) {
			return __( 'A consent plugin that supports the WP Consent API is active. Voris is registered as consent-aware, so its tracking tag waits for statistics consent before it loads.', 'voris-privacy-first-analytics' );
		}

		if ( '' !== $manager ) {
			return sprintf(
				/* translators: 1: the detected consent plugin's name, 2: the same name again. */
				__( 'We detected %1$s, but it does not use the WP Consent API, so Voris cannot read its consent state automatically. With page views only, no consent is required; for any other setting, configure %2$s to cover analytics.', 'voris-privacy-first-analytics' ),
				$manager,
				$manager
			);
		}

		return __( 'No consent-management plugin was detected. With page views only, Voris is cookieless and needs no consent banner. If your Voris site uses any other setting, consent is your responsibility — a plugin that supports the WP Consent API will integrate with Voris automatically.', 'voris-privacy-first-analytics' );
	}

	/**
	 * The status line for an account connection, from the onboarding evidence.
	 *
	 * @param bool|null $tracking_live Cached `trackingLive`, or null when unknown.
	 * @return string
	 */
	private function evidence_line( ?bool $tracking_live ): string {
		if ( true === $tracking_live ) {
			return __( 'Connected. Voris is receiving data from this site.', 'voris-privacy-first-analytics' );
		}

		if ( false === $tracking_live ) {
			return __( 'Connected. Voris has not received data from this site yet.', 'voris-privacy-first-analytics' );
		}

		return __( 'Connected. Voris has not confirmed yet whether data is arriving.', 'voris-privacy-first-analytics' );
	}

	/**
	 * List deliveries the plugin gave up on (AC10).
	 *
	 * Read-only, and inside the capability-gated screen, so it is never
	 * visible to anyone who could not already change the settings. The log
	 * holds references only — no payload, no site id, no revenue figure — so
	 * there is nothing here to leak (§11, §14).
	 *
	 * @return void
	 */
	private function render_delivery_log(): void {
		$entries = Voris_Queue::log();
		$waiting = count( Voris_Queue::all() );

		echo '<h2>' . esc_html__( 'Delivery log', 'voris-privacy-first-analytics' ) . '</h2>';

		$this->render_docs_link( 'wordpress-troubleshooting', __( 'Troubleshooting Voris on WordPress', 'voris-privacy-first-analytics' ) );

		/*
		 * An empty failure log is not proof of delivery while events are still
		 * queued for a retry (VOR-276): say how many are waiting, and keep the
		 * all-clear for when nothing is.
		 */
		if ( $waiting > 0 ) {
			printf(
				'<p>%s</p>',
				esc_html(
					sprintf(
						/* translators: %d: number of events queued for another delivery attempt. */
						_n( '%d event is waiting to be sent again.', '%d events are waiting to be sent again.', $waiting, 'voris-privacy-first-analytics' ),
						$waiting
					)
				)
			);
		}

		if ( empty( $entries ) ) {
			printf(
				'<p>%s</p>',
				0 === $waiting
					? esc_html__( 'No delivery failures. Everything this site sent has reached Voris.', 'voris-privacy-first-analytics' )
					: esc_html__( 'No delivery failures so far.', 'voris-privacy-first-analytics' )
			);

			return;
		}

		printf(
			'<p>%s</p>',
			esc_html__( 'Events that could not be delivered. Visitors never see these; page rendering and checkout are unaffected.', 'voris-privacy-first-analytics' )
		);

		echo '<table class="widefat striped"><thead><tr>';
		printf( '<th scope="col">%s</th>', esc_html__( 'When', 'voris-privacy-first-analytics' ) );
		printf( '<th scope="col">%s</th>', esc_html__( 'Event', 'voris-privacy-first-analytics' ) );
		printf( '<th scope="col">%s</th>', esc_html__( 'Order', 'voris-privacy-first-analytics' ) );
		printf( '<th scope="col">%s</th>', esc_html__( 'Event ID', 'voris-privacy-first-analytics' ) );
		printf( '<th scope="col">%s</th>', esc_html__( 'Reason', 'voris-privacy-first-analytics' ) );
		echo '</tr></thead><tbody>';

		// Newest first: the log is stored oldest-first.
		foreach ( array_reverse( $entries ) as $entry ) {
			echo '<tr>';
			printf( '<td>%s</td>', esc_html( $this->format_log_time( $entry ) ) );
			printf( '<td>%s</td>', esc_html( $this->log_value( $entry, 'event_name' ) ) );
			printf( '<td>%s</td>', esc_html( $this->log_value( $entry, 'order_ref' ) ) );

			// A ULID, safe to print, and the only value that lets an owner
			// correlate a local failure with a Voris-side record.
			printf( '<td><code>%s</code></td>', esc_html( $this->log_value( $entry, 'event_id' ) ) );
			printf( '<td>%s</td>', esc_html( $this->describe_failure( $entry ) ) );
			echo '</tr>';
		}

		echo '</tbody></table>';
	}

	/**
	 * Read one field from a log entry, tolerating a corrupted option.
	 *
	 * Casting an array to string would raise a warning on an admin screen,
	 * and the log's own option is only validated at the top level.
	 *
	 * @param array  $entry Log entry.
	 * @param string $key   Field name.
	 * @return string
	 */
	private function log_value( array $entry, string $key ): string {
		return isset( $entry[ $key ] ) && is_scalar( $entry[ $key ] ) ? (string) $entry[ $key ] : '';
	}

	/**
	 * A log entry's timestamp in the site's own format.
	 *
	 * @param array $entry Log entry.
	 * @return string
	 */
	private function format_log_time( array $entry ): string {
		if ( empty( $entry['time'] ) ) {
			return '';
		}

		return (string) wp_date(
			get_option( 'date_format' ) . ' ' . get_option( 'time_format' ),
			(int) $entry['time']
		);
	}

	/**
	 * Say what went wrong in words the site owner can act on.
	 *
	 * @param array $entry Log entry.
	 * @return string
	 */
	private function describe_failure( array $entry ): string {
		$code   = (int) ( $entry['code'] ?? 0 );
		$reason = (string) ( $entry['reason'] ?? '' );

		if ( 'queue_overflow' === $reason ) {
			return __( 'Dropped — too many events were waiting to be sent.', 'voris-privacy-first-analytics' );
		}

		if ( 'tracking_disabled' === $reason ) {
			return __( 'Not sent — tracking was switched off before it could be delivered.', 'voris-privacy-first-analytics' );
		}

		if ( 'site_changed' === $reason ) {
			return __( 'Not sent — the site ID was changed or removed before it could be delivered, so it was not sent to another Voris site.', 'voris-privacy-first-analytics' );
		}

		if ( 'site_paused' === $reason ) {
			return __( 'This site is paused on Voris, so Voris did not record this event. Check the site\'s plan in your Voris account to resume tracking.', 'voris-privacy-first-analytics' );
		}

		if ( 'purchase_not_delivered' === $reason ) {
			return __( 'Not reported — Voris never received the original order, so the refund would be shown against a sale it has no record of.', 'voris-privacy-first-analytics' );
		}

		if ( 'refused_locally' === $reason ) {
			return __( 'Not reported — the order carried no revenue Voris could record.', 'voris-privacy-first-analytics' );
		}

		if ( 'encode_failed' === $reason ) {
			return __( 'Could not be prepared for sending. Check the order for unusual characters.', 'voris-privacy-first-analytics' );
		}

		if ( 404 === $code ) {
			return __( 'Voris did not recognise this site ID. Check the Connection setting above.', 'voris-privacy-first-analytics' );
		}

		if ( 400 === $code ) {
			return __( 'Voris rejected the event.', 'voris-privacy-first-analytics' );
		}

		if ( 'gave_up' === $reason ) {
			return __( 'Voris could not be reached after three attempts.', 'voris-privacy-first-analytics' );
		}

		/*
		 * Deliberately says nothing about the cause. Naming a specific one
		 * here would eventually print something untrue: a corrupted entry, or
		 * a reason added by a later writer, would be reported as a
		 * connectivity failure it never was.
		 */
		return __( 'Not delivered. See the event and order references above.', 'voris-privacy-first-analytics' );
	}
}
