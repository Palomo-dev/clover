/**
 * Íconos nuevos de la transparencia del sorteo, copiados tal cual de `diseno/sorteo/s-iconos.svg` (retícula 24,
 * trazo 2, extremos redondeados): en vivo, huella, bloque, cadena, señal y contrato. Son locales porque
 * `src/locales/iconos-datos.ts` es compartido y se genera desde los sprites del sistema.
 */
import { memo } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { claro } from "@/tema";

const trazo = (cuerpo: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${cuerpo}</g></svg>`;

export const ICONOS_SORTEO = {
  "en-vivo": trazo(
    '<circle cx="12" cy="12" r="2"/><path d="M8.5 15.5A5 5 0 0 1 8.5 8.5M15.5 8.5A5 5 0 0 1 15.5 15.5M5.6 18.4A9 9 0 0 1 5.6 5.6M18.4 5.6A9 9 0 0 1 18.4 18.4"/>',
  ),
  huella: trazo(
    '<path d="M6.5 6.2A8 8 0 0 1 19.5 9.5M4.5 10.5A8 8 0 0 1 5 8.5M20 13V13.5M8 18.5C8.6 17 9 15.3 9 13.5V12A3 3 0 0 1 15 12V13.5C15 15.8 14.5 18 13.6 20M12 12V13.5C12 16 11.4 18.3 10.4 20.3M17.6 16.8C17.9 15.7 18 14.6 18 13.5V12A6 6 0 0 0 7 8.7M6 12V13.5C6 14.8 5.7 16 5.2 17.1"/>',
  ),
  bloque: trazo('<path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5Z"/><path d="M4 7.5L12 12L20 7.5M12 12V21"/>'),
  cadena: trazo('<rect x="2.5" y="8.5" width="7" height="7" rx="1.5"/><rect x="14.5" y="8.5" width="7" height="7" rx="1.5"/><path d="M9.5 12H14.5"/>'),
  senal: trazo('<path d="M4 19V16M9 19V12M14 19V8M19 19V4"/>'),
  contrato: trazo(
    '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5V19.5A1.5 1.5 0 0 0 6.5 21H17.5A1.5 1.5 0 0 0 19 19.5V8Z"/><path d="M14 3V8H19M9 13L7.5 14.5L9 16M13 13L14.5 14.5L13 16"/>',
  ),
} as const;

export type NombreIconoSorteo = keyof typeof ICONOS_SORTEO;

/** Ícono de la transparencia del sorteo. Decorativo por defecto; con `etiqueta`, el lector de pantalla lo nombra. */
export const IconoSorteo = memo(function IconoSorteo({
  nombre,
  tamano = 24,
  color = claro.texto,
  etiqueta,
}: {
  nombre: NombreIconoSorteo;
  tamano?: 16 | 20 | 24 | 32 | 48;
  color?: string;
  etiqueta?: string;
}) {
  return (
    <View
      accessible={Boolean(etiqueta)}
      accessibilityLabel={etiqueta}
      accessibilityRole={etiqueta ? "image" : undefined}
      importantForAccessibility={etiqueta ? "yes" : "no-hide-descendants"}
      style={{ width: tamano, height: tamano }}
    >
      <SvgXml xml={ICONOS_SORTEO[nombre]} width={tamano} height={tamano} color={color} />
    </View>
  );
});
