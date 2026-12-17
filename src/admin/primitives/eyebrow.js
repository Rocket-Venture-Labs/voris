/**
 * Eyebrow — the small mono uppercase label above a card title or a stat value
 * (plan §8). Presentational: whatever it is given, in IBM Plex Mono from the
 * bundled fonts. The `coral` tone is for the AI-shelf label only.
 *
 * @param {Object}                    props          Component props.
 * @param {import('react').ReactNode} props.children The label content.
 * @param {string}                    [props.tone]   `default` or `coral`.
 * @return {Element} The eyebrow label.
 */
export default function Eyebrow( { children, tone = 'default' } ) {
	return (
		<span className="voris-eyebrow" data-tone={ tone }>
			{ children }
		</span>
	);
}
