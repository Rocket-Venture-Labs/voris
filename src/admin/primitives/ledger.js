/**
 * Ledger — a card's supporting figures as a definition list (VOR-2004, the
 * design's `.ledger`): one row per figure, its label on the left and its value
 * on the right at the supporting-figure size, a hairline above each row. A row
 * may carry a tone (e.g. `negative` for refunds) and a decorative swatch that
 * ties it to a chart colour. Presentational: the rows come in already worded
 * and formatted; nothing is computed.
 *
 * @param {Object}   props      Component props.
 * @param {Object[]} props.rows Rows `{ key, label, value, tone?, swatch? }`;
 *                              `key` is also the row's `data-field`, `swatch` a
 *                              CSS colour (a token reference).
 * @return {JSX.Element} The ledger.
 */
export default function Ledger( { rows = [] } ) {
	return (
		<dl className="voris-ledger">
			{ rows.map( ( row ) => (
				<div
					key={ row.key }
					className="voris-ledger__row"
					data-field={ row.key }
					data-tone={ row.tone }
				>
					<dt className="voris-ledger__label">
						{ row.swatch && (
							<span
								className="voris-ledger__swatch"
								aria-hidden="true"
								style={ { background: row.swatch } }
							/>
						) }
						{ row.label }
					</dt>
					<dd className="voris-ledger__value voris-fig-support">
						{ row.value }
					</dd>
				</div>
			) ) }
		</dl>
	);
}
