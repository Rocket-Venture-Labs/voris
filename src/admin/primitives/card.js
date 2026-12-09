/**
 * VorisCard — a dashboard card (plan §8) built on WordPress's `Card` and its
 * parts. The title is a real heading at the level the caller gives, so the page
 * keeps a sane outline. Every card ends with "See more in Voris" (C12, AC-D7),
 * an `ExternalLink` that opens a new tab and names that it does. The link is
 * host-pinned: a URL that is not on `https://app.voris.ai/` renders nothing, so
 * the card can never point off to an untrusted host.
 *
 * VOR-2004: an optional `aside` sits on the right of the header (e.g. the
 * served period), and an optional `footer` on the left of the footer line, the
 * link on its right — the line is pinned to the card's bottom, so cards side by
 * side end on one line.
 */
import {
	Card,
	CardHeader,
	CardBody,
	CardFooter,
	ExternalLink,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import Eyebrow from './eyebrow';

const VORIS_HOST = 'https://app.voris.ai/';

export default function VorisCard( {
	eyebrow,
	title,
	headingLevel = 2,
	seeMoreUrl,
	aside,
	footer,
	children,
} ) {
	const HeadingTag = `h${ headingLevel }`;
	const showLink =
		typeof seeMoreUrl === 'string' && seeMoreUrl.startsWith( VORIS_HOST );

	// One padding, no divider lines between the parts (the reference's `.card`,
	// VOR-1988): the header and footer are borderless; primitives.css pads them.
	return (
		<Card className="voris-card">
			<CardHeader className="voris-card__header" isBorderless>
				<div>
					{ eyebrow && <Eyebrow>{ eyebrow }</Eyebrow> }
					<HeadingTag className="voris-card__title">
						{ title }
					</HeadingTag>
				</div>
				{ aside && <div className="voris-card__aside">{ aside }</div> }
			</CardHeader>
			<CardBody className="voris-card__body">{ children }</CardBody>
			{ ( showLink || footer ) && (
				<CardFooter className="voris-card__footer" isBorderless>
					{ footer && (
						<div className="voris-card__footer-start">
							{ footer }
						</div>
					) }
					{ showLink && (
						<ExternalLink
							className="voris-card__more"
							href={ seeMoreUrl }
						>
							{ __(
								'See more in Voris',
								'voris-privacy-first-analytics'
							) }
						</ExternalLink>
					) }
				</CardFooter>
			) }
		</Card>
	);
}
