/**
 * The key figures card (AC-D2, plan §8) — the four headline numbers for the
 * bound site: visitors, pageviews, revenue and the fourth figure (orders on a
 * store, conversions on a goal site, absent when neither is served). Each tile
 * is a named group and shows the figure in whatever honest state Voris served
 * it — a value, a zero, an availability reason, or a kept-but-stale read — with
 * NO branch on the privacy-mode letter (decision 14): visibility comes from each
 * figure's own `available`/`reason`, so Mode C unlocks visitors the moment Voris
 * serves them, and Mode A's served `unavailable_in_privacy_mode` reads "Not
 * counted" with a caption saying why and how to count them (VOR-1993). Revenue
 * is one value per served currency, each formatted in
 * its own currency and never summed. A change shows only when served; the period
 * line names the served range.
 *
 * VOR-2004: the served range sits on the right of the header and the freshness
 * caption in the footer. The Revenue tile leads with the first served currency;
 * every further one is a compact row under it at the supporting-figure size.
 *
 * F-9: a site-ID install with no account connection gets step 1's connect card
 * in place of the tiles, and the app makes no figure read (gated in app.js).
 */
import { __, sprintf } from '@wordpress/i18n';
import VorisCard from '../primitives/card';
import StatCard, { Delta } from '../primitives/stat-card';
import Eyebrow from '../primitives/eyebrow';
import HonestState, { Freshness } from '../primitives/honest-state';
import { label } from '../copy/codes';
import { userLocale } from '../locale';
import AccountStep from '../setup/account-step';
import PrivacyBadges from './badge-row';
import CollectionBand from './collection-band';
import { storeWaitingWords } from './store-words';

/**
 * Format the served `range` as the period line, e.g. `{ from: '2026-11-10',
 * to: '2026-11-17' }` → "10–17 Nov, UTC". A string is passed through (already a
 * display line); a missing or partial range yields ''. UTC throughout, because
 * the windows the reads echo are UTC dates.
 *
 * @param {?(Object|string)} range The served range.
 * @return {string} The period line, or '' when there is nothing to show.
 */
export function formatRange( range ) {
	if ( ! range ) {
		return '';
	}
	if ( typeof range === 'string' ) {
		return range;
	}
	const { from, to } = range;
	if ( ! from || ! to ) {
		return '';
	}
	const fromDate = new Date( `${ from }T00:00:00Z` );
	const toDate = new Date( `${ to }T00:00:00Z` );
	if ( isNaN( fromDate.getTime() ) || isNaN( toDate.getTime() ) ) {
		return '';
	}
	const day = ( d ) =>
		new Intl.DateTimeFormat( userLocale(), {
			day: 'numeric',
			timeZone: 'UTC',
		} ).format( d );
	const month = ( d ) =>
		new Intl.DateTimeFormat( userLocale(), {
			month: 'short',
			timeZone: 'UTC',
		} ).format( d );

	const sameMonth =
		fromDate.getUTCFullYear() === toDate.getUTCFullYear() &&
		fromDate.getUTCMonth() === toDate.getUTCMonth();

	let span;
	if ( from === to ) {
		// A single-day window is one date, not "17–17 Nov" (R-34).
		span = `${ day( fromDate ) } ${ month( fromDate ) }`;
	} else if ( sameMonth ) {
		span = `${ day( fromDate ) }–${ day( toDate ) } ${ month( toDate ) }`;
	} else {
		span = `${ day( fromDate ) } ${ month( fromDate ) } – ${ day(
			toDate
		) } ${ month( toDate ) }`;
	}

	return sprintf(
		/* translators: %s: a UTC date range such as "10–17 Nov". */
		__( '%s, UTC', 'voris-privacy-first-analytics' ),
		span
	);
}

