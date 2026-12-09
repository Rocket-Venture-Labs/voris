/**
 * The overview's REST client (ADR-A202 D2). It talks only to the
 * plugin's own `voris/v1` proxy routes through `@wordpress/api-fetch`, with
 * core's nonce and root-URL middleware wired from the inlined state — never to
 * Voris directly, and never carrying a Voris credential. The proxy answers:
 *   - a read as `{ status, entry, retry_after }`;
 *   - the plan as `{ read, nudges, fetched_at, stale }` or `{ status: 'reconnect' }`.
 */
import apiFetch from '@wordpress/api-fetch';

// The REST read names are hyphenated; the kept-entry keys use underscores.
const readPath = ( read ) => read.replace( /_/g, '-' );

/**
 * Point api-fetch at this site's REST root and sign every request with the
 * logged-in user's nonce. Called once, as the app mounts.
 *
 * @param {Object} state           The inlined `window.vorisAdmin`.
 * @param {string} state.restRoot  The wp-json root URL.
 * @param {string} state.restNonce The `wp_rest` nonce.
 */
export function configureApi( { restRoot, restNonce } ) {
	if ( restRoot ) {
		apiFetch.use( apiFetch.createRootURLMiddleware( restRoot ) );
	}
	if ( restNonce ) {
		apiFetch.use( apiFetch.createNonceMiddleware( restNonce ) );
	}
}

/**
 * Refresh the plan read.
 *
 * @return {Promise<Object>} `{ read, nudges, fetched_at, stale }` or
 *                           `{ status: 'reconnect' }`.
 */
export function fetchPlan() {
	return apiFetch( { path: '/voris/v1/plan' } );
}

/**
 * Refresh one dashboard read for one window.
 *
 * @param {string} read   The read name (underscored, e.g. `ai_shelf`).
 * @param {string} window The window, or '' for a windowless read.
 * @return {Promise<Object>} `{ status, entry, retry_after }`.
 */
export function fetchRead( read, window = '' ) {
	const base = `/voris/v1/read/${ readPath( read ) }`;
	const path = window
		? `${ base }?window=${ encodeURIComponent( window ) }`
		: base;
	return apiFetch( { path } );
}

/**
 * Run a user-initiated Agent Readiness re-check. The POST carries no body: the
 * route checks the bound site and reads no input (C11).
 *
 * @return {Promise<Object>} `{ status, ... }` — `ran` with the new entry,
 *                           `couldnt_check`, `too_soon`, `failed`, or a shared
 *                           connection outcome (`off`/`reconnect`/`needs_role`).
 */
export function postRecheck() {
	return apiFetch( {
		path: '/voris/v1/agent-readiness/recheck',
		method: 'POST',
	} );
}
