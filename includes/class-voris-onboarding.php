<?php
/**
 * Evidence that Voris is receiving data.
 *
 * @package Voris
 */

defined( 'ABSPATH' ) || exit;

/**
 * Caches the onboarding read's `trackingLive` flag: the one piece of evidence
 * the plugin has that Voris is receiving this site's data (VOR-276).
 *
 * A valid site id or a stored binding is configuration, not evidence. The flag
 * needs an account connection to read, so a hand-entered site id never has any.
 * It is refreshed in the background on the plan read's cron event, scheduled on
 * its own age until it says "receiving", and recorded whenever the connect
 * flow's bind or the setup guide reads onboarding anyway, so the settings
 * screen and the connect heartbeat never call Voris for it (§16).
 *
 * Each record is tagged with the site id it was read for. Evidence for another
 * site is no evidence, so a rebind or a changed site id starts from "unknown".
 */
final class Voris_Onboarding {

	/**
	 * Option holding `{ site_id, tracking_live, fetched_at }`. Not autoloaded.
	 *
	 * @var string
	 */
	const CACHE_OPTION = 'voris_onboarding_cache';

	/**
	 * How old evidence that is not "receiving" may get before it is read again:
	 * the dashboard's own reuse window, so the line is never older than the
	 * figures shown beside it.
	 *
	 * @var int
	 */
	const RECHECK_AFTER = MINUTE_IN_SECONDS;

	/**
	 * What onboarding last said for the current site id, or null when there is
	 * no evidence for it.
	 *
	 * @return bool|null
	 */
	public static function tracking_live(): ?bool {
		$cache   = get_option( self::CACHE_OPTION, null );
		$site_id = Voris_Settings::site_id();

		if ( ! is_array( $cache ) || '' === $site_id || ! isset( $cache['site_id'], $cache['tracking_live'] ) ) {
			return null;
		}

		if ( $site_id !== $cache['site_id'] ) {
			return null;
		}

		return (bool) $cache['tracking_live'];
	}

	/**
	 * Whether the evidence should be read again: there is a site id to confirm,
	 * and onboarding has said nothing for it yet, or said "not yet" at least
	 * RECHECK_AFTER ago. "Receiving" is never read again: Voris sets a site's
	 * first event once and never clears it.
	 *
	 * @return bool
	 */
	public static function is_due(): bool {
		$site_id = Voris_Settings::site_id();

		if ( '' === $site_id || true === self::tracking_live() ) {
			return false;
		}

		$cache   = get_option( self::CACHE_OPTION, null );
		$fetched = 0;
		if ( is_array( $cache ) && isset( $cache['site_id'], $cache['fetched_at'] ) && $site_id === $cache['site_id'] ) {
			$fetched = (int) $cache['fetched_at'];
		}

		return ( time() - $fetched ) >= self::RECHECK_AFTER;
	}

	/**
	 * Record a successful onboarding read against the current site id.
	 *
	 * @param array $body The onboarding read's body.
	 * @return void
	 */
	public static function record( array $body ): void {
		$cache = array(
			'site_id'       => Voris_Settings::site_id(),
			'tracking_live' => ! empty( $body['trackingLive'] ),
			'fetched_at'    => time(),
		);

		if ( false === get_option( self::CACHE_OPTION, false ) ) {
			add_option( self::CACHE_OPTION, $cache, '', false );
			return;
		}

		update_option( self::CACHE_OPTION, $cache, false );
	}

	/**
	 * Background refresh: read onboarding and record it. Hooked to the plan
	 * refresh's cron event (after the plan read), never run on a page request.
	 *
	 * A failed read keeps the last evidence: an outage must not turn a working
	 * site into "not confirmed". A dead grant is handled by the plan refresh.
	 *
	 * @return void
	 */
	public static function refresh(): void {
		if ( ! Voris_Connection::is_connected() ) {
			return;
		}

		$res = Voris_Partner_Api::get( 'onboarding' );

		if ( Voris_Partner_Api::OK === $res['status'] && isset( $res['body'] ) && is_array( $res['body'] ) ) {
			self::record( $res['body'] );
		}
	}

	/**
	 * Forget the evidence (disconnect / uninstall).
	 *
	 * @return void
	 */
	public static function clear(): void {
		delete_option( self::CACHE_OPTION );
	}
}
