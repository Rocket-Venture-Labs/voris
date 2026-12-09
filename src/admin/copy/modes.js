/**
 * Privacy-mode display names (C4). The mode letter is used in exactly one
 * place — this lookup — never to decide what a figure shows (decision 14).
 *
 * The names are Voris's badge words (ADR-A235 D1), with no mode letter in
 * customer text (D2); the one-line meanings are the wizard card descriptions of
 * Voris's A202 copy deck (see tests/fixtures/voris/SOURCE.md). The lookup has no
 * comparison with a mode letter: an unknown letter falls through to a line that
 * points the owner to Voris.
 */
import { __ } from '@wordpress/i18n';

const MODES = {
	A: () => ( {
		/* translators: A Voris privacy setting as its badge reads, a product term: use the words Voris uses in your language. */
		name: __(
			'Cookieless · page views only',
			'voris-privacy-first-analytics'
		),
		meaning: __(
			'Pageviews, sources, countries and devices, counted without recognising anyone. No visitor is remembered, on any day. Most sites need no cookie banner for it.',
			'voris-privacy-first-analytics'
		),
	} ),
	B: () => ( {
		/* translators: A Voris privacy setting as its badge reads, a product term: use the words Voris uses in your language. */
		name: __( 'Cookieless', 'voris-privacy-first-analytics' ),
		meaning: __(
			'Adds visitors, bounce rate and visit duration. Visitors are told apart within a single day, never by name, and look new the next day. No cookies, and most sites need no cookie banner for visitor counting. Also unlocks funnels, and heatmaps if you switch them on later.',
			'voris-privacy-first-analytics'
		),
	} ),
	C: () => ( {
		/* translators: A Voris privacy setting as its badge reads, a product term: use the words Voris uses in your language. */
		name: __( 'Known customers', 'voris-privacy-first-analytics' ),
		meaning: __(
			'For products where your customers sign in, with their consent. You bring your own opaque user key; we never see the mapping.',
			'voris-privacy-first-analytics'
		),
	} ),
};

/**
 * The display name and one-line meaning for a privacy-mode letter.
 *
 * @param {string} letter The served mode letter.
 * @return {{name: string, meaning: string}} The Voris name and its meaning, or
 *   a line pointing to Voris when the letter is unknown.
 */
export function modeName( letter ) {
	const build = MODES[ letter ];
	if ( build ) {
		return build();
	}
	return {
		name: __(
			'Your privacy mode is set in Voris.',
			'voris-privacy-first-analytics'
		),
		meaning: '',
	};
}
