/**
 * AiStep — the body of setup step 5 (AC-S7; C2; spec §7b step 5, §10c).
 *
 *  - The cold-start suggestion funnel, from the served `GET analytics/ai-setup`
 *    read's `suggested.state`: "N questions suggested" with "Review in Voris"
 *    (`ready`, `count` questions), "Suggestions ready by <ready_at>" (`pending`;
 *    "Suggested questions are on the way." when it has no `ready_at`, VOR-1135),
 *    "Suggestions are paused." (`paused`, Voris's own words: since VOR-1135 it also
 *    covers a site Voris couldn't read or with site reading off) or a link to add
 *    questions in Voris (`none`). An unknown state falls back to the neutral line
 *    (C9), never the raw code.
 *  - Once the site tracks questions, the count of tracked questions and either
 *    "First results by <expected_at>" (a pending question's next check) or "First
 *    results are in" (a question whose first results have arrived). Tracking one
 *    question completes the step (the plugin's own observed fact, computed
 *    server-side from the ai-setup read).
 *  - The organisation's shared question pool ("N of M questions used across your
 *    account", from `allowance.questions { used, allowance }`) and the plan's AI
 *    engines by name (`allowance.engines`, through the shared copy list).
 *  - "Review in Voris" / "Add questions in Voris" open the host-pinned app root
 *    (`links.aiVisibility`, F-10) in a new tab. "Skip for now" posts `ai_skipped`
 *    to the setup route. Nothing here runs a scan (§10c).
 *
 * The read is re-read on the dashboard's own cadence while the step is open and
 * the tab is visible (the shared refresh scheduler, the pattern step 3 uses), so
 * the step keeps up without a reload; it never polls a hidden tab and stops once
 * a question is tracked. All dates are shown in UTC, as the overview's cards do.
 */
import { useState, useRef, useEffect } from '@wordpress/element';
import { ExternalLink } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import StatusRow from '../primitives/status-row';
import VorisButton from '../primitives/button';
import { label, neutralLine } from '../copy/codes';
import { userLocale } from '../locale';
import { fetchRead } from '../api';
import { createScheduler, TERMINAL_STATUSES } from '../refresh';

// The only host the plugin ever links to for AI visibility (F-10).
const APP_HOST = 'https://app.voris.ai/';

function isAppUrl( url ) {
	return 'string' === typeof url && 0 === url.indexOf( APP_HOST );
}

// A served ISO 8601 instant as a short date ("18 Nov"): day then month, in the
// WordPress user's locale (R-34), and in UTC because Voris serves these instants
// in UTC (as the overview's cards show them).
function formatDate( iso ) {
	if ( ! iso ) {
		return '';
	}
	const date = new Date( iso );
	if ( isNaN( date.getTime() ) ) {
		return '';
	}
	const day = new Intl.DateTimeFormat( userLocale(), {
		day: 'numeric',
		timeZone: 'UTC',
	} ).format( date );
	const month = new Intl.DateTimeFormat( userLocale(), {
		month: 'short',
		timeZone: 'UTC',
	} ).format( date );
	return `${ day } ${ month }`;
}

// Whether a served body reports at least one tracked question (the fact that
// completes step 5, so the reader need not keep polling).
function hasTracked( body ) {
	return !! ( body && Array.isArray( body.tracked ) && body.tracked.length );
}

// The single first-results line for the tracked questions: a pending question's
// date comes first ("First results by <date>"), else an arrived question ("First
// results are in."), else a paused one.
function firstResultsLine( tracked ) {
	const pending = tracked.find(
		( q ) =>
			q.first_results &&
			q.first_results.state === 'pending' &&
			q.expected_at
	);
	if ( pending ) {
		return sprintf(
			/* translators: %s: a short UTC date such as "18 Nov". */
			__( 'First results by %s', 'voris-privacy-first-analytics' ),
			formatDate( pending.expected_at )
		);
	}
	const arrived = tracked.find(
		( q ) => q.first_results && q.first_results.state === 'arrived'
	);
	if ( arrived ) {
		return label( 'ai_setup.first_results', 'arrived' );
	}
	const paused = tracked.find(
		( q ) => q.first_results && q.first_results.state === 'paused'
	);
	if ( paused ) {
		return label( 'ai_setup.first_results', 'paused' );
	}
	return '';
}

