/**
 * ShareBar — the share-of-voice bar and legend (plan §8, the `.sov` block). The
 * coloured bar is decorative and `aria-hidden`; a visually hidden list and the
 * visible legend both name every label and its percentage, so the facts never
 * ride on colour alone (AC-X6, WCAG 2.2). Presentational: it draws the served
 * shares at their served width and neither recomputes nor normalises them, so a
 * set that does not sum to 100 is drawn exactly as served. A segment with no
 * served share (`percent` null) reads "—" and draws no width, never "0%".
 *
 * VOR-2004: a segment flagged `own` (the site's own share) marks its legend item
 * `data-own`, so its value reads in the foreground; legend values are set at the
 * detail size.
 */
import { VisuallyHidden } from '@wordpress/components';

// Token-derived swatches, in the reference's order: you (violet), then the
// neutral competitor greys. The legend label carries the meaning either way.
const SWATCHES = [
	'var(--accent)',
	'var(--primary)',
	'var(--muted-foreground)',
	'var(--border)',
];

// A segment's legend text: its served share, or a dash for one not served.
function shareText( percent ) {
	return percent === null || percent === undefined ? '—' : `${ percent }%`;
}

export default function ShareBar( { segments = [] } ) {
	return (
		<div className="voris-share-bar">
			<div className="voris-share-bar__bar" aria-hidden="true">
				{ segments.map( ( seg, i ) => {
					const width = `${ seg.percent ?? 0 }%`;
					return (
						<span
							key={ seg.label }
							className="voris-share-bar__seg"
							style={ {
								width,
								background: SWATCHES[ i % SWATCHES.length ],
							} }
						/>
					);
				} ) }
			</div>
			<VisuallyHidden>
				<ul className="voris-share-bar__sr-list">
					{ segments.map( ( seg ) => {
						const value = shareText( seg.percent );
						return (
							<li key={ seg.label }>
								<span className="voris-share-bar__sr-label">
									{ seg.label }
								</span>
								<span className="voris-share-bar__sr-value">
									{ value }
								</span>
							</li>
						);
					} ) }
				</ul>
			</VisuallyHidden>
			<ul className="voris-share-bar__legend" aria-hidden="true">
				{ segments.map( ( seg, i ) => {
					const value = shareText( seg.percent );
					return (
						<li
							key={ seg.label }
							className="voris-share-bar__legend-item"
							data-own={ seg.own ? 'true' : undefined }
						>
							<span
								className="voris-share-bar__swatch"
								style={ {
									background: SWATCHES[ i % SWATCHES.length ],
								} }
							/>
							<span className="voris-share-bar__legend-label">
								{ seg.label }
							</span>
							<span className="voris-share-bar__legend-value voris-fig-detail">
								{ value }
							</span>
						</li>
					);
				} ) }
			</ul>
		</div>
	);
}
