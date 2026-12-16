/**
 * The overview app shell. It mounts the guide or the dashboard by
 * `opensOn`, wires the REST client and the refresh scheduler, and renders the
 * honest panels Voris can put the screen into. The guide and the dashboard
 * cards are later tasks; here they are empty mount points, so
 * nothing fake is shown while the shell, the header and the panels are real.
 *
 * The scheduler reads the plan first and only then the cards (ADR-A202 D2).
 * An `off` answer shows the off panel and stops the timers; `needs_role` shows
 * the role panel; a `reconnect` on the plan read returns to the guide in its
 * "connection ended" state. Switching period never loads a page — it re-renders
 * the kept window and asks for a refresh of that window.
 */
import { useState, useRef, useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import HonestState from './primitives/honest-state';
import VorisButton from './primitives/button';
import Notices from './notices';
import Header from './header';
import Guide from './setup/guide';
import Welcome from './setup/welcome';
import { useFullscreen } from './setup/fullscreen';
import FinishSettingUp from './setup/finish-setting-up';
import RocketcartCard from './rocketcart/rocketcart-card';
import Usage from './dashboard/usage';
import KeyFigures from './dashboard/key-figures';
import RevenueCard from './dashboard/revenue-card';
import AiShelf, { windowForPeriod } from './dashboard/ai-shelf';
import ReadinessCard from './dashboard/readiness-card';
import { configureApi, fetchPlan, fetchRead, postRecheck } from './api';
import { createScheduler } from './refresh';

const DEFAULT_PERIOD = '30d';

// The dashboard reads and the windows each one serves (the store's own map,
// minus `onboarding`, which belongs to the guide). A read with no windows is
// windowless; a windowed read falls back to its narrowest window when the chosen
// period is one it does not serve: the AI shelf has no "today", so Today shows
// its last 7 days (founder decision F-2).
const READ_WINDOWS = {
	figures: [ 'today', '7d', '30d' ],
	revenue: [ 'today', '7d', '30d' ],
	ai_shelf: [ '7d', '30d' ],
	agent_readiness: [],
	plans: [],
	ai_setup: [],
};

function pickWindow( windows, period ) {
	if ( ! windows.length ) {
		return '';
	}
	return windows.includes( period ) ? period : windows[ 0 ];
}

// Wrap the inlined entries for the app's state, honouring each row's served
// `last_status` (R-04 client): a row the server last failed to refresh opens as
// "couldn't refresh" (figures kept) or "couldn't load" (nothing kept), never as a
// stale value shown as fresh. A row with no `last_status` is a genuine kept read.
export function wrapEntries( raw ) {
	const out = {};
	Object.keys( raw || {} ).forEach( ( key ) => {
		const entry = raw[ key ] || null;
		const failed = !! ( entry && entry.last_status === 'failed' );
		const hasBody = !! ( entry && entry.body );
		let status = 'kept';
		if ( failed ) {
			status = hasBody ? 'couldnt_refresh' : 'couldnt_load';
		}
		out[ key ] = { entry, status };
	} );
	return out;
}

/**
 * Fold one card's read answer into the entries map, touching only that card
 * (AC: a failed card never replaces another card's kept entry). A failure
 * keeps the prior entry as "couldn't refresh", or reads as "couldn't load"
 * when there was none.
 *
 * @param {Object} entries The current entries map.
 * @param {string} key     The card's key (`read` or `read_window`).
 * @param {Object} answer  `{ status, entry }` from the proxy.
 * @return {Object} The next entries map.
 */
export function applyAnswer( entries, key, answer ) {
	const prev = entries[ key ] || {};
	if ( answer.status === 'fresh' || answer.status === 'kept' ) {
		return {
			...entries,
			[ key ]: {
				entry: answer.entry || prev.entry || null,
				status: answer.status,
			},
		};
	}
	if ( answer.status === 'failed' ) {
		const kept = answer.entry || prev.entry || null;
		return {
			...entries,
			[ key ]: {
				entry: kept,
				status: kept ? 'couldnt_refresh' : 'couldnt_load',
			},
		};
	}
	// A malformed window Voris would not serve: the card could not load (R-34).
	if ( answer.status === 'invalid' ) {
		return {
			...entries,
			[ key ]: { entry: null, status: 'couldnt_load' },
		};
	}
	return entries;
}

function Dashboard( {
	admin,
	figuresCard,
	revenueCard,
	aiShelfCard,
	readinessCard,
	period,
	connected,
	onConnected,
	onOpenStep,
	onRecheck,
	onRetry,
	rocketcartDismissed,
	onRocketcartDismissed,
} ) {
	// The key figures card leads; the Revenue & refunds card follows on a
	// WooCommerce store (it hides itself otherwise), then the AI shelf card, then
	// the Agent Readiness card (every site, store or not), then the RocketCart
	// card, which shows only for an eligible WooCommerce site that has not
	// installed, seen or dismissed RocketCart. More cards land in later tasks.
	return (
		<div
			className="voris-dashboard"
			data-testid="voris-dashboard"
			// Focus lands here when the guide hands over, so a keyboard user
			// starts on the dashboard and not at the top of wp-admin.
			tabIndex={ -1 }
		>
			<KeyFigures
				card={ figuresCard }
				period={ period }
				admin={ admin }
				connected={ connected }
				onConnected={ onConnected }
				onRetry={ onRetry }
			/>
			{ connected && (
				<RevenueCard
					card={ revenueCard }
					period={ period }
					admin={ admin }
					onRetry={ onRetry }
				/>
			) }
			{ connected && (
				<div className="voris-dashboard__pair">
					<AiShelf
						card={ aiShelfCard }
						period={ period }
						admin={ admin }
						onOpenStep={ onOpenStep }
						onRetry={ onRetry }
					/>
					<ReadinessCard
						card={ readinessCard }
						admin={ admin }
						onRecheck={ onRecheck }
						onRetry={ onRetry }
					/>
				</div>
			) }
			<RocketcartCard
				admin={ admin }
				dismissed={ rocketcartDismissed }
				onDismissed={ onRocketcartDismissed }
			/>
		</div>
	);
}

function OffPanel( { fullDashboardUrl, onCheckAgain } ) {
	return (
		<div className="voris-panel" data-state="off">
			<HonestState
				figure={ { state: 'off' } }
				fullDashboardUrl={ fullDashboardUrl }
			/>
			<VorisButton onClick={ onCheckAgain }>
				{ __( 'Check again', 'voris-privacy-first-analytics' ) }
			</VorisButton>
		</div>
	);
}

function RolePanel( { onCheckAgain } ) {
	return (
		<div className="voris-panel" data-state="needs_role">
			<HonestState figure={ { state: 'needs_role' } } />
			<VorisButton onClick={ onCheckAgain }>
				{ __( 'Check again', 'voris-privacy-first-analytics' ) }
			</VorisButton>
		</div>
	);
}

// The gated entries drop on an `off` answer so the switched-off panel never
// flashes a stale figure; the windowless `onboarding` entry is not gated and
// survives (it feeds the setup guide, not the dashboard).
function dropGatedEntries( entries ) {
	const next = {};
	Object.keys( entries ).forEach( ( key ) => {
		if ( key === 'onboarding' ) {
			next[ key ] = entries[ key ];
		}
	} );
	return next;
}

// The minimal local step transitions the app applies while a route is not
// serving a recomputed step model: step 1 turns done on an in-place connect, and
// steps 1 (its ended state), 3 and 5 reopen on an in-page reconnect. The server
// stays the source of truth and recomputes the whole model on the next load.
function setStepState( steps, ids, state ) {
	return steps.map( ( step ) =>
		ids.includes( step.id ) ? { ...step, state } : step
	);
}

export default function App( { admin = window.vorisAdmin } ) {
	const [ view, setView ] = useState(
		admin.opensOn === 'guide' ? 'guide' : 'dashboard'
	);
	const [ connectionEnded, setConnectionEnded ] = useState(
		!! admin.connectionEnded
	);
	// A site-ID install that never connected an account (F-9) opens on the
	// dashboard but holds no credential: the key figures card shows step 1's
	// connect controls and no read runs until the owner connects. The flag is
	// absent for a normal connected site, so default to connected.
	const [ connected, setConnected ] = useState( admin.connected !== false );
	const [ guideStep, setGuideStep ] = useState( null );
	// A first-run site with no account opens on the welcome screen (VOR-2004):
	// the guide it would open on has step 1 open, nothing in flight, no ended
	// connection and no saved site ID (a site that sends data by its site ID
	// keeps the guide). Its two buttons hand their choice to step 1
	// (`autoStart`).
	const [ welcome, setWelcome ] = useState(
		() =>
			admin.opensOn === 'guide' &&
			! admin.connectionEnded &&
			! admin.pending &&
			! ( admin.site && admin.site.siteIdSaved ) &&
			( admin.steps || [] ).some(
				( step ) =>
					step.id === 1 && step.applies && step.state === 'open'
			)
	);
	const [ autoStart, setAutoStart ] = useState( null );
	// First-run setup: the page opened on the guide and has not handed over to
	// the dashboard yet. Once it has, a reopened guide behaves like one reopened
	// from the dashboard (VOR-2004).
	const [ handedOver, setHandedOver ] = useState( false );
	const firstRun = admin.opensOn === 'guide' && ! handedOver;
	// First-run setup may take the whole window; "Exit setup" is the way out.
	const fullscreen = useFullscreen( firstRun );
	const [ panel, setPanel ] = useState( null );
	const [ period, setPeriod ] = useState( DEFAULT_PERIOD );
	const [ plan, setPlan ] = useState( admin.plan );
	// The step model shown in the guide. It starts from the server's inlined
	// steps and takes only the minimal in-place transitions below; the server
	// recomputes the whole model on the next load (no step rule lives here).
	const [ steps, setSteps ] = useState( () => admin.steps || [] );
	// The "Finish setting up" list, held as state so a dismissal can take a step
	// out of it in the same page (N-07); the server recomputes it on the next load.
	const [ finish, setFinish ] = useState( () => admin.finish || [] );
	const [ entries, setEntries ] = useState( () =>
		wrapEntries( admin.entries )
	);
	// RocketCart's "Not now" decision, lifted here so the dashboard card and the
	// guide's step 6 agree in the same page without a reload (C6).
	const [ rocketcartDismissed, setRocketcartDismissed ] = useState( false );

	const periodRef = useRef( period );
	periodRef.current = period;
	const stopRef = useRef( false );
	const schedulerRef = useRef( null );
	// Set when the owner leaves the guide for the dashboard: focus follows.
	const focusDashboardRef = useRef( false );
	useEffect( () => {
		if ( view !== 'dashboard' || ! focusDashboardRef.current ) {
			return;
		}
		focusDashboardRef.current = false;
		const el = document.querySelector( '.voris-app .voris-dashboard' );
		if ( el ) {
			el.focus();
		}
	}, [ view ] );

	const goReconnect = () => {
		stopRef.current = true;
		setConnectionEnded( true );
		// Drop the previous connection's figures so the old site's numbers never
		// show through the guide or a later dashboard (§6, R-06).
		setEntries( {} );
		setWelcome( false );
		// Drop the ended account's plan too, so no ended plan, usage, notice or
		// billing link shows in the guide or on the dashboard (§6, N-03).
		setPlan( {} );
		// Step 1 reopens in its ended state and step 3 re-checks; step 5 reopens
		// only if it was done — a skipped step 5 stays skipped, as the server keeps
		// `ai_skipped` (R-20, N-08).
		setSteps( ( prev ) =>
			prev.map( ( step ) => {
				if ( step.id === 1 || step.id === 3 ) {
					return { ...step, state: 'open' };
				}
				if ( step.id === 5 && step.state === 'done' ) {
					return { ...step, state: 'open' };
				}
				return step;
			} )
		);
		setView( 'guide' );
	};

	const refreshPlan = async () => {
		let res;
		try {
			res = await fetchPlan();
		} catch ( e ) {
			return;
		}
		if ( res && res.status === 'reconnect' ) {
			goReconnect();
			return;
		}
		// The header's age comes from the plan answer's own served `fetched_at`
		// (and `stale`), never the clock (R-09): a failed refresh keeps the last
		// contact's time, so it reads "Couldn't refresh · as of …".
		setPlan( res );
	};

	const refreshCards = async () => {
		const current = periodRef.current;
		// The reads resolve in network order. A terminal outcome this cycle
		// (off / needs_role / reconnect) is authoritative, so once one fires a
		// later-resolving reusable read must not clobber its panel or re-add a
		// figure it dropped. This cycle-local flag gates the ordinary branch.
		let halted = false;
		await Promise.all(
			Object.keys( READ_WINDOWS ).map( async ( read ) => {
				const window = pickWindow( READ_WINDOWS[ read ], current );
				let answer;
				try {
					answer = await fetchRead( read, window );
				} catch ( e ) {
					answer = { status: 'failed', entry: null };
				}
				if ( answer.status === 'off' ) {
					halted = true;
					stopRef.current = true;
					// Clear the gated figures and keep the off panel until a
					// later cycle succeeds (R-21): no stale number shows.
					setEntries( ( prev ) => dropGatedEntries( prev ) );
					setPanel( 'off' );
					return;
				}
				if ( answer.status === 'needs_role' ) {
					halted = true;
					setPanel( 'needs_role' );
					return;
				}
				if ( answer.status === 'reconnect' ) {
					halted = true;
					goReconnect();
					return;
				}
				// A terminal outcome already won this cycle (above): never
				// overwrite its panel or re-add an entry it dropped.
				if ( halted ) {
					return;
				}
				// A good read clears any lingering off / needs-role panel (R-08).
				if ( answer.status === 'fresh' || answer.status === 'kept' ) {
					setPanel( null );
				}
				const key = window ? `${ read }_${ window }` : read;
				setEntries( ( prev ) => applyAnswer( prev, key, answer ) );
			} )
		);
	};

	useEffect( () => {
		configureApi( admin );
		const scheduler = createScheduler( {
			refreshPlan,
			refreshCards,
			shouldStop: () => stopRef.current,
		} );
		schedulerRef.current = scheduler;
		if ( admin.opensOn !== 'guide' && connected ) {
			scheduler.start();
		}
		return () => scheduler.stop();
		// Mount once: the callbacks read state through refs and functional
		// updates, so they never need to be re-bound.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const changePeriod = ( next ) => {
		periodRef.current = next;
		setPeriod( next );
		// A site with no account connection (F-9) runs no read and never opens the
		// guide: switching period only re-renders the connect card (R-07).
		if ( connected && schedulerRef.current ) {
			schedulerRef.current.refreshNow();
		}
	};

	const manualRefresh = () => {
		// F-9: Refresh makes no read either (R-07).
		if ( connected && schedulerRef.current ) {
			schedulerRef.current.refreshNow();
		}
	};

	// "Check again" on the off or needs-role panel: revive the scheduler and run a
	// fresh cycle. The panel stays until a read succeeds (R-08, R-21).
	const checkAgain = () => {
		stopRef.current = false;
		if ( schedulerRef.current ) {
			schedulerRef.current.resume();
		}
	};

	// A user-initiated Agent Readiness re-check (C11). On `ran` the kept entry is
	// replaced with the fresh result (so the card re-renders with the new score);
	// a shared connection outcome switches panels as the card reads do. The answer
	// is handed back so the card can announce `couldnt_check`/`too_soon`/`failed`
	// while keeping the last good result. Nothing here schedules a re-check.
	const recheck = async () => {
		let answer;
		try {
			answer = await postRecheck();
		} catch ( e ) {
			answer = { status: 'failed', retry_after: 0 };
		}
		if ( answer.status === 'off' ) {
			stopRef.current = true;
			// Drop the gated figures, exactly as a card read's `off` does, so no
			// stale number shows through the off panel or reappears later (R-21).
			setEntries( ( prev ) => dropGatedEntries( prev ) );
			setPanel( 'off' );
			return answer;
		}
		if ( answer.status === 'needs_role' ) {
			setPanel( 'needs_role' );
			return answer;
		}
		if ( answer.status === 'reconnect' ) {
			goReconnect();
			return answer;
		}
		if ( answer.status === 'ran' && answer.entry ) {
			setEntries( ( prev ) =>
				applyAnswer( prev, 'agent_readiness', {
					status: 'fresh',
					entry: answer.entry,
				} )
			);
		}
		return answer;
	};

	// Retry from a card in its "couldn't refresh" state: run the app's refresh —
	// revive a stopped scheduler, or run one cycle on a live one.
	const retry = () => {
		if ( ! connected || ! schedulerRef.current ) {
			return;
		}
		if ( stopRef.current ) {
			stopRef.current = false;
			schedulerRef.current.resume();
		} else {
			schedulerRef.current.refreshNow();
		}
	};

	// Reopen the guide from a live dashboard (the footer button, "Finish setting
	// up", a card's prompt). The dashboard is hidden, so its scheduler pauses; the
	// reopened guide carries a "Back to dashboard" control (R-22).
	const reopenGuide = ( id ) => {
		setGuideStep( id );
		setView( 'guide' );
		if ( connected && ! connectionEnded && schedulerRef.current ) {
			schedulerRef.current.stop();
		}
	};

	const openGuideAt = ( id ) => reopenGuide( id );

	// RocketCart's "Not now" succeeded: record the dismissal, mark step 6 skipped
	// and drop it from "Finish setting up", so the guide and the dashboard card
	// agree in the same page without a reload (C6, N-07).
	const dismissRocketcart = () => {
		setRocketcartDismissed( true );
		setSteps( ( prev ) => setStepState( prev, [ 6 ], 'skipped' ) );
		setFinish( ( prev ) => prev.filter( ( id ) => id !== 6 ) );
	};

	// A step's own action succeeded (plan continued, privacy reviewed, AI
	// skipped): the server now serves that step settled, so the guide shows the
	// same in place and the dashboard's "Finish setting up" drops it.
	const onStepDone = ( id, state ) => {
		setSteps( ( prev ) => setStepState( prev, [ id ], state ) );
		setFinish( ( prev ) => prev.filter( ( step ) => step !== id ) );
	};

	// The welcome screen's two buttons: move to the steps page, where step 1
	// starts the chosen connection at once.
	const startConnecting = ( mode ) => {
		setAutoStart( mode );
		setWelcome( false );
	};

	// The welcome screen's "See the setup steps": the steps page with step 1
	// open and nothing started.
	const browseSteps = () => {
		setAutoStart( null );
		setWelcome( false );
	};

	// Setup is finished and the owner asks for the dashboard: leave full screen
	// and start the reads a guide-first load never started.
	const openDashboard = () => {
		fullscreen.clear();
		setHandedOver( true );
		focusDashboardRef.current = true;
		setView( 'dashboard' );
		if ( connected && schedulerRef.current ) {
			schedulerRef.current.resume();
		}
	};

	const backToDashboard = () => {
		focusDashboardRef.current = true;
		setView( 'dashboard' );
		// Only a connected site resumes reads; an F-9 site runs none (R-07, R-22).
		if ( connected && schedulerRef.current ) {
			schedulerRef.current.resume();
		}
	};

	// Step 1 connected the account in place (R-11). Step 1 is now done, so the
	// guide opens the next open step. A guide-first install stays in the guide; a
	// connected or F-9 dashboard install (re)starts the card reads and shows the
	// dashboard without a reload.
	const onConnected = () => {
		stopRef.current = false;
		setConnectionEnded( false );
		setConnected( true );
		setSteps( ( prev ) => setStepState( prev, [ 1 ], 'done' ) );
		if ( firstRun ) {
			return;
		}
		setView( 'dashboard' );
		if ( schedulerRef.current ) {
			schedulerRef.current.resume();
		}
	};

	if ( view === 'guide' ) {
		// A guide reopened from the dashboard can return to it, an F-9 site
		// included; the guide the app opens on, or the one a reconnect returns to,
		// cannot. Connectedness is checked only before resuming reads (R-22).
		const canReturn = ! connectionEnded && ! firstRun;
		if ( welcome ) {
			return (
				<div className="voris-app voris-setup">
					<Welcome
						admin={ admin }
						steps={ steps }
						fullscreen={ fullscreen }
						onStart={ startConnecting }
						onBrowse={ browseSteps }
					/>
				</div>
			);
		}
		// The connected site, named once step 1 is done: the domain Voris
		// serves for the connection, else the one this site is bound to.
		const stepOneDone = steps.some(
			( step ) => step.id === 1 && step.state === 'done'
		);
		const boundDomain =
			( plan && plan.read && plan.read.site && plan.read.site.domain ) ||
			( admin.site && ( admin.site.domain || admin.site.host ) ) ||
			'';
		return (
			<div className="voris-app voris-setup">
				<Guide
					steps={ steps }
					links={ admin.links }
					admin={ { ...admin, plan } }
					connectionEnded={ connectionEnded }
					requestedStep={ guideStep }
					autoStart={ autoStart }
					onConnected={ onConnected }
					onStepDone={ onStepDone }
					onBackToDashboard={
						canReturn ? backToDashboard : undefined
					}
					onOpenDashboard={
						firstRun && ! connectionEnded
							? openDashboard
							: undefined
					}
					fullscreen={ fullscreen }
					connectedDomain={
						stepOneDone && connected && ! connectionEnded
							? boundDomain
							: ''
					}
					rocketcartDismissed={ rocketcartDismissed }
					onRocketcartDismissed={ dismissRocketcart }
				/>
			</div>
		);
	}

	if ( panel === 'off' ) {
		return (
			<div className="voris-app">
				<OffPanel
					fullDashboardUrl={ admin.links.openFull }
					onCheckAgain={ checkAgain }
				/>
			</div>
		);
	}

	if ( panel === 'needs_role' ) {
		return (
			<div className="voris-app">
				<RolePanel onCheckAgain={ checkAgain } />
			</div>
		);
	}

	// The key figures card for the chosen period; it names its own served range
	// as its period line.
	const figuresCard = entries[ `figures_${ period }` ];
	// The Revenue & refunds card for the same window; it follows the picker.
	const revenueCard = entries[ `revenue_${ period }` ];
	// The AI shelf has no "today" window: Today reads its last 7 days (F-2).
	const aiShelfCard = entries[ `ai_shelf_${ windowForPeriod( period ) }` ];
	// Agent Readiness is windowless — the site's most recent score.
	const readinessCard = entries.agent_readiness;

	const servedDomain =
		( plan && plan.read && plan.read.site && plan.read.site.domain ) || '';
	const host = ( admin.site && admin.site.host ) || '';
	const connectedDomain =
		servedDomain && servedDomain !== host ? servedDomain : '';

	// The plan-state notices, straight from the plan read's `nudges`, most severe
	// first. They render only here, at the top of the dashboard, and inside step 2
	// of the guide — nowhere else in wp-admin (AC-X11).
	const nudges = ( plan && plan.nudges ) || [];

	return (
		<div className="voris-app voris-overview">
			<Notices notices={ nudges } />
			<Header
				period={ period }
				onPeriodChange={ changePeriod }
				onRefresh={ manualRefresh }
				updatedAt={ ( plan && plan.fetched_at ) || 0 }
				stale={ !! ( plan && plan.stale ) }
				fullDashboardUrl={ admin.links.openFull }
				connectedDomain={ connectedDomain }
			/>
			<FinishSettingUp steps={ finish } onOpenStep={ openGuideAt } />
			<Usage plan={ plan } />
			<Dashboard
				admin={ admin }
				figuresCard={ figuresCard }
				revenueCard={ revenueCard }
				aiShelfCard={ aiShelfCard }
				readinessCard={ readinessCard }
				period={ period }
				connected={ connected }
				onConnected={ onConnected }
				onOpenStep={ openGuideAt }
				onRecheck={ recheck }
				onRetry={ retry }
				rocketcartDismissed={ rocketcartDismissed }
				onRocketcartDismissed={ dismissRocketcart }
			/>
			<VorisButton onClick={ () => reopenGuide( null ) }>
				{ __( 'Reopen setup guide', 'voris-privacy-first-analytics' ) }
			</VorisButton>
		</div>
	);
}
