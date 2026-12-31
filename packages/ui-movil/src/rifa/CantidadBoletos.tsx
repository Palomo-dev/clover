import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import { espacio, esquina, sombra } from "@clover/tokens";
import { Boton } from "../base/Boton";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { haptica } from "../base/haptica";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { useReducirMovimiento } from "../base/movimiento";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { Chip } from "../navegacion/Chip";
import { Numero } from "./Numero";

export interface CantidadBoletosProps {
  cantidad: number;
  alCambiar: (cantidad: number) => void;
  /** Mínimo por compra que puso el rifador. 1 si no hay. */
  minimo?: number;
  /** Los que quedan por vender, o el tope por compra. */
  maximo: number;
  /** Atajos bajo el número: 5, 10, 20. Se quitan solos los que no caben. */
  atajos?: readonly number[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function BotonRedondo({ icono, etiqueta, apagado, onPress }: { icono: "menos" | "mas"; etiqueta: string; apagado: boolean; onPress: () => void }) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  return (
    <Pressable
      onPress={() => {
        haptica.seleccion();
        onPress();
      }}
      disabled={apagado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: apagado }}
      style={(e: EstadoPulsable) => [
        estilos.redondo,
        apagado ? { backgroundColor: tema.superficieHundida } : [sombra.tarjeta, { backgroundColor: tema.superficieElevada }],
        apagado ? null : estiloPulsado(e, reducir),
        estiloFoco(e, tema),
      ]}
    >
      <Icono nombre={icono} tamano={24} color={apagado ? tema.textoDeshabilitado : tema.texto} />
    </Pressable>
  );
}

/** Cuántos boletos comprar (equivale a cl-cantidad): menos, el número grande y más. No deja bajar del mínimo de la rifa. */
export function CantidadBoletos({ cantidad, alCambiar, minimo = 1, maximo, atajos = [5, 10, 20], style, testID }: CantidadBoletosProps) {
  // Si quedan menos que el mínimo, se venden sueltos.
  const piso = maximo < minimo ? 1 : minimo;
  const poner = (n: number) => alCambiar(Math.min(maximo, Math.max(piso, n)));
  const caben = atajos.filter((a) => a >= piso && a <= maximo);
  const unidad = cantidad === 1 ? "boleto" : "boletos";
  return (
    <VistaConEtiqueta testID={testID} role="group" accessibilityLabel="Cantidad de boletos" style={[estilos.cantidad, style]}>
      <View style={estilos.fila}>
        <BotonRedondo icono="menos" etiqueta="Quitar un boleto" apagado={cantidad <= piso} onPress={() => poner(cantidad - 1)} />
        <VistaConEtiqueta accessible accessibilityLiveRegion="polite" accessibilityLabel={`${cantidad} ${unidad}`} style={estilos.valor}>
          <Texto nivel="monumental" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[estiloFamilia(800, "marca"), estilos.cifra]}>
            {String(cantidad)}
          </Texto>
          <Texto nivel="cuerpo-fuerte">{unidad}</Texto>
        </VistaConEtiqueta>
        <BotonRedondo icono="mas" etiqueta="Agregar un boleto" apagado={cantidad >= maximo} onPress={() => poner(cantidad + 1)} />
      </View>
      {caben.length > 1 ? (
        <View style={estilos.atajos}>
          {caben.map((a) => (
            <Chip key={a} seleccionado={a === cantidad} etiqueta={`${a} boletos`} onPress={() => poner(a)} style={estilos.atajo}>
              {String(a)}
            </Chip>
          ))}
        </View>
      ) : null}
      {piso > 1 ? (
        <Texto nivel="compacto" tono="secundario" style={estiloFamilia(500)}>
          {`El mínimo de esta rifa es ${piso}`}
        </Texto>
      ) : null}
    </VistaConEtiqueta>
  );
}

export interface NumerosElegidosProps {
  /** Los números elegidos a mano, con sus ceros. */
  numeros: readonly string[];
  /** Cuántos hay que elegir. */
  minimo: number;
  alQuitar?: (numero: string) => void;
  /** Con esta prop, mientras falten aparece «Completar al azar». */
  alCompletar?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Los números que llevas (equivale a cl-elegidos), con los puestos que faltan para llegar al mínimo. */
export function NumerosElegidos({ numeros, minimo, alQuitar, alCompletar, style, testID }: NumerosElegidosProps) {
  const faltan = Math.max(0, minimo - numeros.length);
  return (
    <VistaConEtiqueta testID={testID} accessibilityLabel="Números elegidos" style={[estilos.elegidos, style]}>
      <Texto nivel="cuerpo" accessibilityRole="header" accessibilityLiveRegion="polite" style={[estiloFamilia(800, "marca"), estilos.titulo]}>
        {faltan ? `Llevas ${numeros.length} de ${minimo}` : `Tus ${numeros.length} números`}
      </Texto>
      <View role="list" style={estilos.lista}>
        {numeros.map((n) => (
          <View key={n} role="listitem" style={estilos.puesto}>
            <Numero
              numero={n}
              estado="seleccionado"
              estatico={!alQuitar}
              etiqueta={alQuitar ? `Quitar el ${n}` : undefined}
              onPress={alQuitar ? () => alQuitar(n) : undefined}
            />
          </View>
        ))}
        {Array.from({ length: faltan }, (_, i) => (
          <View
            key={`falta-${i}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={estilos.puesto}
          >
            <View testID="puesto-libre" style={[estilos.hueco, esquina.celda]} />
          </View>
        ))}
      </View>
      {faltan > 0 && alCompletar ? (
        <Boton bloque icono="azar" onPress={alCompletar}>
          Completar al azar
        </Boton>
      ) : null}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  cantidad: { alignItems: "center", gap: espacio[4] },
  fila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[4], width: "100%", maxWidth: 340 },
  redondo: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  valor: { flex: 1, minWidth: 0, alignItems: "center" },
  cifra: { fontSize: 84, lineHeight: 84, letterSpacing: -5 },
  atajos: { flexDirection: "row", gap: espacio[2] },
  atajo: { minWidth: 64, justifyContent: "center" },
  elegidos: { gap: espacio[3] },
  titulo: { fontSize: 17, lineHeight: 24, letterSpacing: -0.34 },
  // Cinco por fila: cada puesto pone su medio espacio y el margen negativo lo compensa en los bordes.
  lista: { flexDirection: "row", flexWrap: "wrap", margin: -espacio[1] },
  puesto: { width: "20%", padding: espacio[1] },
  hueco: { height: 48, borderWidth: 2, borderStyle: "dashed", borderColor: "#8FA69B" },
});
