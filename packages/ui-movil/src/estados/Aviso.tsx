import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, sombra, type NombreTema } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { ProveedorTema, useNombreTema, useTema, useTemaOscuro } from "../base/tema";

/** `tinta` es un añadido móvil (cl-aviso--tinta). */
export type TonoAviso = "info" | "exito" | "alerta" | "tinta";

export interface AvisoProps {
  tono?: TonoAviso;
  /** Primera frase en seminegrita («Pago aprobado.»). */
  titulo?: string;
  children?: ReactNode;
  /** Un Boton de texto o un enlace. */
  accion?: ReactNode;
  /** Añadido móvil: otro ícono (p. ej. "reloj" para la reserva). */
  icono?: NombreIcono;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ICONO: Record<TonoAviso, NombreIcono> = { info: "info", exito: "check-circulo", alerta: "alerta", tinta: "info" };

/**
 * Aviso en línea (equivale a cl-aviso). `alerta` se anuncia como alerta; los demás como estado.
 * Éxito va en Menta y alerta en su tono suave con texto negro; el ícono siempre acompaña al color.
 */
export function Aviso({ tono = "info", ...resto }: AvisoProps) {
  const nombre = useNombreTema();
  const oscuro = useTemaOscuro();
  // Lo de adentro (texto, enlaces, botones) toma los papeles del fondo del aviso.
  const temaDelTono: NombreTema = tono === "exito" ? "menta" : tono === "tinta" ? (oscuro ? "claro" : "negativo") : nombre;
  return (
    <ProveedorTema nombre={temaDelTono}>
      <Caja tono={tono} {...resto} />
    </ProveedorTema>
  );
}

function Caja({ tono, titulo, children, accion, icono, style, testID }: AvisoProps & { tono: TonoAviso }) {
  const tema = useTema();
  const fondo = tono === "info" ? tema.superficieElevada : tono === "alerta" ? tema.alertaSuave : tema.fondo;
  const fondoIcono = tono === "exito" ? color.sobreEnergia : tono === "alerta" ? color.alerta : tema.superficieHundida;
  const tintaIcono = tono === "exito" ? color.energia : tono === "alerta" ? color.sobreAlerta : tema.textoSecundario;
  return (
    <View
      testID={testID}
      role={tono === "alerta" ? "alert" : "status"}
      accessibilityLiveRegion={tono === "alerta" ? "assertive" : "polite"}
      style={[estilos.aviso, tono === "info" ? sombra.tarjeta : null, { backgroundColor: fondo }, style]}
    >
      <View style={[estilos.icono, { backgroundColor: fondoIcono }]}>
        <Icono nombre={icono ?? ICONO[tono]} tamano={20} color={tintaIcono} />
      </View>
      <View style={estilos.texto}>
        {/* Sin título ni texto (todo viene en `accion`), un renglón vacío descuadraría el ícono. */}
        {titulo || children ? (
          <Texto nivel="compacto">
            {titulo ? <Texto nivel="compacto" style={estiloFamilia(600)}>{`${titulo} `}</Texto> : null}
            {children}
          </Texto>
        ) : null}
        {accion}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: espacio[3],
    padding: espacio[3],
    paddingRight: espacio[4],
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  icono: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  texto: { flex: 1, gap: espacio[2], paddingTop: espacio[1] },
});
