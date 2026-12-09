<?php
/**
 * Activation, deactivation, and schema upgrades.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Everything that happens once, rather than on every request.
 *
 * The schema version lives in its own option rather than inside
 * `voris_settings`. `register_setting()` hooks the settings sanitizer to
 * `sanitize_option_voris_settings`, which fires on *every* write to that
 * option — and the sanitizer deliberately refuses to let a form post change
 * schema state. Keeping the version separate means an upgrade can always write
 * it, instead of the upgrade only working because `plugins_loaded` happens to
 * run before `admin_init`.
 */
final class Voris_Lifecycle {

	/**
	 * Where the stored schema version lives.
	 *
	 * @var string
	 */
	const DB_VERSION_OPTION = 'voris_db_version';

	/**
	 * Schema version this code expects.
	 *
	 * Bumped to v3 (A196): seed `voris_setup_state` for an install that predates the
	 * setup guide, so an established site opens on the dashboard rather than being
	 * pushed back through the guide (F-9, AC-S8) — see `maybe_upgrade()`.
	 *
	 * @var int
	 */
	const DB_VERSION = 3;

	/**
	 * Floors declared in the plugin header, enforced here too (C5).
	 *
	 * @var string
	 */
	const MIN_WP = '6.6';

	/**
	 * Minimum PHP, matching the header.
	 *
	 * @var string
	 */
	const MIN_PHP = '8.1';

	/**
	 * Whether this site can run the plugin.
	 *
	 * @param string|null $wp_version  WordPress version, or null for this site's.
	 * @param string|null $php_version PHP version, or null for this runtime's.
	 * @return bool
	 */
	public static function requirements_met( ?string $wp_version = null, ?string $php_version = null ): bool {
		$wp_version  = $wp_version ?? get_bloginfo( 'version' );
		$php_version = $php_version ?? PHP_VERSION;

		return version_compare( $wp_version, self::MIN_WP, '>=' )
			&& version_compare( $php_version, self::MIN_PHP, '>=' );
	}

	/**
	 * Why activation was refused.
	 *
	 * @return string
	 */
	public static function requirements_message(): string {
		return sprintf(
			/* translators: 1: minimum WordPress version, 2: minimum PHP version */
			__( 'Voris requires WordPress %1$s or newer and PHP %2$s or newer. Nothing has been changed on your site.', 'voris-privacy-first-analytics' ),
			self::MIN_WP,
			self::MIN_PHP
		);
	}

	/**
	 * Set the plugin up. Safe to run more than once.
	 *
	 * @return void
	 */
	public static function activate(): void {
		if ( ! self::requirements_met() ) {
			deactivate_plugins( plugin_basename( VORIS_PLUGIN_FILE ) );

			wp_die(
				esc_html( self::requirements_message() ),
				'',
				array( 'back_link' => true )
			);
		}

		Voris_Settings::install();

		add_option( self::DB_VERSION_OPTION, self::DB_VERSION, '', 'yes' );

		/*
		 * Deactivation cleared the drain cron but kept the retry queue (C4). If
		 * events were awaiting redelivery, reschedule the drain now — otherwise
		 * a deactivate→reactivate strands them: nothing is scheduled, and the
		 * overdue-admin fallback only adopts an existing overdue schedule
		 * (VOR-301).
		 */
		Voris_Dispatcher::reconcile_schedule();

		// Deactivation cleared the AI-shelf expiry but kept the entries (C4): re-arm
		// it, so prompts kept while the plugin was off go at the next cron run (F-20).
		Voris_Dashboard_Store::schedule_ai_shelf_expiry();
	}

	/**
	 * Stop all scheduled work. Deletes nothing (C4).
	 *
	 * @return void
	 */
	public static function deactivate(): void {
		wp_clear_scheduled_hook( Voris_Dispatcher::CRON_HOOK );
		wp_clear_scheduled_hook( Voris_Plan::REFRESH_HOOK );
		wp_clear_scheduled_hook( Voris_Dashboard_Store::AI_SHELF_EXPIRE_HOOK );
	}

