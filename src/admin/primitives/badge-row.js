/**
 * BadgeRow — a row of badges with an optional meaning line (plan §8, the
 * `.privacy` row). Built on `Flex`. Presentational: it renders the badges it is
 * given, in order, and the one-line meaning when there is one. It makes no
 * decision by mode or plan — the caller composes the badges and the words.
 */
import { Flex } from '@wordpress/components';
import VorisBadge from './badge';

export default function BadgeRow( { badges = [], meaning } ) {
	return (
		<div className="voris-badge-row">
			<Flex className="voris-badge-row__badges" justify="flex-start" wrap>
				{ badges.map( ( badge ) => (
					<VorisBadge
						key={ `${ badge.tone }-${ badge.text }` }
						tone={ badge.tone }
					>
						{ badge.text }
					</VorisBadge>
				) ) }
			</Flex>
			{ meaning && (
				<span className="voris-badge-row__meaning">{ meaning }</span>
			) }
		</div>
	);
}
