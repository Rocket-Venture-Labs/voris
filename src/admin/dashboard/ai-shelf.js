/**
 * The AI shelf card (AC-D3, plan §8) — the bound site's AI-citation
 * shelf, exactly as Voris serves it. The card names its own window: the picker's
 * Today has no AI-shelf window, so it reads the last 7 days and says so (F-2);
 * `today` is never requested. It shows the brand's served share of voice "across
 * your tracked questions" (§10c) with the competitors by `domain`, the tagged
 * ones marked, and, per tracked question and canonical engine, the served
 * outcome or provenance words — `absent` is "Not cited", an engine outside the
 * plan (`not_on_plan`) reads "Not on your plan", one Voris paused at a plan
 * change (`plan_suppressed`) reads "Upgrade to resume" and a `customer_off` one
 * "Turned off" (A197). The cited-answer position spread shows in bucket words, all
 * three bands, only when served, and never a "#N" rank (F-4). Nothing is
 * computed in JavaScript; the served question text, domains and engine names are
 * shown verbatim and untranslated (C9).
 *
 * `nothing_yet` reads "Nothing yet." with "Start AI visibility", which reopens
 * the setup guide at step 5. Unknown states and engines fall back to the neutral
 * line, never the raw code. The card ends with "See more in Voris"
 * (`links.aiVisibility`, the host-pinned app root).
 *
 * VOR-2004: each engine chip carries a display state — `cited`, `mentioned`,
 * `absent` or `off` — derived from the served provenance and outcome codes,
 * never from the words; the freshness caption sits in the footer.
 */
import { __, sprintf } from '@wordpress/i18n';
import VorisCard from '../primitives/card';
import VorisButton from '../primitives/button';
import HonestState, { Freshness } from '../primitives/honest-state';
import ShareBar from '../primitives/share-bar';
import QuestionRow from '../primitives/question-row';
import PositionDistribution from '../primitives/position-distribution';
import { label, neutralLine } from '../copy/codes';

// The setup step the "Start AI visibility" call reopens.
const AI_VISIBILITY_STEP = 5;

/**
 * The AI-shelf window the chosen picker period maps to. The shelf serves `7d`
 * and `30d` only, so Today (which it has no window for) reads the last 7 days;
 * `today` is never returned, so it is never requested (F-2).
 *
 * @param {string} period The picker period (`today`, `7d` or `30d`).
 * @return {string} The AI-shelf window (`7d` or `30d`).
 */
export function windowForPeriod( period ) {
	return period === '30d' ? '30d' : '7d';
}

// The card's own window wording (F-2); the `ai_shelf.window` vocabulary is the
// picker's, not a card copy row, so the card names its range itself.
function windowLabel( period ) {
	return windowForPeriod( period ) === '30d'
		? __( 'Last 30 days', 'voris-privacy-first-analytics' )
		: __( 'Last 7 days', 'voris-privacy-first-analytics' );
}

// A served percentage as Voris sent it: a finite number, or a numeric string
// (trimmed, never re-rounded). Anything else was not served: null.
function servedPercent( value ) {
	if ( typeof value === 'number' ) {
		return Number.isFinite( value ) ? value : null;
	}
	if (
		typeof value === 'string' &&
		value.trim() !== '' &&
		Number.isFinite( Number( value ) )
	) {
		return value.trim();
	}
	return null;
}

// A served percentage, shown as served (never recomputed). A missing value shows
// a dash rather than the literal "undefined%".
function pct( value ) {
	const served = servedPercent( value );
	return served === null ? '—' : `${ served }%`;
}

// One ShareBar segment per competitor, named by its domain (verbatim, C9); a
// tagged domain — one the owner tracks as a competitor — is marked.
function competitorLabel( competitor ) {
	if ( ! competitor.tagged ) {
		return competitor.domain;
	}
	return sprintf(
		/* translators: %s: a competitor's website domain. */
		__( '%s (tracked)', 'voris-privacy-first-analytics' ),
		competitor.domain
	);
}

// The words for one engine's chip: only an engine Voris is actively checking
// (`on`) reports its citation outcome; every other served provenance
// (`customer_off`, `plan_suppressed`, `not_on_plan` or anything new) reads the
// served provenance words, because it is not being checked so has no outcome.
// An unknown provenance falls to the neutral line (C9) — the plan is never
// consulted.
function engineStateWords( engine ) {
	if ( engine.provenance !== 'on' ) {
		return (
			label( 'ai_shelf.provenance', engine.provenance ) || neutralLine()
		);
	}
	return label( 'ai_shelf.outcome', engine.state ) || neutralLine();
}

// The chip's display state, from the served codes alone: only an engine Voris
// is checking (`on`) with a known outcome of cited, mentioned or absent shows
// that outcome; anything else — not on the plan, turned off, paused, no data
// yet, or a code the plugin does not know — is `off`.
const CHIP_TONES = [ 'cited', 'mentioned', 'absent' ];

function chipTone( engine ) {
	if ( engine.provenance === 'on' && CHIP_TONES.includes( engine.state ) ) {
		return engine.state;
	}
	return 'off';
}

// One engine chip `{ key, name, state, tone }` for QuestionRow. The key is the served
// engine code, so the row's keys are stable codes, not the display name (R-34).
// An engine the copy list does not name gets the neutral line as its whole chip,
// never the raw code.
function engineChip( engine ) {
	const name = label( 'ai_shelf.engine', engine.engine );
	if ( ! name ) {
		return {
			key: engine.engine,
			name: neutralLine(),
			state: '',
			tone: 'off',
		};
	}
	return {
		key: engine.engine,
		name,
		state: engineStateWords( engine ),
		tone: chipTone( engine ),
	};
}