	/**
	 * Remove everything the plugin stored, unless the owner opted out (C4).
	 *
	 * Called from `uninstall.php`, where the plugin itself is not loaded and
	 * WooCommerce may be inactive — so order meta is removed with SQL rather
	 * than CRUD, which would not be available.
	 *
	 * On a network, WordPress deletes a plugin once, from Network Admin, and
	 * runs this once, on the main site. Every site of the network keeps its
	 * own options, schedules and order meta, so each is cleaned in turn — the
	 * credential always, the rest by that site's own keep-data choice
	 * (VOR-277). Archived, spammed and deleted-flagged sites are included:
	 * their tables still hold the credential.
	 *
	 * @return void
	 */
	public static function uninstall(): void {
		if ( ! is_multisite() ) {
			self::uninstall_site();
			return;
		}

		// Ids only: a network of thousands of sites is a list of integers here,
		// not thousands of site objects.
		$sites = get_sites(
			array(
				'fields' => 'ids',
				'number' => 0,
			)
		);

		foreach ( $sites as $site_id ) {
			switch_to_blog( (int) $site_id );

			try {
				self::uninstall_site();
			} finally {
				restore_current_blog();
			}
		}
	}

	/**
	 * Remove everything the plugin stored on the current site (C4).
	 *
	 * @return void
	 */
	private static function uninstall_site(): void {
		// The stored OAuth credential is ALWAYS removed on uninstall — even when
		// the owner kept settings (C12/AC18). A token must never outlive the
		// plugin, and its short-lived companions go with it. The refresh lock is
		// a MySQL advisory lock (GET_LOCK), released when the DB connection
		// closes; nothing is stored, so there is nothing to delete.
		delete_option( Voris_Connection::OPTION );
		delete_option( Voris_Oauth::PENDING_OPTION );
		delete_option( Voris_Onboarding::CACHE_OPTION );
		wp_clear_scheduled_hook( Voris_Plan::REFRESH_HOOK );

		// The kept dashboard figures are tied to the credential just dropped, so they
		// go whatever the keep-data choice — like the credential itself. The names come
		// from the store, never a hand-kept list that could fall out of step with it.
		foreach ( Voris_Dashboard_Store::option_names() as $voris_dash_option ) {
			delete_option( $voris_dash_option );
		}
		wp_clear_scheduled_hook( Voris_Dashboard_Store::AI_SHELF_EXPIRE_HOOK );

		// The read-proxy's "off" marker is tied to the credential too (R-17).
		delete_option( Voris_Dashboard_Api::OFF_OPTION );

		if ( Voris_Settings::keeps_data_on_uninstall() ) {
			return;
		}

		delete_option( Voris_Settings::OPTION );
		delete_option( Voris_Queue::QUEUE_OPTION );
		delete_option( Voris_Queue::LOG_OPTION );
		delete_option( Voris_Plan::CACHE_OPTION );
		delete_option( Voris_Nudge::DISMISS_OPTION );
		delete_option( Voris_Setup_State::OPTION );
		delete_option( self::DB_VERSION_OPTION );

		delete_transient( Voris_Dispatcher::LOCK_TRANSIENT );
		delete_transient( Voris_Admin_Page::CACHE_NOTICE_TRANSIENT );

		wp_clear_scheduled_hook( Voris_Dispatcher::CRON_HOOK );

		self::delete_order_meta();
	}