/**
 * Format a served count for the site locale — grouping only, no rounding or
 * scaling (`Intl.NumberFormat`). A value that is not a finite number (an absent
 * figure, or an already-formatted string) is passed through untouched, so only
 * the raw counts Voris serves are grouped.
 *
 * @param {number|string|null|undefined} value The served value.
 * @return {number|string|null|undefined} The grouped count, or the value unchanged when it is not a number.
 */
function formatCount( value ) {
	const n = Number( value );
	if ( ! Number.isFinite( n ) ) {
		return value;
	}
	return new Intl.NumberFormat( userLocale() ).format( n );
}

/**
 * Map a served figure (`{ available, current, reason }`) to the shape
 * `HonestState` reads. A kept read a refresh could not update carries the value
 * through the `couldnt_refresh` state (plan §5); an unavailable figure keeps its
 * served reason; a missing figure resolves to loading. The shown count is
 * grouped for the locale (formatting only).
 *
 * @param {?Object}          served The served figure, or undefined.
 * @param {string=}          status The entry's per-card status from `applyAnswer`.
 * @param {(number|string)=} value  The display value to show (defaults to `current`).
 * @return {?Object} The `HonestState` figure.
 */
function toFigure( served, status, value ) {
	// Absent from a loaded body: a figure the plugin cannot account for, shown as
	// the neutral unknown line, never as a never-ending "Loading…" (R-34).
	if ( ! served ) {
		return { state: 'unknown' };
	}
	const shown = formatCount( value === undefined ? served.current : value );
	if ( status === 'couldnt_refresh' && served.available === true ) {
		return { state: 'couldnt_refresh', value: shown };
	}
	if ( served.available === true ) {
		return { available: true, value: shown };
	}
	return { available: false, reason: served.reason };
}

// A tile is a named group so assistive technology can move between figures.
function Tile( { name, children } ) {
	return (
		<div
			className="voris-key-figures__tile"
			role="group"
			aria-label={ name }
		>
			{ children }
		</div>
	);
}

function formatMoney( amount, currency ) {
	try {
		return new Intl.NumberFormat( userLocale(), {
			style: 'currency',
			currency,
		} ).format( Number( amount ) );
	} catch {
		return String( amount );
	}
}

// One served currency's amount formatted in its own currency (the `unknown`
// currency has no code to format, so it is shown as served), in the shape
// `HonestState` reads, kept-but-stale when a refresh could not update it.
function currencyFigure( entry, status ) {
	const money =
		entry.currency === 'unknown'
			? String( entry.current )
			: formatMoney( entry.current, entry.currency );
	return status === 'couldnt_refresh'
		? { state: 'couldnt_refresh', value: money }
		: { available: true, value: money };
}

// The unknown currency is worded from the copy list.
function CurrencyNote( { entry } ) {
	if ( entry.currency !== 'unknown' ) {
		return null;
	}
	return (
		<span className="voris-key-figures__currency-note">
			{ label( 'revenue.currency', 'unknown' ) }
		</span>
	);
}

// The lead served currency: its amount at the tile's lead size, plus the served
// change. Never added to another currency.
function CurrencyRow( { entry, status } ) {
	const figure = currencyFigure( entry, status );

	return (
		<div className="voris-key-figures__currency">
			<div className="voris-stat-card__value">
				<HonestState figure={ figure } />
			</div>
			<CurrencyNote entry={ entry } />
			<Delta change={ entry.change } />
		</div>
	);
}

// A further served currency: one compact muted row under the lead, its amount
// at the supporting size with its served change beside it (the design's
// `.kf__also`). Never added to another currency.
function CurrencyAlso( { entry, status } ) {
	return (
		<div className="voris-key-figures__also">
			<span className="voris-fig-support">
				<HonestState figure={ currencyFigure( entry, status ) } />
			</span>
			<Delta change={ entry.change } />
			<CurrencyNote entry={ entry } />
		</div>
	);
}

