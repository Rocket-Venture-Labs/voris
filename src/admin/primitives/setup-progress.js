/**
 * SetupProgress — the guide's header progress (plan §8; §10c). It renders the
 * "N of M done" count from props and a `role="progressbar"` with its aria
 * values, so assistive technology hears the same count the sighted eye reads.
 * It computes no steps: `done` and `total` come in from the step model. There
 * is no time estimate (§10c: no "~2 min left").
 */
import { __, sprintf } from '@wordpress/i18n';

export default function SetupProgress( { done, total } ) {
	const count = sprintf(
		/* translators: 1: steps done, 2: steps that apply. */
		__( '%1$d of %2$d done', 'voris-privacy-first-analytics' ),
		done,
		total
	);
	const pct = total > 0 ? Math.round( ( done / total ) * 100 ) : 0;

	return (
		<div className="voris-setup-progress">
			<span className="voris-setup-progress__count">{ count }</span>
			<div
				className="voris-setup-progress__track"
				role="progressbar"
				aria-label={ __(
					'Setup progress',
					'voris-privacy-first-analytics'
				) }
				aria-valuenow={ done }
				aria-valuemin={ 0 }
				aria-valuemax={ total }
				aria-valuetext={ count }
			>
				<span
					className="voris-setup-progress__fill"
					style={ { width: `${ pct }%` } }
				/>
			</div>
		</div>
	);
}
