/**
 * CollectList — what Voris collects and what it never collects (plan §8, the
 * `.collect` list). Two groups under visible headings; each item's ✓/✕ mark is
 * decorative (aria-hidden), so the meaning rides on the words, never the glyph
 * or colour. Presentational: the caller passes the two lists of strings.
 */
import { __ } from '@wordpress/i18n';

function Group( { heading, items, kind, mark } ) {
	return (
		<div className="voris-collect-list__group" data-kind={ kind }>
			<span className="voris-collect-list__heading">{ heading }</span>
			<ul className="voris-collect-list__items">
				{ items.map( ( item ) => (
					<li
						key={ item }
						className="voris-collect-list__item"
						data-kind={ kind }
					>
						<span
							className="voris-collect-list__mark"
							aria-hidden="true"
						>
							{ mark }
						</span>
						<span className="voris-collect-list__words">
							{ item }
						</span>
					</li>
				) ) }
			</ul>
		</div>
	);
}

export default function CollectList( { collected = [], never = [] } ) {
	return (
		<div className="voris-collect-list">
			<Group
				heading={ __( 'Collected', 'voris-privacy-first-analytics' ) }
				items={ collected }
				kind="collected"
				mark="✓"
			/>
			<Group
				heading={ __(
					'Never collected',
					'voris-privacy-first-analytics'
				) }
				items={ never }
				kind="never"
				mark="✕"
			/>
		</div>
	);
}