// The Revenue tile is laid out as the other three tiles' StatCard is (eyebrow,
// value, change), so its figure, change colour and spacing match theirs
// (VOR-1988); it differs only in holding one value per served currency.
function RevenueTile( { revenue, status, site } ) {
	const name = __( 'Revenue', 'voris-privacy-first-analytics' );

	// No store report for the site: the served reason (not_enabled). On a
	// reporting WooCommerce site with no order report yet, F-3 overrides the
	// served words with step 3's "Waiting for the first order".
	if ( ! revenue || revenue.available !== true ) {
		const waiting = storeWaitingWords( site, revenue && revenue.reason );
		return (
			<Tile name={ name }>
				<div className="voris-stat-card">
					<Eyebrow>{ name }</Eyebrow>
					<div className="voris-stat-card__value">
						{ waiting ? (
							<span
								className="voris-honest-state"
								data-state="not_enabled"
							>
								{ waiting }
							</span>
						) : (
							<HonestState
								figure={ toFigure( revenue, status ) }
							/>
						) }
					</div>
				</div>
			</Tile>
		);
	}

	const currencies = revenue.currencies || [];

	return (
		<Tile name={ name }>
			<div className="voris-stat-card">
				<Eyebrow>{ name }</Eyebrow>
				{ currencies.length === 0 ? (
					<div className="voris-stat-card__value">
						<HonestState figure={ { available: true, value: 0 } } />
					</div>
				) : (
					currencies.map( ( entry, i ) =>
						i === 0 ? (
							<CurrencyRow
								key={ entry.currency }
								entry={ entry }
								status={ status }
							/>
						) : (
							<CurrencyAlso
								key={ entry.currency }
								entry={ entry }
								status={ status }
							/>
						)
					)
				) }
			</div>
		</Tile>
	);
}

// Visitors' own plain words for a served reason, keyed by the reason (VOR-1993):
// the value-slot state and the caption that says why and how to count them. The
// served reason decides, never the mode letter (decision 14).
const VISITORS_REASONS = {
	unavailable_in_privacy_mode: {
		state: 'not_counted',
		caption: () =>
			__(
				"Your privacy mode keeps no identifiers, so visitors can't be told apart. Turn on same-day visits in Voris to count them.",
				'voris-privacy-first-analytics'
			),
	},
};

function visitorsReason( visitors ) {
	if (
		! visitors ||
		visitors.available === true ||
		! Object.prototype.hasOwnProperty.call(
			VISITORS_REASONS,
			visitors.reason
		)
	) {
		return null;
	}
	return VISITORS_REASONS[ visitors.reason ];
}

function visitorsCaption( visitors ) {
	const reason = visitorsReason( visitors );
	if ( reason ) {
		return reason.caption();
	}
	const available = visitors && visitors.available === true;
	const percent =
		available && visitors.coverage ? visitors.coverage.percent : null;
	if ( percent === null || percent === undefined ) {
		return undefined;
	}
	return sprintf(
		/* translators: %d: the approximate percentage of traffic the visitor count covers. */
		__(
			"covers about %d%% of this site's traffic",
			'voris-privacy-first-analytics'
		),
		percent
	);
}

function VisitorsTile( { visitors, status, seeMoreUrl } ) {
	const name = __( 'Visitors', 'voris-privacy-first-analytics' );
	const available = visitors && visitors.available === true;
	const reason = visitorsReason( visitors );
	const caption = visitorsCaption( visitors );

	return (
		<Tile name={ name }>
			<StatCard
				label={ name }
				figure={
					reason
						? { state: reason.state }
						: toFigure( visitors, status )
				}
				change={ available ? visitors.change || null : null }
				caption={ caption }
				seeMoreUrl={ seeMoreUrl }
			/>
		</Tile>
	);
}

function FigureTile( { name, served, status, seeMoreUrl } ) {
	const available = served && served.available === true;
	return (
		<Tile name={ name }>
			<StatCard
				label={ name }
				figure={ toFigure( served, status ) }
				change={ available ? served.change || null : null }
				seeMoreUrl={ seeMoreUrl }
			/>
		</Tile>
	);
}

