/**
 * The overview header (AC-D1). It carries the period picker (Today /
 * Last 7 days / Last 30 days, A197's `figures.window` words (F-14), as an
 * `aria-pressed` button group, default Last 30 days —
 * switching never loads a page, it just re-renders the kept window and asks for
 * a refresh), the served date range when an entry carries one, a host-pinned
 * "Open full dashboard" that opens a new tab, a manual Refresh, the connected
 * domain when Voris reports a different one, and the age caption from the plan
 * read's served `fetched_at` — "Updated N minutes ago", or "Couldn't refresh ·
 * as of N minutes ago" when the plan read is stale.
 */
import { useState, useEffect } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { ExternalLink } from '@wordpress/components';
import VorisButton from './primitives/button';
import { updatedCaption, couldntRefreshCaption } from './copy/states';
import { label } from './copy/codes';

// The periods on offer, labelled from the copy list's `figures.window` (F-14).
export const PERIODS = [ 'today', '7d', '30d' ];

// The age caption from the plan answer's served `fetched_at` (R-09): "Updated
// <age>", or "Couldn't refresh · as of <age>" when the plan read is stale.
// Nothing shows until the plan has a served timestamp to age from.
function headerCaption( updatedAt, stale ) {
	if ( ! updatedAt ) {
		return '';
	}
	const seconds = Math.floor( Date.now() / 1000 ) - updatedAt;
	return stale ? couldntRefreshCaption( seconds ) : updatedCaption( seconds );
}

export default function Header( {
	period,
	onPeriodChange,
	onRefresh,
	range,
	updatedAt,
	stale,
	fullDashboardUrl,
	connectedDomain,
} ) {
	// Re-read the clock every 60 s so the age does not freeze while the tab stays
	// open (AC-X4).
	const [ , setTick ] = useState( 0 );
	useEffect( () => {
		const id = setInterval( () => setTick( ( n ) => n + 1 ), 60 * 1000 );
		return () => clearInterval( id );
	}, [] );

	return (
		<header className="voris-header">
			<div
				role="group"
				aria-label={ __( 'Period', 'voris-privacy-first-analytics' ) }
				className="voris-header__period"
			>
				{ PERIODS.map( ( id ) => (
					<VorisButton
						key={ id }
						aria-pressed={ period === id }
						onClick={ () => onPeriodChange( id ) }
					>
						{ label( 'figures.window', id ) }
					</VorisButton>
				) ) }
			</div>

			{ range && <span className="voris-header__range">{ range }</span> }

			{ connectedDomain && (
				<span className="voris-header__domain">
					{ sprintf(
						/* translators: %s: the site domain the Voris account is connected to. */
						__(
							'Connected to %s',
							'voris-privacy-first-analytics'
						),
						connectedDomain
					) }
				</span>
			) }

			<ExternalLink
				className="voris-header__open"
				href={ fullDashboardUrl }
			>
				{ __( 'Open full dashboard', 'voris-privacy-first-analytics' ) }
			</ExternalLink>

			<VorisButton onClick={ onRefresh }>
				{ __( 'Refresh', 'voris-privacy-first-analytics' ) }
			</VorisButton>

			<span className="voris-header__updated">
				{ headerCaption( updatedAt, stale ) }
			</span>
		</header>
	);
}
