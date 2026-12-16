/**
 * StepRail — the card beside the setup steps that previews what the open step
 * switches on (VOR-2004). A step whose body has no real value yet shows the
 * dashboard piece it leads to, drawn with sample figures and labelled "Sample
 * data", and one line saying what it is. Steps 1 and 2 already show the site's
 * real connection and plan, so their card is the line alone. It is a complement to the step, not a live region: the figures
 * are samples, so a change of step is not announced as news.
 *
 * A site without WooCommerce sees no revenue or order figures here. Step 4 is
 * the one preview that is not a sample: it shows the dashboard's own privacy
 * badges for this site, in their existing words, naming the privacy setting
 * Voris served (the same lookup step 4 uses) or pointing to Voris when none
 * has been served yet. No setting is ever guessed.
 */
import { __ } from '@wordpress/i18n';
import VorisBadge from '../primitives/badge';
import VorisCard from '../primitives/card';
import PrivacyBadges from '../dashboard/badge-row';
import { servedMode } from './privacy-step';
import { SampleTiles, SampleAi } from './samples';

// Steps 1 and 2 show the site's real connection and plan in their own body, so
// their card is the note alone: no made-up figure beside a real one (founder,
// 8 December 2026).
const RAILS = {
	1: {
		note: () =>
			__(
				'Everything below reads from this connection.',
				'voris-privacy-first-analytics'
			),
	},
	2: {
		note: () =>
			__(
				'Your usage against your plan, with a nudge as you approach the limit.',
				'voris-privacy-first-analytics'
			),
	},
	3: {
		sample: true,
		title: () => __( 'Key figures', 'voris-privacy-first-analytics' ),
		note: () =>
			__(
				'Figures for today, the last 7 days or the last 30 days.',
				'voris-privacy-first-analytics'
			),
		Body: ( { site } ) => <SampleTiles store={ !! site.woocommerce } />,
	},
	4: {
		sample: false,
		title: () =>
			__( 'Shown next to your figures', 'voris-privacy-first-analytics' ),
		note: () =>
			__(
				'Your dashboard states its privacy setting next to the figures.',
				'voris-privacy-first-analytics'
			),
		Body: ( { site, entries } ) => (
			<PrivacyBadges
				privacyMode={ servedMode( entries ) }
				site={ site }
			/>
		),
	},
	5: {
		sample: true,
		title: () => __( 'AI shelf', 'voris-privacy-first-analytics' ),
		note: () =>
			__(
				'First results arrive after the first check of your questions.',
				'voris-privacy-first-analytics'
			),
		Body: () => <SampleAi question />,
	},
};

export default function StepRail( { stepId, site = {}, entries = {} } ) {
	const rail = RAILS[ stepId ];
	if ( ! rail ) {
		return null;
	}
	const { Body } = rail;

	return (
		<aside
			className="voris-guide__rail"
			data-testid="voris-step-rail"
			data-step={ stepId }
			aria-labelledby="voris-step-rail-label"
		>
			<div className="voris-guide__rail-label">
				<span id="voris-step-rail-label">
					{ __(
						'This step switches on',
						'voris-privacy-first-analytics'
					) }
				</span>
				{ rail.sample && (
					<VorisBadge tone="neutral">
						{ __( 'Sample data', 'voris-privacy-first-analytics' ) }
					</VorisBadge>
				) }
			</div>
			{ Body && (
				<VorisCard title={ rail.title() } headingLevel={ 3 }>
					<Body site={ site } entries={ entries } />
				</VorisCard>
			) }
			<p className="voris-guide__rail-note">{ rail.note() }</p>
		</aside>
	);
}
