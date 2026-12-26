/** Dibujos de los tableros que la marca todavía no tiene: el mapa, la bandera y el globo de «¿Dónde se vende?». */
import Svg, { Path } from "react-native-svg";
import { CajaIcono } from "@/locales";
import { color } from "@/tema";

const TRAZOS = {
  mapa: "M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20",
  bandera: "M6 21V4h12l-3 4 3 4H6",
  globo: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
} as const;

/** La caja del ícono con uno de esos dibujos. `elegida`: sobre Trébol. */
export function CajaTrazo({ nombre, elegida }: { nombre: keyof typeof TRAZOS; elegida?: boolean }) {
  return (
    <CajaIcono icono="ubicacion" style={elegida ? { backgroundColor: color.protagonista } : undefined}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path d={TRAZOS[nombre]} fill="none" stroke={elegida ? color.estructura : color.sobreEnergia} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </CajaIcono>
  );
}
