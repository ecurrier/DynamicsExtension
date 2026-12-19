import { mergeClasses, TreeItem, TreeItemLayout } from "@fluentui/react-components";
import { Image16Regular } from "@fluentui/react-icons";

import { type RegistrationImage } from "@/shared/types";

import { imageCaption, imageKey, imageLabel } from "./lib";
import { useRowStyles } from "./rowStyles";

interface ImageItemProps {
	image: RegistrationImage;
}

export const ImageItem = ({ image }: ImageItemProps) => {
	const styles = useRowStyles();
	const caption = imageCaption(image);
	return (
		<TreeItem itemType="leaf" value={imageKey(image.id)} aria-label={imageLabel(image)} className={styles.inert}>
			<TreeItemLayout
				className={mergeClasses(styles.row, styles.imageRow)}
				main={{ className: styles.main }}
				iconBefore={<Image16Regular className={styles.imageIcon} />}>
				<span className={styles.name}>{image.entityAlias}</span>
				<span className={styles.imageCaption} title={caption}>
					{caption}
				</span>
			</TreeItemLayout>
		</TreeItem>
	);
};
