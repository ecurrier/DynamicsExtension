import { makeStyles, Text, tokens } from "@fluentui/react-components";

import { type RegistrationImage } from "@/shared/types";

import { imageCaption } from "./lib";

const useStyles = makeStyles({
	root: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalXS,
	},
	head: {
		display: "flex",
		alignItems: "baseline",
		columnGap: tokens.spacingHorizontalS,
	},
	list: {
		display: "flex",
		flexDirection: "column",
		rowGap: tokens.spacingVerticalXXS,
		margin: 0,
		paddingLeft: 0,
		listStyleType: "none",
	},
	image: {
		display: "flex",
		alignItems: "baseline",
		columnGap: tokens.spacingHorizontalS,
		minWidth: 0,
	},
	alias: {
		flexShrink: 0,
	},
	quiet: {
		minWidth: 0,
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
		color: tokens.colorNeutralForeground3,
		fontSize: tokens.fontSizeBase200,
	},
});

interface StepImagesProps {
	images: readonly RegistrationImage[];
}

export const StepImages = ({ images }: StepImagesProps) => {
	const styles = useStyles();
	return (
		<section className={styles.root} aria-label="Images">
			<div className={styles.head}>
				<Text weight="semibold">Images</Text>
				{images.length === 0 ? <span className={styles.quiet}>None</span> : null}
			</div>
			{images.length > 0 ? (
				<ul className={styles.list}>
					{images.map((image) => {
						const caption = imageCaption(image);
						return (
							<li key={image.id} className={styles.image}>
								<span className={styles.alias}>{image.entityAlias}</span>
								<span className={styles.quiet} title={caption}>
									{caption}
								</span>
							</li>
						);
					})}
				</ul>
			) : null}
		</section>
	);
};
