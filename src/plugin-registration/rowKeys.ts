import { type KeyboardEvent } from "react";

export const onRowEnter =
	(action: () => void) =>
	(event: KeyboardEvent<HTMLElement>): void => {
		if (event.key === "Enter" && event.target === event.currentTarget) {
			event.preventDefault();
			action();
		}
	};
