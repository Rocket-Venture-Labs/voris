/**
 * TrackingStep — the body of setup step 3 (AC-S5, AC-X10; spec §7b step 3).
 *
 *  - The tracking tag is a status row, "Waiting for the first event" until the
 *    onboarding read reports `trackingLive`, then "Connected".
 *  - On WooCommerce only, a second row for order and refund reporting, "Waiting for
 *    the first order" until either the plugin's own `store_report_site` fact is set
 *    for the bound site (an order or refund was accepted) or a kept figures read
 *    serves revenue as available — then "Connected". Store reporting never holds the
 *    step: the step is done once the tag is live (decision 16), and done-ness is
 *    computed on the server and reflected through the served steps, not here.
 *  - While the step is open and the tab is visible, the onboarding read is re-read
 *    on the dashboard's own cadence (the shared refresh scheduler), so the tag turns
 *    "Connected" without a reload; "Check again" re-reads at once (the proxy's 60 s
 *    reuse applies). The scheduler lives only as long as this step is open — it
 *    stops on unmount and never polls a hidden tab.
 *  - With tracking switched off in settings the step says so and links to the
 *    Settings tab, and shows no waiting rows.
 */
import { useState, useRef, useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import StatusRow from '../primitives/status-row';
import VorisButton from '../primitives/button';
import { fetchRead } from '../api';
import { createScheduler, TERMINAL_STATUSES } from '../refresh';

// Whether a kept or freshly read onboarding entry reports the tag live.
function tagIsLive( entry ) {
	return !! ( entry && entry.body && entry.body.trackingLive );
}

// The windows a figures read can be kept under.
const FIGURE_WINDOWS = [ '30d', '7d', 'today' ];

// Whether any kept figures entry serves revenue as available — the "or" leg
// that lets store reporting read "Connected" from Voris's own figures.
function revenueServed( entries ) {
	return FIGURE_WINDOWS.some( ( window ) => {
		const body = entries[ `figures_${ window }` ]?.body;
		return !! ( body && body.figures?.revenue?.available === true );
	} );
}

export default function TrackingStep( {
	admin = typeof window !== 'undefined' ? window.vorisAdmin || {} : {},
	fetchOnboarding = () => fetchRead( 'onboarding' ),
	createSchedulerFn = createScheduler,
	doc = typeof document !== 'undefined' ? document : undefined,
	onDone = () => {},
} = {} ) {
	const site = admin.site || {};
	const tracking = !! site.tracking;
	const woocommerce = !! site.woocommerce;
	const storeReported = !! site.storeReported;
	const settingsUrl = site.settingsUrl || '';
	const entries = admin.entries || {};
	const storeConnected = storeReported || revenueServed( entries );

	const [ tagLive, setTagLive ] = useState( () =>
		tagIsLive( entries.onboarding )
	);
	const tagLiveRef = useRef( tagLive );
	tagLiveRef.current = tagLive;

	// The tag went live while the step was open: the step is settled, so the
	// guide moves on without a reload (VOR-2004). A tag live at load says
	// nothing; the step was settled already.
	const wasLive = useRef( tagLive );
	useEffect( () => {
		if ( tagLive && ! wasLive.current ) {
			onDone( 'done' );
		}
		wasLive.current = tagLive;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ tagLive ] );
	// A terminal read answer ends the polling until the app recovers (R-17).
	const terminalRef = useRef( false );
	const schedulerRef = useRef( null );

	// Re-read the onboarding report on the dashboard's cadence while the step is
	// open. The scheduler never fires in a hidden tab and stops the moment the tag
	// is live, a terminal status lands, or the step closes.
	useEffect( () => {
		if ( ! tracking ) {
			return undefined;
		}
		const readOnboarding = async () => {
			let answer;
			try {
				answer = await fetchOnboarding();
			} catch ( e ) {
				return;
			}
			if ( answer && TERMINAL_STATUSES.includes( answer.status ) ) {
				terminalRef.current = true;
				return;
			}
			if ( answer && tagIsLive( answer.entry ) ) {
				setTagLive( true );
			}
		};
		const scheduler = createSchedulerFn( {
			refreshPlan: async () => {},
			refreshCards: readOnboarding,
			shouldStop: () => tagLiveRef.current || terminalRef.current,
			intervalMs: 60 * 1000,
			doc,
		} );
		schedulerRef.current = scheduler;
		scheduler.start();
		return () => scheduler.stop();
		// Mount once per open step: the reader speaks to React through a ref and a
		// functional update, so it never needs re-binding.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ tracking ] );

	const checkAgain = () => {
		if ( schedulerRef.current ) {
			schedulerRef.current.refreshNow();
		}
	};

	if ( ! tracking ) {
		return (
			<div
				className="voris-tracking-step"
				data-testid="voris-tracking-step"
			>
				<p className="voris-tracking-step__off">
					{ __(
						'Tracking is off in Settings.',
						'voris-privacy-first-analytics'
					) }
				</p>
				{ settingsUrl && (
					<a
						className="voris-tracking-step__settings"
						href={ settingsUrl }
					>
						{ __(
							'Go to Settings',
							'voris-privacy-first-analytics'
						) }
					</a>
				) }
			</div>
		);
	}

	return (
		<div className="voris-tracking-step" data-testid="voris-tracking-step">
			<StatusRow
				label={ __( 'Tracking tag', 'voris-privacy-first-analytics' ) }
				detail={ __(
					'Pageviews and Core Web Vitals',
					'voris-privacy-first-analytics'
				) }
				status={ tagLive ? 'connected' : 'waiting' }
			/>
			{ woocommerce && (
				<StatusRow
					label={ __(
						'Order and refund reporting',
						'voris-privacy-first-analytics'
					) }
					detail={ __(
						'Orders and refunds sent as revenue events',
						'voris-privacy-first-analytics'
					) }
					status={ storeConnected ? 'connected' : 'waiting' }
					waitingText={ __(
						'Waiting for the first order',
						'voris-privacy-first-analytics'
					) }
				/>
			) }
			<VorisButton onClick={ checkAgain }>
				{ __( 'Check again', 'voris-privacy-first-analytics' ) }
			</VorisButton>
		</div>
	);
}
