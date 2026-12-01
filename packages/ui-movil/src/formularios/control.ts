import { Platform, type TextStyle, type ViewStyle } from "react-native";
import { espacio, medida, radio, type Tema } from "@clover/tokens";
import { familiaPara } from "../base/tipografia";

/**
 * Caja de un control (equivale a cl-entrada): 48 de alto, borde gris 500 (3,9:1), radio 8.
 * Con foco o error el borde pasa a 2 px; el relleno se ajusta para que nada salte.
 */
export function estiloCaja(
  tema: Tema,
  { foco, error, deshabilitado }: { foco: boolean; error: boolean; deshabilitado: boolean },
): ViewStyle {
  const grueso = !deshabilitado && (foco || error);
  return {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    minHeight: medida.controlAlto,
    paddingHorizontal: grueso ? espacio[4] - 1 : espacio[4],
    borderWidth: grueso ? 2 : 1,
    borderRadius: radio.s,
    borderColor: deshabilitado ? tema.linea : error ? tema.error : foco ? tema.texto : tema.lineaControl,
    backgroundColor: deshabilitado ? tema.superficie : tema.fondo,
  };
}

/** Texto que se escribe: 16 px para que el celular no haga zoom. */
export function estiloEscritura(tema: Tema, mono: boolean, deshabilitado: boolean): TextStyle {
  return {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingVertical: 0,
    fontSize: 16,
    fontFamily: familiaPara(mono ? 500 : 400, mono),
    letterSpacing: mono ? 0.32 : 0,
    color: deshabilitado ? tema.texto2 : tema.texto,
    // En la web el borde de la caja ya muestra el foco: se quita el contorno doble del <input>.
    ...(Platform.OS === "web" ? { outlineWidth: 0 } : null),
  };
}
