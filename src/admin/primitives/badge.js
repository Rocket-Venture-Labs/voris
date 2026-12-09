/**
 * VorisBadge — a status pill (plan §8; Voris design system §2.1). The tone sets
 * the colour from the status/accent tokens; the text carries the meaning, so a
 * badge is never colour alone (WCAG 2.2). The dot is decorative and hidden from
 * assistive technology. No stable Badge component ships in WordPress 6.6, so
 * this is a plain span.
 */
const TONES = {
	ok: 'voris-badge--ok',
	warn: 'voris-badge--warn',
	crit: 'voris-badge--crit',
	voris: 'voris-badge--voris',
	coral: 'voris-badge--coral',
	neutral: 'voris-badge--neutral',
};

export default function VorisBadge( { tone = 'neutral', children } ) {
	const toneClass = TONES[ tone ] || TONES.neutral;
	return (
		<span className={ `voris-badge ${ toneClass }` }>
			<span className="voris-badge__dot" aria-hidden="true" />
			<span className="voris-badge__text">{ children }</span>
		</span>
	);
}
