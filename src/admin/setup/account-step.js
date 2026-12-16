/**
 * AccountStep — the body of setup step 1 (AC-S3, spec §7b step 1). It drives the
 * same device flow the Settings tab's `connect.js` does, but in React: it calls
 * the SAME admin-ajax endpoints (`voris_connect_begin` / `_check`) with
 * `window.vorisAdmin.connectNonce` and `ajaxUrl`, through `createConnectMachine`.
 *
 *  - Two ways in, one flow. "Create your account" and "I already have one" both
 *    begin the same device authorization and open the same Voris page (which
 *    handles sign-up and sign-in); only the words differ.
 *  - It shows the user code and a focusable approval link (new tab), plus how long
 *    the request is valid, counted down each minute off the runtime `expires_at`.
 *  - Every outcome is said plainly: a declined, expired or revoked request offers
 *    "Get a new request" rather than waiting silently; `needs_role` shows the role
 *    words; an ended connection (set by Voris) reopens the step saying so.
 *  - On `connected` the step turns done and the card reads start (`onConnected`).
 *
 * Status changes are announced in a polite live region; problems are assertive.
 * The approval link is host-pinned to the Voris app, and the device code is never
 * in the DOM — only the user code, which is meant to be shown.
 */
import { useState, useEffect, useRef } from '@wordpress/element';
import { ExternalLink } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import VorisButton from '../primitives/button';
import { createConnectMachine } from './connect-machine';

const APP_HOST = 'https://app.voris.ai/';

function isAppUrl( url ) {
	return typeof url === 'string' && url.indexOf( APP_HOST ) === 0;
}

function minutesLeft( expiresAt ) {
	if ( ! expiresAt ) {
		return 0;
	}
	return Math.max(
		0,
		Math.ceil( ( expiresAt - Math.floor( Date.now() / 1000 ) ) / 60 )
	);
}

// The polite-region status for a connecting phase, or '' when there is none.
function statusWords( phase, trackingLive ) {
	switch ( phase ) {
		case 'starting':
			return __( 'Starting…', 'voris-privacy-first-analytics' );
		case 'pending':
			return __(
				'Waiting for you to approve this in Voris.',
				'voris-privacy-first-analytics'
			);
		case 'confirming':
			return __(
				'Finishing connecting…',
				'voris-privacy-first-analytics'
			);
		case 'connected':
			return trackingLive
				? __(
						'Connected. Voris is receiving data from this site.',
						'voris-privacy-first-analytics'
				  )
				: __(
						'Connected. Waiting for the first event…',
						'voris-privacy-first-analytics'
				  );
		default:
			return '';
	}
}

// The assertive-region alert for a problem phase, or '' when there is none.
function alertWords( phase ) {
	switch ( phase ) {
		case 'denied':
			return __(
				'Connection was declined in Voris.',
				'voris-privacy-first-analytics'
			);
		case 'expired':
			return __(
				'The connection request expired.',
				'voris-privacy-first-analytics'
			);
		case 'revoked':
			return __(
				'That connection is no longer valid.',
				'voris-privacy-first-analytics'
			);
		case 'reconnect':
			return __(
				'Your connection to Voris ended. Connect again.',
				'voris-privacy-first-analytics'
			);
		case 'needs_role':
			return __(
				'This connection needs an owner or admin of the Voris workspace. Restore that role in Voris, then try again.',
				'voris-privacy-first-analytics'
			);
		case 'begin_failed':
			return __(
				'Could not start the connection. Please try again.',
				'voris-privacy-first-analytics'
			);
		case 'error':
			return __(
				'Could not reach Voris just now. Retrying…',
				'voris-privacy-first-analytics'
			);
		default:
			return '';
	}
}

// Phases that stopped on a dead request and want a fresh one.
const RESTARTABLE = [
	'denied',
	'expired',
	'revoked',
	'reconnect',
	'begin_failed',
];

// The phase the step opens in: an ended connection asks to connect again, an
// in-flight device code resumes its approval, otherwise the two ways in.
function openingPhase( connectionEnded, pending ) {
	if ( connectionEnded ) {
		return 'connection_ended';
	}
	return pending ? 'pending' : 'idle';
}

