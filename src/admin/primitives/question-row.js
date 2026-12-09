/**
 * QuestionRow — one buyer-intent question and the engines it is seen on (plan
 * §8, the `.qlist .q` row). The question text is shown exactly as Voris served
 * it and is never translated (C9). Each engine is a chip carrying the engine's
 * full name — never a bare initial — and its state in words, so meaning never
 * rides on a colour or a letter alone. Presentational: the caller passes the
 * already-worded engine names and states, and each chip's display `tone`
 * (`cited`, `mentioned`, `absent` or `off`, VOR-2004), which the caller derives
 * from the served outcome and provenance — never from the words.
 *
 * @param {Object}   props         Component props.
 * @param {string}   props.text    The served question text, shown verbatim.
 * @param {Object[]} props.engines Engine chips, each `{ key?, name, state,
 *                                 tone? }`; `key` is the served engine code
 *                                 when given, `tone` the chip's `data-state`.
 * @return {JSX.Element} The question row.
 */
export default function QuestionRow( { text, engines = [] } ) {
	return (
		<div className="voris-question-row">
			<span className="voris-question-row__text">{ text }</span>
			<ul className="voris-question-row__engines">
				{ engines.map( ( engine ) => (
					<li
						key={ engine.key || engine.name }
						className="voris-question-row__engine"
						data-state={ engine.tone }
					>
						<span className="voris-question-row__engine-name">
							{ engine.name }
						</span>
						<span className="voris-question-row__engine-state">
							{ engine.state }
						</span>
					</li>
				) ) }
			</ul>
		</div>
	);
}
