/**
 * Sample excerpts of the dashboard cards (VOR-2004), for the welcome screen's
 * tour and the setup rail. They are drawn with the dashboard's own primitives,
 * so they look as the real cards do, but every figure here is a fixed sample:
 * nothing is read from Voris, nothing is computed from the site, and whoever
 * shows them labels them "Sample data". The labels are the dashboard's own
 * strings; only the numbers are made up.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import Eyebrow from '../primitives/eyebrow';
import { Delta } from '../primitives/stat-card';
import DailyBars from '../primitives/daily-bars';
import ShareBar from '../primitives/share-bar';
import QuestionRow from '../primitives/question-row';
import ScoreRing from '../primitives/score-ring';
import Pair from '../primitives/pair';
import { label } from '../copy/codes';
import { userLocale } from '../locale';

const CURRENCY = 'EUR';

// Seven sample days; the chart only needs their shape.
const DAYS = [
	{ date: '2026-11-11', revenue: 180, refunds: 0 },
	{ date: '2026-11-12', revenue: 240, refunds: 0 },
	{ date: '2026-11-13', revenue: 150, refunds: 25 },
	{ date: '2026-11-14', revenue: 310, refunds: 0 },
	{ date: '2026-11-15', revenue: 205, refunds: 0 },
	{ date: '2026-11-16', revenue: 260, refunds: 35 },
	{ date: '2026-11-17', revenue: 195.5, refunds: 0 },
];

const up = ( value ) => ( { kind: 'percent', value } );

function count( value ) {
	return new Intl.NumberFormat( userLocale() ).format( value );
}

function money( value ) {
	return new Intl.NumberFormat( userLocale(), {
		style: 'currency',
		currency: CURRENCY,
	} ).format( value );
}

function percent( value ) {
	return `${ count( value ) }%`;
}

/**
 * One sample tile: label, lead figure, change. The markup is the dashboard
 * tile's own (`voris-stat-card`), so the type and spacing are the real ones.
 *
 * @param {Object} props        The props.
 * @param {string} props.name   The tile's label.
 * @param {string} props.value  The formatted sample figure.
 * @param {number} props.change The sample change, in percent.
 * @return {Element} The tile.
 */
function Tile( { name, value, change } ) {
	return (
		<div className="voris-key-figures__tile">
			<div className="voris-stat-card">
				<Eyebrow>{ name }</Eyebrow>
				<div className="voris-stat-card__value">{ value }</div>
				<Delta change={ up( change ) } />
			</div>
		</div>
	);
}

const NAMES = {
	visitors: () => __( 'Visitors', 'voris-privacy-first-analytics' ),
	pageviews: () => __( 'Pageviews', 'voris-privacy-first-analytics' ),
	revenue: () => __( 'Revenue', 'voris-privacy-first-analytics' ),
	orders: () => label( 'figures.fourth.kind', 'orders' ),
};

/**
 * The key-figures tiles. A site without WooCommerce sees no revenue or orders.
 *
 * @param {Object}  props       The props.
 * @param {boolean} props.store Whether the site runs WooCommerce.
 * @param {boolean} props.brief Only the two traffic tiles (the tour's excerpt).
 * @return {Element} The tiles.
 */
export function SampleTiles( { store = false, brief = false } ) {
	return (
		<div
			className="voris-key-figures__tiles voris-sample-tiles"
			data-brief={ brief ? 'true' : 'false' }
		>
			{ brief ? (
				<>
					<Tile
						name={ NAMES.pageviews() }
						value={ count( 41230 ) }
						change={ 8 }
					/>
					<Tile
						name={ NAMES.visitors() }
						value={ count( 9120 ) }
						change={ 9 }
					/>
				</>
			) : (
				<>
					<Tile
						name={ NAMES.visitors() }
						value={ count( 9120 ) }
						change={ 9 }
					/>
					<Tile
						name={ NAMES.pageviews() }
						value={ count( 41230 ) }
						change={ 8 }
					/>
				</>
			) }
			{ store && ! brief && (
				<>
					<Tile
						name={ NAMES.revenue() }
						value={ money( 1540.5 ) }
						change={ 28 }
					/>
					<Tile
						name={ NAMES.orders() }
						value={ count( 38 ) }
						change={ 23 }
					/>
				</>
			) }
		</div>
	);
}

/**
 * The revenue excerpt: the lead amount with its change and order count beside
 * the daily bars.
 *
 * @return {Element} The excerpt.
 */
export function SampleRevenue() {
	return (
		<div className="voris-sample-revenue">
			<div className="voris-sample-revenue__figures">
				<Eyebrow>{ NAMES.revenue() }</Eyebrow>
				<div className="voris-sample-lead">
					<span className="voris-fig-lead">{ money( 1540.5 ) }</span>
					<Delta change={ up( 28 ) } />
				</div>
				<Pair label={ NAMES.orders() }>{ count( 38 ) }</Pair>
			</div>
			<DailyBars days={ DAYS } currency={ CURRENCY } table={ false } />
		</div>
	);
}

const ENGINES = [
	{ key: 'chatgpt', outcome: 'cited' },
	{ key: 'perplexity', outcome: 'mentioned' },
	{ key: 'gemini', outcome: 'absent' },
];

/**
 * The AI-shelf excerpt: share of voice, the share bar and one question's
 * engine chips.
 *
 * @param {Object}  props          The props.
 * @param {boolean} props.question Whether to show the sample question's text.
 * @return {Element} The excerpt.
 */
export function SampleAi( { question = false } ) {
	return (
		<div className="voris-sample-ai">
			<div className="voris-sample-lead">
				<span className="voris-fig-lead">{ percent( 42.5 ) }</span>
				<span className="voris-sample-caption">
					{ __(
						'share of voice across your tracked questions',
						'voris-privacy-first-analytics'
					) }
				</span>
			</div>
			<ShareBar
				segments={ [
					{
						label: __(
							'Your site',
							'voris-privacy-first-analytics'
						),
						percent: 42.5,
						own: true,
					},
					{ label: 'rival.example', percent: 30 },
					{ label: 'other.example', percent: 27.5 },
				] }
			/>
			<QuestionRow
				text={
					question
						? __(
								'best handmade leather wallets',
								'voris-privacy-first-analytics'
						  )
						: ''
				}
				engines={ ENGINES.map( ( engine ) => ( {
					key: engine.key,
					name: label( 'ai_shelf.engine', engine.key ),
					state: label( 'ai_shelf.outcome', engine.outcome ),
					tone: engine.outcome,
				} ) ) }
			/>
		</div>
	);
}

/**
 * The Agent Readiness excerpt: the score ring, its level and a count of fixes.
 *
 * @return {Element} The excerpt.
 */
export function SampleReadiness() {
	const fixes = 2;
	return (
		<div className="voris-sample-readiness">
			<ScoreRing
				score={ 73 }
				levelName={ label( 'readiness.level', 2 ) }
				caption={ sprintf(
					/* translators: %d: number of suggested fixes. */
					_n(
						'%d fix suggested',
						'%d fixes suggested',
						fixes,
						'voris-privacy-first-analytics'
					),
					fixes
				) }
			/>
		</div>
	);
}
