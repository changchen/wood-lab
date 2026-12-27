import { defaultTheme, defaultAppTheme, names, appContrast } from './themes.json';

const themes = Object.keys(names);
export const theme = import.meta.env.WOOD_LAB_THEME?.trim() || defaultTheme;
if (!themes.includes(theme)) {
	throw new Error(`WOOD_LAB_THEME must be one of: ${themes.join(', ')}`);
}

const app = import.meta.env.WOOD_LAB_APP_THEME?.trim() || defaultAppTheme;
const appThemes = [...themes, ...Object.keys(appContrast), 'inherit'];
if (!appThemes.includes(app)) {
	throw new Error(`WOOD_LAB_APP_THEME must be one of: ${appThemes.join(', ')}`);
}
export const appTheme = app === 'inherit' ? undefined : app;

export const home = import.meta.env.BASE_URL.replace(/\/?$/, '/');
