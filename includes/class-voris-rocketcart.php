<?php
/**
 * RocketCart, the WordPress side.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Reports what WordPress knows about RocketCart — the optional abandoned-cart
 * recovery plugin Voris's store owners can install from the guide — with no
 * outbound request of any kind (AC-R5). Everything it answers is read locally:
 *
 * - eligibility (C7): WooCommerce active and WordPress, PHP and WooCommerce at or
 *   above the requirement constants, checked locally and never sent;
 * - the installed plugin file, found by its `rocketcart/` folder through
 *   `get_plugins()`, never a hard-coded file name;
 * - the current user's `install_plugins` and `activate_plugins` capabilities, so
 *   a user who cannot install plugins is offered the WordPress.org page instead
 *   (false on multisite for site admins, and under DISALLOW_FILE_MODS);
 * - whether RocketCart has ever been active, so the card is offered once and
 *   never returns once seen or dismissed (decision 18).
 *
 * "Was active once" heals itself from two places: the `activated_plugin` action
 * (which fires even when RocketCart is activated from the Plugins screen), and a
 * check each time `state()` runs. Installing RocketCart in place is core's job
 * (ADR-A202 D4); this class never installs anything.
 */
final class Voris_Rocketcart {

	/**
	 * RocketCart's WordPress.org slug and plugin folder.
	 *
	 * @var string
	 */
	const SLUG = 'rocketcart';

	/**
	 * The lowest WordPress version RocketCart runs on (C7).
	 *
	 * @var string
	 */
	const REQUIRES_WP = '6.8';

	/**
	 * The lowest PHP version RocketCart runs on (C7).
	 *
	 * @var string
	 */
	const REQUIRES_PHP = '8.1';

	/**
	 * The lowest WooCommerce version RocketCart runs on (C7).
	 *
	 * @var string
	 */
	const REQUIRES_WC = '8.0';

	/**
	 * RocketCart's listing on WordPress.org, the fallback for users who cannot
	 * install plugins.
	 *
	 * @var string
	 */
	const WPORG_URL = 'https://wordpress.org/plugins/rocketcart/';

	/**
	 * RocketCart's own connect screen, as a relative admin path. A placeholder
	 * until the RocketCart team confirms the real address (release gate R-4); it is
	 * never an external host.
	 *
	 * @var string
	 */
	const CONNECT_ADMIN_PATH = 'admin.php?page=rocketcart';

	/**
	 * Whether this build offers RocketCart at all: the dashboard card and setup
	 * step 6. Set it to `false` to hide both for a release in which RocketCart's
	 * connect screen (R-4) or WordPress.org listing (R-5) is not ready (VOR-1881).
	 * Off, every site is ineligible, and no filter can turn the offer back on.
	 *
	 * @var bool
	 */
	const OFFER_ENABLED = true;

	/**
	 * Listen for RocketCart being activated, from anywhere.
	 *
	 * @return void
	 */
	public function register(): void {
		add_action( 'activated_plugin', array( $this, 'on_activated_plugin' ) );
	}

	/**
	 * Record "RocketCart was active once" when the activated plugin lives in the
	 * `rocketcart/` folder, even if RocketCart was activated from the Plugins
	 * screen rather than the guide (decision 18). Another plugin records nothing.
	 *
	 * @param string $plugin The activated plugin file.
	 * @return void
	 */
	public function on_activated_plugin( $plugin ): void {
		if ( 0 === strpos( (string) $plugin, self::SLUG . '/' ) ) {
			Voris_Setup_State::record_rocketcart_seen();
		}
	}

