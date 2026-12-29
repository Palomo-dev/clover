import { Platform, type TextStyle, type ViewStyle } from "react-native";
import { color, espacio, medida, radio, type Tema } from "@clover/tokens";
import { useTema, useTemaOscuro } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";

/** Alto de Entrada, Selector y la primera línea de AreaTexto. */
export const ALTO_CAMPO = medida.campoAlto;

/** Borde e ícono de error: `alerta` sobre claro; sobre negro o Pino, el tono claro que sí se ve (3:1). */
export function useColorAlerta(): string {
  const tema = useTema();
  return useTemaOscuro() ? tema.alertaTexto : color.alerta;
}

export interface EstadoCaja {
  foco: boolean;
  error: boolean;
  deshabilitado: boolean;
  /** De `useColorAlerta()`. */
  colorAlerta: string;
  /** Buscar: píldora de 48 en vez de radio 16. */
  pildora?: boolean;
}

/** Fondo y borde de un control: blanco con borde, negro de 2 al escribir y borde de alerta con error. */
export function estiloSuperficie(tema: Tema, { foco, error, deshabilitado, colorAlerta }: EstadoCaja): ViewStyle {
  const activo = !deshabilitado;
  return {
    borderWidth: activo && (foco || error) ? 2 : 1,
    borderColor: activo && error ? colorAlerta : activo && foco ? tema.texto : activo ? tema.bordeCampo : "transparent",
    backgroundColor: deshabilitado ? tema.superficieHundida : tema.fondo,
  };
}

/**
 * Caja de un control (equivale a cl-entrada): 56 de alto y radio 16 en las cuatro esquinas.
 * Con foco o error el borde pasa a 2; el relleno se ajusta para que nada salte.
 */
export function estiloCaja(tema: Tema, estado: EstadoCaja): ViewStyle {
  const superficie = estiloSuperficie(tema, estado);
  return {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: estado.pildora ? medida.controlAlto : ALTO_CAMPO,
    paddingLeft: espacio[4] + 1 - Number(superficie.borderWidth),
    paddingRight: (estado.pildora ? 6 : espacio[4]) + 1 - Number(superficie.borderWidth),
    borderRadius: estado.pildora ? radio.pildora : radio.chica,
    ...superficie,
    // En reposo la píldora solo lleva el borde suave de las tarjetas.
    ...(estado.pildora && Number(superficie.borderWidth) === 1 ? { borderColor: tema.borde } : null),
  };
}

/** Texto que se escribe: 16 px para que el celular no haga zoom. `dato` lo pone en la familia de marca. */
export function estiloEscritura(tema: Tema, dato: boolean, deshabilitado: boolean, pildora = false): TextStyle {
  return {
    flex: 1,
    minWidth: 0,
    minHeight: (pildora ? medida.controlAlto : ALTO_CAMPO) - 4,
    paddingVertical: 0,
    fontSize: 16,
    ...(dato ? estiloFamilia(600, "marca") : estiloFamilia(pildora ? 500 : 400)),
    color: deshabilitado ? tema.textoDeshabilitado : tema.texto,
    // En la web la caja ya muestra el foco: se quita el contorno doble del <input>.
    ...(Platform.OS === "web" ? ({ outlineWidth: 0, outlineStyle: "none", resize: "none" } as object) : null),
  };
}
