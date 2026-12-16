/**
 * RocketcartCard (AC-R1–R5; spec §7c; C6; decision 18; ADR-A202 D4).
 *
 * One component for two places: setup step 6 and the dashboard card. On an
 * eligible WooCommerce site, for an administrator who can install plugins, it
 * installs RocketCart in place through WordPress core's own REST plugins endpoint
 * (`install-machine`) — never through Voris or RocketCart (AC-R5) — with two
 * visible, politely announced states, then "RocketCart is active" and a link to
 * connect it. It is hidden for good once RocketCart is active, seen or dismissed;
 * "Not now" posts `rocketcart_dismissed` and hides it for every admin (C6). A user
 * who cannot install plugins is given RocketCart's WordPress.org page (AC-R3).
 *
 * RocketCart is a separate plugin with its own privacy terms — said in every
 * state, including once it is active.
 */
import { useState, useRef } from '@wordpress/element';
import { ExternalLink } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import VorisButton from '../primitives/button';
import { runInstall } from './install-machine';

// RocketCart's WordPress.org listing — the only absolute URL the card names, and
// an allowlisted one. The card names no Voris or RocketCart host.
const WPORG_URL = 'https://wordpress.org/plugins/rocketcart/';

// WordPress's own admin screens, as relative paths resolved under wp-admin: the
// card never hard-codes this site's host.
const ADD_PLUGIN_URL = 'plugin-install.php';
const PLUGINS_URL = 'plugins.php';

// The statuses on which the card offers an action; any other status (active, the
// two "for good" states, ineligible, or none) shows nothing.
const OFFER_STATUSES = [ 'not_installed', 'installed_inactive' ];

