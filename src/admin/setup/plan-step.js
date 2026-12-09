/**
 * PlanStep — the body of setup step 2 (AC-S4, AC-P2; spec §7a, §10c).
 *
 *  - The current plan and the trial days left, read from the plan read
 *    (`admin.plan.read`), and the plan-state notices (the `<Notices>`, the
 *    same component the dashboard shows at its top).
 *  - One PlanTile per served catalog plan (`GET analytics/plans`), in served
 *    order — nothing is added and Scale never appears. A monthly/annual toggle
 *    (`aria-pressed`) switches the served price. Free reads "Free"; a tile whose
 *    price is null shows "Prices are shown in Voris" and no price. Prices come
 *    only from Voris, formatted and never computed. "Final price at checkout"
 *    sits with the `priced.basis` words.
 *  - `planChosen` marks the chosen tile "Starts <date>"; the current plan is
 *    marked "Current plan".
 *  - "Choose in Voris" opens the owner's Voris billing page (the plan read's
 *    host-pinned `upgrade.url`, F-10) in a new tab — nothing is bought in
 *    WordPress, no checkout or card element anywhere. "Continue on the trial"
 *    (or "Continue on Free") posts `plan_continued` to the setup route.
 *  - When the plans read is off or failed (no served plans), the step shows "See
 *    plans in Voris" and no tiles.
 *
 * The browser never sends a `country`: the plans read's path carries no query,
 * and the country is added server-side.
 */
import { useState, useEffect } from '@wordpress/element';
import { ExternalLink } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import PlanTile from '../primitives/plan-tile';
import VorisButton from '../primitives/button';
import Usage from '../dashboard/usage';
import Notices from '../notices';
import { label } from '../copy/codes';
import { userLocale } from '../locale';
import { fetchPlan } from '../api';

// The only host the plugin ever links to for billing (F-10).
const APP_HOST = 'https://app.voris.ai/';

// The plans read, windowless and without a query: the country is added
// server-side, never by the browser (C5, AC-X8).
const PLANS_PATH = '/voris/v1/read/plans';

const DAY_MS = 24 * 60 * 60 * 1000;

// The whole days left in an active trial, or null when there is no trial.
function trialDaysLeft( trial ) {
	if ( ! trial || ! trial.active || ! trial.endsAt ) {
		return null;
	}
	const ms = new Date( trial.endsAt ).getTime() - Date.now();
	return ms <= 0 ? 0 : Math.ceil( ms / DAY_MS );
}

// A served plan's limits in one line: events a month, sites and history.
function formatLimits( limits ) {
	if ( ! limits ) {
		return '';
	}
	const num = ( n ) => new Intl.NumberFormat( userLocale() ).format( n );
	const parts = [];
	if ( limits.events_per_month ) {
		parts.push(
			sprintf(
				/* translators: %s: the number of events a month the plan allows. */
				__( '%s events/mo', 'voris-privacy-first-analytics' ),
				num( limits.events_per_month )
			)
		);
	}
	if ( limits.max_sites ) {
		parts.push(
			sprintf(
				/* translators: %s: the number of sites the plan allows. */
				_n(
					'%s site',
					'%s sites',
					limits.max_sites,
					'voris-privacy-first-analytics'
				),
				num( limits.max_sites )
			)
		);
	}
	if ( limits.max_retention_days ) {
		parts.push(
			sprintf(
				/* translators: %s: the number of days of history the plan keeps. */
				_n(
					'%s day of history',
					'%s days of history',
					limits.max_retention_days,
					'voris-privacy-first-analytics'
				),
				num( limits.max_retention_days )
			)
		);
	}
	return parts.join( ' · ' );
}

// The served start date of a chosen plan, in the visitor's locale.
function formatDate( iso ) {
	return new Date( iso ).toLocaleDateString();
}

function isAppUrl( url ) {
	return 'string' === typeof url && 0 === url.indexOf( APP_HOST );
}

