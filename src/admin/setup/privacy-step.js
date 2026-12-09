/**
 * PrivacyStep — the body of setup step 4 (AC-S6; spec §5 "Consent is unchanged").
 *
 *  - What Voris collects from this site and what it never collects, as a
 *    CollectList. The sentences are the exact ones the Settings tab's privacy
 *    section uses: they are translated server-side and handed over in the inlined
 *    state (`admin.collect`), so the same msgids are shared, not re-declared here.
 *    The WooCommerce collected line shows only when WooCommerce is active.
 *  - The consent sentence is the one the Settings tab shows, taken straight from
 *    the initial state (`admin.consent`); step 4 never changes consent.
 *  - The privacy mode in plain words. When a key-figures read has been kept for
 *    this site, its served `privacy_mode` names the mode through `modeName()`
 *    (the letter is a lookup key only, never compared, decision 14), with the
 *    one-line meaning. With no kept figures entry the line is the honest fallback
 *    "Your privacy mode is set in app.voris.ai" with a link — the step never
 *    guesses a mode.
 *  - "Mark as reviewed" posts `privacy_reviewed` to the setup route. On success the
 *    step shows reviewed (and the server serves it done on the next load); a failed
 *    post says so and leaves the action offered, so the step stays open.
 */
import { useState } from '@wordpress/element';
import { ExternalLink } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import CollectList from '../primitives/collect-list';
import VorisButton from '../primitives/button';
import { modeName } from '../copy/modes';

const APP_HOST = 'https://app.voris.ai/';

// The windows a figures read can be kept under, widest first: step 4 names the
// served mode from whichever one is present.
const FIGURE_WINDOWS = [ '30d', '7d', 'today' ];

// The served privacy-mode letter from a kept figures entry, or '' when none.
export function servedMode( entries ) {
	for ( const window of FIGURE_WINDOWS ) {
		const entry = entries[ `figures_${ window }` ];
		if ( entry && entry.body && entry.body.privacy_mode ) {
			return entry.body.privacy_mode;
		}
	}
	return '';
}

export default function PrivacyStep( {
	admin = typeof window !== 'undefined' ? window.vorisAdmin || {} : {},
	apiPost = apiFetch,
	onDone = () => {},
} = {} ) {
	const site = admin.site || {};
	const collect = admin.collect || {};
	const consent = admin.consent || '';
	const links = admin.links || {};
	const appUrl = links.openFull || APP_HOST;
	const mode = servedMode( admin.entries || {} );
	const modeInfo = mode ? modeName( mode ) : null;

	const [ reviewed, setReviewed ] = useState( false );
	const [ error, setError ] = useState( '' );

	const collected = [];
	if ( collect.tracking ) {
		collected.push( collect.tracking );
	}
	if ( site.woocommerce && collect.woocommerce ) {
		collected.push( collect.woocommerce );
	}
	const never = collect.never ? [ collect.never ] : [];

	const markReviewed = async () => {
		setError( '' );
		try {
			await apiPost( {
				path: '/voris/v1/setup',
				method: 'POST',
				data: { action: 'privacy_reviewed' },
			} );
			setReviewed( true );
			// The server now serves step 4 done; the guide moves on in place.
			onDone( 'done' );
		} catch ( e ) {
			setError(
				__(
					"Couldn't save that, try again",
					'voris-privacy-first-analytics'
				)
			);
		}
	};

	return (
		<div className="voris-privacy-step" data-testid="voris-privacy-step">
			<CollectList collected={ collected } never={ never } />

			{ consent && (
				<p className="voris-privacy-step__consent">{ consent }</p>
			) }

			<p className="voris-privacy-step__mode">
				{ modeInfo ? (
					<>
						<span className="voris-privacy-step__mode-name">
							{ modeInfo.name }
						</span>
						{ modeInfo.meaning && (
							<span className="voris-privacy-step__mode-meaning">
								{ modeInfo.meaning }
							</span>
						) }
					</>
				) : (
					<>
						{ __(
							'Your privacy mode is set in app.voris.ai',
							'voris-privacy-first-analytics'
						) }{ ' ' }
						<ExternalLink href={ appUrl }>
							{ __(
								'Open Voris',
								'voris-privacy-first-analytics'
							) }
						</ExternalLink>
					</>
				) }
			</p>

			{ reviewed ? (
				<p className="voris-privacy-step__reviewed">
					{ __( 'Reviewed', 'voris-privacy-first-analytics' ) }
				</p>
			) : (
				<VorisButton variant="primary" onClick={ markReviewed }>
					{ __(
						'Mark as reviewed',
						'voris-privacy-first-analytics'
					) }
				</VorisButton>
			) }

			{ error && (
				<p
					className="voris-privacy-step__error"
					role="alert"
					aria-live="assertive"
				>
					{ error }
				</p>
			) }
		</div>
	);
}
