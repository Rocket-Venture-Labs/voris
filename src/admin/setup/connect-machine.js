/**
 * The device-flow heartbeat for step 1 (ADR-ACH003, ADR-ACH004, ADR-A107). It is
 * the imperative engine behind `AccountStep`: it begins a device authorization,
 * shows the approval affordance, and polls the `voris_connect_check` ajax endpoint
 * at the server-advertised cadence until the token mints — then reports
 * `connected`. It mirrors the plain `assets/js/connect.js` on the Settings tab,
 * but speaks to React through an `onChange` callback instead of the DOM.
 *
 * Two rules it must not break:
 *  - It polls the FULL advertised window: it keeps going past ten minutes, until
 *    the runtime `expires_at` the server handed back (ADR-A107) — never a fixed
 *    client cap. The clock is injectable so a simulated one can prove this.
 *  - A TERMINAL outcome (`denied`, `expired`, `revoked`, `reconnect`, `needs_role`)
 *    stops the heartbeat; a transient `error` keeps it going.
 *
 * It holds no secret: it never sees the device code (the server keeps that), only
 * the user code and the Voris-hosted connect URL the approval affordance shows.
 */

export function createConnectMachine( {
	post,
	now = () => Math.floor( Date.now() / 1000 ),
	onChange = () => {},
	onConnected = () => {},
	openWindow = ( url ) => {
		try {
			window.open( url, '_blank', 'noopener' );
		} catch ( e ) {}
	},
} ) {
	let state = {
		phase: 'idle',
		userCode: '',
		connectUrl: '',
		expiresAt: 0,
		trackingLive: false,
	};
	let interval = 5;
	let timer = null;
	let stopped = false;

	// When the server advertises no `expires_at` (0 or missing), fall back to a
	// bounded window so the poll loop always has a real stop instead of running
	// forever (ADR-A107). Set at or above the device-code TTL so an owner who is
	// still waiting to approve is never cut off early.
	const FALLBACK_WINDOW = 1800;

	function emit( next ) {
		state = { ...state, ...next };
		onChange( state );
	}

	function clearTimer() {
		if ( timer !== null ) {
			clearTimeout( timer );
			timer = null;
		}
	}

	// Schedule the next poll, unless the device code has passed the runtime window
	// it was granted (ADR-A107). The stop is the served `expiresAt`, never a cap.
	// `ignoreExpiry` skips that stop for a post-approval bind (`confirming`): once
	// the owner has approved, the approval-window deadline no longer applies and
	// must not cancel a connection the server is actively binding.
	function scheduleNext( seconds, { ignoreExpiry = false } = {} ) {
		if ( ! ignoreExpiry && state.expiresAt && now() >= state.expiresAt ) {
			emit( { phase: 'expired' } );
			return;
		}
		const delay = Math.max( 1, seconds || interval );
		timer = setTimeout( poll, delay * 1000 );
	}

	async function poll() {
		if ( stopped ) {
			return;
		}
		let data;
		try {
			data = await post( 'voris_connect_check' );
		} catch ( e ) {
			data = { status: 'error' };
		}
		if ( stopped ) {
			return;
		}
		data = data || {};
		const status = data.status;

		if ( status === 'connected' ) {
			// Still binding / attesting: keep polling, do not finish or reload.
			// The owner has already approved, so the device-code expiry window no
			// longer applies — never let it cancel a bind the server is completing.
			if ( data.confirming ) {
				emit( { phase: 'confirming' } );
				scheduleNext( interval, { ignoreExpiry: true } );
				return;
			}
			emit( { phase: 'connected', trackingLive: !! data.tracking_live } );
			onConnected();
			return;
		}

		if ( status === 'pending' ) {
			if ( data.interval ) {
				interval = data.interval; // slow_down: the server already added 5s.
			}
			emit( {
				phase: 'pending',
				expiresAt:
					data.expires_at ||
					state.expiresAt ||
					now() + FALLBACK_WINDOW,
			} );
			scheduleNext( data.retry_after || interval ); // unavailable waits retry_after.
			return;
		}

		if ( status === 'error' ) {
			emit( { phase: 'error' } );
			scheduleNext( interval );
			return;
		}

		// denied / expired / revoked / reconnect / needs_role: known terminal
		// outcomes stop the heartbeat, with no further poll.
		if (
			[
				'denied',
				'expired',
				'revoked',
				'reconnect',
				'needs_role',
			].includes( status )
		) {
			emit( { phase: status } );
			return;
		}

		// Unknown or missing status (e.g. an empty or malformed success body): treat
		// it as a transient hiccup and keep polling, rather than stranding the step on
		// a dead, undefined phase.
		emit( { phase: 'error' } );
		scheduleNext( interval );
	}

	// Start a fresh device authorization.
	async function begin() {
		stopped = false;
		clearTimer();
		emit( { phase: 'starting' } );

		let data;
		try {
			data = await post( 'voris_connect_begin' );
		} catch ( e ) {
			data = null;
		}
		if ( stopped ) {
			return;
		}
		if ( ! data || ! data.ok || ! data.connect_url ) {
			emit( { phase: 'begin_failed' } );
			return;
		}

		interval = data.interval || 5;
		emit( {
			phase: 'pending',
			userCode: data.user_code || '',
			connectUrl: data.connect_url,
			expiresAt: data.expires_at || now() + FALLBACK_WINDOW,
			trackingLive: false,
		} );

		// Best-effort convenience only (VOR-299): the approval link is the reliable
		// route, so a blocked pop-up strands nothing.
		openWindow( data.connect_url );

		scheduleNext( interval );
	}

	// Resume an in-flight device code without re-minting one, then poll. On the
	// first paint (VOR-298) it re-shows the approval affordance (pending). With
	// `confirming`, it resumes the SAME request as already-approved, carrying no
	// code, link or validity, so a `needs_role` re-check never re-shows the spent
	// code (N-09).
	function resume( pending, { confirming = false } = {} ) {
		stopped = false;
		clearTimer();
		interval = 5;
		emit( {
			phase: confirming ? 'confirming' : 'pending',
			userCode: pending.userCode || '',
			connectUrl: pending.connectUrl || '',
			expiresAt: pending.expiresAt || now() + FALLBACK_WINDOW,
			trackingLive: false,
		} );
		scheduleNext( interval );
	}

	function stop() {
		stopped = true;
		clearTimer();
	}

	return { begin, resume, stop };
}
