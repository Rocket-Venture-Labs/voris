/**
 * HonestState renders one figure in whatever state Voris served it in (AC-X3,
 * plan §5): a value, a zero, an availability reason, a kept-but-stale or failed
 * read, loading, off, needs-role, or the neutral line for a code the copy list
 * does not carry. Each state has its own words and its own `data-state`, so no
 * two look or read alike, and a served value is always shown as a value —
 * zero is a value, never a reason. The mode letter is never read here.
 */
import { useState, useEffect } from '@wordpress/element';
import { ExternalLink, VisuallyHidden } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { neutralLine } from '../copy/codes';
import VorisButton from './button';
import {
	resolveState,
	FIXED_WORDS,
	updatedCaption,
	couldntRefreshCaption,
} from '../copy/states';

// A 60 s tick so an age caption re-renders while the card is on screen, so
// "Updated just now" never freezes as the minutes pass (AC-X4). The interval is
// torn down on unmount.
function useMinuteTick() {
	const [ , setTick ] = useState( 0 );
	useEffect( () => {
		const id = setInterval( () => setTick( ( n ) => n + 1 ), 60 * 1000 );
		return () => clearInterval( id );
	}, [] );
}

/**
 * The freshness caption a card shows under its figures: how long ago Voris was
 * last reached ("Updated N minutes ago"), or, when the last refresh failed with
 * figures still kept, "Couldn't refresh · as of N minutes ago" and a Retry
 * (plan §5). The age re-reads the clock every 60 s so it never freezes. Nothing
 * is shown while there is no served `fetched_at` to age from.
 *
 * @param {Object}      props           Props.
 * @param {number}      props.fetchedAt The entry's served `fetched_at` (seconds).
 * @param {string}      props.status    The card's per-card status from `applyAnswer`.
 * @param {?() => void} props.onRetry   Runs the app's refresh (couldn't-refresh only).
 * @return {?Element} The caption, or null.
 */
export function Freshness( { fetchedAt, status, onRetry } ) {
	useMinuteTick();
	const seconds =
		Math.floor( Date.now() / 1000 ) - ( Number( fetchedAt ) || 0 );

	if ( status === 'couldnt_refresh' ) {
		return (
			<p className="voris-freshness" data-state="couldnt_refresh">
				<span className="voris-freshness__note">
					{ couldntRefreshCaption( seconds ) }
				</span>
				{ onRetry && (
					<VorisButton size="small" onClick={ onRetry }>
						{ __( 'Retry', 'voris-privacy-first-analytics' ) }
					</VorisButton>
				) }
			</p>
		);
	}

	if ( ! fetchedAt ) {
		return null;
	}

	return (
		<p className="voris-freshness" data-state="updated">
			{ updatedCaption( seconds ) }
		</p>
	);
}

export default function HonestState( {
	figure,
	seeMoreUrl,
	fullDashboardUrl,
	onRetry,
} ) {
	const state = resolveState( figure );

	// A served value (including zero): the number carries the meaning.
	if ( state === 'value' || state === 'zero' ) {
		return (
			<span className="voris-honest-state" data-state={ state }>
				{ String( figure.value ) }
			</span>
		);
	}

	// Kept figures a refresh could not update: the number, muted. The card's
	// caption says "Couldn't refresh · as of …" once on screen (F-16); the
	// per-figure warning is for screen readers, so the mark never rests on colour.
	if ( state === 'couldnt_refresh' ) {
		return (
			<div className="voris-honest-state" data-state={ state }>
				<span className="voris-honest-state__value">
					{ String( figure.value ) }
				</span>
				<VisuallyHidden as="span">
					{ ' ' }
					{ FIXED_WORDS.couldnt_refresh() }
				</VisuallyHidden>
				{ onRetry && (
					<VorisButton size="small" onClick={ onRetry }>
						{ __( 'Retry', 'voris-privacy-first-analytics' ) }
					</VorisButton>
				) }
			</div>
		);
	}

	// A code the copy list does not carry: the neutral line and its link,
	// never the raw code (C9).
	if ( state === 'unknown' ) {
		return (
			<div className="voris-honest-state" data-state="unknown">
				<span>{ neutralLine() }</span>
				{ seeMoreUrl && (
					<ExternalLink href={ seeMoreUrl }>
						{ __(
							'See it in Voris',
							'voris-privacy-first-analytics'
						) }
					</ExternalLink>
				) }
			</div>
		);
	}

	// Every remaining state has fixed words; loading announces itself politely.
	const liveProps =
		state === 'loading'
			? { 'aria-busy': 'true', 'aria-live': 'polite' }
			: {};

	return (
		<div
			className="voris-honest-state"
			data-state={ state }
			{ ...liveProps }
		>
			<span>{ FIXED_WORDS[ state ]() }</span>
			{ state === 'couldnt_load' && onRetry && (
				<VorisButton size="small" onClick={ onRetry }>
					{ __( 'Retry', 'voris-privacy-first-analytics' ) }
				</VorisButton>
			) }
			{ state === 'couldnt_load' && seeMoreUrl && (
				<ExternalLink href={ seeMoreUrl }>
					{ __(
						'See more in Voris',
						'voris-privacy-first-analytics'
					) }
				</ExternalLink>
			) }
			{ state === 'off' && fullDashboardUrl && (
				<ExternalLink href={ fullDashboardUrl }>
					{ __(
						'Open full dashboard',
						'voris-privacy-first-analytics'
					) }
				</ExternalLink>
			) }
		</div>
	);
}
