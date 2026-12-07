// The diagram palette lives in waldur-design-tokens, so the micro-apps draw
// the same diagrams; its hook follows the theme applied to <html>.
export {
  diagramPalette,
  lightDiagramPalette,
  paletteVars,
} from 'waldur-design-tokens';
export type { DiagramPalette } from 'waldur-design-tokens';
export {
  useDiagramPalette,
  useDiagramTokens,
} from 'waldur-design-tokens/react';
