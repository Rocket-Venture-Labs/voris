/**
 * PrivacyBadges — the key-figures privacy badge row (F-5, AC-D6; plan §8, the
 * `.privacy` row). It composes the badges from the served privacy mode and the
 * local store facts, then hands them to the BadgeRow primitive:
 *
 *  - the served mode's name, with its one-line meaning as the row's note;
 *  - "Server-side store reporting", only when the site is reporting
 *    (WooCommerce active, tracking on, connected — the `site.storeReporting`
 *    fact);
 *  - "IP addresses dropped", true in every privacy mode. No "no personal data"
 *    claim: Anonymous visitors data is pseudonymous for a day (ADR-A203 D4),
 *    and the row says the same in every mode.
 *
 * There is no "cookieless" badge: no read serves such a flag and deciding it
 * from the mode would break decision 14 (F-5). The mode letter is a lookup key
 * only — `modeName()` names and explains the served mode, with no comparison, so
 * an unknown letter still renders an honest line pointing to Voris.
 */
import { __ } from '@wordpress/i18n';
import BadgeRow from '../primitives/badge-row';
import { modeName } from '../copy/modes';

export default function PrivacyBadges( { privacyMode, site = {} } ) {
	const mode = modeName( privacyMode );

	const badges = [ { tone: 'voris', text: mode.name } ];

	if ( site.storeReporting ) {
		badges.push( {
			tone: 'ok',
			text: __(
				'Server-side store reporting',
				'voris-privacy-first-analytics'
			),
		} );
	}

	badges.push( {
		tone: 'ok',
		text: __( 'IP addresses dropped', 'voris-privacy-first-analytics' ),
	} );

	return <BadgeRow badges={ badges } meaning={ mode.meaning } />;
}