	/**
	 * Drop the `_voris_*` markers from orders, wherever WooCommerce keeps them.
	 *
	 * @return void
	 */
	private static function delete_order_meta(): void {
		global $wpdb;

		/*
		 * The exact keys, not a `_voris_%` prefix match: a prefix would also take
		 * any future Voris-branded plugin's meta, or a shop's own field that
		 * happened to share the namespace. A new `_voris_*` order meta key must be
		 * added here by hand (ADR-MG001, ADR-ACH006).
		 */
		$keys         = array(
			Voris_WooCommerce::PURCHASE_PENDING_META,
			Voris_WooCommerce::PURCHASE_EVENT_META,
			Voris_WooCommerce::PURCHASE_SITE_META,
			Voris_WooCommerce::REFUND_EVENT_META,
		);
		$placeholders = implode( ', ', array_fill( 0, count( $keys ), '%s' ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- The placeholder string is built from a fixed key list, so PHPCS cannot see the %s markers it contains; every value is still prepared.
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->postmeta} WHERE meta_key IN ({$placeholders})", $keys ) );

		/*
		 * High-Performance Order Storage keeps order meta in its own table,
		 * which only exists on stores that enabled it.
		 */
		$orders_meta = $wpdb->prefix . 'wc_orders_meta';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Existence check for an optional WooCommerce table.
		$found = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $orders_meta ) ) );

		/*
		 * Compared case-insensitively: MySQL lower-cases table names on
		 * platforms where `lower_case_table_names` is on, so a site using a
		 * mixed-case `$table_prefix` would otherwise fail this check and
		 * silently leave its order meta behind.
		 */
		if ( null === $found || 0 !== strcasecmp( (string) $found, $orders_meta ) ) {
			return;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- Table name comes from $wpdb->prefix and the placeholder string from a fixed key list, neither from input; every value is prepared.
		$wpdb->query( $wpdb->prepare( "DELETE FROM `{$found}` WHERE meta_key IN ({$placeholders})", $keys ) );
	}

	/**
	 * Run any migrations this version needs. Hooked to `plugins_loaded`.
	 *
	 * Nothing here touches the schema on a normal request — the version check
	 * is a single autoloaded read, so there is no per-request schema work
	 * (constitution §17).
	 *
	 * @return void
	 */
	public static function maybe_upgrade(): void {
		$stored = (int) get_option( self::DB_VERSION_OPTION, 0 );

		if ( $stored >= self::DB_VERSION ) {
			return;
		}

		/*
		 * Version 1 is the first schema, so there is nothing to migrate from.
		 * Later versions add their steps here, guarded by the stored version.
		 * Installing settings covers an install that predates versioning.
		 */
		Voris_Settings::install();

		/*
		 * v2 (ACH002): a grant connected before the `attested` flag existed has a
		 * bound site but no flag, which the hardened connect screen would misread as
		 * "still connecting" and show a spurious "Resume connection". Backfill it so
		 * an already-connected site stays fully connected across the upgrade.
		 */
		if ( $stored < 2 ) {
			Voris_Connection::migrate_legacy_attestation();
		}

		/*
		 * v3 (A196): an install that predates the setup guide tracks in Voris but has
		 * no setup state. Seed it as an existing install so the overview opens on the
		 * dashboard rather than pushing an established shop back through the guide
		 * (F-9, AC-S8). Only when no setup state exists yet, so the owner's own
		 * choices are never overwritten.
		 */
		if ( $stored < 3 ) {
			self::seed_existing_install();
		}

		update_option( self::DB_VERSION_OPTION, self::DB_VERSION, true );

		// A queue can survive an upgrade just as it survives a reactivate; make
		// sure its drain is scheduled (VOR-301). Inside the upgrade branch only,
		// so a current install still does no per-request work (§17).
		Voris_Dispatcher::reconcile_schedule();
	}

	/**
	 * Mark an install that predates the setup guide as an existing one, so the
	 * overview opens on the dashboard instead of the guide (F-9, AC-S8). A fully
	 * connected grant is `connected`, and its live tag is recorded for the bound
	 * site, so steps 1 and 3 read done; else a valid manual site id is `site_id`
	 * (tracking carries on without an account, so step 3 still counts); a site that
	 * was never set up is left alone. A no-op once any setup state exists, so the
	 * owner's choices are never overwritten.
	 *
	 * @return void
	 */
	private static function seed_existing_install(): void {
		if ( false !== get_option( Voris_Setup_State::OPTION, false ) ) {
			return;
		}

		if ( Voris_Connection::is_fully_connected() ) {
			Voris_Setup_State::set( 'existing_install', 'connected' );
			Voris_Setup_State::record_tag_live();

			return;
		}

		if ( Voris_Settings::is_valid_site_id( Voris_Settings::site_id() ) ) {
			Voris_Setup_State::set( 'existing_install', 'site_id' );
		}
	}
}