export default function PlanStep( {
	admin = typeof window !== 'undefined' ? window.vorisAdmin || {} : {},
	apiPost = apiFetch,
	apiGet = apiFetch,
	fetchPlanState = fetchPlan,
	doc = typeof document !== 'undefined' ? document : undefined,
	onDone = () => {},
} = {} ) {
	// The plan shown. It follows the app's live `plan` prop (never a stale
	// snapshot taken once at mount, N-02), overlaid by the step's own fresher
	// read when it has one. That read runs from `/voris/v1/plan` once on mount
	// when nothing is inlined yet — so a step 2 reached by connecting in place
	// still shows the plan, the trial and the billing link (N-02, R-11) — and
	// again whenever the tab returns to visible while the step is open, so a plan
	// chosen or paid in Voris shows in place on return (R-12, §7a "upgrades
	// unlock in place"). The step only mounts while it is open, so the listener's
	// lifetime is exactly the step's open time.
	const [ fetched, setFetched ] = useState( null );
	const planData = fetched || admin.plan || {};
	const hasPlan = !! ( planData.read && planData.read.plan );

	useEffect( () => {
		const readPlan = async () => {
			let res;
			try {
				res = await fetchPlanState();
			} catch ( e ) {
				return;
			}
			// A reconnect answer is the app's to handle, not the step's.
			if ( res && res.status !== 'reconnect' ) {
				setFetched( res );
			}
		};
		// Nothing inlined (just connected in place): read the plan once so the
		// step is not left blank; otherwise follow the app's prop until a return.
		if ( ! hasPlan ) {
			readPlan();
		}
		if ( ! doc ) {
			return undefined;
		}
		const onVisible = () => {
			if ( doc.visibilityState === 'visible' ) {
				readPlan();
			}
		};
		doc.addEventListener( 'visibilitychange', onVisible );
		return () => doc.removeEventListener( 'visibilitychange', onVisible );
		// Mount once per open step: the reader speaks to React through a
		// functional update, so it never needs re-binding.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );
	const read = planData.read || {};
	const nudges = planData.nudges || [];
	const currentPlan = read.plan || '';
	const currentPlanName = read.planName || '';
	const trial = read.trial || {};
	const planChosen = read.planChosen || null;
	const billingUrl = isAppUrl( read.upgrade && read.upgrade.url )
		? read.upgrade.url
		: '';

	const [ catalog, setCatalog ] = useState(
		( admin.entries && admin.entries.plans && admin.entries.plans.body ) ||
			null
	);
	const [ billingInterval, setBillingInterval ] = useState( 'monthly' );
	const [ continued, setContinued ] = useState( false );
	const [ error, setError ] = useState( '' );

	// On open, read the plans catalog fresh (so prices chosen in Voris show on
	// return). The path carries no query — the country is server-side only.
	useEffect( () => {
		let active = true;
		( async () => {
			try {
				const answer = await apiGet( { path: PLANS_PATH } );
				if ( active && answer && answer.entry && answer.entry.body ) {
					setCatalog( answer.entry.body );
				}
			} catch ( e ) {
				// A failed plans read leaves the kept catalog (or none) in place.
			}
		} )();
		return () => {
			active = false;
		};
		// Mount once: the reader needs no re-binding.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const plans =
		catalog && Array.isArray( catalog.plans ) ? catalog.plans : [];
	const priced = ( catalog && catalog.priced ) || null;
	const basisLabel =
		priced && priced.basis
			? label( 'catalog.priced_basis', priced.basis )
			: null;

	const days = trialDaysLeft( trial );
	const showContinue = !! trial.active || 'free' === currentPlan;
	// "Choose in Voris" goes with the tiles: no served plans, no such link.
	const showChoose = plans.length > 0 && !! billingUrl;
	const continueLabel = trial.active
		? __( 'Continue on the trial', 'voris-privacy-first-analytics' )
		: __( 'Continue on Free', 'voris-privacy-first-analytics' );

	const continueOnPlan = async () => {
		setError( '' );
		try {
			await apiPost( {
				path: '/voris/v1/setup',
				method: 'POST',
				data: { action: 'plan_continued' },
			} );
			setContinued( true );
			// The server now serves step 2 done; the guide moves on in place.
			onDone( 'done' );
		} catch ( e ) {
			setError(
				__(
					"Couldn't save that, try again",
					'voris-privacy-first-analytics'
				)
			);
		}
	};

	function tileFor( plan ) {
		const prices = plan.prices;
		const isFree = ! prices;
		const selected = prices ? prices[ billingInterval ] : null;
		const price = selected
			? { amount: selected.amount, currency: selected.currency }
			: null;
		const pricedNull = ! isFree && ! selected;

		let note;
		if ( planChosen && planChosen.plan === plan.plan ) {
			note = sprintf(
				/* translators: %s: the date the chosen plan starts. */
				__( 'Starts %s', 'voris-privacy-first-analytics' ),
				formatDate( planChosen.startsAt )
			);
		} else if ( pricedNull ) {
			note = __(
				'Prices are shown in Voris',
				'voris-privacy-first-analytics'
			);
		}

		return (
			<li key={ plan.plan } className="voris-plan-step__tile">
				<PlanTile
					name={ plan.plan_name }
					limits={ formatLimits( plan.limits ) }
					price={ price }
					current={ !! currentPlan && plan.plan === currentPlan }
					note={ note }
				/>
			</li>
		);
	}

	return (
		<div className="voris-plan-step" data-testid="voris-plan-step">
			<div className="voris-plan-step__current">
				{ currentPlanName && (
					<p className="voris-plan-step__current-name">
						{ sprintf(
							/* translators: %s: the current plan name. */
							__(
								'Current plan: %s',
								'voris-privacy-first-analytics'
							),
							currentPlanName
						) }
					</p>
				) }
				{ null !== days && (
					<p className="voris-plan-step__trial">
						{ sprintf(
							/* translators: %d: number of whole days left in the trial. */
							_n(
								'%d day left in your trial',
								'%d days left in your trial',
								days,
								'voris-privacy-first-analytics'
							),
							days
						) }
					</p>
				) }
			</div>

			<Usage plan={ planData } />

			<Notices notices={ nudges } apiPost={ apiPost } />

			{ plans.length === 0 ? (
				<ExternalLink
					className="voris-plan-step__see-plans"
					href={ billingUrl || APP_HOST }
				>
					{ __(
						'See plans in Voris',
						'voris-privacy-first-analytics'
					) }
				</ExternalLink>
			) : (
				<>
					<div
						className="voris-plan-step__interval"
						role="group"
						aria-label={ __(
							'Billing interval',
							'voris-privacy-first-analytics'
						) }
					>
						<VorisButton
							variant={
								'monthly' === billingInterval
									? 'primary'
									: 'secondary'
							}
							aria-pressed={ 'monthly' === billingInterval }
							onClick={ () => setBillingInterval( 'monthly' ) }
						>
							{ __( 'Monthly', 'voris-privacy-first-analytics' ) }
						</VorisButton>
						<VorisButton
							variant={
								'annual' === billingInterval
									? 'primary'
									: 'secondary'
							}
							aria-pressed={ 'annual' === billingInterval }
							onClick={ () => setBillingInterval( 'annual' ) }
						>
							{ __( 'Annual', 'voris-privacy-first-analytics' ) }
						</VorisButton>
					</div>

					<ul className="voris-plan-step__tiles">
						{ plans.map( ( plan ) => tileFor( plan ) ) }
					</ul>

					<p className="voris-plan-step__basis">
						{ __(
							'Final price at checkout.',
							'voris-privacy-first-analytics'
						) }
						{ basisLabel && ' ' }
						{ basisLabel }
					</p>
				</>
			) }

			{ ( showContinue || showChoose ) && (
				<div className="voris-plan-step__actions">
					{ showContinue &&
						( continued ? (
							<p className="voris-plan-step__continued">
								{ __(
									'You continued on your current plan.',
									'voris-privacy-first-analytics'
								) }
							</p>
						) : (
							<VorisButton
								variant="primary"
								onClick={ continueOnPlan }
							>
								{ continueLabel }
							</VorisButton>
						) ) }
					{ showChoose && (
						<ExternalLink
							className="voris-plan-step__choose"
							href={ billingUrl }
						>
							{ __(
								'Choose in Voris',
								'voris-privacy-first-analytics'
							) }
						</ExternalLink>
					) }
				</div>
			) }

			{ error && (
				<p
					className="voris-plan-step__error"
					role="alert"
					aria-live="assertive"
				>
					{ error }
				</p>
			) }
		</div>
	);
}
