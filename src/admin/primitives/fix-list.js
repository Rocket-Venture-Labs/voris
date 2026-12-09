/**
 * FixList — the prioritised Agent Readiness fixes (plan §8, the `.fixes` list).
 * An ordered list rendered in exactly the order Voris served, never re-sorted,
 * so the store sees Voris's priority. It carries no points (§10c: no "+9" per
 * fix). A severity word renders only when the caller gives one (the readiness
 * card gives none — severity is served as a bare weight, founder decision
 * 2026-11-17). Presentational: the items, their order and any severity word or
 * detail all come in.
 *
 * @param {Object}   props       Component props.
 * @param {Object[]} props.items The fixes, each `{ key?, text, severity?,
 *                               detail? }`, in Voris's served order; `key` is the
 *                               served check code when given.
 * @return {JSX.Element} The fix list.
 */
export default function FixList( { items = [] } ) {
	return (
		<ol className="voris-fix-list">
			{ items.map( ( item ) => (
				<li
					key={ item.key || item.text }
					className="voris-fix-list__item"
					data-severity={ item.severity }
				>
					<div className="voris-fix-list__body">
						<span className="voris-fix-list__text">
							{ item.text }
						</span>
						{ item.detail && (
							<span className="voris-fix-list__detail">
								{ item.detail }
							</span>
						) }
					</div>
					{ item.severity && (
						<span className="voris-fix-list__severity">
							{ item.severity }
						</span>
					) }
				</li>
			) ) }
		</ol>
	);
}
