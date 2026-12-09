/**
 * Agent Readiness fix descriptions (VOR-1993) — one line per check id, saying
 * what the fix is. Voris serves each fix as `check`, `level` and `severity`
 * only, so these lines are plugin copy keyed by the check id; the fix's name
 * stays the copy list's `readiness.check` label.
 *
 * Each line is transcribed from the Voris product's own per-check copy
 * (`packages/agent-readiness/src/copy/index.ts`, `RECOMMENDATION_COPY[…].detail`,
 * rocketanalytics `0d2cdf7a3`), so the plugin describes a fix the way Voris's
 * Agent Readiness tool does. One sentence is left out: llms.txt's "Run
 * generate-llms to scaffold one." names a command-line tool a store owner does
 * not have. No points: Voris serves none (§10c, F-11).
 */
import { __ } from '@wordpress/i18n';

const DETAILS = {
	'robots-sane': () =>
		__(
			'Serve a robots.txt that does not blanket-block known AI crawlers, so agents are permitted to fetch your pages at all.',
			'voris-privacy-first-analytics'
		),
	sitemap: () =>
		__(
			'Serve /sitemap.xml (and reference it from robots.txt with a Sitemap: line) so agents can enumerate your URLs.',
			'voris-privacy-first-analytics'
		),
	'structured-data': () =>
		__(
			"Embed JSON-LD (or microdata) so agents can read your page's entities directly instead of inferring them from prose.",
			'voris-privacy-first-analytics'
		),
	'schema-type': () =>
		__(
			'Declare the most specific Schema.org type that fits (Product, Article, Organization, SoftwareApplication, Event, …) so agents know what kind of page they are reading.',
			'voris-privacy-first-analytics'
		),
	'semantic-aria': () =>
		__(
			'Wrap content in semantic landmarks and label interactive elements so agents can navigate the page structure.',
			'voris-privacy-first-analytics'
		),
	ttfb: () =>
		__(
			'Return the initial HTML in under 800ms for a no-JS fetch; agents time out or down-rank slow origins.',
			'voris-privacy-first-analytics'
		),
	'page-weight': () =>
		__(
			'Keep the no-JS document under 2MB so agents can fetch and parse it within their budgets.',
			'voris-privacy-first-analytics'
		),
	'ai-bot-rules': () =>
		__(
			'Add User-agent records for known AI crawlers (GPTBot, ClaudeBot, …) in robots.txt so your AI-access policy is intentional and legible.',
			'voris-privacy-first-analytics'
		),
	'content-signals': () =>
		__(
			'Add a Content-Signal: directive to robots.txt to state how AI may use your content (search / ai-input / ai-train).',
			'voris-privacy-first-analytics'
		),
	'web-bot-auth': () =>
		__(
			'Accept and verify Web Bot Auth (RFC 9421) signed requests so you can recognize and admit legitimate agents.',
			'voris-privacy-first-analytics'
		),
	'llms-txt-present': () =>
		__(
			'Serve /llms.txt with an H1 title and link sections so agents can find your canonical content.',
			'voris-privacy-first-analytics'
		),
	'llms-txt-feeds': () =>
		__(
			'Reference your canonical product or data feeds from llms.txt so agents pull structured sources instead of scraping HTML.',
			'voris-privacy-first-analytics'
		),
	'markdown-negotiation': () =>
		__(
			'Respond to Accept: text/markdown with a text/markdown rendering of the page so agents get clean, low-token content.',
			'voris-privacy-first-analytics'
		),
	'link-headers': () =>
		__(
			'Return a Link response header with typed relations so agents discover related resources without parsing HTML.',
			'voris-privacy-first-analytics'
		),
	'api-catalog': () =>
		__(
			'Serve an RFC 9727 /.well-known/api-catalog document so agents can discover your machine-readable APIs.',
			'voris-privacy-first-analytics'
		),
	'mcp-server-card': () =>
		__(
			'Serve an MCP server card under /.well-known/mcp/ so agents can discover and connect to your Model Context Protocol server.',
			'voris-privacy-first-analytics'
		),
	'a2a-agent-card': () =>
		__(
			"Serve an A2A agent card under /.well-known/ so other agents can discover your agent's capabilities and endpoints.",
			'voris-privacy-first-analytics'
		),
	'agent-skills': () =>
		__(
			'Serve an agent-skills index under /.well-known/ so agents can discover the skills your site exposes.',
			'voris-privacy-first-analytics'
		),
	'form-autocomplete': () =>
		__(
			'Set standard autocomplete tokens on shipping and billing fields so agents can fill and submit checkout reliably.',
			'voris-privacy-first-analytics'
		),
};

/**
 * The one-line description of an Agent Readiness fix.
 *
 * @param {string} check The served check id.
 * @return {?string} The description, or null for a check it does not describe.
 */
export function checkDetail( check ) {
	const build = Object.prototype.hasOwnProperty.call( DETAILS, check )
		? DETAILS[ check ]
		: null;
	return build ? build() : null;
}
