/**
 * The Revenue & refunds card (AC-D5, plan §8) — the bound store's own reported
 * numbers, per currency, never summed or converted across currencies and never
 * computed in the plugin. Each served currency gets its own block: revenue (with
 * its served change), orders, refunds, the served average order, and a daily
 * trend through DailyBars with the table alternative. `average_order` is served
 * as null when a currency saw no orders (e.g. a refund-only currency); it shows
 * as "—" with the spoken "No orders in this period", never a computed 0.
 *
 * The card is "Reported by your store" (§10c), absent without WooCommerce
 * (AC-X10), and ends with "See more in Voris" (`links.revenue`, the host-pinned
 * app root per F-10). A `not_enabled` read on a reporting WooCommerce site with
 * no order report yet reads step 3's "Waiting for the first order" (F-3), the
 * one helper shared with the key-figures revenue tile.
 *
 * VOR-2004: the first served currency leads (its revenue, a ledger of the rest
 * and the daily chart beside it); every further currency is one compact row
 * with its own table alternative. The freshness caption sits in the footer.
 */
import { VisuallyHidden } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import VorisCard from '../primitives/card';
import HonestState, { Freshness } from '../primitives/honest-state';
import DailyBars from '../primitives/daily-bars';
import { Delta } from '../primitives/stat-card';
import Ledger from '../primitives/ledger';
import Pair from '../primitives/pair';
import { label } from '../copy/codes';
import { userLocale } from '../locale';
import { storeWaitingWords } from './store-words';

