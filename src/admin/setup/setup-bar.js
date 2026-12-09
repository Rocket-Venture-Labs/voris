/**
 * SetupBar — the controls at the top right of the welcome and setup screens
 * (VOR-2004). It names the connected site once an account is connected and
 * holds the one way out of where the owner is: "Exit setup" in full screen
 * (back to the normal wp-admin page), "Full screen" to return to it, and
 * "Back to dashboard" on a guide reopened from the dashboard (R-22). It renders
 * nothing when it has nothing to show.
 */
import { __, sprintf } from '@wordpress/i18n';
import VorisBadge from '../primitives/badge';
import VorisButton from '../primitives/button';

export default function SetupBar( {
	connectedDomain = '',
	fullscreen = null,
	onBackToDashboard = null,
} ) {
	const canExit = !! ( fullscreen && fullscreen.active );
	const canEnter = !! (
		fullscreen &&
		fullscreen.available &&
		! fullscreen.active
	);

	if ( ! connectedDomain && ! canExit && ! canEnter && ! onBackToDashboard ) {
		return null;
	}

	return (
		<div className="voris-setup-bar">
			{ connectedDomain && (
				<VorisBadge tone="ok">
					{ sprintf(
						/* translators: %s: the connected site's domain, e.g. "mystore.example". */
						__( '%s connected', 'voris-privacy-first-analytics' ),
						connectedDomain
					) }
				</VorisBadge>
			) }
			{ onBackToDashboard && (
				<VorisButton variant="secondary" onClick={ onBackToDashboard }>
					{ __(
						'Back to dashboard',
						'voris-privacy-first-analytics'
					) }
				</VorisButton>
			) }
			{ /* One button that swaps its words, so keyboard focus stays on it
			     as wp-admin's chrome comes and goes. */ }
			{ ( canExit || canEnter ) && (
				<VorisButton
					variant="tertiary"
					onClick={ canExit ? fullscreen.exit : fullscreen.enter }
				>
					{ canExit
						? __( 'Exit setup', 'voris-privacy-first-analytics' )
						: __( 'Full screen', 'voris-privacy-first-analytics' ) }
				</VorisButton>
			) }
		</div>
	);
}
