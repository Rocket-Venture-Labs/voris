/**
 * SetupStep — one row of the setup accordion (plan §8; VOR-2004). The whole row
 * is one `Button` inside a heading: it carries `aria-expanded` and names the
 * panel it controls, so the open state is announced. The mark is decorative (a
 * ✓ or the step number); the words carry the meaning — "Step N" for screen
 * readers, a "Done" badge on a finished step and a "Next" badge on the first
 * unfinished one. The one-line summary shows under the title whatever the
 * state. Only the active step opens: its `children` render just for
 * `state="active"`. Presentational — the parent owns which step is active.
 */
import { Button, VisuallyHidden } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import VorisBadge from './badge';

export default function SetupStep( {
	number,
	title,
	state,
	summary,
	done,
	skipped = false,
	next = false,
	children,
	onToggle,
} ) {
	const isActive = state === 'active';
	// An open step can also be a finished one, so done-ness may come in on its
	// own; without it the state alone decides, as before.
	const isDone = done === undefined ? state === 'done' : !! done;
	const headingId = `voris-setup-step-${ number }-heading`;
	const panelId = `voris-setup-step-${ number }-panel`;

	return (
		<li
			className="voris-setup-step"
			data-state={ state }
			data-done={ isDone ? 'true' : 'false' }
			data-next={ next && ! isDone ? 'true' : 'false' }
			data-skipped={ skipped && ! isDone ? 'true' : 'false' }
		>
			<h3 className="voris-setup-step__heading" id={ headingId }>
				<Button
					className="voris-setup-step__toggle"
					aria-expanded={ isActive }
					aria-controls={ isActive ? panelId : undefined }
					onClick={ onToggle }
				>
					<span className="voris-setup-step__mark" aria-hidden="true">
						{ isDone ? '✓' : number }
					</span>
					<span className="voris-setup-step__text">
						<VisuallyHidden>
							{ sprintf(
								/* translators: %d: step number. */
								__(
									'Step %d',
									'voris-privacy-first-analytics'
								),
								number
							) }
						</VisuallyHidden>{ ' ' }
						<span className="voris-setup-step__title">
							{ title }
						</span>{ ' ' }
						{ summary && (
							<span className="voris-setup-step__summary">
								{ summary }
							</span>
						) }
					</span>{ ' ' }
					{ isDone && (
						<VorisBadge tone="ok">
							{ __( 'Done', 'voris-privacy-first-analytics' ) }
						</VorisBadge>
					) }
					{ ! isDone && skipped && (
						<VorisBadge tone="neutral">
							{ __( 'Skipped', 'voris-privacy-first-analytics' ) }
						</VorisBadge>
					) }
					{ ! isDone && next && (
						<VorisBadge tone="voris">
							{ __( 'Next', 'voris-privacy-first-analytics' ) }
						</VorisBadge>
					) }
				</Button>
			</h3>
			{ isActive && (
				<div
					className="voris-setup-step__content"
					id={ panelId }
					role="region"
					aria-labelledby={ headingId }
				>
					{ children }
				</div>
			) }
		</li>
	);
}
