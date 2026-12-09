/**
 * Guide — the setup steps page (AC-S1, AC-S2; spec §7b; VOR-2004). It renders
 * the served step model as an accordion: "N of M done" over the steps that
 * apply (no time estimate, §10c), one open step (the first open step that
 * applies, or the step the dashboard reopens at), a one-line summary on every
 * step, a "Next" badge on the first unfinished one, and beside the list a rail
 * previewing what the open step switches on. Once every step is settled a panel
 * offers the dashboard.
 *
 * It computes no done-ness: `state` comes only from the served `steps` (plus
 * the in-place transitions `App` applies when a step's own action succeeds).
 *
 * The guide is one landmark region with a heading; its progress is announced
 * politely, and opening at a step moves focus to that step's heading.
 */
import { useState, useEffect, useRef } from '@wordpress/element';
import { ExternalLink } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import SetupProgress from '../primitives/setup-progress';
import SetupStep from '../primitives/setup-step';
import VorisButton from '../primitives/button';
import { stepDef, todoLine } from './steps';
import AccountStep from './account-step';
import TrackingStep from './tracking-step';
import PrivacyStep from './privacy-step';
import SetupBar from './setup-bar';
import StepRail from './rail';

// No step is open: the owner closed the one that was.
const NONE = 'none';

function StepBody( {
	def,
	links,
	admin,
	onConnected,
	autoStart,
	onDone,
	rocketcartDismissed,
	onRocketcartDismissed,
} ) {
	// Step 1's own content: create or connect a Voris account.
	if ( def.id === 1 ) {
		return (
			<AccountStep
				admin={ admin }
				onConnected={ onConnected }
				autoStart={ autoStart }
			/>
		);
	}

	// Step 3's own content: the tracking tag and, on WooCommerce, store reporting.
	if ( def.id === 3 ) {
		return <TrackingStep admin={ admin } onDone={ onDone } />;
	}

	// Step 4's own content: what Voris collects, consent and the privacy mode.
	if ( def.id === 4 ) {
		return <PrivacyStep admin={ admin } onDone={ onDone } />;
	}

	// A step that carries its own body component (step 6: the RocketCart card,
	// whose dismissal is owned by `App` so it agrees with the dashboard card, C6).
	if ( def.Body ) {
		const Body = def.Body;
		return (
			<Body
				admin={ admin }
				onDone={ onDone }
				dismissed={ rocketcartDismissed }
				onDismissed={ onRocketcartDismissed }
			/>
		);
	}

	const href = def.fallbackLink && links ? links[ def.fallbackLink ] : '';
	if ( href ) {
		return (
			<ExternalLink href={ href }>
				{ __( 'Continue in Voris', 'voris-privacy-first-analytics' ) }
			</ExternalLink>
		);
	}

	// A clear slot for the step's own content (a later task): no fake content.
	return <div className="voris-setup-step__slot" data-step={ def.id } />;
}

