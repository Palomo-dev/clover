import { Children, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, medida, radio, sombra } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "./Icono";
import { Giro } from "./Giro";
import { Texto } from "./Texto";
import { useNombreTema, useTema, useTemaOscuro } from "./tema";
import { useEtiqueta } from "./traduccion";
import { estiloFamilia } from "./tipografia";
import { useReducirMovimiento } from "./movimiento";
import { conLuz } from "./luz";
import { estiloFoco, estiloPulsado, holgura, type EstadoPulsable } from "./interaccion";

export type VarianteBoton = "principal" | "compra" | "secundario" | "suave" | "texto" | "destructivo";

export interface BotonProps {
  /** Texto del botón: empieza por verbo, sin signos de exclamación. */
  children?: ReactNode;
  /**
   * `principal` negro; `compra` Verde Trébol con texto negro, uno por pantalla; `secundario` blanco con borde;
   * `suave` Menta; `texto` subrayado; `destructivo` rojo suave, siempre con confirmación.
   */
  variante?: VarianteBoton;
  /** Ocupa todo el ancho (cl-btn--bloque). */
  bloque?: boolean;
  /** @deprecated 56 ya es el alto de todos los botones del celular. */
  grande?: boolean;
  /** 44 de alto y sin sombra: dentro de una tarjeta o de una fila. */
  compacto?: boolean;
  icono?: NombreIcono;
  iconoFinal?: NombreIcono;
  /** Cifra después del texto, p. ej. "$ 160.000". */
  dato?: string;
  cargando?: boolean;
  deshabilitado?: boolean;
  onPress?: () => void;
  /** Texto accesible si el visible no basta. */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Botón en píldora de 56, o 44 con `compacto` (equivale a cl-btn y sus variantes). */
export function Boton({
  children,
  variante = "principal",
  bloque = false,
  compacto = false,
  icono,
  iconoFinal,
  dato,
  cargando = false,
  deshabilitado = false,
  onPress,
  etiqueta,
  style,
  testID,
}: BotonProps) {
  const tema = useTema();
  const decir = useEtiqueta();
  const nombre = useNombreTema();
  const oscuro = useTemaOscuro();
  const reducir = useReducirMovimiento();
  const inactivo = deshabilitado || cargando;

  let fondo: string = tema.accion;
  let hundida: string = tema.accionHundida;
  let tinta: string = tema.sobreAccion;
  let borde = "transparent";
  const enTrebol = variante === "compra" && nombre !== "trebol";
  if (enTrebol) {
    // Sobre un bloque Trébol el botón de avance va en negro: verde sobre verde no se ve.
    fondo = color.protagonista;
    hundida = color.protagonistaHundido;
    tinta = color.sobreProtagonista; // nunca blanco sobre verde
  } else if (variante === "secundario") {
    fondo = oscuro ? tema.superficieHundida : color.lienzo;
    hundida = oscuro ? tema.borde : color.superficieHundida;
    tinta = tema.texto;
  } else if (variante === "suave") {
    fondo = color.energia;
    hundida = color.energiaHundida;
    tinta = color.sobreEnergia;
  } else if (variante === "destructivo") {
    // Rojo suave: se reconoce sin competir con la acción que avanza.
    fondo = tema.alertaSuave;
    hundida = tema.borde;
    tinta = tema.alertaTexto;
  } else if (variante === "texto") {
    fondo = "transparent";
    hundida = tema.superficieHundida;
    tinta = tema.textoSecundario;
  }
  if (deshabilitado) {
    fondo = variante === "texto" ? "transparent" : oscuro ? APAGADO_OSCURO : APAGADO;
    tinta = tema.textoDeshabilitado;
  }
  // Solo el de compra y el negro se levantan, y nunca el compacto. El secundario se reconoce por su borde.
  const elevado = !deshabilitado && !compacto && (variante === "compra" || variante === "principal") && !oscuro;
  const relieve = elevado ? (enTrebol ? sombra.compra : sombra.accion) : null;
  if (variante === "secundario" && !deshabilitado && !oscuro) borde = tema.borde;

  const hundido = (estado: EstadoPulsable): string | null =>
    !inactivo && (estado.pressed || estado.hovered) ? hundida : null;
  const letra = [estiloFamilia(700, "marca"), { color: tinta, fontSize: compacto ? 15 : 17, lineHeight: compacto ? 20 : 22, letterSpacing: -0.17 }];

  const textoPlano = Children.toArray(children).every((h) => typeof h === "string" || typeof h === "number");
  const subrayado = variante === "texto" && !deshabilitado;

  return (
    <Pressable
      testID={testID}
      onPress={inactivo ? undefined : onPress}
      disabled={inactivo}
      hitSlop={compacto ? holgura(medida.areaTactil, ALTO_COMPACTO) : undefined}
      accessibilityRole="button"
      accessibilityLabel={decir(etiqueta)}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      style={(estado: EstadoPulsable) => [
        estilos.base,
        { backgroundColor: hundido(estado) ?? fondo, borderColor: borde },
        enTrebol && !deshabilitado && !hundido(estado) ? conLuz("compra") : null,
        relieve,
        variante === "texto" ? { paddingHorizontal: espacio[3] } : null,
        bloque ? estilos.bloque : null,
        compacto ? estilos.compacto : null,
        inactivo ? null : estiloPulsado(estado, reducir),
        estiloFoco(estado, tema),
        style,
      ]}
    >
      {cargando ? (
        <Giro tamano={20} negativo={variante === "principal" ? !oscuro : oscuro && variante !== "compra" && variante !== "suave"} />
      ) : icono ? (
        <Icono nombre={icono} tamano={20} color={tinta} />
      ) : null}
      {children !== undefined && children !== null ? (
        textoPlano ? (
          <Texto
            nivel="cuerpo-fuerte"
            numberOfLines={2}
            style={[letra, subrayado ? estilos.subrayado : null]}
          >
            {children}
          </Texto>
        ) : (
          <View style={estilos.fila}>{children}</View>
        )
      ) : null}
      {dato ? (
        <Texto mono nivel="cuerpo" style={letra}>
          {dato}
        </Texto>
      ) : null}
      {iconoFinal ? <Icono nombre={iconoFinal} tamano={20} color={tinta} /> : null}
    </Pressable>
  );
}

const ALTO_COMPACTO = 44;
/** Relleno del botón apagado, sobre claro y sobre oscuro. */
const APAGADO = "#E8EEEC";
const APAGADO_OSCURO = "rgba(255,255,255,.12)";

const estilos = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    gap: espacio[2],
    minHeight: medida.controlAltoGrande,
    paddingHorizontal: espacio[5],
    paddingVertical: espacio[2],
    borderWidth: 1,
    borderRadius: radio.pildora,
  },
  bloque: { alignSelf: "stretch" },
  compacto: { minHeight: ALTO_COMPACTO, paddingHorizontal: 18 },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  subrayado: { textDecorationLine: "underline" },
});
