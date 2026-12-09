/**
 * The words a `not_enabled` revenue read shows (F-3). Voris serves revenue as
 * `not_enabled` ("Not set up for this site yet.") until the store's first
 * reported order or refund. On a WooCommerce site with store reporting on but no
 * order report accepted yet — a fact the plugin records itself (`storeReported`
 * false) — that sentence is false, so the figure reads "Waiting for the first
 * order", step 3's own words. Once a report is accepted, or on any site that is
 * not a reporting WooCommerce store, this returns null and the caller shows
 * Voris's served words verbatim.
 *
 * One helper serves both the key-figures revenue tile and the Revenue & refunds
 * card.
 *
 * @param {Object} site   The local site facts (`admin.site`).
 * @param {string} reason The served availability reason.
 * @return {?string} The override words, or null to use Voris's served words.
 */
import { __ } from '@wordpress/i18n';

export function storeWaitingWords( site = {}, reason ) {
	if (
		reason === 'not_enabled' &&
		site.woocommerce &&
		site.storeReporting &&
		! site.storeReported
	) {
		return __(
			'Waiting for the first order',
			'voris-privacy-first-analytics'
		);
	}
	return null;
}