// The display name for an engine's position spread: its copy-list name, or a
// short neutral label for an engine the list does not name — so the neutral
// sentence (shown once, as the engine's chip) is not repeated here and never
// lands in the group's aria-label (C9, N-10).
function spreadEngineName( engine ) {
	return (
		label( 'ai_shelf.engine', engine.engine ) ||
		__( 'Another engine', 'voris-privacy-first-analytics' )
	);
}

// The served bucket words for the position spread (F-4).
function bucketWords() {
	return {
		top3: label( 'ai_shelf.position_bucket', 'top3' ),
		mid: label( 'ai_shelf.position_bucket', '4to10' ),
		below: label( 'ai_shelf.position_bucket', 'below10' ),
	};
}

function ShareOfVoice( { shareOfVoice } ) {
	const brand = shareOfVoice.brand || {};
	const competitors = shareOfVoice.competitors || [];
	const segments = [
		{
			label: __( 'Your site', 'voris-privacy-first-analytics' ),
			percent: servedPercent( brand.share_pct ),
			own: true,
		},
		...competitors.map( ( competitor ) => ( {
			label: competitorLabel( competitor ),
			percent: servedPercent( competitor.share_pct ),
		} ) ),
	];

	// The share is the card's headline number with its label under it, and the
	// presence share and the bar sit beside it (the design's `.sov`, VOR-1993).
	return (
		<div className="voris-ai-shelf__sov">
			<p className="voris-ai-shelf__headline">
				<span className="voris-ai-shelf__headline-value">
					{ pct( brand.share_pct ) }
				</span>{ ' ' }
				<span className="voris-ai-shelf__headline-label">
					{ __(
						'share of voice across your tracked questions',
						'voris-privacy-first-analytics'
					) }
				</span>
			</p>
			<div className="voris-ai-shelf__sov-detail">
				<p className="voris-ai-shelf__sov-presence">
					<span className="voris-ai-shelf__sov-value voris-fig-support">
						{ pct( brand.presence_share_pct ) }
					</span>{ ' ' }
					<span className="voris-ai-shelf__sov-caption">
						{ __(
							'of answers mention your site',
							'voris-privacy-first-analytics'
						) }
					</span>
				</p>
				<ShareBar segments={ segments } />
			</div>
		</div>
	);
}

function Question( { question } ) {
	const engines = question.engines || [];
	const words = bucketWords();

	return (
		<li className="voris-ai-shelf__question">
			<QuestionRow
				text={ question.text }
				engines={ engines.map( engineChip ) }
			/>
			{ engines
				.filter( ( engine ) => engine.positions )
				.map( ( engine ) => (
					<PositionDistribution
						key={ engine.engine }
						engineName={ spreadEngineName( engine ) }
						top3={ engine.positions.top3 }
						mid={ engine.positions[ '4to10' ] }
						below={ engine.positions.below10 }
						words={ words }
					/>
				) ) }
		</li>
	);
}

export default function AiShelf( {
	card,
	period,
	admin = {},
	onOpenStep,
	onRetry,
} ) {
	const links = admin.links || {};
	const title = __( 'AI shelf', 'voris-privacy-first-analytics' );
	const seeMoreUrl = links.aiVisibility;
	const eyebrow = windowLabel( period );

	const { entry, status } = card || {};
	const body = entry && entry.body;

	// Nothing kept: a first read in flight, or a load that failed outright.
	if ( ! body ) {
		const state = status === 'couldnt_load' ? 'couldnt_load' : 'loading';
		return (
			<VorisCard
				eyebrow={ eyebrow }
				title={ title }
				headingLevel={ 2 }
				seeMoreUrl={ seeMoreUrl }
			>
				<HonestState
					figure={ { state } }
					seeMoreUrl={ seeMoreUrl }
					onRetry={ onRetry }
				/>
			</VorisCard>
		);
	}

	// No live tracked question yet: the guide's step 5 reopens AI visibility.
	if ( body.available !== true && body.reason === 'nothing_yet' ) {
		return (
			<VorisCard
				eyebrow={ eyebrow }
				title={ title }
				headingLevel={ 2 }
				seeMoreUrl={ seeMoreUrl }
			>
				<div
					className="voris-ai-shelf__nothing"
					data-state="nothing_yet"
				>
					<span>
						{ label( 'availability.reason', 'nothing_yet' ) }
					</span>
					<VorisButton
						onClick={ () => onOpenStep( AI_VISIBILITY_STEP ) }
					>
						{ __(
							'Start AI visibility',
							'voris-privacy-first-analytics'
						) }
					</VorisButton>
				</div>
			</VorisCard>
		);
	}

	// Any other unavailable reason: the honest-state words for whatever Voris
	// served (never the raw code).
	if ( body.available !== true ) {
		return (
			<VorisCard
				eyebrow={ eyebrow }
				title={ title }
				headingLevel={ 2 }
				seeMoreUrl={ seeMoreUrl }
			>
				<HonestState
					figure={ { available: false, reason: body.reason } }
					seeMoreUrl={ seeMoreUrl }
				/>
			</VorisCard>
		);
	}

	const shareOfVoice = body.share_of_voice || {};
	const questions = body.questions || [];

	return (
		<VorisCard
			eyebrow={ eyebrow }
			title={ title }
			headingLevel={ 2 }
			seeMoreUrl={ seeMoreUrl }
			footer={
				<Freshness
					fetchedAt={ entry.fetched_at }
					status={ status }
					onRetry={ onRetry }
				/>
			}
		>
			<ShareOfVoice shareOfVoice={ shareOfVoice } />
			<ul className="voris-ai-shelf__questions">
				{ questions.map( ( question ) => (
					<Question key={ question.id } question={ question } />
				) ) }
			</ul>
		</VorisCard>
	);
}
