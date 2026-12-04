import { useLayoutEffect, useMemo, useState } from 'react';

import { getCssVar } from './cssVar';
import { DiagramPalette, diagramPalette, diagramTokens } from './diagram';
import { getAppliedTheme, ThemeName } from './theme';

/**
 * Resolved value of a custom property on <html>, as a React state. Re-read when
 * <html>'s style or data-theme changes, because the brand ramp is written
 * there at runtime (initBrandTokens), after the first render, and a theme flip
 * can change a variable. Empty until the first read.
 *
 * Its own entry point (`waldur-design-tokens/react`) so the main entry stays
 * free of React.
 */
export function useResolvedVar(cssVar: string): string {
  const [value, setValue] = useState('');
  useLayoutEffect(() => {
    const read = () => setValue(getCssVar(cssVar));
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme'],
    });
    return () => observer.disconnect();
  }, [cssVar]);
  return value;
}

/**
 * The theme applied to <html> (its data-theme), as a React state, so code
 * outside a theme context follows a switch: the portal's ThemeProvider and
 * the micro-apps' AppShell both write that attribute.
 */
export function useAppliedTheme(): ThemeName {
  const [theme, setTheme] = useState<ThemeName>(getAppliedTheme);
  useLayoutEffect(() => {
    const read = () => setTheme(getAppliedTheme());
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);
  return theme;
}

/** The diagram tokens of the theme on screen, unresolved (var() names). */
export const useDiagramTokens = (): DiagramPalette =>
  diagramTokens(useAppliedTheme());

/** The diagram palette of the theme on screen, resolved. */
export const useDiagramPalette = (): DiagramPalette => {
  const theme = useAppliedTheme();
  return useMemo(() => diagramPalette(theme), [theme]);
};
