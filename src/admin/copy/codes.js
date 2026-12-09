/**
 * Shared copy list — the Voris words, one entry per closed vocabulary code.
 *
 * Every string here is transcribed from Voris's partner contract so the plugin
 * and the Voris app say the same thing (AC-X1). The source commit and the
 * founder decisions already applied (D1 adds readiness level 0; D2 removes
 * `not_on_plan`) are recorded in tests/fixtures/voris/SOURCE.md. The parity
 * test iterates that fixture, so a code the app serves but the list omits fails.
 *
 * Each entry is a thunk, so the string is translated when it is read, after
 * the admin bundle's locale data has loaded. `change.kind`'s `percent` is a
 * formatting rule, not a label; formatChange() in change.js renders it.
 */
import { __ } from '@wordpress/i18n';

const CODES = {
	'availability.reason': {
		unavailable_in_privacy_mode: () =>
			__( 'Needs same-day visits', 'voris-privacy-first-analytics' ),
		not_enabled: () =>
			__(
				'Not set up for this site yet.',
				'voris-privacy-first-analytics'
			),
		nothing_yet: () =>
			__( 'Nothing yet.', 'voris-privacy-first-analytics' ),
		couldnt_load: () =>
			__( "Couldn't load", 'voris-privacy-first-analytics' ),
	},
	'change.kind': {
		new: () => __( 'New', 'voris-privacy-first-analytics' ),
		none: () => __( '—', 'voris-privacy-first-analytics' ),
	},
	'dashboard.error': {
		recheck_too_soon: () =>
			__(
				'You checked recently. Try again after the wait shown.',
				'voris-privacy-first-analytics'
			),
	},
	'figures.fourth.kind': {
		orders: () => __( 'Orders', 'voris-privacy-first-analytics' ),
		conversions: () => __( 'Conversions', 'voris-privacy-first-analytics' ),
	},
	'collection.state': {
		collecting: () => __( 'Collecting', 'voris-privacy-first-analytics' ),
		paused: () => __( 'Paused', 'voris-privacy-first-analytics' ),
	},
	'collection.reason': {
		subscription_paused: () =>
			__(
				'Paused — your subscription is paused.',
				'voris-privacy-first-analytics'
			),
		site_allowance_paused: () =>
			__(
				'Paused — this site is paused on your plan.',
				'voris-privacy-first-analytics'
			),
		free_cap_paused: () =>
			__(
				'Paused — the Free plan has reached its event limit.',
				'voris-privacy-first-analytics'
			),
	},
	'revenue.currency': {
		unknown: () =>
			__( 'Currency not reported', 'voris-privacy-first-analytics' ),
	},
	'ai_shelf.outcome': {
		cited: () => __( 'Cited', 'voris-privacy-first-analytics' ),
		mentioned: () => __( 'Mentioned', 'voris-privacy-first-analytics' ),
		absent: () => __( 'Not cited', 'voris-privacy-first-analytics' ),
		no_data: () => __( 'No data yet', 'voris-privacy-first-analytics' ),
	},
	'ai_shelf.provenance': {
		on: () => __( 'Checking this engine', 'voris-privacy-first-analytics' ),
		customer_off: () => __( 'Turned off', 'voris-privacy-first-analytics' ),
		plan_suppressed: () =>
			__( 'Upgrade to resume', 'voris-privacy-first-analytics' ),
		not_on_plan: () =>
			__( 'Not on your plan', 'voris-privacy-first-analytics' ),
	},
	'ai_shelf.position_bucket': {
		top3: () => __( 'Top 3', 'voris-privacy-first-analytics' ),
		'4to10': () => __( 'Positions 4–10', 'voris-privacy-first-analytics' ),
		below10: () => __( 'Below 10', 'voris-privacy-first-analytics' ),
	},
	'ai_shelf.engine': {
		chatgpt: () => __( 'ChatGPT', 'voris-privacy-first-analytics' ),
		perplexity: () => __( 'Perplexity', 'voris-privacy-first-analytics' ),
		gemini: () => __( 'Gemini', 'voris-privacy-first-analytics' ),
		claude: () => __( 'Claude', 'voris-privacy-first-analytics' ),
		grok: () => __( 'Grok', 'voris-privacy-first-analytics' ),
	},
	'readiness.check': {
		'robots-sane': () =>
			__( 'robots.txt sane', 'voris-privacy-first-analytics' ),
		sitemap: () => __( 'Sitemap', 'voris-privacy-first-analytics' ),
		'structured-data': () =>
			__( 'Structured data', 'voris-privacy-first-analytics' ),
		'schema-type': () =>
			__( 'Schema.org type', 'voris-privacy-first-analytics' ),
		'semantic-aria': () =>
			__( 'Semantic landmarks & ARIA', 'voris-privacy-first-analytics' ),
		ttfb: () => __( 'Time to first byte', 'voris-privacy-first-analytics' ),
		'page-weight': () =>
			__( 'Page weight', 'voris-privacy-first-analytics' ),
		'ai-bot-rules': () =>
			__( 'AI-bot rules', 'voris-privacy-first-analytics' ),
		'content-signals': () =>
			__( 'Content signals', 'voris-privacy-first-analytics' ),
		'web-bot-auth': () =>
			__( 'Web Bot Auth', 'voris-privacy-first-analytics' ),
		'llms-txt-present': () =>
			__( 'llms.txt present', 'voris-privacy-first-analytics' ),
		'llms-txt-feeds': () =>
			__( 'llms.txt feeds', 'voris-privacy-first-analytics' ),
		'markdown-negotiation': () =>
			__( 'Markdown negotiation', 'voris-privacy-first-analytics' ),
		'link-headers': () =>
			__( 'Link headers', 'voris-privacy-first-analytics' ),
		'api-catalog': () =>
			__( 'API catalog', 'voris-privacy-first-analytics' ),
		'mcp-server-card': () =>
			__( 'MCP server card', 'voris-privacy-first-analytics' ),
		'a2a-agent-card': () =>
			__( 'A2A agent card', 'voris-privacy-first-analytics' ),
		'agent-skills': () =>
			__( 'Agent skills', 'voris-privacy-first-analytics' ),
		'form-autocomplete': () =>
			__( 'Form autocomplete', 'voris-privacy-first-analytics' ),
	},
	'readiness.level': {
		0: () => __( 'Getting Started', 'voris-privacy-first-analytics' ),
		1: () => __( 'Basic Web Presence', 'voris-privacy-first-analytics' ),
		2: () => __( 'Bot-Aware', 'voris-privacy-first-analytics' ),
		3: () => __( 'Discoverable', 'voris-privacy-first-analytics' ),
		4: () => __( 'Agent-Native', 'voris-privacy-first-analytics' ),
		5: () => __( 'Transactional', 'voris-privacy-first-analytics' ),
	},
	'recheck.error_code': {
		unreachable: () =>
			__(
				"We couldn't reach your site.",
				'voris-privacy-first-analytics'
			),
		timeout: () =>
			__(
				'Your site took too long to respond.',
				'voris-privacy-first-analytics'
			),
		'non-html': () =>
			__(
				"That address didn't return a web page.",
				'voris-privacy-first-analytics'
			),
		blocked: () =>
			__(
				'Your site blocked the check.',
				'voris-privacy-first-analytics'
			),
		'redirect-loop': () =>
			__(
				'Your site redirected in a loop.',
				'voris-privacy-first-analytics'
			),
		oversized: () =>
			__(
				'Your page was too large to check.',
				'voris-privacy-first-analytics'
			),
		'ssrf-blocked': () =>
			__(
				"That address can't be checked.",
				'voris-privacy-first-analytics'
			),
		usage: () =>
			__(
				'The check service is busy. Try again shortly.',
				'voris-privacy-first-analytics'
			),
		invalid_domain: () =>
			__(
				"Your site's domain looks invalid.",
				'voris-privacy-first-analytics'
			),
		redirected_off_site: () =>
			__(
				'Your site redirected to a different domain.',
				'voris-privacy-first-analytics'
			),
	},
	'recheck.outcome': {
		ran: () => __( 'Checked just now.', 'voris-privacy-first-analytics' ),
		couldnt_check: () =>
			__(
				"We couldn't check right now.",
				'voris-privacy-first-analytics'
			),
	},
	'catalog.priced_basis': {
		billing_country: () =>
			__(
				'Priced for your billing country.',
				'voris-privacy-first-analytics'
			),
		site_country: () =>
			__(
				"Priced for your site's country.",
				'voris-privacy-first-analytics'
			),
		default: () =>
			__( 'Standard pricing.', 'voris-privacy-first-analytics' ),
	},
	'ai_setup.suggested': {
		ready: () =>
			__(
				'Suggested questions are ready to review.',
				'voris-privacy-first-analytics'
			),
		pending: () =>
			__(
				'Suggested questions are on the way.',
				'voris-privacy-first-analytics'
			),
		paused: () =>
			__( 'Suggestions are paused.', 'voris-privacy-first-analytics' ),
		none: () =>
			__( 'No suggestions right now.', 'voris-privacy-first-analytics' ),
	},
	'ai_setup.first_results': {
		arrived: () =>
			__( 'First results are in.', 'voris-privacy-first-analytics' ),
		pending: () =>
			__(
				'Waiting for the first results.',
				'voris-privacy-first-analytics'
			),
		paused: () => __( 'Paused.', 'voris-privacy-first-analytics' ),
	},
	// The period buttons read these (F-14). Revenue takes the same set.
	'figures.window': {
		today: () => __( 'Today', 'voris-privacy-first-analytics' ),
		'7d': () => __( 'Last 7 days', 'voris-privacy-first-analytics' ),
		'30d': () => __( 'Last 30 days', 'voris-privacy-first-analytics' ),
	},
	'revenue.window': {
		today: () => __( 'Today', 'voris-privacy-first-analytics' ),
		'7d': () => __( 'Last 7 days', 'voris-privacy-first-analytics' ),
		'30d': () => __( 'Last 30 days', 'voris-privacy-first-analytics' ),
	},
};

/**
 * The Voris wording for a vocabulary code, or null when the list lacks it.
 *
 * @param {string} vocab The closed vocabulary, e.g. 'availability.reason'.
 * @param {string} code  The served code within that vocabulary.
 * @return {?string} The translated wording, or null for an unknown code.
 */
export function label( vocab, code ) {
	const vocabulary = CODES[ vocab ];
	const entry = vocabulary && vocabulary[ code ];
	return entry ? entry() : null;
}

/**
 * The neutral line for a code the copy list does not carry (C9): a new figure
 * or fix the plugin cannot name yet. The caller supplies the link.
 *
 * @param {string} [kind] 'fix' for a readiness check, an item otherwise.
 * @return {string} The neutral wording.
 */
export function neutralLine( kind ) {
	return kind === 'fix'
		? __( 'One more fix, see it in Voris', 'voris-privacy-first-analytics' )
		: __(
				'One more item: see it in Voris.',
				'voris-privacy-first-analytics'
		  );
}
