/**
 * StatCard — one metric: an eyebrow label, the HonestState value (so a figure
 * is shown in whatever state Voris served it) and, when a change is
 * served, a bare signed mono delta (F-8: no pill, no "server-truth" badge). The
 * visible delta carries the arrow; its screen-reader phrase is spoken instead,
 * so assistive technology hears "up 12% …", not "up arrow 12 percent". An
 * optional caption sits below. A null change renders no delta at all.
 */
import { VisuallyHidden } from '@wordpress/components';
import Eyebrow from './eyebrow';
import HonestState from './honest-state';
import { formatChange } from '../copy/change';

function deltaDirection( change ) {
	if ( change && change.kind === 'percent' ) {
		const value = Number( change.value );
		if ( value > 0 ) {
			return 'up';
		}
		if ( value < 0 ) {
			return 'down';
		}
		return 'flat';
	}
	return 'neutral';
}

/**
 * The bare signed change with its spoken phrase, coloured by its direction
 * (up teal, down amber). Shared with the tiles and cards that lay out their own
 * figures (the Revenue tile, Revenue & refunds), so every change on the screen
 * looks the same (VOR-1988). Renders nothing when no change is served.
 *
 * @param {Object}  props        Props.
 * @param {?Object} props.change The served change, or null.
 * @return {?JSX.Element} The delta, or null.
 */
export function Delta( { change } ) {
	const delta = formatChange( change );
	if ( ! delta ) {
		return null;
	}
	return (
		<span
			className="voris-stat-card__delta"
			data-direction={ deltaDirection( change ) }
		>
			<span aria-hidden="true">{ delta.text }</span>
			<VisuallyHidden>{ delta.srText }</VisuallyHidden>
		</span>
	);
}

export default function StatCard( {
	label,
	figure,
	change = null,
	caption,
	seeMoreUrl,
	fullDashboardUrl,
	onRetry,
} ) {
	return (
		<div className="voris-stat-card">
			<Eyebrow>{ label }</Eyebrow>
			<div className="voris-stat-card__value">
				<HonestState
					figure={ figure }
					seeMoreUrl={ seeMoreUrl }
					fullDashboardUrl={ fullDashboardUrl }
					onRetry={ onRetry }
				/>
			</div>
			<Delta change={ change } />
			{ caption && (
				<span className="voris-stat-card__caption">{ caption }</span>
			) }
		</div>
	);
}
