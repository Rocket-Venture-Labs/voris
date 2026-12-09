/**
 * Turn a served `change` shape into a bare display word and a screen-reader
 * phrase (AC-X3, F-8). The word is never a pill and nothing is computed beyond
 * the sign; a null change renders nothing at all.
 */
import { __, sprintf } from '@wordpress/i18n';
import { label } from './codes';

/**
 * @param {?Object} change The served change, e.g. `{ kind: 'percent', value }`.
 * @return {?{text: string, srText: string}} The word and its spoken phrase, or
 *   null when there is nothing to render.
 */
export function formatChange( change ) {
	if ( ! change ) {
		return null;
	}

	const { kind } = change;

	if ( kind === 'new' ) {
		return {
			text: label( 'change.kind', 'new' ),
			srText: __( 'new this period', 'voris-privacy-first-analytics' ),
		};
	}

	if ( kind === 'none' ) {
		return {
			text: label( 'change.kind', 'none' ),
			srText: __(
				'no change to compare',
				'voris-privacy-first-analytics'
			),
		};
	}

	if ( kind === 'percent' ) {
		const value = Number( change.value );
		if ( value > 0 ) {
			return {
				text: `↑ ${ value }%`,
				srText: sprintf(
					/* translators: %d is the percentage the figure rose. */
					__(
						'up %d%% from the previous period',
						'voris-privacy-first-analytics'
					),
					value
				),
			};
		}
		if ( value < 0 ) {
			const magnitude = Math.abs( value );
			return {
				text: `↓ ${ magnitude }%`,
				srText: sprintf(
					/* translators: %d is the percentage the figure fell. */
					__(
						'down %d%% from the previous period',
						'voris-privacy-first-analytics'
					),
					magnitude
				),
			};
		}
		return {
			text: `0%`,
			srText: __(
				'no change from the previous period',
				'voris-privacy-first-analytics'
			),
		};
	}

	return null;
}
