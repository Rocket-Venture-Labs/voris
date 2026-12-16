/**
 * PositionDistribution — where the store ranks across its tracked questions,
 * shown as the top 3 / 4–10 / below 10 spread (F-4). It renders the three
 * counts under the bucket words it is given (from the copy list), and never a
 * single "#N" rank or one chosen band. When a cited engine's name is given, the
 * spread is a named group ("<Engine> positions") with the engine shown visibly,
 * so a reader on a multi-engine question knows whose spread each one is (R-23).
 * Presentational: the counts, the bucket words and any engine name all come in
 * as props.
 *
 * VOR-2004: one inline row — the caption "Where <engine> cites you" (the engine
 * name in its own element), a small decorative bar whose three segments grow by
 * the served counts (the browser shares the width; nothing is summed here), and
 * each band as its label then its count.
 *
 * @param {Object}  props            Component props.
 * @param {string=} props.engineName The cited engine's name, when the spread is
 *                                   one engine's own; omitted for a bare spread.
 * @param {number}  props.top3       Count ranking in the top 3.
 * @param {number}  props.mid        Count ranking 4–10.
 * @param {number}  props.below      Count ranking below 10.
 * @param {Object}  props.words      The served bucket words `{ top3, mid, below }`.
 * @return {JSX.Element} The position distribution.
 */
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import Pair from './pair';

export default function PositionDistribution( {
	engineName,
	top3,
	mid,
	below,
	words,
} ) {
	// Coerce each served count to a real number so a missing band renders "0", not
	// the literal "undefined" (the bar width already guards with Number || 0).
	const bands = [
		{ key: 'top3', label: words.top3, count: Number( top3 ) || 0 },
		{ key: 'mid', label: words.mid, count: Number( mid ) || 0 },
		{ key: 'below', label: words.below, count: Number( below ) || 0 },
	];

	const list = (
		<ul className="voris-position-distribution">
			{ bands.map( ( band ) => (
				<li
					key={ band.key }
					className="voris-position-distribution__band"
					data-band={ band.key }
				>
					<Pair label={ band.label }>{ String( band.count ) }</Pair>
				</li>
			) ) }
		</ul>
	);

	if ( ! engineName ) {
		return list;
	}

	// The caption names the engine in its own element. A tag, not a split on a
	// placeholder, so a translation may move it or number it freely.
	const caption = createInterpolateElement(
		/* translators: <engine /> is replaced by an AI engine's name, e.g. "ChatGPT". Keep the tag as it is. */
		__( 'Where <engine /> cites you', 'voris-privacy-first-analytics' ),
		{
			engine: (
				<span className="voris-position-distribution__engine">
					{ engineName }
				</span>
			),
		}
	);

	return (
		<div
			className="voris-position-distribution__group"
			role="group"
			aria-label={ sprintf(
				/* translators: %s: an AI engine's name, e.g. "ChatGPT". */
				__( '%s positions', 'voris-privacy-first-analytics' ),
				engineName
			) }
		>
			<span className="voris-position-distribution__caption">
				{ caption }
			</span>
			<span
				className="voris-position-distribution__bar"
				aria-hidden="true"
			>
				{ bands.map( ( band ) => (
					<span
						key={ band.key }
						className="voris-position-distribution__seg"
						data-band={ band.key }
						style={ { flexGrow: Number( band.count ) || 0 } }
					/>
				) ) }
			</span>
			{ list }
		</div>
	);
}