export default function Guide( {
	steps = [],
	links = {},
	admin = {},
	connectionEnded = false,
	requestedStep = null,
	autoStart = null,
	onConnected = () => {},
	onStepDone = () => {},
	onBackToDashboard = null,
	onOpenDashboard = null,
	fullscreen = null,
	connectedDomain = '',
	rocketcartDismissed = false,
	onRocketcartDismissed = () => {},
} ) {
	const site = admin.site || {};
	const applying = steps.filter( ( step ) => step.applies );
	const total = applying.length;
	// A skipped step counts as done in "N of M done" (R-19, AC-S2): the owner has
	// settled it, so it is not still outstanding.
	const settled = ( step ) =>
		step.state === 'done' || step.state === 'skipped';
	const done = applying.filter( settled ).length;
	const allDone = total > 0 && done === total;

	const firstOpen = applying.find( ( step ) => step.state === 'open' );
	const [ override, setOverride ] = useState( requestedStep || null );
	let openId = null;
	if ( override !== NONE ) {
		openId = override || ( firstOpen ? firstOpen.id : null );
	}

	// The welcome screen's choice starts step 1's connection once. A step 1 the
	// owner closes and opens again shows its two buttons, as before; it never
	// asks Voris for a second request on its own.
	const startOnce = useRef( autoStart );
	useEffect( () => {
		startOnce.current = null;
	}, [] );

	// Reopening from the dashboard asks for a specific step.
	useEffect( () => {
		if ( requestedStep ) {
			setOverride( requestedStep );
		}
	}, [ requestedStep ] );

	// Opening at a step moves focus to that step's heading control.
	const regionRef = useRef( null );
	useEffect( () => {
		const region = regionRef.current;
		if ( ! region ) {
			return;
		}
		const toggle = region.querySelector(
			'.voris-setup-step[data-state="active"] .voris-setup-step__toggle'
		);
		if ( toggle ) {
			toggle.focus();
		}
	}, [ openId ] );

	// The last step settled while the owner was here: focus follows to the way
	// into the dashboard, so a keyboard user is not left on a closed row.
	const wasAllDone = useRef( allDone );
	useEffect( () => {
		const region = regionRef.current;
		if ( allDone && ! wasAllDone.current && region ) {
			const open = region.querySelector(
				'.voris-setup-done .components-button'
			);
			if ( open ) {
				open.focus();
			}
		}
		wasAllDone.current = allDone;
	}, [ allDone ] );

	// A step's own action succeeded: tell the app, then let the next open step
	// take over (clearing a pinned step, so the guide moves on).
	const stepDone = ( id, state ) => {
		onStepDone( id, state );
		setOverride( null );
	};

	// The row toggles: opening another step, or closing the open one.
	const toggle = ( id ) => setOverride( id === openId ? NONE : id );

	const openDef = openId ? stepDef( openId ) : null;

	return (
		<section
			className="voris-guide"
			data-testid="voris-guide"
			data-connection-ended={ connectionEnded ? 'true' : 'false' }
			aria-labelledby="voris-guide-heading"
			ref={ regionRef }
		>
			<SetupBar
				connectedDomain={ connectedDomain }
				fullscreen={ fullscreen }
				onBackToDashboard={ onBackToDashboard }
			/>
			{ allDone && onOpenDashboard && (
				<div className="voris-setup-done">
					<div>
						<h2 className="voris-setup-done__title">
							{ __(
								'Voris is set up',
								'voris-privacy-first-analytics'
							) }
						</h2>
						<p className="voris-setup-done__lead">
							{ __(
								'Your first figures appear as soon as visitors arrive.',
								'voris-privacy-first-analytics'
							) }
							{ site.woocommerce && ' ' }
							{ site.woocommerce &&
								__(
									'Order totals follow with the first completed order.',
									'voris-privacy-first-analytics'
								) }
						</p>
					</div>
					<VorisButton variant="primary" onClick={ onOpenDashboard }>
						{ __(
							'Open your dashboard',
							'voris-privacy-first-analytics'
						) }
					</VorisButton>
				</div>
			) }
			<div className="voris-guide__head">
				<div>
					<h2
						id="voris-guide-heading"
						className="voris-guide__heading"
					>
						{ __(
							'Set up Voris',
							'voris-privacy-first-analytics'
						) }
					</h2>
					<p className="voris-guide__lead">
						{ __(
							'Do the steps in any order. Voris remembers how far you got.',
							'voris-privacy-first-analytics'
						) }
					</p>
				</div>
				<div className="voris-guide__progress" aria-live="polite">
					<SetupProgress done={ done } total={ total } />
				</div>
			</div>
			<div className="voris-guide__layout">
				<ol className="voris-setup-steps">
					{ applying.map( ( step ) => {
						const def = stepDef( step.id );
						if ( ! def ) {
							return null;
						}
						// Only a finished step reads "Done"; a skipped one counts
						// toward the progress, keeps its plain line and reads
						// "Skipped".
						const isDone = step.state === 'done';
						const state =
							step.id === openId ? 'active' : step.state;
						return (
							<SetupStep
								key={ step.id }
								number={ step.id }
								title={ def.title }
								state={ state }
								done={ isDone }
								skipped={ step.state === 'skipped' }
								next={
									!! firstOpen && firstOpen.id === step.id
								}
								summary={
									isDone ? def.summary : todoLine( def, site )
								}
								onToggle={ () => toggle( step.id ) }
							>
								<StepBody
									def={ def }
									links={ links }
									admin={ { ...admin, connectionEnded } }
									onConnected={ onConnected }
									autoStart={ startOnce.current }
									onDone={ ( result ) =>
										stepDone( step.id, result || 'done' )
									}
									rocketcartDismissed={ rocketcartDismissed }
									onRocketcartDismissed={
										onRocketcartDismissed
									}
								/>
							</SetupStep>
						);
					} ) }
				</ol>
				{ openDef && (
					<StepRail
						stepId={ openDef.id }
						site={ site }
						entries={ admin.entries || {} }
					/>
				) }
			</div>
		</section>
	);
}
