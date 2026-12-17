/**
 * The RocketCart in-place install machine (ADR-A202 D4; AC-R1–R5).
 *
 * It drives the install (not installed) or activation (installed but inactive)
 * through WordPress core's own REST plugins endpoint, which enforces the
 * capabilities. It talks only to `/wp/v2/plugins…` — never to Voris or RocketCart
 * (AC-R5) — and reports each visible phase through `onPhase`, so the card can
 * announce it politely (AC-R2):
 *
 *   - not installed: `POST /wp/v2/plugins { slug, status: inactive }` ("installing"),
 *     then `PUT /wp/v2/plugins/<file> { status: active }` ("activating"), then "done";
 *   - installed, inactive: read the plugin file through a search, then activate it;
 *   - a filesystem-credentials error hands over to WordPress's own install screen
 *     ("fs"); `folder_exists` re-reads and shows the current state; any other install
 *     error is "error"; an activation error is "activate_error", RocketCart left on disk.
 *
 * The whole run is wrapped, so a rejection anywhere — including the search GET that
 * reads the installed plugin's file — lands in "error" with its words rather than
 * throwing out and leaving the card's busy guard stuck (R-25).
 *
 * The plugin file is read from the search answer, never a hard-coded name: RocketCart
 * lives in the `rocketcart/` folder, but the file inside it can be named anything.
 */
import apiFetch from '@wordpress/api-fetch';

export const SLUG = 'rocketcart';

const PLUGINS = '/wp/v2/plugins';
const SEARCH = '/wp/v2/plugins?search=rocketcart';

// The codes core raises when it cannot write to the plugins directory on its own:
// WordPress has to ask for server details on its own install screen (ADR-A202 D4),
// so the card hands over rather than guessing credentials.
const FS_CODES = [
	'fs_unavailable',
	'fs_error',
	'fs_no_plugins_dir',
	'fs_no_root',
	'fs_no_folder',
	'unable_to_connect_to_filesystem',
];

const codeOf = ( err ) =>
	err && typeof err === 'object' && typeof err.code === 'string'
		? err.code
		: '';

const messageOf = ( err ) =>
	err && typeof err === 'object' && typeof err.message === 'string'
		? err.message
		: '';

// The RocketCart plugin object in a search answer, found by its `rocketcart/`
// folder — never by an assumed file name.
function findRocketcart( list ) {
	if ( ! Array.isArray( list ) ) {
		return null;
	}
	return (
		list.find(
			( item ) =>
				item &&
				typeof item.plugin === 'string' &&
				item.plugin.split( '/' )[ 0 ] === SLUG
		) || null
	);
}

// Read the current state after a `folder_exists`: active means the card is done,
// otherwise it offers to activate what is already on disk.
async function currentState( api ) {
	const found = findRocketcart( await api( { path: SEARCH } ) );
	if ( found && found.status === 'active' ) {
		return { phase: 'done' };
	}
	return { phase: 'offer_activate' };
}

/**
 * Run the install/activation flow.
 *
 * @param {Object}                  options           Options.
 * @param {typeof apiFetch}         options.api       The api-fetch function (injectable for tests).
 * @param {boolean}                 options.installed Whether RocketCart is already on disk.
 * @param {(phase: string) => void} options.onPhase   Called with each visible phase.
 * @return {Promise<Object>} `{ phase, message? }`.
 */
export async function runInstall( {
	api = apiFetch,
	installed = false,
	onPhase = () => {},
} = {} ) {
	try {
		let pluginName = null;

		if ( installed ) {
			const found = findRocketcart( await api( { path: SEARCH } ) );
			if ( found && found.status === 'active' ) {
				onPhase( 'done' );
				return { phase: 'done' };
			}
			pluginName = found ? found.plugin : null;
		} else {
			onPhase( 'installing' );
			try {
				const res = await api( {
					path: PLUGINS,
					method: 'POST',
					data: { slug: SLUG, status: 'inactive' },
				} );
				pluginName = res && res.plugin;
			} catch ( err ) {
				const code = codeOf( err );
				if ( FS_CODES.includes( code ) ) {
					onPhase( 'fs' );
					return { phase: 'fs' };
				}
				if ( code === 'folder_exists' ) {
					const state = await currentState( api );
					onPhase( state.phase );
					return state;
				}
				onPhase( 'error' );
				return { phase: 'error', message: messageOf( err ) };
			}
		}

		if ( ! pluginName ) {
			onPhase( 'error' );
			return { phase: 'error', message: '' };
		}

		onPhase( 'activating' );
		try {
			await api( {
				path: `${ PLUGINS }/${ pluginName }`,
				method: 'PUT',
				data: { status: 'active' },
			} );
		} catch ( err ) {
			onPhase( 'activate_error' );
			return { phase: 'activate_error', message: messageOf( err ) };
		}

		onPhase( 'done' );
		return { phase: 'done' };
	} catch ( err ) {
		// A rejection the inner handlers never reached — the installed branch's
		// search GET, or `currentState`'s re-read. We could not look RocketCart up,
		// so offer a retryable error rather than throw out of the run (R-25).
		onPhase( 'error' );
		return { phase: 'error', message: messageOf( err ) };
	}
}
