/**
 * DailyBars — the revenue-and-refunds daily chart (plan §8, the `.chart` bars).
 * The bars are decorative and `aria-hidden`; the real alternative is a table
 * that states the same facts — one row per served date, with revenue and
 * refunds formatted in the served currency (AC-X6, §10c: per currency, refunds
 * in words with their own column, never red alone). The table is always in the
 * accessibility tree; a visible "Show as table" toggle reveals it for sighted
 * readers. Presentational: the days and the currency come in; nothing is summed.
 *
 * VOR-2004: revenue rises from one baseline and a day's refund hangs below it
 * in its own band; the first and last served date name the axis. With
 * `chart={ false }` (a further currency's compact row) no bars are drawn, and
 * the toggle and the table stay. With `table={ false }` only the picture is
 * drawn: that is for the welcome screen's sample excerpt alone, whose days are
 * made up and so are not offered as facts to read. A card that shows served
 * figures always keeps its table.
 */
import { Button } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { userLocale } from '../locale';

// A served `YYYY-MM-DD` date as a short axis label ("11 Nov"), UTC like the
// served windows. A date that does not parse is shown as served.
function axisDate( date ) {
	const when = new Date( `${ date }T00:00:00Z` );
	if ( isNaN( when.getTime() ) ) {
		return String( date );
	}
	return new Intl.DateTimeFormat( userLocale(), {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC',
	} ).format( when );
}

// Format an amount in the served currency, degrading to the bare number when the
// code is not a valid ISO 4217 currency. A bad code must not throw: there is no
// error boundary, so an unguarded formatter would blank the whole overview. Mirrors
// the dashboard money formatters (revenue-card, key-figures).
function formatMoney( amount, currency ) {
	if ( ! currency || currency === 'unknown' ) {
		return String( amount );
	}
	try {
		return new Intl.NumberFormat( userLocale(), {
			style: 'currency',
			currency,
		} ).format( Number( amount ) );
	} catch ( e ) {
		return String( amount );
	}
}

export default function DailyBars( {
	days = [],
	currency,
	chart = true,
	table = true,
} ) {
	const [ open, setOpen ] = useState( false );

	// Visual scale only; the figures shown to the reader live in the table.
	const peak = Math.max( 1, ...days.map( ( day ) => day.revenue ) );

	return (
		<div className="voris-daily-bars" data-chart={ chart }>
			{ chart && (
				<div className="voris-daily-bars__chart" aria-hidden="true">
					{ days.map( ( day ) => {
						const revenueHeight = `${
							( day.revenue / peak ) * 100
						}%`;
						return (
							<span
								key={ day.date }
								className="voris-daily-bars__col"
							>
								<span className="voris-daily-bars__up">
									<span
										className="voris-daily-bars__bar"
										style={ { height: revenueHeight } }
									/>
								</span>
								<span className="voris-daily-bars__down">
									{ day.refunds > 0 && (
										<span
											className="voris-daily-bars__refund"
											style={ {
												'--voris-refund-ratio':
													day.refunds / peak,
											} }
										/>
									) }
								</span>
							</span>
						);
					} ) }
				</div>
			) }
			{ chart && days.length > 0 && (
				<div className="voris-daily-bars__axis" aria-hidden="true">
					<span>{ axisDate( days[ 0 ].date ) }</span>
					<span>{ axisDate( days[ days.length - 1 ].date ) }</span>
				</div>
			) }
			{ table && (
				<>
					<Button
						className="voris-daily-bars__toggle"
						variant="tertiary"
						aria-expanded={ open }
						onClick={ () => setOpen( ! open ) }
					>
						{ __(
							'Show as table',
							'voris-privacy-first-analytics'
						) }
					</Button>
					<table
						className="voris-daily-bars__table"
						data-open={ open }
					>
						<caption className="voris-daily-bars__caption">
							{ __(
								'Daily revenue and refunds',
								'voris-privacy-first-analytics'
							) }
						</caption>
						<thead>
							<tr>
								<th scope="col">
									{ __(
										'Date',
										'voris-privacy-first-analytics'
									) }
								</th>
								<th scope="col">
									{ __(
										'Revenue',
										'voris-privacy-first-analytics'
									) }
								</th>
								<th scope="col">
									{ __(
										'Refunds',
										'voris-privacy-first-analytics'
									) }
								</th>
							</tr>
						</thead>
						<tbody>
							{ days.map( ( day ) => (
								<tr key={ day.date }>
									<td>{ day.date }</td>
									<td>
										{ formatMoney( day.revenue, currency ) }
									</td>
									<td>
										{ formatMoney( day.refunds, currency ) }
									</td>
								</tr>
							) ) }
						</tbody>
					</table>
				</>
			) }
		</div>
	);
}
