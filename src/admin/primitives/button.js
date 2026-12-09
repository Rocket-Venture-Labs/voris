/**
 * VorisButton — a WordPress `Button` dressed in Voris tokens (plan §8). Primary
 * is midnight, secondary is paper. It keeps WordPress's own focus outline: the
 * CSS recolours the resting button only, never the focus ring.
 */
import { Button } from '@wordpress/components';

export default function VorisButton( {
	variant = 'secondary',
	children,
	...props
} ) {
	return (
		<Button variant={ variant } className="voris-button" { ...props }>
			{ children }
		</Button>
	);
}
