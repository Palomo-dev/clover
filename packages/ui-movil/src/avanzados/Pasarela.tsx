import { View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta, Text } from "../base/nativo";
import { color, espacio, esquina, medida, sombra } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Boton, Icono, useTema } from "../base";
import { Dato, LineaResponsableInterna, sans, titular } from "./_comun";

export type ClaveMedio = "pse" | "nequi" | "tarjeta" | "daviplata";

export interface MedioPago {
  clave: ClaveMedio;
  /** «PSE», «Nequi», «Tarjeta débito o crédito», «Daviplata». */
  etiqueta: string;
}

export interface PasarelaProps {
  /** Qué se paga: «Boleto 0427 · Moto Yamaha MT-03 2027». */
  concepto: string;
  /** Total ya formateado: «$ 80.000». */
  total: string;
  medios: MedioPago[];
  /** Medio elegido. Sin medio, el botón de pagar queda apagado. */
  medio?: ClaveMedio;
  alElegirMedio: (clave: ClaveMedio) => void;
  /** Lleva a la pasarela (la app abre la página del proveedor). Aquí nunca se piden datos de tarjeta. */
  alPagar: () => void;
  /** Mientras se abre la pasarela. */
  cargando?: boolean;
  /** Quién procesa el pago: se lee en «Pago procesado por <proveedor>». */
  proveedor: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ICONO_MEDIO: Record<ClaveMedio, NombreIcono> = {
  pse: "banco",
  nequi: "celular",
  daviplata: "celular",
  tarjeta: "tarjeta",
};

/**
 * Resumen y medio de pago dentro del chat (C31). Componente nuevo: el diseño ponía campos de tarjeta
 * en una hoja; aquí nunca se piden datos de tarjeta: se elige el medio y se va a la pasarela.
 * Botón de compra en verde con texto tinta, rótulo del proveedor y línea de juego responsable.
 */
export function Pasarela({
  concepto,
  total,
  medios,
  medio,
  alElegirMedio,
  alPagar,
  cargando = false,
  proveedor,
  style,
  testID,
}: PasarelaProps) {
  const tema = useTema();
  return (
    <View
      testID={testID}
      style={[
        {
          ...esquina.tarjeta,
          ...sombra.tarjeta,
          backgroundColor: tema.superficieElevada,
          padding: espacio[4],
          gap: espacio[4],
        },
        style,
      ]}
    >
      <View style={{ gap: espacio[1] }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
          <Text accessibilityRole="header" style={[titular(800), { color: tema.texto }]}>
            Pasarela de pagos
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1] }}>
            <Icono nombre="candado" tamano={16} color={tema.textoTerciario} />
            <Text style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>Pago seguro</Text>
          </View>
        </View>
        <Text testID="pasarela-proveedor" style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>
          {`Pago procesado por ${proveedor}`}
        </Text>
      </View>

      <VistaConEtiqueta
        accessible
        accessibilityLabel={`${concepto}. Total: ${total}`}
        style={{ gap: espacio[2], padding: espacio[3], ...esquina.chica, backgroundColor: tema.pagina }}
      >
        <Text style={[sans("cuerpo"), { color: tema.texto }]}>{concepto}</Text>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: espacio[3] }}>
          <Text style={[sans("cuerpo", "seminegrita"), { color: tema.texto }]}>Total</Text>
          <Dato tamano={20} testID="pasarela-total">
            {total}
          </Dato>
        </View>
      </VistaConEtiqueta>

      <View style={{ gap: espacio[2] }}>
        <Text nativeID="pasarela-medio" style={[sans("pie", "medio"), { color: tema.texto }]}>
          Medio de pago
        </Text>
        <VistaConEtiqueta accessibilityRole="radiogroup" accessibilityLabel="Medio de pago" style={{ gap: espacio[2] }}>
          {medios.map((m) => {
            const elegido = m.clave === medio;
            return (
              <Pressable
                key={m.clave}
                accessibilityRole="radio"
                accessibilityLabel={m.etiqueta}
                accessibilityState={{ checked: elegido, selected: elegido, disabled: cargando }}
                disabled={cargando}
                onPress={() => alElegirMedio(m.clave)}
                style={({ pressed }) => ({
                  minHeight: medida.areaTactil + 8,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: espacio[3],
                  paddingHorizontal: espacio[3],
                  ...esquina.chica,
                  borderWidth: 2,
                  borderColor: elegido ? tema.textoSecundario : "transparent",
                  boxShadow: elegido ? undefined : `inset 0 0 0 1px ${tema.borde}`,
                  backgroundColor: elegido ? color.energia : pressed ? tema.superficieHundida : tema.superficieElevada,
                })}
              >
                <Icono nombre={ICONO_MEDIO[m.clave]} />
                <Text style={[sans("cuerpo", elegido ? "seminegrita" : "regular"), { color: tema.texto, flex: 1 }]}>{m.etiqueta}</Text>
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    borderWidth: elegido ? 7 : 2,
                    borderColor: elegido ? tema.accion : tema.bordeCampo,
                    backgroundColor: color.lienzo,
                  }}
                />
              </Pressable>
            );
          })}
        </VistaConEtiqueta>
      </View>

      <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }}>
        <Icono nombre="info" tamano={20} color={tema.textoTerciario} />
        <Text style={[sans("pie", "regular"), { color: tema.textoTerciario, flex: 1 }]}>
          {`Pagas en la página segura de ${proveedor}. Clover no te pide ni guarda los datos de tu tarjeta ni de tu banco.`}
        </Text>
      </View>


      <Boton
        testID="pasarela-pagar"
        variante="compra"
        bloque
        icono="candado"
        dato={cargando ? undefined : total}
        cargando={cargando}
        deshabilitado={!medio}
        onPress={alPagar}
        etiqueta={cargando ? `Abriendo ${proveedor}` : `Ir a pagar ${total} en ${proveedor}`}
      >
        {cargando ? "Abriendo la pasarela" : "Ir a pagar"}
      </Boton>

      <LineaResponsableInterna />
    </View>
  );
}
