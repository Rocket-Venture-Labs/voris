/**
 * FinishSettingUp — the compact dashboard card that lists the setup steps still
 * open once the guide has handed over to the dashboard (AC-S1). The open steps
 * come from the served `finish` list; each one reopens the guide at that step.
 * The card is absent when nothing is left to finish.
 */
import { __ } from '@wordpress/i18n';
import VorisCard from '../primitives/card';
import VorisButton from '../primitives/button';
import { stepDef } from './steps';

export default function FinishSettingUp( { steps = [], onOpenStep } ) {
	if ( ! steps.length ) {
		return null;
	}

	return (
		<VorisCard
			title={ __( 'Finish setting up', 'voris-privacy-first-analytics' ) }
			headingLevel={ 2 }
		>
			<ul className="voris-finish-setting-up">
				{ steps.map( ( id ) => {
					const def = stepDef( id );
					if ( ! def ) {
						return null;
					}
					return (
						<li key={ id }>
							<VorisButton onClick={ () => onOpenStep( id ) }>
								{ def.title }
							</VorisButton>
						</li>
					);
				} ) }
			</ul>
		</VorisCard>
	);
}
