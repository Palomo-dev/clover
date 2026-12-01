import { logos, type NombreLogo } from "./logos.generado";

export { logos };
export type { DatosLogo, NombreLogo } from "./logos.generado";

/** `data:` URI del SVG original, para `<img src>` en web. */
export const logoDataUri = (nombre: NombreLogo): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logos[nombre].svg)}`;

/** Texto alternativo correcto para cualquier logo. */
export const ALT_LOGO = "Clover";