export default function AiStep( {
	admin = typeof window !== 'undefined' ? window.vorisAdmin || {} : {},
	fetchAiSetup = () => fetchRead( 'ai-setup' ),
	apiPost = apiFetch,
	createSchedulerFn = createScheduler,
	doc = typeof document !== 'undefined' ? document : undefined,
	onDone = () => {},
} = {} ) {
	const links = admin.links || {};
	const aiUrl = isAppUrl( links.aiVisibility ) ? links.aiVisibility : '';
	const entries = admin.entries || {};

	const [ body, setBody ] = useState(
		() => ( entries.ai_setup && entries.ai_setup.body ) || null
	);
	const [ skipped, setSkipped ] = useState( false );
	const [ error, setError ] = useState( '' );

	const trackedRef = useRef( hasTracked( body ) );
	trackedRef.current = hasTracked( body );

	// A question became tracked while the step was open: the step is settled, so
	// the guide moves on without a reload (VOR-2004). Questions tracked at load
	// say nothing; the step was settled already.
	const isTracked = hasTracked( body );
	const wasTracked = useRef( isTracked );
	useEffect( () => {
		if ( isTracked && ! wasTracked.current ) {
			onDone( 'done' );
		}
		wasTracked.current = isTracked;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ isTracked ] );
	// A terminal read answer (off, reconnect, needs_role, invalid, not_connected)
	// ends the polling: there is nothing more to read until the app recovers
	// (R-17).
	const terminalRef = useRef( false );

	// Re-read ai-setup on the dashboard's cadence while the step is open and the
	// tab is visible. The scheduler never fires in a hidden tab and stops once a
	// question is tracked (the step is then done), a terminal status lands, or the
	// step closes.
	useEffect( () => {
		const readAiSetup = async () => {
			let answer;
			try {
				answer = await fetchAiSetup();
			} catch ( e ) {
				return;
			}
			if ( answer && TERMINAL_STATUSES.includes( answer.status ) ) {
				terminalRef.current = true;
				return;
			}
			if ( answer && answer.entry && answer.entry.body ) {
				setBody( answer.entry.body );
			}
		};
		const scheduler = createSchedulerFn( {
			refreshPlan: async () => {},
			refreshCards: readAiSetup,
			shouldStop: () => trackedRef.current || terminalRef.current,
			intervalMs: 60 * 1000,
			doc,
		} );
		scheduler.start();
		return () => scheduler.stop();
		// Mount once per open step: the reader speaks to React through a ref and a
		// functional update, so it never needs re-binding.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const skip = async () => {
		setError( '' );
		try {
			await apiPost( {
				path: '/voris/v1/setup',
				method: 'POST',
				data: { action: 'ai_skipped' },
			} );
			setSkipped( true );
			// The server now serves step 5 skipped; the guide moves on in place.
			onDone( 'skipped' );
		} catch ( e ) {
			setError(
				__(
					"Couldn't save that, try again",
					'voris-privacy-first-analytics'
				)
			);
		}
	};

	const suggested = ( body && body.suggested ) || {};
	const tracked = body && Array.isArray( body.tracked ) ? body.tracked : [];
	const allowance = ( body && body.allowance ) || {};
	const questions = allowance.questions || null;
	const engines = Array.isArray( allowance.engines ) ? allowance.engines : [];
	// Name the known engines; summarise any the copy list does not carry with the
	// neutral line once, after the names, never once per unknown engine (C9, N-10).
	const knownEngineNames = engines
		.map( ( code ) => label( 'ai_shelf.engine', code ) )
		.filter( Boolean );
	const hasUnknownEngine = engines.some(
		( code ) => ! label( 'ai_shelf.engine', code )
	);
	const engineNames = (
		hasUnknownEngine
			? [ ...knownEngineNames, neutralLine() ]
			: knownEngineNames
	).join( ', ' );

	return (
		<div className="voris-ai-step" data-testid="voris-ai-step">
			<div className="voris-ai-step__suggested">
				{ renderSuggested( suggested, aiUrl ) }
			</div>

			{ tracked.length > 0 && (
				<div className="voris-ai-step__tracked">
					<StatusRow
						label={ sprintf(
							/* translators: %d: the number of questions Voris tracks for this site. */
							_n(
								'%d question tracked',
								'%d questions tracked',
								tracked.length,
								'voris-privacy-first-analytics'
							),
							tracked.length
						) }
						detail={ firstResultsLine( tracked ) }
						status="connected"
					/>
				</div>
			) }

			{ questions && (
				<p className="voris-ai-step__allowance">
					{ sprintf(
						/* translators: 1: the number of questions used, 2: the plan's question allowance. */
						__(
							'%1$d of %2$d questions used across your account',
							'voris-privacy-first-analytics'
						),
						questions.used,
						questions.allowance
					) }
				</p>
			) }

			{ engineNames && (
				<p className="voris-ai-step__engines">
					{ sprintf(
						/* translators: %s: a comma-separated list of AI engine names. */
						__(
							'Engines on your plan: %s',
							'voris-privacy-first-analytics'
						),
						engineNames
					) }
				</p>
			) }

			{ skipped ? (
				<p className="voris-ai-step__skipped">
					{ __(
						'You skipped this step. You can start AI visibility in Voris any time.',
						'voris-privacy-first-analytics'
					) }
				</p>
			) : (
				<VorisButton variant="secondary" onClick={ skip }>
					{ __( 'Skip for now', 'voris-privacy-first-analytics' ) }
				</VorisButton>
			) }

			{ error && (
				<p
					className="voris-ai-step__error"
					role="alert"
					aria-live="assertive"
				>
					{ error }
				</p>
			) }
		</div>
	);
}

// The suggestion funnel, by `suggested.state`.
function renderSuggested( suggested, aiUrl ) {
	const state = suggested.state;

	if ( 'ready' === state ) {
		const count = suggested.count || 0;
		return (
			<>
				<p className="voris-ai-step__suggested-count">
					{ sprintf(
						/* translators: %d: the number of questions Voris suggests tracking. */
						_n(
							'%d question suggested',
							'%d questions suggested',
							count,
							'voris-privacy-first-analytics'
						),
						count
					) }
				</p>
				{ aiUrl && (
					<ExternalLink
						className="voris-ai-step__review"
						href={ aiUrl }
					>
						{ __(
							'Review in Voris',
							'voris-privacy-first-analytics'
						) }
					</ExternalLink>
				) }
			</>
		);
	}

	if ( 'pending' === state ) {
		// No `ready_at` while Voris reads the site or has a reading queued
		// (VOR-1135): Voris's own words, with no time.
		if ( ! suggested.ready_at ) {
			return (
				<p className="voris-ai-step__suggested-pending">
					{ label( 'ai_setup.suggested', 'pending' ) }
				</p>
			);
		}
		return (
			<p className="voris-ai-step__suggested-pending">
				{ sprintf(
					/* translators: %s: a short UTC date such as "18 Nov". */
					__(
						'Suggestions ready by %s',
						'voris-privacy-first-analytics'
					),
					formatDate( suggested.ready_at )
				) }
			</p>
		);
	}

	if ( 'paused' === state ) {
		return (
			<p className="voris-ai-step__suggested-paused">
				{ label( 'ai_setup.suggested', 'paused' ) }
			</p>
		);
	}

	if ( 'none' === state ) {
		return (
			aiUrl && (
				<ExternalLink className="voris-ai-step__add" href={ aiUrl }>
					{ __(
						'Add questions in Voris',
						'voris-privacy-first-analytics'
					) }
				</ExternalLink>
			)
		);
	}

	// A state the copy list does not carry (C9): the neutral line, never the raw
	// code.
	return (
		<p className="voris-ai-step__suggested-unknown">
			{ neutralLine() }
			{ aiUrl && ' ' }
			{ aiUrl && (
				<ExternalLink href={ aiUrl }>
					{ __( 'Open Voris', 'voris-privacy-first-analytics' ) }
				</ExternalLink>
			) }
		</p>
	);
}