export default function RocketcartCard( {
	admin = typeof window !== 'undefined' ? window.vorisAdmin || {} : {},
	api = apiFetch,
	dismissed = false,
	onDismissed,
} = {} ) {
	const rc = admin.rocketcart || {};
	// The dismissed decision is owned by `App` (`dismissed`/`onDismissed`), so step
	// 6 and the dashboard card agree across a view switch in the same page (C6). The
	// local flag covers a standalone render with no parent.
	const [ localDismissed, setLocalDismissed ] = useState( false );
	const [ installedNow, setInstalledNow ] = useState(
		rc.status === 'installed_inactive'
	);
	const [ phase, setPhase ] = useState( null );
	const [ message, setMessage ] = useState( '' );
	const [ dismissError, setDismissError ] = useState( '' );
	const busyRef = useRef( false );

	if (
		localDismissed ||
		dismissed ||
		! OFFER_STATUSES.includes( rc.status )
	) {
		return null;
	}

	const basePhase = installedNow ? 'offer_activate' : 'offer_install';
	const current = phase || basePhase;
	const busy = current === 'installing' || current === 'activating';
	const offering =
		current === 'offer_install' || current === 'offer_activate';
	const showAction = offering || busy;

	// Without the capability the action needs, the card is a plain link to
	// RocketCart's WordPress.org page (AC-R3).
	const canAct = installedNow ? !! rc.can_activate : !! rc.can_install;

	const actionLabel = installedNow
		? __( 'Activate RocketCart', 'voris-privacy-first-analytics' )
		: __(
				'Install and activate RocketCart',
				'voris-privacy-first-analytics'
		  );

	const liveByPhase = {
		installing: __( 'Installing…', 'voris-privacy-first-analytics' ),
		activating: __( 'Activating…', 'voris-privacy-first-analytics' ),
		done: __( 'RocketCart is active', 'voris-privacy-first-analytics' ),
	};
	const liveText = liveByPhase[ current ] || '';

	const start = async () => {
		if ( busyRef.current ) {
			return;
		}
		busyRef.current = true;
		setMessage( '' );
		// The busy guard is released in `finally` only, so any throw — not just the
		// handled ones — frees the button rather than leaving it dead (R-25).
		try {
			const result = await runInstall( {
				api,
				installed: installedNow,
				onPhase: setPhase,
			} );
			if ( result.phase === 'offer_activate' ) {
				setInstalledNow( true );
			}
			setMessage( result.message || '' );
		} finally {
			busyRef.current = false;
		}
	};

	// "Not now" saves the dismissal first, then hides for every admin (C6): a
	// failed post keeps the card and says so, lifting the success to `App` so the
	// dashboard card and step 6 agree in the same page.
	const dismiss = async () => {
		setDismissError( '' );
		try {
			await api( {
				path: '/voris/v1/setup',
				method: 'POST',
				data: { action: 'rocketcart_dismissed' },
			} );
			setLocalDismissed( true );
			if ( onDismissed ) {
				onDismissed();
			}
		} catch ( e ) {
			setDismissError(
				__(
					"Couldn't save that, try again",
					'voris-privacy-first-analytics'
				)
			);
		}
	};

	return (
		<div className="voris-rocketcart" data-testid="voris-rocketcart">
			<p className="voris-rocketcart__lead">
				{ __(
					'Recover abandoned carts. RocketCart emails customers who left items behind.',
					'voris-privacy-first-analytics'
				) }
			</p>

			<div className="voris-rocketcart__live" aria-live="polite">
				{ liveText }
			</div>

			{ current === 'done' && (
				<p className="voris-rocketcart__connect">
					<a href={ rc.connect_url }>
						{ __(
							'Connect RocketCart',
							'voris-privacy-first-analytics'
						) }
					</a>
				</p>
			) }

			{ current === 'fs' && (
				<p className="voris-rocketcart__fs">
					{ __(
						'WordPress needs your server details to install this.',
						'voris-privacy-first-analytics'
					) }{ ' ' }
					<a href={ rc.install_screen_url }>
						{ __(
							'Continue on the install screen',
							'voris-privacy-first-analytics'
						) }
					</a>
				</p>
			) }

			{ current === 'error' && (
				<div className="voris-rocketcart__error" role="alert">
					<p>
						{ message ||
							__(
								'RocketCart could not be installed.',
								'voris-privacy-first-analytics'
							) }
					</p>
					<VorisButton variant="primary" onClick={ start }>
						{ __( 'Try again', 'voris-privacy-first-analytics' ) }
					</VorisButton>{ ' ' }
					<a href={ ADD_PLUGIN_URL }>
						{ __(
							'Install it from Plugins → Add Plugin',
							'voris-privacy-first-analytics'
						) }
					</a>
				</div>
			) }

			{ current === 'activate_error' && (
				<div className="voris-rocketcart__error" role="alert">
					<p>
						{ message ||
							__(
								'RocketCart could not be activated.',
								'voris-privacy-first-analytics'
							) }
					</p>
					<a href={ PLUGINS_URL }>
						{ __(
							'Activate it on the Plugins screen',
							'voris-privacy-first-analytics'
						) }
					</a>
				</div>
			) }

			{ showAction &&
				( canAct ? (
					<div className="voris-rocketcart__actions">
						<VorisButton
							variant="primary"
							onClick={ start }
							aria-disabled={ busy ? true : undefined }
						>
							{ actionLabel }
						</VorisButton>
						{ ! busy && (
							<VorisButton onClick={ dismiss }>
								{ __(
									'Not now',
									'voris-privacy-first-analytics'
								) }
							</VorisButton>
						) }
					</div>
				) : (
					<p className="voris-rocketcart__wporg">
						<ExternalLink href={ WPORG_URL }>
							{ __(
								'View RocketCart on WordPress.org',
								'voris-privacy-first-analytics'
							) }
						</ExternalLink>
					</p>
				) ) }

			{ dismissError && (
				<p className="voris-rocketcart__dismiss-error" role="alert">
					{ dismissError }
				</p>
			) }

			<p className="voris-rocketcart__note">
				{ __(
					'RocketCart is a separate plugin with its own privacy terms.',
					'voris-privacy-first-analytics'
				) }
			</p>
		</div>
	);
}