	/**
	 * Whether this site may run RocketCart (C7), checked locally and never sent.
	 * The versions can be injected for tests; `$wc` is the WooCommerce version, or
	 * `false` for "WooCommerce not active". A review seam,
	 * `voris_rocketcart_eligible`, can override the result, but only in a build
	 * that offers RocketCart (`OFFER_ENABLED`); `$offered` can be injected for tests.
	 *
	 * @param string|null       $wp      WordPress version; defaults to the running one.
	 * @param string|null       $php     PHP version; defaults to the running one.
	 * @param string|false|null $wc      WooCommerce version, false if inactive, or null to detect.
	 * @param bool              $offered Whether this build offers RocketCart; defaults to `OFFER_ENABLED`.
	 * @return bool
	 */
	public static function eligible( ?string $wp = null, ?string $php = null, $wc = null, bool $offered = self::OFFER_ENABLED ): bool {
		if ( ! $offered ) {
			return false;
		}

		if ( null === $wc ) {
			$wc = ( class_exists( 'WooCommerce' ) && defined( 'WC_VERSION' ) ) ? WC_VERSION : false;
		}

		$eligible = false !== $wc
			&& version_compare( $wp ?? get_bloginfo( 'version' ), self::REQUIRES_WP, '>=' )
			&& version_compare( $php ?? PHP_VERSION, self::REQUIRES_PHP, '>=' )
			&& version_compare( (string) $wc, self::REQUIRES_WC, '>=' );

		return (bool) apply_filters( 'voris_rocketcart_eligible', $eligible );
	}

	/**
	 * RocketCart's installed plugin file, as the `get_plugins()` key in the
	 * `rocketcart/` folder whatever the file name, or null when not installed. The
	 * file name is never assumed.
	 *
	 * @return string|null
	 */
	public static function plugin_file(): ?string {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		foreach ( array_keys( get_plugins() ) as $file ) {
			if ( 0 === strpos( $file, self::SLUG . '/' ) ) {
				return $file;
			}
		}

		return null;
	}

	/**
	 * What WordPress reports about RocketCart right now, with no outbound request
	 * (AC-R5): the status for the card, the user's install and activate
	 * capabilities, and the two links the card may need.
	 *
	 * `active` also records "was active once", so the fact heals itself; once the
	 * state is `seen` or `dismissed`, the card never returns (decision 18).
	 *
	 * @return array{status:string,can_install:bool,can_activate:bool,install_screen_url:string,connect_url:string}
	 */
	public static function state(): array {
		$file   = self::plugin_file();
		$active = null !== $file && self::is_active( $file );

		if ( $active ) {
			Voris_Setup_State::record_rocketcart_seen();
		}

		return array(
			'status'             => self::status( null !== $file, $active ),
			'can_install'        => current_user_can( 'install_plugins' ),
			'can_activate'       => current_user_can( 'activate_plugins' ),
			'install_screen_url' => self::install_screen_url(),
			'connect_url'        => self_admin_url( self::CONNECT_ADMIN_PATH ),
		);
	}

	/**
	 * The status for the card. `ineligible` and the two "for good" states
	 * (`dismissed`, `seen`) keep the card away; otherwise the install or activate
	 * state is reported.
	 *
	 * @param bool $installed Whether RocketCart is installed.
	 * @param bool $active    Whether RocketCart is active.
	 * @return string
	 */
	private static function status( bool $installed, bool $active ): string {
		if ( ! self::eligible() ) {
			return 'ineligible';
		}

		if ( $active ) {
			return 'active';
		}

		if ( (bool) ( Voris_Setup_State::get()['rocketcart_dismissed'] ?? false ) ) {
			return 'dismissed';
		}

		if ( (bool) ( Voris_Setup_State::progress()['rocketcart_seen'] ?? false ) ) {
			return 'seen';
		}

		return $installed ? 'installed_inactive' : 'not_installed';
	}

	/**
	 * Whether a plugin file is active for this site, without assuming the admin
	 * plugin helpers are loaded.
	 *
	 * @param string $file The plugin file.
	 * @return bool
	 */
	private static function is_active( string $file ): bool {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		return is_plugin_active( $file );
	}

	/**
	 * The nonced core install URL the card hands over to when the browser install
	 * cannot run (ADR-A202 D4): WordPress downloads RocketCart from WordPress.org
	 * on its own install screen.
	 *
	 * @return string
	 */
	private static function install_screen_url(): string {
		return esc_url_raw(
			add_query_arg(
				array(
					'action'   => 'install-plugin',
					'plugin'   => self::SLUG,
					'_wpnonce' => wp_create_nonce( 'install-plugin_' . self::SLUG ),
				),
				self_admin_url( 'update.php' )
			)
		);
	}
}
