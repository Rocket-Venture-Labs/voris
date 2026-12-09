/**
 * CollectionBand — the warning band above the key figures when Voris has paused
 * collection for the site (F-6; plan §5, §7a). It is driven only by the figures
 * read's `collection` block, never by the plan read's `ingest.accepting`, which
 * misses two of the three pause kinds (A197 F-7).
 *
 *  - `state: collecting` (or no block): nothing is rendered.
 *  - `state: paused`: a band that reads "Collection paused since <date>" when a
 *    start date is served, or "Collection paused" when it is not (the Free-plan
 *    cap records no start date, so `since` is null, A197 F-4), followed by the
 *    pause reason's own words from the shared copy list.
 *
 * Figures still carry the numbers up to the pause, so the band warns beside the
 * kept figures rather than replacing them.
 */
import { __, sprintf } from '@wordpress/i18n';
import { label } from '../copy/codes';
import { userLocale } from '../locale';

/**
 * Format a served ISO 8601 `since` as a short UTC date ("2 Nov"). Day then
 * month, worded in the WordPress user's locale (R-34), in UTC as the key-figures
 * period line is. Returns '' when there is no usable date.
 *
 * @param {?string} since The served start date, or null.
 * @return {string} The short date, or '' when absent or unparseable.
 */
function formatSince( since ) {
	if ( ! since ) {
		return '';
	}
	const date = new Date( since );
	if ( isNaN( date.getTime() ) ) {
		return '';
	}
	const day = new Intl.DateTimeFormat( userLocale(), {
		day: 'numeric',
		timeZone: 'UTC',
	} ).format( date );
	const month = new Intl.DateTimeFormat( userLocale(), {
		month: 'short',
		timeZone: 'UTC',
	} ).format( date );
	return `${ day } ${ month }`;
}

export default function CollectionBand( { collection } ) {
	if ( ! collection || collection.state !== 'paused' ) {
		return null;
	}

	const since = formatSince( collection.since );
	const headline = since
		? sprintf(
				/* translators: %s: a short UTC date such as "2 Nov". */
				__(
					'Collection paused since %s',
					'voris-privacy-first-analytics'
				),
				since
		  )
		: __( 'Collection paused', 'voris-privacy-first-analytics' );
	const reason = label( 'collection.reason', collection.reason );

	return (
		<div
			className="voris-collection-band"
			role="status"
			data-testid="voris-collection-band"
		>
			<p className="voris-collection-band__headline">{ headline }</p>
			{ reason && (
				<p className="voris-collection-band__reason">{ reason }</p>
			) }
		</div>
	);
}
