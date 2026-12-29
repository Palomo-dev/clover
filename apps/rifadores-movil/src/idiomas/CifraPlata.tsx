/** La plata en grande. En inglés y portugués la moneda va pequeña al lado («COP 51.200.000»), como en Main y Panel EN/PT. */
import { View, type StyleProp, type ViewStyle } from "react-native";
import { CifraMonumental, Texto } from "@/locales";
import { useIdioma } from "./index";

/** «COP 51,200,000» → moneda y número. Lo que no empieza por una moneda va entero. */
export function partirMoneda(cifra: string): { moneda: string; numero: string } | null {
  const m = /^([A-Z]{3})\s(.+)$/.exec(cifra);
  return m?.[1] && m[2] ? { moneda: m[1], numero: m[2] } : null;
}

export function CifraPlata({ valor, etiqueta, detalle, style }: { valor: string; etiqueta?: string; detalle?: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useIdioma();
  const partes = partirMoneda(t(valor));
  if (!partes) return <CifraMonumental valor={valor} {...(etiqueta ? { etiqueta } : {})} {...(detalle ? { detalle } : {})} style={style} />;
  return (
    <View style={[{ gap: 4 }, style]}>
      {etiqueta ? (
        <Texto nivel="pieFuerte" tono="verde">
          {etiqueta}
        </Texto>
      ) : null}
      <View accessible accessibilityRole="text" accessibilityLabel={t(valor)} style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
        <Texto nivel="h3" style={{ marginBottom: 7 }}>
          {partes.moneda}
        </Texto>
        <View style={{ flex: 1, minWidth: 0 }}>
          <CifraMonumental valor={partes.numero} />
        </View>
      </View>
      {detalle ? (
        <Texto nivel="pieFuerte" tono="verde">
          {detalle}
        </Texto>
      ) : null}
    </View>
  );
}
