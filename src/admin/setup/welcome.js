/**
 * Welcome — the first screen on Tools → Voris while no account is connected
 * (VOR-2004). On the left a panel says what Voris is and starts the connection
 * ("Create your account" / "I already have one" hand their choice to step 1,
 * which runs the same connect flow as before). On the right, four sample
 * excerpts of the dashboard, labelled "Sample data". Below: the setup steps to
 * come, what Voris collects and never collects, and the legal line.
 *
 * Privacy wording here is the plugin's existing wording only: the dashboard's
 * own badges and the three collect sentences the server inlines
 * (`Voris_Admin_State::collect()`), shown whole. A site without WooCommerce
 * sees no revenue sample, no store-reporting fact and no WooCommerce sentence.
 * The sample figures are static: nothing is read and nothing is computed.
 */
import { Button, ExternalLink } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import VorisBadge from '../primitives/badge';
import VorisButton from '../primitives/button';
import CollectList from '../primitives/collect-list';
import { stepDef } from './steps';
import SetupBar from './setup-bar';
import {
	SampleTiles,
	SampleRevenue,
	SampleAi,
	SampleReadiness,
} from './samples';

function isHttps( url ) {
	return 'string' === typeof url && 0 === url.indexOf( 'https://' );
}

function TourCard( { title, text, wide = false, children } ) {
	return (
		<article
			className="voris-tour__item"
			data-wide={ wide ? 'true' : 'false' }
		>
			<h3 className="voris-tour__title">{ title }</h3>
			<p className="voris-tour__text">{ text }</p>
			<div className="voris-tour__visual">{ children }</div>
		</article>
	);
}

