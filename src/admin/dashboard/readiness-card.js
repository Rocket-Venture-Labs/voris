/**
 * The Agent Readiness card (AC-D4, plan §8) — the bound site's AI-agent
 * readiness, exactly as Voris serves it. It shows the served score and the
 * level's name in a ScoreRing (level 0–5 by name, 0 being "Getting Started",
 * A197 D1; no letter grade, no "▲ pts", no weekly change, §10c), "Last checked
 * <relative time>" from `checked_at`, and the outstanding fixes in Voris's own
 * roadmap order — each check worded through `readiness.check` with its one-line
 * description (VOR-1993), no severity label and no points (founder decision
 * 2026-11-17: severity is served as a bare weight, so the plugin shows none
 * rather than inventing bands). An unknown check reads "One more fix, see it in
 * Voris" (C9), never the raw id, and has no description.
 *
 * "Check again" posts a user-initiated re-check (C11). Before the served
 * `recheck.available_at` the button is disabled and the text "Available again at
 * HH:MM" says when — not a disabled look alone. A click announces "Checking…" in
 * a polite live region and disables the button; `ran` shows the new result (the
 * kept entry updates through the parent), `couldnt_check` reads "Couldn't check:"
 * with the error's plain words and keeps the last good result on screen (AC-R5:
 * never a low score), and `too_soon` shows the time. Nothing schedules a
 * re-check — only the owner's click. `nothing_yet` reads "Nothing yet." with the
 * re-check as its action. The card ends with "See more in Voris"
 * (`links.readiness`, the host-pinned app root).
 *
 * VOR-2004: "Last checked …" sits under the level name beside the ring, and the
 * footer holds "Check again" (with its hint and status line) on the left and
 * "See more in Voris" on the right; the freshness caption sits under the fixes,
 * so the footer stays one line on the narrow card.
 */
import { useState, useEffect } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import VorisCard from '../primitives/card';
import VorisButton from '../primitives/button';
import HonestState, { Freshness } from '../primitives/honest-state';
import ScoreRing from '../primitives/score-ring';
import FixList from '../primitives/fix-list';
import { label, neutralLine } from '../copy/codes';
import { checkDetail } from '../copy/readiness';
import { ageWords } from '../copy/states';
import { userLocale } from '../locale';

// A served instant as a 24-hour wall clock "HH:MM" on the viewer's own clock, in
// their WordPress locale — no time-zone override, so "Available again at" reads
// the local time the button actually frees up, not a UTC the viewer must convert
// (R-27).
function timeAt( iso ) {
	const when = new Date( iso );
	if ( isNaN( when.getTime() ) ) {
		return '';
	}
	return new Intl.DateTimeFormat( userLocale(), {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	} ).format( when );
}

// "N minutes/hours/days ago" (or "just now") for the "Last checked" line. The
// read serves `checked_at`; nothing is computed from it beyond the elapsed time,
// worded through the shared age helper (one set of plural strings, R-34).
function relativeTime( iso ) {
	const then = Date.parse( iso );
	if ( isNaN( then ) ) {
		return '';
	}
	return ageWords( Math.floor( ( Date.now() - then ) / 1000 ) );
}

// The served fixes as FixList items: the check's words (or the neutral line for
// a check the copy list does not carry, C9) and, for a check the plugin
// describes, its one-line description (VOR-1993). The order is Voris's own and
// is never re-sorted. Severity is served as a weight with no wording; the plugin
// shows no severity label (founder decision 2026-11-17) and no points —
// inventing either would be a figure the plugin works out itself (AC-X1).
function fixItems( fixes ) {
	return fixes.map( ( fix ) => ( {
		key: fix.check,
		text: label( 'readiness.check', fix.check ) || neutralLine( 'fix' ),
		detail: checkDetail( fix.check ),
	} ) );
}

// The live-region words for the current re-check cycle: "Checking…" while a click
// is in flight, then the outcome's plain words. `ran` reads the copy list's
// "Checked just now.", `couldnt_check` prefixes "Couldn't check:" to the error's
// own words, `too_soon` names the time, and a transient failure reads the generic
// couldn't-check wording.
function statusWords( checking, result ) {
	if ( checking ) {
		return __( 'Checking…', 'voris-privacy-first-analytics' );
	}
	if ( ! result ) {
		return '';
	}
	if ( 'ran' === result.status ) {
		return label( 'recheck.outcome', 'ran' );
	}
	if ( 'couldnt_check' === result.status ) {
		const reason =
			label( 'recheck.error_code', result.error_code ) ||
			label( 'recheck.outcome', 'couldnt_check' );
		return sprintf(
			/* translators: %s: the plain-words reason the check could not run. */
			__( "Couldn't check: %s", 'voris-privacy-first-analytics' ),
			reason
		);
	}
	if ( 'too_soon' === result.status ) {
		return sprintf(
			/* translators: %s: a 24-hour time, e.g. "14:20". */
			__( 'Available again at %s', 'voris-privacy-first-analytics' ),
			timeAt( result.available_at )
		);
	}
	// A transient 503/5xx/transport failure.
	return label( 'recheck.outcome', 'couldnt_check' );
}

