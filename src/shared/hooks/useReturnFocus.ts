import { type FocusEvent, useCallback, useRef } from "react";

export const useReturnFocus = () => {
	const opener = useRef<HTMLElement | null>(null);
	const surface = useRef<HTMLElement | null>(null);

	const onFocus = useCallback((event: FocusEvent<HTMLElement>) => {
		surface.current = event.currentTarget;
		const from = event.relatedTarget;
		if (opener.current === null && from instanceof HTMLElement && !event.currentTarget.contains(from)) {
			opener.current = from;
		}
	}, []);

	const returnFocus = useCallback(() => {
		const target = opener.current;
		const held = document.activeElement;
		const free = held === null || held === document.body || surface.current?.contains(held) === true;
		opener.current = null;
		surface.current = null;
		if (free && target?.isConnected) {
			target.focus();
		}
	}, []);

	return { onFocus, returnFocus };
};