export default function Welcome( {
	admin = {},
	steps = [],
	fullscreen = null,
	onStart = () => {},
	onBrowse = () => {},
} ) {
	const site = admin.site || {};
	const collect = admin.collect || {};
	const legal = admin.legal || {};
	const store = !! site.woocommerce;

	const applying = steps.filter( ( step ) => step.applies );
	const total = applying.length;

	const collected = [];
	if ( collect.tracking ) {
		collected.push( collect.tracking );
	}
	if ( store && collect.woocommerce ) {
		collected.push( collect.woocommerce );
	}
	const never = collect.never ? [ collect.never ] : [];

	const facts = [
		__( 'IP addresses dropped', 'voris-privacy-first-analytics' ),
	];
	if ( store ) {
		facts.push(
			__( 'Server-side store reporting', 'voris-privacy-first-analytics' )
		);
	}

	const legalLinks = [
		{
			key: 'terms',
			text: __( 'Terms of Service', 'voris-privacy-first-analytics' ),
		},
		{
			key: 'privacy',
			text: __( 'Privacy Policy', 'voris-privacy-first-analytics' ),
		},
		{ key: 'help', text: __( 'Help', 'voris-privacy-first-analytics' ) },
	].filter( ( link ) => isHttps( legal[ link.key ] ) );

	return (
		<section
			className="voris-welcome"
			data-testid="voris-welcome"
			aria-labelledby="voris-welcome-heading"
		>
			<SetupBar fullscreen={ fullscreen } />

			<div className="voris-welcome__top">
				<div className="voris-pitch">
					<h2
						id="voris-welcome-heading"
						className="voris-pitch__heading"
					>
						{ store
							? __(
									"Your shop's traffic, revenue and AI visibility.",
									'voris-privacy-first-analytics'
							  )
							: __(
									"Your site's traffic and AI visibility.",
									'voris-privacy-first-analytics'
							  ) }
					</h2>
					<p className="voris-pitch__lead">
						{ store
							? __(
									'Voris shows how your shop is doing, right here in WordPress: how many pages are viewed, what you earn, and how often AI assistants point people your way.',
									'voris-privacy-first-analytics'
							  )
							: __(
									'Voris shows how your site is doing, right here in WordPress: how many pages are viewed, and how often AI assistants point people your way.',
									'voris-privacy-first-analytics'
							  ) }
					</p>
					<div className="voris-pitch__actions">
						<VorisButton
							variant="primary"
							onClick={ () => onStart( 'create' ) }
						>
							{ __(
								'Create your account',
								'voris-privacy-first-analytics'
							) }
						</VorisButton>
						<VorisButton onClick={ () => onStart( 'existing' ) }>
							{ __(
								'I already have one',
								'voris-privacy-first-analytics'
							) }
						</VorisButton>
					</div>
					{ /* A quiet way to look first: the steps page, nothing started. */ }
					<p className="voris-pitch__browse">
						<Button variant="link" onClick={ onBrowse }>
							{ __(
								'See the setup steps',
								'voris-privacy-first-analytics'
							) }
						</Button>
					</p>
					<p className="voris-pitch__note">
						{ __(
							"You'll create your account on Voris's own page, then come back here.",
							'voris-privacy-first-analytics'
						) }
					</p>
					<ul className="voris-pitch__facts">
						{ facts.map( ( fact ) => (
							<li key={ fact }>{ fact }</li>
						) ) }
					</ul>
				</div>

				<div className="voris-tour">
					<div className="voris-tour__head">
						<h2 className="voris-tour__heading">
							{ __(
								"What you'll see here in WordPress",
								'voris-privacy-first-analytics'
							) }
						</h2>
						<VorisBadge tone="neutral">
							{ __(
								'Sample data',
								'voris-privacy-first-analytics'
							) }
						</VorisBadge>
					</div>
					<div
						className="voris-tour__grid"
						data-store={ store ? 'true' : 'false' }
					>
						<TourCard
							title={ __(
								'Traffic',
								'voris-privacy-first-analytics'
							) }
							text={ __(
								'Pageviews in every setting. Visitor counts when you turn on same-day visits.',
								'voris-privacy-first-analytics'
							) }
						>
							<SampleTiles brief />
						</TourCard>
						{ store && (
							<TourCard
								wide
								title={ __(
									'Revenue, straight from your store',
									'voris-privacy-first-analytics'
								) }
								text={ __(
									'Your server reports each order, so a sale is counted even behind an ad blocker or a page cache. Refunds are corrected.',
									'voris-privacy-first-analytics'
								) }
							>
								<SampleRevenue />
							</TourCard>
						) }
						<TourCard
							wide
							title={ __(
								'What AI assistants say about you',
								'voris-privacy-first-analytics'
							) }
							text={ __(
								'How often ChatGPT, Perplexity, Gemini and others cite your site for the questions your customers ask.',
								'voris-privacy-first-analytics'
							) }
						>
							<SampleAi />
						</TourCard>
						<TourCard
							title={ __(
								'Agent Readiness',
								'voris-privacy-first-analytics'
							) }
							text={ __(
								'A score out of 100 for how well AI agents can read your site, with the fixes that raise it.',
								'voris-privacy-first-analytics'
							) }
						>
							<SampleReadiness />
						</TourCard>
					</div>
				</div>
			</div>

			<div className="voris-next">
				<div className="voris-next__head">
					<h2 className="voris-next__heading">
						{ __(
							'What happens next',
							'voris-privacy-first-analytics'
						) }
					</h2>
					<span className="voris-next__lead">
						{ sprintf(
							/* translators: %d: number of setup steps. */
							_n(
								'%d step. You can stop and finish later.',
								'%d steps. You can stop and finish later.',
								total,
								'voris-privacy-first-analytics'
							),
							total
						) }
					</span>
				</div>
				<ol className="voris-next__steps">
					{ applying.map( ( step, index ) => {
						const def = stepDef( step.id );
						if ( ! def ) {
							return null;
						}
						return (
							<li key={ step.id } className="voris-next__step">
								<span
									className="voris-next__mark"
									aria-hidden="true"
								>
									{ index + 1 }
								</span>
								<span>{ def.title }</span>
							</li>
						);
					} ) }
				</ol>
			</div>

			<div
				className="voris-collect-band"
				data-columns={ collected.length + never.length }
			>
				<CollectList collected={ collected } never={ never } />
			</div>

			<footer className="voris-welcome__foot">
				<span>
					{ __(
						'Voris is a brand of Rocket Venture Labs B.V., Amsterdam.',
						'voris-privacy-first-analytics'
					) }
				</span>
				<span className="voris-welcome__links">
					{ legalLinks.map( ( link ) => (
						<ExternalLink
							key={ link.key }
							href={ legal[ link.key ] }
						>
							{ link.text }
						</ExternalLink>
					) ) }
				</span>
			</footer>
		</section>
	);
}