function FourthTile( { fourth, status, seeMoreUrl } ) {
	// Absent when the site serves neither orders nor conversions.
	if ( ! fourth || ! fourth.kind ) {
		return null;
	}
	const name = label( 'figures.fourth.kind', fourth.kind );

	// A kind the copy list does not carry yet (C9): the neutral line, its link,
	// never the raw code.
	if ( ! name ) {
		return (
			<Tile name={ __( 'More', 'voris-privacy-first-analytics' ) }>
				<HonestState
					figure={ { available: false, reason: fourth.kind } }
					seeMoreUrl={ seeMoreUrl }
				/>
			</Tile>
		);
	}

	// The contract serves the fourth figure as a value — { kind, current, change }
	// with no `available` key — so a served fourth of a known kind is shown as a
	// value, never resolved to the unknown-code line (T-048). Only a conversions
	// count Voris couldn't load carries `available: false` with its reason
	// (`couldnt_load`, VOR-1852); that one keeps its reason.
	return (
		<FigureTile
			name={ name }
			served={
				fourth.available === false
					? fourth
					: { ...fourth, available: true }
			}
			status={ status }
			seeMoreUrl={ seeMoreUrl }
		/>
	);
}

export default function KeyFigures( {
	card,
	period,
	admin = {},
	connected = true,
	onConnected,
	onRetry,
} ) {
	const title = __( 'Key figures', 'voris-privacy-first-analytics' );
	const links = admin.links || {};
	const site = admin.site || {};
	const seeMoreUrl = links.openFull;

	// F-9: a site-ID install with no account connection. Step 1's controls stand
	// in for the figures; the app makes no figure read while unconnected.
	if ( ! connected ) {
		return (
			<VorisCard title={ title } headingLevel={ 2 }>
				<p className="voris-key-figures__connect">
					{ __(
						'Connect your Voris account to see your figures here',
						'voris-privacy-first-analytics'
					) }
				</p>
				<AccountStep admin={ admin } onConnected={ onConnected } />
			</VorisCard>
		);
	}

	const { entry, status } = card || {};
	const body = entry && entry.body;

	// Nothing kept: a first read in flight, or a load that failed outright.
	if ( ! body ) {
		const state = status === 'couldnt_load' ? 'couldnt_load' : 'loading';
		return (
			<VorisCard
				title={ title }
				headingLevel={ 2 }
				seeMoreUrl={ seeMoreUrl }
			>
				<HonestState
					figure={ { state } }
					seeMoreUrl={ seeMoreUrl }
					onRetry={ onRetry }
				/>
			</VorisCard>
		);
	}

	const figures = body.figures || {};
	const periodLine = formatRange( body.range );

	return (
		<VorisCard
			title={ title }
			headingLevel={ 2 }
			seeMoreUrl={ seeMoreUrl }
			aside={
				periodLine && (
					<p
						className="voris-key-figures__period"
						data-period={ period }
					>
						{ periodLine }
					</p>
				)
			}
			footer={
				<Freshness
					fetchedAt={ entry.fetched_at }
					status={ status }
					onRetry={ onRetry }
				/>
			}
		>
			<CollectionBand collection={ figures.collection } />
			<PrivacyBadges privacyMode={ body.privacy_mode } site={ site } />
			<div className="voris-key-figures__tiles">
				<VisitorsTile
					visitors={ figures.visitors }
					status={ status }
					seeMoreUrl={ seeMoreUrl }
				/>
				<FigureTile
					name={ __( 'Pageviews', 'voris-privacy-first-analytics' ) }
					served={ figures.pageviews }
					status={ status }
					seeMoreUrl={ seeMoreUrl }
				/>
				<RevenueTile
					revenue={ figures.revenue }
					status={ status }
					site={ site }
				/>
				<FourthTile
					fourth={ figures.fourth }
					status={ status }
					seeMoreUrl={ seeMoreUrl }
				/>
			</div>
		</VorisCard>
	);
}
