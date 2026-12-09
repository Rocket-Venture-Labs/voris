/**
 * The honest states a figure can be in, and the words for each (AC-X3,
 * plan §5). A figure is in exactly one state, resolved from what Voris served:
 * a value (including zero), an availability reason, or a transport outcome the
 * proxy reports. The mode letter is never consulted here (decision 14).
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { label } from './codes';

/**
 * The whole-unit age of a served timestamp as plain words — "just now",
 * "N minutes ago", "N hours ago" or "N days ago" — every count pluralised with
 * `_n()` (R-34). Shared by the header, each card's "Updated …" caption and the
 * "· as of …" caveat on a kept-but-stale figure, so the age reads the same
 * everywhere.
 *
 * @param {number} seconds The age in whole seconds (negative is clamped to 0).
 * @return {string} The age words.
 */
export function ageWords( seconds ) {
	const whole = Math.max( 0, Math.floor( seconds ) );
	if ( whole < 60 ) {
		return __( 'just now', 'voris-privacy-first-analytics' );
	}
	const minutes = Math.floor( whole / 60 );
	if ( minutes < 60 ) {
		return sprintf(
			/* translators: %d: whole minutes since the figures were last updated. */
			_n(
				'%d minute ago',
				'%d minutes ago',
				minutes,
				'voris-privacy-first-analytics'
			),
			minutes
		);
	}
	const hours = Math.floor( minutes / 60 );
	if ( hours < 24 ) {
		return sprintf(
			/* translators: %d: whole hours since the figures were last updated. */
			_n(
				'%d hour ago',
				'%d hours ago',
				hours,
				'voris-privacy-first-analytics'
			),
			hours
		);
	}
	const days = Math.floor( hours / 24 );
	return sprintf(
		/* translators: %d: whole days since the figures were last updated. */
		_n(
			'%d day ago',
			'%d days ago',
			days,
			'voris-privacy-first-analytics'
		),
		days
	);
}

/**
 * "Updated <age>" — the caption under a kept entry and in the header (plan §5
 * "Updated age").
 *
 * @param {number} seconds The age in whole seconds.
 * @return {string} The caption.
 */
export function updatedCaption( seconds ) {
	return sprintf(
		/* translators: %s: how long ago the figures were updated, e.g. "3 minutes ago" or "just now". */
		__( 'Updated %s', 'voris-privacy-first-analytics' ),
		ageWords( seconds )
	);
}

/**
 * "Couldn't refresh · as of <age>" — the caveat a kept-but-stale figure carries
 * when the last attempt to refresh it failed (plan §5).
 *
 * @param {number} seconds The age of the kept figures, in whole seconds.
 * @return {string} The caption.
 */
export function couldntRefreshCaption( seconds ) {
	return sprintf(
		/* translators: %s: how long ago the kept figures were last updated, e.g. "20 minutes ago". */
		__( "Couldn't refresh · as of %s", 'voris-privacy-first-analytics' ),
		ageWords( seconds )
	);
}

// The availability reasons the plugin names itself (D2 removed `not_on_plan`).
export const AVAILABILITY_REASONS = [
	'unavailable_in_privacy_mode',
	'not_enabled',
	'nothing_yet',
];

/**
 * Resolve the single honest state for a served figure.
 *
 * @param {?Object} figure The served figure: `{ available, value, reason }`,
 *                         or `{ state }` for a transport outcome the proxy reports.
 * @return {string} The state token, also used as the rendered `data-state`.
 */
export function resolveState( figure ) {
	if ( ! figure ) {
		return 'loading';
	}
	if ( figure.state ) {
		return figure.state;
	}
	if ( figure.available === true ) {
		return Number( figure.value ) === 0 ? 'zero' : 'value';
	}
	// A figure Voris couldn't load (`couldnt_load`, VOR-1852) shares its code with
	// the whole-card failure state, so it gets its own token: Voris's words, and no
	// card-level Retry.
	if ( figure.reason === 'couldnt_load' ) {
		return 'figure_couldnt_load';
	}
	if ( AVAILABILITY_REASONS.indexOf( figure.reason ) !== -1 ) {
		return figure.reason;
	}
	return 'unknown';
}

// The states whose words are fixed, with no served value to show.
export const FIXED_WORDS = {
	unavailable_in_privacy_mode: () =>
		label( 'availability.reason', 'unavailable_in_privacy_mode' ),
	not_enabled: () => label( 'availability.reason', 'not_enabled' ),
	nothing_yet: () => label( 'availability.reason', 'nothing_yet' ),
	figure_couldnt_load: () => label( 'availability.reason', 'couldnt_load' ),
	loading: () => __( 'Loading…', 'voris-privacy-first-analytics' ),
	off: () =>
		__(
			"Figures from Voris aren't available here right now.",
			'voris-privacy-first-analytics'
		),
	needs_role: () =>
		__(
			'Ask the owner or an admin of your Voris account to restore your role.',
			'voris-privacy-first-analytics'
		),
	couldnt_load: () =>
		__( "Couldn't load this card.", 'voris-privacy-first-analytics' ),
	couldnt_refresh: () =>
		__( "Couldn't refresh", 'voris-privacy-first-analytics' ),
	// Visitors in a privacy mode that keeps no identifiers (VOR-1993); the tile's
	// caption says why and how to count them.
	not_counted: () => __( 'Not counted', 'voris-privacy-first-analytics' ),
};
