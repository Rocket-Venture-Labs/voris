/**
 * Full-screen setup (VOR-2004). While setup is unfinished the plugin's own page
 * may take the whole window: the server prints a small head script, on the
 * overview tab only, that puts `voris-setup-fullscreen` on `<html>` before the
 * first paint, and the stylesheet hides wp-admin's chrome under that class.
 * This module is the way out and back: "Exit setup" removes the class and
 * remembers the choice in this browser (nothing is stored on the server), and
 * "Full screen" puts it back. Leaving setup for the dashboard always clears it.
 *
 * Storage can be unavailable (private mode, blocked storage): every access is
 * guarded, and the page then simply forgets the choice on the next load.
 */
import { useState, useCallback, Component } from '@wordpress/element';

export const FULLSCREEN_CLASS = 'voris-setup-fullscreen';
export const EXIT_KEY = 'vorisSetupChrome';

function root() {
	return typeof document !== 'undefined' ? document.documentElement : null;
}

function remember( exited ) {
	try {
		if ( exited ) {
			window.localStorage.setItem( EXIT_KEY, '1' );
		} else {
			window.localStorage.removeItem( EXIT_KEY );
		}
	} catch ( e ) {
		// Storage is unavailable: the choice lasts for this page view only.
	}
}

/**
 * Whether the page is in full-screen setup right now.
 *
 * @return {boolean} True when `<html>` carries the full-screen class.
 */
export function isFullscreen() {
	const el = root();
	return !! el && el.classList.contains( FULLSCREEN_CLASS );
}

/**
 * Drop full screen without touching the remembered choice (used when setup
 * hands over to the dashboard).
 */
export function clearFullscreen() {
	const el = root();
	if ( el ) {
		el.classList.remove( FULLSCREEN_CLASS );
	}
}

/**
 * The full-screen state for the setup screens.
 *
 * @param {boolean} available Whether this page load may go full screen at all
 *                            (first-run setup only).
 * @return {{active: boolean, available: boolean, exit: Function, enter: Function, clear: Function}} The state and its controls.
 */
export function useFullscreen( available ) {
	const [ active, setActive ] = useState(
		() => !! available && isFullscreen()
	);

	const exit = useCallback( () => {
		clearFullscreen();
		remember( true );
		setActive( false );
	}, [] );

	const enter = useCallback( () => {
		const el = root();
		if ( el ) {
			el.classList.add( FULLSCREEN_CLASS );
		}
		remember( false );
		setActive( true );
	}, [] );

	const clear = useCallback( () => {
		clearFullscreen();
		setActive( false );
	}, [] );

	return { active, available: !! available, exit, enter, clear };
}

/**
 * Wraps the app so a screen that fails to render never keeps the window: the
 * owner would be left with no wp-admin menu and no way out, as "Exit setup"
 * lives in the screen that failed. On an error it drops full screen and renders
 * nothing, so wp-admin's own page, with its tabs, is back.
 */
export class FullscreenGuard extends Component {
	constructor( props ) {
		super( props );
		this.state = { failed: false };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch() {
		clearFullscreen();
	}

	render() {
		return this.state.failed ? null : this.props.children;
	}
}