export default function AccountStep( {
	admin = typeof window !== 'undefined' ? window.vorisAdmin || {} : {},
	onConnected = () => {},
	autoStart = null,
	createMachine = createConnectMachine,
} = {} ) {
	const { connectNonce, ajaxUrl, pending } = admin;
	const connectionEnded = !! admin.connectionEnded;

	const [ state, setState ] = useState( () => ( {
		phase: openingPhase( connectionEnded, pending ),
		userCode: pending ? pending.userCode || '' : '',
		connectUrl: pending ? pending.connectUrl || '' : '',
		expiresAt: pending ? pending.expiresAt || 0 : 0,
		trackingLive: false,
	} ) );
	// The welcome screen's two buttons hand their choice over (`autoStart`), so
	// the request they started shows here as if it was begun on this step.
	const startsNow = !! autoStart && ! pending && ! connectionEnded;
	const [ entryMode, setEntryMode ] = useState(
		startsNow ? autoStart : null
	);
	const [ , setTick ] = useState( 0 );
	const machineRef = useRef( null );
	// Re-entry guard: a synchronous flag so a fast double-click of a start button
	// cannot mint a second device code before `starting` re-renders and disables it.
	const busyRef = useRef( false );

	// Build the ajax poster once, from the localized nonce + endpoint.
	useEffect( () => {
		const poster = ( action ) => {
			const body = new URLSearchParams();
			body.set( 'action', action );
			body.set( 'nonce', connectNonce || '' );
			return fetch( ajaxUrl || '', {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded',
				},
				body: body.toString(),
			} )
				.then( ( r ) => r.json() )
				.then( ( res ) => ( res && res.data ) || {} );
		};

		const machine = createMachine( {
			post: poster,
			onChange: setState,
			onConnected,
		} );
		machineRef.current = machine;

		// Resume an in-flight device code from the first paint (VOR-298), unless the
		// connection was ended by Voris — then the owner starts a fresh request.
		if ( pending && pending.userCode && ! connectionEnded ) {
			machine.resume( pending );
		} else if ( startsNow ) {
			machine.begin();
		}

		return () => machine.stop();
		// Mount once: the machine speaks to React through setState and refs.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Count the "Valid for N more minutes" down each minute while a request is live.
	useEffect( () => {
		if ( state.phase !== 'pending' && state.phase !== 'confirming' ) {
			return undefined;
		}
		const id = setInterval( () => setTick( ( n ) => n + 1 ), 60 * 1000 );
		return () => clearInterval( id );
	}, [ state.phase ] );

	// Keep the re-entry guard in step with the machine: busy while a request is in
	// flight, free again once it settles (so a failed attempt can be retried).
	useEffect( () => {
		busyRef.current =
			state.phase === 'starting' ||
			state.phase === 'pending' ||
			state.phase === 'confirming';
	}, [ state.phase ] );

	const begin = ( mode ) => {
		if ( busyRef.current ) {
			return;
		}
		busyRef.current = true;
		setEntryMode( mode );
		if ( machineRef.current ) {
			machineRef.current.begin();
		}
	};

	// `needs_role` is terminal, but the owner can restore their role in Voris and
	// re-poll the SAME request (no fresh code): resume confirming polls
	// `voris_connect_check` again without re-showing the spent code, its link or
	// "Valid for …" (R-26, N-09).
	const recheckRole = () => {
		if ( machineRef.current ) {
			machineRef.current.resume( {}, { confirming: true } );
		}
	};

	const status = statusWords( state.phase, state.trackingLive );
	const alert = alertWords( state.phase );
	const live = state.phase === 'pending' || state.phase === 'confirming';
	const minutes = minutesLeft( state.expiresAt );

	return (
		<div className="voris-account-step">
			{ state.phase === 'connection_ended' && (
				<p className="voris-account-step__ended">
					{ __(
						'Your connection to Voris ended. Connect again.',
						'voris-privacy-first-analytics'
					) }
				</p>
			) }

			{ ( state.phase === 'idle' ||
				state.phase === 'connection_ended' ) && (
				<div className="voris-account-step__ways">
					<VorisButton
						variant="primary"
						onClick={ () => begin( 'create' ) }
					>
						{ __(
							'Create your account',
							'voris-privacy-first-analytics'
						) }
					</VorisButton>
					<VorisButton onClick={ () => begin( 'existing' ) }>
						{ __(
							'I already have one',
							'voris-privacy-first-analytics'
						) }
					</VorisButton>
				</div>
			) }

			{ entryMode === 'create' && live && (
				<p className="voris-account-step__create-note">
					{ __(
						"You'll create your account on Voris's own page, then come back here.",
						'voris-privacy-first-analytics'
					) }
				</p>
			) }

			{ live && (
				<div className="voris-account-step__approve">
					{ isAppUrl( state.connectUrl ) && (
						<ExternalLink href={ state.connectUrl }>
							{ __(
								'Approve this connection in Voris',
								'voris-privacy-first-analytics'
							) }
						</ExternalLink>
					) }
					{ state.userCode && (
						<p className="voris-account-step__code">
							{ sprintf(
								/* translators: %s: the user code to enter on the Voris approval page. */
								__(
									'Your code: %s',
									'voris-privacy-first-analytics'
								),
								state.userCode
							) }
						</p>
					) }
					{ minutes > 0 && (
						<p className="voris-account-step__valid">
							{ sprintf(
								/* translators: %d: whole minutes the connection request stays valid. */
								_n(
									'Valid for %d more minute',
									'Valid for %d more minutes',
									minutes,
									'voris-privacy-first-analytics'
								),
								minutes
							) }
						</p>
					) }
				</div>
			) }

			{ RESTARTABLE.indexOf( state.phase ) !== -1 && (
				<VorisButton
					variant="primary"
					onClick={ () => begin( entryMode || 'existing' ) }
				>
					{ __(
						'Get a new request',
						'voris-privacy-first-analytics'
					) }
				</VorisButton>
			) }

			{ state.phase === 'needs_role' && (
				<VorisButton variant="primary" onClick={ recheckRole }>
					{ __( 'Check again', 'voris-privacy-first-analytics' ) }
				</VorisButton>
			) }

			<div
				className="voris-account-step__status"
				data-testid="voris-connect-status"
				aria-live="polite"
			>
				{ status }
			</div>
			<div
				className="voris-account-step__alert"
				data-testid="voris-connect-alert"
				role="alert"
				aria-live="assertive"
			>
				{ alert }
			</div>
		</div>
	);
}