// A served amount in its own currency. The `unknown` currency has no code to
// format, so its amount is shown as served and worded from the copy list.
function formatMoney( amount, currency ) {
	if ( currency === 'unknown' ) {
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

// The served average order, or "—" with the spoken "No orders in this period"
// when Voris serves null (a currency with no orders) — never a computed 0.
function averageOrder( entry ) {
	if ( entry.average_order === null || entry.average_order === undefined ) {
		return (
			<>
				<span aria-hidden="true">{ '—' }</span>
				<VisuallyHidden>
					{ __(
						'No orders in this period',
						'voris-privacy-first-analytics'
					) }
				</VisuallyHidden>
			</>
		);
	}
	return formatMoney( entry.average_order, entry.currency );
}

// A currency's served revenue in the shape `HonestState` reads, kept-but-stale
// when a refresh could not update it.
function revenueFigure( entry, status ) {
	const money = formatMoney( entry.revenue, entry.currency );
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
		<span className="voris-revenue-card__currency-note">
			{ label( 'revenue.currency', 'unknown' ) }
		</span>
	);
}

// The daily trend for one currency: each served date's entry for this currency
// only, so each currency keeps its own gap-free series (never merged).
function seriesForCurrency( daily, currency ) {
	return ( daily || [] ).map( ( day ) => {
		const entry =
			( day.currencies || [] ).find( ( c ) => c.currency === currency ) ||
			{};
		return {
			date: day.date,
			revenue: entry.revenue || 0,
			refunds: entry.refunds || 0,
		};
	} );
}

// The lead line's label: "Revenue · EUR", or plain "Revenue" for the unknown
// currency, which has no code to show (its note says why).
function leadLabel( currency ) {
	const name = __( 'Revenue', 'voris-privacy-first-analytics' );
	if ( currency === 'unknown' ) {
		return name;
	}
	return sprintf(
		/* translators: 1: "Revenue", 2: a currency code such as "EUR". */
		__( '%1$s · %2$s', 'voris-privacy-first-analytics' ),
		name,
		currency
	);
}

// The first served currency: the lead revenue figure with its change, the
// ledger of orders, average order and refunds, and the daily chart beside them
// (the design's `.rev`).
function CurrencyBlock( { entry, daily, status } ) {
	return (
		<div
			className="voris-revenue-card__currency"
			role="group"
			aria-label={ entry.currency }
		>
			<div className="voris-revenue-card__figures">
				<div className="voris-revenue-card__lead">
					<span className="voris-eyebrow voris-revenue-card__lead-label">
						<span
							className="voris-revenue-card__swatch"
							aria-hidden="true"
						/>
						{ leadLabel( entry.currency ) }
					</span>
					<div
						className="voris-revenue-card__lead-line"
						data-field="revenue"
					>
						<span className="voris-fig-lead">
							<HonestState
								figure={ revenueFigure( entry, status ) }
							/>
						</span>
						<Delta change={ entry.change } />
					</div>
					<CurrencyNote entry={ entry } />
				</div>
				<Ledger
					rows={ [
						{
							key: 'orders',
							label: __(
								'Orders',
								'voris-privacy-first-analytics'
							),
							value: String( entry.orders ),
						},
						{
							key: 'average_order',
							label: __(
								'Average order',
								'voris-privacy-first-analytics'
							),
							value: averageOrder( entry ),
						},
						{
							key: 'refunds',
							label: __(
								'Refunds',
								'voris-privacy-first-analytics'
							),
							value: formatMoney( entry.refunds, entry.currency ),
							tone: 'negative',
							swatch: 'var(--negative-bg)',
						},
					] }
				/>
			</div>
			{ entry.currency !== 'unknown' && (
				<div className="voris-revenue-card__chart">
					<DailyBars
						days={ seriesForCurrency( daily, entry.currency ) }
						currency={ entry.currency }
					/>
				</div>
			) }
		</div>
	);
}

// Every further served currency: one compact row (the design's `.rev__also`) —
// its code, its revenue with its change, its orders, average order and refunds,
// and its own table alternative, no bars. Never added to another currency.
function CurrencyAlso( { entry, daily, status } ) {
	return (
		<div
			className="voris-revenue-card__currency voris-revenue-card__also"
			role="group"
			aria-label={ entry.currency }
		>
			<span
				className="voris-revenue-card__also-lead"
				data-field="revenue"
			>
				{ entry.currency !== 'unknown' && (
					<span className="voris-eyebrow">{ entry.currency }</span>
				) }
				<span className="voris-revenue-card__also-value">
					<HonestState figure={ revenueFigure( entry, status ) } />
				</span>
				<Delta change={ entry.change } />
			</span>
			<CurrencyNote entry={ entry } />
			<Pair
				field="orders"
				label={ __( 'Orders', 'voris-privacy-first-analytics' ) }
			>
				{ String( entry.orders ) }
			</Pair>
			<Pair
				field="average_order"
				label={ __( 'Average order', 'voris-privacy-first-analytics' ) }
			>
				{ averageOrder( entry ) }
			</Pair>
			<Pair
				field="refunds"
				label={ __( 'Refunds', 'voris-privacy-first-analytics' ) }
			>
				{ formatMoney( entry.refunds, entry.currency ) }
			</Pair>
			{ entry.currency !== 'unknown' && (
				<DailyBars
					days={ seriesForCurrency( daily, entry.currency ) }
					currency={ entry.currency }
					chart={ false }
				/>
			) }
		</div>
	);
}

export default function RevenueCard( { card, admin = {}, onRetry } ) {
	const site = admin.site || {};
	// AC-X10: no commerce card at all on a site without WooCommerce.
	if ( ! site.woocommerce ) {
		return null;
	}

	const links = admin.links || {};
	const title = __( 'Revenue & refunds', 'voris-privacy-first-analytics' );
	const seeMoreUrl = links.revenue;
	const reportedBy = __(
		'Reported by your store',
		'voris-privacy-first-analytics'
	);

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

	// Not set up for this site. On a reporting WooCommerce site with no order
	// report yet, F-3 overrides the served "Not set up…" with step 3's words.
	if ( body.available !== true ) {
		const waiting = storeWaitingWords( site, body.reason );
		return (
			<VorisCard
				eyebrow={ reportedBy }
				title={ title }
				headingLevel={ 2 }
				seeMoreUrl={ seeMoreUrl }
			>
				{ waiting ? (
					<span
						className="voris-honest-state"
						data-state="not_enabled"
					>
						{ waiting }
					</span>
				) : (
					<HonestState
						figure={ { available: false, reason: body.reason } }
						seeMoreUrl={ seeMoreUrl }
					/>
				) }
			</VorisCard>
		);
	}

	const currencies = body.currencies || [];

	return (
		<VorisCard
			eyebrow={ reportedBy }
			title={ title }
			headingLevel={ 2 }
			seeMoreUrl={ seeMoreUrl }
			footer={
				<Freshness
					fetchedAt={ entry.fetched_at }
					status={ status }
					onRetry={ onRetry }
				/>
			}
		>
			{ currencies.length === 0 ? (
				// Store enabled, no activity in the window: a value, not a reason.
				<HonestState figure={ { available: true, value: 0 } } />
			) : (
				currencies.map( ( entry2, i ) => {
					const Block = i === 0 ? CurrencyBlock : CurrencyAlso;
					return (
						<Block
							key={ entry2.currency }
							entry={ entry2 }
							daily={ body.daily }
							status={ status }
						/>
					);
				} )
			) }
		</VorisCard>
	);
}
