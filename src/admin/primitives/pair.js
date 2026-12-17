/**
 * Pair — one inline label with its detail value (VOR-2004, the design's
 * `.pair`), e.g. "Orders 4" or "Top 3 3": the label in muted caption text, the
 * value in its own element at the detail size (mono, tabular). Presentational.
 *
 * @param {Object}                    props          Component props.
 * @param {import('react').ReactNode} props.label    The label.
 * @param {import('react').ReactNode} props.children The value.
 * @param {string=}                   props.field    An optional `data-field` name for the pair.
 * @return {Element} The pair.
 */
export default function Pair( { label, children, field } ) {
	return (
		<span className="voris-pair" data-field={ field }>
			<span className="voris-pair__label">{ label }</span>{ ' ' }
			<span className="voris-pair__value voris-fig-detail">
				{ children }
			</span>
		</span>
	);
}
