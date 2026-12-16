/**
 * Voris admin overview — build entry.
 *
 * Mounts the overview app on `#voris-app` from the inlined
 * `window.vorisAdmin` state, so the first paint comes from kept figures with
 * zero Voris calls. The mount is guarded, so the entry loads without error on
 * any admin page where the root element or the state is absent.
 */
import { createRoot } from '@wordpress/element';
import App from './app';
import { FullscreenGuard } from './setup/fullscreen';
import './tokens.css';
import './primitives/primitives.css';
import './dashboard/layout.css';
import './setup/setup.css';
import './setup/setup-layout.css';

const root = document.getElementById( 'voris-app' );

if ( root && window.vorisAdmin ) {
	createRoot( root ).render(
		<FullscreenGuard>
			<App admin={ window.vorisAdmin } />
		</FullscreenGuard>
	);
}
