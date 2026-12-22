import { FluentProvider, webDarkTheme, webLightTheme } from "@fluentui/react-components";
import { type PropsWithChildren, useLayoutEffect } from "react";

import { ThemeModeContext } from "./useResolvedTheme";
import { useSystemTheme } from "./useSystemTheme";
import { useThemePreference } from "./useThemePreference";

export const ThemeProvider = ({ children }: PropsWithChildren) => {
	const systemMode = useSystemTheme();
	const preference = useThemePreference();
	const mode = preference === "system" ? systemMode : preference;
	useLayoutEffect(() => {
		document.documentElement.style.colorScheme = mode;
	}, [mode]);
	return (
		<ThemeModeContext.Provider value={mode}>
			<FluentProvider theme={mode === "dark" ? webDarkTheme : webLightTheme} style={{ height: "100%" }}>
				{children}
			</FluentProvider>
		</ThemeModeContext.Provider>
	);
};
