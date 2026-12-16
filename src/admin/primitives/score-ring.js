/**
 * ScoreRing — the Agent Readiness score as a ring (plan §8, the `.ring-wrap`
 * svg). The svg is a single `role="img"` with a full label, "Score N of 100,
 * <level>", so assistive technology hears the number and the level name at once
 * (AC-X6). The level name is the 0–5 name Voris serves (0 is "Getting Started",
 * A197 D1) — never a letter grade. There is no change line: no "▲ 6 pts", no
 * points, no product count (§10c). Presentational: score and level come in.
 *
 * VOR-2004: an 88 px ring with a 7 px stroke on a muted track; an optional
 * caption (e.g. "Last checked …") sits under the level name, beside the ring.
 */
import { __, sprintf } from '@wordpress/i18n';

const RING_MAX = 100;
// Circumference of r=37: 2πr ≈ 232.5. The arc fills to the served score.
const CIRCUMFERENCE = 232.5;

export default function ScoreRing( { score, levelName, caption } ) {
	// A missing or non-numeric score must not draw a full ring (which reads as a
	// perfect 100) or print the literal "undefined": clamp to a real 0–100 number.
	const numericScore = Number( score );
	const safeScore = Number.isFinite( numericScore )
		? Math.min( RING_MAX, Math.max( 0, numericScore ) )
		: 0;
	const label = sprintf(
		/* translators: 1: the score, 2: the maximum (100), 3: the level name. */
		__( 'Score %1$d of %2$d, %3$s', 'voris-privacy-first-analytics' ),
		safeScore,
		RING_MAX,
		levelName
	);
	const offset = CIRCUMFERENCE * ( 1 - safeScore / RING_MAX );
	// Decorative in-ring caption (the svg's role="img" label carries the fact).
	const maxText = `/ ${ RING_MAX }`;

	return (
		<div className="voris-score-ring">
			<svg
				className="voris-score-ring__svg"
				role="img"
				aria-label={ label }
				width="88"
				height="88"
				viewBox="0 0 88 88"
			>
				<circle
					cx="44"
					cy="44"
					r="37"
					fill="none"
					stroke="var(--muted)"
					strokeWidth="7"
				/>
				<circle
					cx="44"
					cy="44"
					r="37"
					fill="none"
					stroke="var(--accent)"
					strokeWidth="7"
					strokeLinecap="round"
					strokeDasharray={ CIRCUMFERENCE }
					strokeDashoffset={ offset }
					transform="rotate(-90 44 44)"
				/>
				<text
					className="voris-score-ring__score"
					x="44"
					y="47"
					textAnchor="middle"
				>
					{ String( safeScore ) }
				</text>
				<text
					className="voris-score-ring__max"
					x="44"
					y="61"
					textAnchor="middle"
				>
					{ maxText }
				</text>
			</svg>
			<div className="voris-score-ring__text">
				<span className="voris-score-ring__level" aria-hidden="true">
					{ levelName }
				</span>
				{ caption }
			</div>
		</div>
	);
}