// The re-check "Check again" button, its before-cooldown hint and its polite
// status line. Before the effective `available_at` the button is disabled and
// the hint says when it is available again (C11).
function Recheck( { availableAt, checking, result, onClick } ) {
	const [ , setTick ] = useState( 0 );
	const ts = availableAt ? Date.parse( availableAt ) : NaN;
	const tooSoon = ! isNaN( ts ) && ts > Date.now();

	// Re-enable the button the moment the cooldown passes, with no refresh: a
	// single timeout fires when `available_at` is reached, re-rendering so
	// `tooSoon` recomputes to false (R-27).
	useEffect( () => {
		if ( ! tooSoon ) {
			return undefined;
		}
		const id = setTimeout(
			() => setTick( ( n ) => n + 1 ),
			ts - Date.now() + 500
		);
		return () => clearTimeout( id );
	}, [ ts, tooSoon ] );

	return (
		<div className="voris-readiness__recheck">
			<VorisButton onClick={ onClick } disabled={ checking || tooSoon }>
				{ __( 'Check again', 'voris-privacy-first-analytics' ) }
			</VorisButton>
			{ tooSoon && ! checking && (
				<span className="voris-readiness__hint">
					{ sprintf(
						/* translators: %s: a 24-hour time, e.g. "14:20". */
						__(
							'Available again at %s',
							'voris-privacy-first-analytics'
						),
						timeAt( availableAt )
					) }
				</span>
			) }
			<span className="voris-readiness__status" aria-live="polite">
				{ statusWords( checking, result ) }
			</span>
		</div>
	);
}

export default function ReadinessCard( {
	card,
	admin = {},
	onRecheck,
	onRetry,
} ) {
	const links = admin.links || {};
	const seeMoreUrl = links.readiness;
	const title = __( 'Agent Readiness', 'voris-privacy-first-analytics' );
	const eyebrow = __(
		'How agents read you',
		'voris-privacy-first-analytics'
	);

	const [ checking, setChecking ] = useState( false );
	const [ result, setResult ] = useState( null );
	// The `available_at` a re-check answer served, which overrides the kept body's
	// own cooldown once a click has returned.
	const [ servedAvailableAt, setServedAvailableAt ] = useState( '' );

	const { entry, status } = card || {};
	const body = entry && entry.body;

	const handleClick = async () => {
		setChecking( true );
		setResult( null );
		const answer = await onRecheck();
		setChecking( false );
		if ( ! answer ) {
			return;
		}
		setResult( answer );
		if ( answer.available_at ) {
			setServedAvailableAt( answer.available_at );
		}
	};

	const cardProps = {
		eyebrow,
		title,
		headingLevel: 2,
		seeMoreUrl,
	};

	// Nothing kept yet: a first read in flight, or a load that failed outright.
	if ( ! body ) {
		const state = status === 'couldnt_load' ? 'couldnt_load' : 'loading';
		return (
			<VorisCard { ...cardProps }>
				<HonestState
					figure={ { state } }
					seeMoreUrl={ seeMoreUrl }
					onRetry={ onRetry }
				/>
			</VorisCard>
		);
	}

	// Never checked under the current rubric, or the domain changed: the re-check
	// is the action that gets a first score.
	if ( body.available !== true && body.reason === 'nothing_yet' ) {
		return (
			<VorisCard { ...cardProps }>
				<div
					className="voris-readiness__nothing"
					data-state="nothing_yet"
				>
					<span>
						{ label( 'availability.reason', 'nothing_yet' ) }
					</span>
					<Recheck
						availableAt={ servedAvailableAt }
						checking={ checking }
						result={ result }
						onClick={ handleClick }
					/>
				</div>
			</VorisCard>
		);
	}

	// Any other unavailable reason: the honest-state words for whatever Voris
	// served (never the raw code).
	if ( body.available !== true ) {
		return (
			<VorisCard { ...cardProps }>
				<HonestState
					figure={ { available: false, reason: body.reason } }
					seeMoreUrl={ seeMoreUrl }
				/>
			</VorisCard>
		);
	}

	// A level code the copy list does not carry (C9): the neutral line, never the
	// raw code (R-34).
	const levelName =
		label( 'readiness.level', String( body.level ) ) || neutralLine();
	const fixes = body.fixes || [];
	// The kept cooldown drives the button until a click returns a fresher one.
	const availableAt =
		servedAvailableAt ||
		( body.recheck && body.recheck.available_at ) ||
		'';

	return (
		<VorisCard
			{ ...cardProps }
			footer={
				<Recheck
					availableAt={ availableAt }
					checking={ checking }
					result={ result }
					onClick={ handleClick }
				/>
			}
		>
			<div className="voris-readiness__ring">
				<ScoreRing
					score={ body.score }
					levelName={ levelName }
					caption={
						<p className="voris-readiness__checked">
							{ sprintf(
								/* translators: %s: how long ago the check ran, e.g. "2 days ago". */
								__(
									'Last checked %s',
									'voris-privacy-first-analytics'
								),
								relativeTime( body.checked_at )
							) }
						</p>
					}
				/>
			</div>
			<FixList items={ fixItems( fixes ) } />
			<Freshness
				fetchedAt={ entry.fetched_at }
				status={ status }
				onRetry={ onRetry }
			/>
		</VorisCard>
	);
}
