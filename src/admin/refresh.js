/**
 * The overview's refresh scheduler (C10, AC-X5). One cycle reads the
 * plan first and fans the card reads out only once it settles. A cycle runs on
 * mount, whenever the tab becomes visible (which is also how a return from
 * Voris billing refreshes), and every five minutes while visible — never in a
 * hidden tab. When a cycle leaves the app in a stopped state (an `off` answer,
 * a reconnect), the timer and the visibility listener are torn down; a manual
 * refresh still fires one more cycle. A stopped scheduler is revived with
 * `resume()` (an in-place connect, "Check again", a return from the reopened
 * guide), which clears the stopped flag and runs a fresh cycle. Only one cycle
 * runs at a time (VOR-1988): an automatic one asked for mid-cycle is skipped,
 * and one the user asks for runs once, after the running cycle. The clock and
 * `document` are injectable so the behaviour can be driven with fake timers and
 * a mocked visibility state.
 */

const VISIBLE_INTERVAL_MS = 5 * 60 * 1000;

// The statuses a read can answer that leave no more work for a scheduler to do:
// a step reader (or the overview) stops polling the moment it sees one, rather
// than hammering the proxy every cycle while off, reconnecting or role-blocked.
export const TERMINAL_STATUSES = [
	'off',
	'reconnect',
	'needs_role',
	'invalid',
	'not_connected',
];

export function createScheduler( {
	refreshPlan,
	refreshCards,
	shouldStop = () => false,
	intervalMs = VISIBLE_INTERVAL_MS,
	doc = typeof document !== 'undefined' ? document : undefined,
} ) {
	let timer = null;
	let stopped = false;
	// The cycle now running, and a manual refresh waiting for it (VOR-1988).
	let running = null;
	let queued = null;

	const isVisible = () => doc.visibilityState === 'visible';

	async function runCycle() {
		await refreshPlan();
		if ( shouldStop() ) {
			stop();
			return;
		}
		await refreshCards();
		if ( shouldStop() ) {
			stop();
		}
	}

	// One cycle at a time: asked for while one is running (the tab turning
	// visible during load, the timer), it shares the running cycle instead of
	// starting a second plan read and card fan-out beside it.
	function cycle() {
		if ( ! running ) {
			running = runCycle().finally( () => {
				running = null;
			} );
		}
		return running;
	}

	// A cycle the user asked for (Refresh, Retry, a period switch, "Check
	// again"): run now, or, while one is running, once more after it, so what
	// changed meanwhile (the period, the off panel) is still read. Repeated asks
	// share that one follow-up.
	function requestCycle() {
		if ( ! running ) {
			return cycle();
		}
		if ( ! queued ) {
			const next = () => {
				queued = null;
				return doc.hidden ? undefined : cycle();
			};
			queued = running.then( next, next );
		}
		return queued;
	}

	// A cycle driven by the timer or by the tab becoming visible: never in a
	// hidden tab, never once stopped.
	async function autoCycle() {
		if ( stopped || doc.hidden ) {
			return;
		}
		await cycle();
	}

	function startTimer() {
		stopTimer();
		if ( ! stopped && isVisible() ) {
			timer = setInterval( () => {
				autoCycle();
			}, intervalMs );
		}
	}

	function stopTimer() {
		if ( timer !== null ) {
			clearInterval( timer );
			timer = null;
		}
	}

	function onVisibilityChange() {
		if ( stopped ) {
			return;
		}
		if ( isVisible() ) {
			autoCycle();
			startTimer();
		} else {
			stopTimer();
		}
	}

	async function start() {
		doc.addEventListener( 'visibilitychange', onVisibilityChange );
		await autoCycle();
		startTimer();
	}

	function stop() {
		stopped = true;
		stopTimer();
		doc.removeEventListener( 'visibilitychange', onVisibilityChange );
	}

	// Revive a stopped scheduler: clear the stopped flag so the cycle, the timer
	// and the visibility listener all run again, then run a fresh cycle (after
	// the running one, when one is still going). Without the reset every gate
	// would still read `stopped`.
	async function resume() {
		stopped = false;
		doc.addEventListener( 'visibilitychange', onVisibilityChange );
		if ( ! doc.hidden ) {
			await requestCycle();
		}
		startTimer();
	}

	// A user-initiated refresh (the header's Refresh, or "Check again" on the
	// off panel): one cycle, even after the scheduler has stopped itself.
	async function refreshNow() {
		if ( doc.hidden ) {
			return;
		}
		await requestCycle();
	}

	return { start, stop, resume, refreshNow };
}
