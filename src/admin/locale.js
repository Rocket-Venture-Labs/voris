/**
 * The BCP 47 locale the dashboard formats numbers and dates in: the WordPress
 * user's own locale (`get_user_locale()`, as `nl-NL`), inlined by
 * `Voris_Admin_State::build()` as `window.vorisAdmin.locale`. Every
 * `Intl.NumberFormat` and `Intl.DateTimeFormat` in `src/admin` reads it through
 * this one helper, so a Dutch admin sees "1.234" and a French admin "18 nov."
 * the way their WordPress is set, not the browser's own guess (R-34).
 *
 * It returns `undefined` when the field is absent (an older inlined state, or a
 * test), so `Intl` falls back to the runtime default — the previous behaviour.
 * It also returns `undefined`, rather than a tag `Intl` would reject, for a
 * WordPress locale that carries a variant `Intl` cannot parse (`pt_PT_ao90` →
 * `pt-PT-ao90`): such a tag made every `Intl` formatter throw and, with no error
 * boundary, blanked the whole screen (N-01). The guard tries the whole tag,
 * then its language-region part, then gives up.
 *
 * @return {string|undefined} The locale tag, or undefined.
 */
export function userLocale() {
	const raw =
		typeof window !== 'undefined' &&
		window.vorisAdmin &&
		typeof window.vorisAdmin.locale === 'string'
			? window.vorisAdmin.locale
			: '';
	return canonicalLocale( raw );
}

// Whether `Intl` accepts a tag at all (it throws a RangeError otherwise).
function intlAccepts( tag ) {
	try {
		Intl.getCanonicalLocales( tag );
		return true;
	} catch ( e ) {
		return false;
	}
}

/**
 * A BCP 47 tag `Intl` accepts, or `undefined`. The whole tag is tried first; if
 * `Intl` rejects it (an unparseable variant), its `ll-RR` language-region part
 * is tried; if that too is rejected, nothing is returned so `Intl` falls back to
 * the runtime default instead of throwing.
 *
 * @param {string} raw The inlined locale tag.
 * @return {string|undefined} An acceptable tag, or undefined.
 */
function canonicalLocale( raw ) {
	if ( ! raw ) {
		return undefined;
	}
	if ( intlAccepts( raw ) ) {
		return raw;
	}
	const llRR = raw.split( '-' ).slice( 0, 2 ).join( '-' );
	if ( llRR !== raw && intlAccepts( llRR ) ) {
		return llRR;
	}
	return undefined;
}
