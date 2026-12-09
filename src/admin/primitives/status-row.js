/**
 * StatusRow — a label, an optional detail line and a state badge (plan §8, the
 * `.fieldrow`). The state is shown in words, never colour alone: `waiting`,
 * `connected` and `off` each map to a badge tone and its wording. Presentational
 * — the caller passes the state; this row only dresses it. A caller may override
 * the `waiting` wording (e.g. "Waiting for the first order") with `waitingText`.
 */
import { __ } from '@wordpress/i18n';
import VorisBadge from './badge';

const STATUS = {
	waiting: {
		tone: 'warn',
		text: __(
			'Waiting for the first event',
			'voris-privacy-first-analytics'
		),
	},
	connected: {
		tone: 'ok',
		text: __( 'Connected', 'voris-privacy-first-analytics' ),
	},
	off: {
		tone: 'neutral',
		text: __( 'Off', 'voris-privacy-first-analytics' ),
	},
};

export default function StatusRow( { label, detail, status, waitingText } ) {
	const base = STATUS[ status ] || STATUS.waiting;
	const badge =
		'waiting' === status && waitingText
			? { ...base, text: waitingText }
			: base;

	return (
		<div className="voris-status-row">
			<span className="voris-status-row__text">
				<span className="voris-status-row__label">{ label }</span>
				{ detail && (
					<span className="voris-status-row__detail">{ detail }</span>
				) }
			</span>
			<VorisBadge tone={ badge.tone }>{ badge.text }</VorisBadge>
		</div>
	);
}
