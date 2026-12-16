/**
 * PlanTile — one plan, built on `Card` (plan §8; §10c). A price shows only when
 * one is served: `price: null` renders no price element, and a served
 * `{ amount, currency }` is formatted with `Intl.NumberFormat` — formatted, never
 * computed, since the amount comes straight from the plans read. The tile holds
 * no purchase control (upgrades happen in Voris); `current` shows "Current
 * plan", and an optional note (e.g. "Final price at checkout") sits below.
 */
import { Card, CardBody } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import VorisBadge from './badge';
import { userLocale } from '../locale';

function formatPrice( price ) {
	if ( ! price ) {
		return null;
	}
	const { amount, currency } = price;
	// A bad/unknown ISO 4217 code must not throw and crash the tile (no error
	// boundary): degrade to the bare amount, like the dashboard money formatters.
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

export default function PlanTile( {
	name,
	limits,
	price = null,
	current = false,
	note,
} ) {
	const formatted = formatPrice( price );

	return (
		<Card className="voris-plan-tile" data-current={ current }>
			<CardBody className="voris-plan-tile__body">
				<span className="voris-plan-tile__name">{ name }</span>
				{ current && (
					<VorisBadge tone="voris">
						{ __(
							'Current plan',
							'voris-privacy-first-analytics'
						) }
					</VorisBadge>
				) }
				{ formatted && (
					<span className="voris-plan-tile__price">
						{ formatted }
					</span>
				) }
				{ limits && (
					<span className="voris-plan-tile__limits">{ limits }</span>
				) }
				{ note && (
					<span className="voris-plan-tile__note">{ note }</span>
				) }
			</CardBody>
		</Card>
	);
}
