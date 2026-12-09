/**
 * Usage — the served plan usage against the monthly event allowance (R-13, spec
 * §8, AC-P1). It shows the same facts the settings tab showed before T-020, now
 * on the dashboard and inside step 2 (the plan notices and the usage bar moved
 * out of settings so nothing is shown twice).
 *
 * Everything is read from the plan read the app and the step already hold:
 * `plan.read.usage` (`state`, `events`, `measuredAt`), `plan.read.limits`
 * (`eventsPerMonth`) and the proxy's `plan.stale`. The one computation is the
 * share used (events ÷ cap, capped at 100) — the two numbers are Voris's own,
 * rendered verbatim, so a plan change needs no plugin update (CL10). The msgids
 * are the ones the old `render_plan_summary()` carried, so their translations
 * carry over.
 *
 *  - "N of M events used this billing period (P%)", with a progressbar labelled
 *    "Share of your monthly event allowance used";
 *  - "Usage has not yet been measured this billing period." for a real
 *    not-yet-measured zero;
 *  - "As of <measuredAt>", the served measurement time;
 *  - the "could not be reached … last known usage" caveat when the plan read is
 *    stale (a kept-but-not-refreshed figure, never shown as fresh).
 */
import { __, sprintf } from '@wordpress/i18n';
import { userLocale } from '../locale';

// A served count in the WordPress user's locale, formatted and never computed.
function formatCount( n ) {
	return new Intl.NumberFormat( userLocale() ).format( n );
}

// The served measurement time as a readable date on the viewer's own clock, in
// the WordPress user's locale — like every other time the overview shows, with
// no time-zone override, so "As of" reads the viewer's local time (N-05).
function formatMeasuredAt( iso ) {
	const when = new Date( iso );
	if ( isNaN( when.getTime() ) ) {
		return '';
	}
	return new Intl.DateTimeFormat( userLocale(), {
		dateStyle: 'medium',
		timeStyle: 'short',
	} ).format( when );
}

export default function Usage( { plan = {} } ) {
	const read = plan.read || {};
	const usage = read.usage || {};
	const limits = read.limits || {};
	const state = usage.state || '';

	// Nothing to show until the plan read carries a usage state.
	if ( '' === state ) {
		return null;
	}

	const cap = Number( limits.eventsPerMonth ) || 0;
	const used = Number( usage.events ) || 0;
	const measured = 'measured' === state && cap > 0;
	const percent = measured
		? Math.min( 100, Math.round( ( used / cap ) * 100 ) )
		: 0;
	const measuredAt = formatMeasuredAt( usage.measuredAt );

	return (
		<section className="voris-usage" data-testid="voris-usage">
			<h2 className="voris-usage__heading">
				{ __( 'Plan & usage', 'voris-privacy-first-analytics' ) }
			</h2>

			{ plan.stale && (
				<p className="voris-usage__stale">
					{ __(
						'Voris could not be reached to refresh these figures. Showing the last known usage.',
						'voris-privacy-first-analytics'
					) }
				</p>
			) }

			{ 'not_yet_measured' === state && (
				<p className="voris-usage__not-measured">
					{ __(
						'Usage has not yet been measured this billing period.',
						'voris-privacy-first-analytics'
					) }
				</p>
			) }

			{ measured && (
				<>
					<p className="voris-usage__line">
						{ sprintf(
							/* translators: 1: events used, 2: monthly cap, 3: percentage. */
							__(
								'%1$s of %2$s events used this billing period (%3$d%%).',
								'voris-privacy-first-analytics'
							),
							formatCount( used ),
							formatCount( cap ),
							percent
						) }
					</p>
					<progress
						className="voris-usage__bar"
						max="100"
						value={ percent }
						aria-label={ __(
							'Share of your monthly event allowance used',
							'voris-privacy-first-analytics'
						) }
					/>
					{ measuredAt && (
						<p className="voris-usage__as-of">
							{ sprintf(
								/* translators: %s: date and time Voris last measured usage. */
								__(
									'As of %s.',
									'voris-privacy-first-analytics'
								),
								measuredAt
							) }
						</p>
					) }
				</>
			) }
		</section>
	);
}
