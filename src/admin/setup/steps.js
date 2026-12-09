/**
 * The six setup steps (spec §2). Each has a stable id, its title, the one-line
 * summary a done step shows and the one-line `todo` an unfinished step shows
 * (VOR-2004; step 3 adds `todoStore` on a WooCommerce site). A step may carry
 * a `Body` component for its own content: step 2 the plan tiles, step 5 AI
 * visibility, and step 6 the RocketCart card. A step without its own content
 * yet would fall back to "Continue in Voris" pointing at its `fallbackLink`
 * (§7b "works with what Voris serves").
 */
import { __ } from '@wordpress/i18n';
import RocketcartCard from '../rocketcart/rocketcart-card';
import PlanStep from './plan-step';
import AiStep from './ai-step';

export const STEPS = [
	{
		id: 1,
		title: __(
			'Create or connect your Voris account',
			'voris-privacy-first-analytics'
		),
		summary: __(
			'Your Voris account is connected.',
			'voris-privacy-first-analytics'
		),
		todo: __(
			"One account for this site, created on Voris's own page.",
			'voris-privacy-first-analytics'
		),
	},
	{
		id: 2,
		title: __( 'Choose your plan', 'voris-privacy-first-analytics' ),
		summary: __( 'Your plan is set.', 'voris-privacy-first-analytics' ),
		todo: __(
			'Stay on the plan you have, or pick another.',
			'voris-privacy-first-analytics'
		),
		Body: PlanStep,
	},
	{
		id: 3,
		title: __( 'Turn on tracking', 'voris-privacy-first-analytics' ),
		summary: __( 'Tracking is on.', 'voris-privacy-first-analytics' ),
		todo: __(
			'The tag counts pageviews.',
			'voris-privacy-first-analytics'
		),
		todoStore: __(
			'The tag counts pageviews. Your store reports orders and refunds.',
			'voris-privacy-first-analytics'
		),
	},
	{
		id: 4,
		title: __( 'Review privacy & data', 'voris-privacy-first-analytics' ),
		summary: __(
			'You reviewed privacy & data.',
			'voris-privacy-first-analytics'
		),
		todo: __(
			'See exactly what is sent, and what never is.',
			'voris-privacy-first-analytics'
		),
	},
	{
		id: 5,
		title: __( 'Start AI visibility', 'voris-privacy-first-analytics' ),
		summary: __( 'AI visibility is on.', 'voris-privacy-first-analytics' ),
		todo: __(
			'Pick the questions people ask AI assistants about sites like yours.',
			'voris-privacy-first-analytics'
		),
		Body: AiStep,
	},
	{
		id: 6,
		title: __( 'Recover abandoned carts', 'voris-privacy-first-analytics' ),
		summary: __( 'RocketCart is set up.', 'voris-privacy-first-analytics' ),
		Body: RocketcartCard,
	},
];

/**
 * The definition for one step id, or null.
 *
 * @param {number} id The step id.
 * @return {?Object} The step definition.
 */
export function stepDef( id ) {
	return STEPS.find( ( step ) => step.id === id ) || null;
}

/**
 * The one line an unfinished step shows under its title. Step 3 names the
 * store's own reporting only on a WooCommerce site.
 *
 * @param {Object} def  The step definition.
 * @param {Object} site The inlined site facts (`woocommerce`).
 * @return {string} The line, or an empty string.
 */
export function todoLine( def, site = {} ) {
	if ( def.todoStore && site.woocommerce ) {
		return def.todoStore;
	}
	return def.todo || '';
}
