/**
 * Notices — the plan-state notices on Voris's screen (AC-P1, AC-X11). It renders
 * the served `nudges` in the order `Voris_Nudge::active()` gives them (most severe
 * first) as @wordpress/components Notice: `critical` → error, `warning` →
 * warning, `info` → info. The same component sits at the top of the dashboard and
 * inside step 2 of the guide; it appears nowhere else in wp-admin.
 *
 * Only a `dismissible: true` notice shows a dismiss control, and `isDismissible`
 * is never set on a critical notice. Dismissing posts `dismiss` to the setup route
 * with the notice's dismiss kind and key and hides the notice at once; a failed
 * post brings it back with "Couldn't save that, try again". The served `code` is
 * the dismiss kind, except the usage-threshold notice (`approaching`), which
 * routes to the existing `usage` dismissals (the setup route's closed list).
 *
 * "Open Voris billing" is rendered only for an `action_url` on
 * `https://app.voris.ai/`; any other host is dropped.
 */
import { Notice, ExternalLink } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';

// The served level maps to a core Notice status.
const LEVEL_STATUS = {
	critical: 'error',
	warning: 'warning',
	info: 'info',
};

// The only host the plugin ever links to for billing.
const BILLING_PREFIX = 'https://app.voris.ai/';

/**
 * The dismiss kind for a served notice code. The code is the kind, except the
 * usage-threshold notice, which routes to the `usage` dismissals.
 *
 * @param {string} code The served notice code.
 * @return {string} The dismiss kind.
 */
function dismissKind( code ) {
	return 'approaching' === code ? 'usage' : code;
}

function NoticeItem( { notice, apiPost } ) {
	const [ hidden, setHidden ] = useState( false );
	const [ error, setError ] = useState( '' );

	if ( hidden ) {
		return null;
	}

	const status = LEVEL_STATUS[ notice.level ] || 'info';
	// A dismiss control only when the notice says so, and never on a critical
	// notice (which must not be dismissible).
	const isDismissible = true === notice.dismissible && 'error' !== status;

	const onRemove = async () => {
		setError( '' );
		// Hide at once (AC: the dismiss hides the notice immediately).
		setHidden( true );
		try {
			await apiPost( {
				path: '/voris/v1/setup',
				method: 'POST',
				data: {
					action: 'dismiss',
					kind: dismissKind( notice.code ),
					key: notice.threshold_key || '',
				},
			} );
		} catch ( e ) {
			// A failed save brings the notice back with a plain retry message.
			setHidden( false );
			setError(
				__(
					"Couldn't save that, try again",
					'voris-privacy-first-analytics'
				)
			);
		}
	};

	const showBilling =
		'string' === typeof notice.action_url &&
		0 === notice.action_url.indexOf( BILLING_PREFIX );

	return (
		<Notice
			className="voris-notice"
			status={ status }
			isDismissible={ isDismissible }
			onRemove={ onRemove }
		>
			{ notice.title && (
				<strong className="voris-notice__title">
					{ notice.title }
				</strong>
			) }
			{ notice.body && (
				<p className="voris-notice__body">{ notice.body }</p>
			) }
			{ showBilling && (
				<ExternalLink href={ notice.action_url }>
					{ __(
						'Open Voris billing',
						'voris-privacy-first-analytics'
					) }
				</ExternalLink>
			) }
			{ error && <p className="voris-notice__error">{ error }</p> }
		</Notice>
	);
}

export default function Notices( { notices = [], apiPost = apiFetch } ) {
	if ( ! notices.length ) {
		return null;
	}

	return (
		<div className="voris-notices" data-testid="voris-notices">
			{ notices.map( ( notice, index ) => (
				<NoticeItem
					key={ `${ notice.code }:${
						notice.threshold_key || index
					}` }
					notice={ notice }
					apiPost={ apiPost }
				/>
			) ) }
		</div>
	);
}
