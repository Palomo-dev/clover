import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio, medida } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { ProveedorTema, useTema } from "../base/tema";
import { familiaPara } from "../base/tipografia";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export type ConjuntoPestanas = "compradores" | "rifadores";
export type ClaveCompradores = "descubrir" | "rifas" | "boletos" | "mensajes" | "perfil";
export type ClaveRifadores = "inicio" | "mis-rifas" | "crear" | "mensajes" | "perfil";
export type ClavePestana = ClaveCompradores | ClaveRifadores;

interface DefPestana {
  clave: ClavePestana;
  etiqueta: string;
  icono: NombreIcono;
}

export const PESTANAS: Record<ConjuntoPestanas, DefPestana[]> = {
  compradores: [
    { clave: "descubrir", etiqueta: "Descubrir", icono: "descubrir" },
    { clave: "rifas", etiqueta: "Rifas", icono: "rifas" },
    { clave: "boletos", etiqueta: "Boletos", icono: "boleto" },
    { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
    { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
  ],
  rifadores: [
    { clave: "inicio", etiqueta: "Inicio", icono: "inicio" },
    { clave: "mis-rifas", etiqueta: "Mis rifas", icono: "mis-rifas" },
    { clave: "crear", etiqueta: "Crear", icono: "mas" },
    { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
    { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
  ],
};

export interface BarraPestanasProps {
  conjunto: ConjuntoPestanas;
  activa: ClavePestana;
  alCambiar: (clave: ClavePestana) => void;
  /** Cuántos avisos tiene cada pestaña (p. ej. `{ mensajes: 3 }`). */
  insignias?: Partial<Record<ClavePestana, number>>;
  /** Sobre video: blanco sobre negro (cl-tabbar--negativo). Dentro de <Negativo> ya se invierte sola. */
  negativo?: boolean;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`). */
  margenInferior?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Barra inferior de cinco pestañas (equivale a cl-tabbar). La activa va en negro y seminegrita;
 * las demás en gris. Dentro de <Negativo> se invierte (cl-tabbar--negativo, sobre el video).
 */
export function BarraPestanas({
  conjunto,
  activa,
  alCambiar,
  insignias,
  negativo = false,
  margenInferior = 0,
  style,
  testID,
}: BarraPestanasProps) {
  const barra = <Barra {...{ conjunto, activa, alCambiar, insignias, margenInferior, style, testID }} />;
  return negativo ? <ProveedorTema nombre="negativo">{barra}</ProveedorTema> : barra;
}

function Barra({
  conjunto,
  activa,
  alCambiar,
  insignias,
  margenInferior = 0,
  style,
  testID,
}: Omit<BarraPestanasProps, "negativo">) {
  const tema = useTema();
  return (
    <View
      testID={testID}
      role="tablist"
      accessibilityRole="tablist"
      style={[
        estilos.barra,
        { backgroundColor: tema.fondo, borderTopColor: tema.linea, paddingBottom: margenInferior },
        style,
      ]}
    >
      {PESTANAS[conjunto].map((p) => {
        const sel = p.clave === activa;
        const cuenta = insignias?.[p.clave];
        const tinta = sel ? tema.texto : tema.texto2;
        return (
          <Pressable
            key={p.clave}
            role="tab"
            accessibilityRole="tab"
            accessibilityLabel={cuenta ? `${p.etiqueta}, ${cuenta} sin leer` : p.etiqueta}
            accessibilityState={{ selected: sel }}
            aria-selected={sel}
            onPress={() => alCambiar(p.clave)}
            style={(e: EstadoPulsable) => [estilos.pestana, estiloFoco(e, tema, -2)]}
          >
            {p.clave === "crear" ? (
              <View style={[estilos.crear, esquina.s, { backgroundColor: tema.accion }]}>
                <Icono nombre="mas" tamano={20} color={tema.sobreAccion} />
              </View>
            ) : (
              <Icono nombre={p.icono} tamano={24} color={tinta} />
            )}
            <Texto
              nivel="pie"
              numberOfLines={1}
              style={[{ color: tinta }, sel ? estilos.activa : null]}
            >
              {p.etiqueta}
            </Texto>
            {cuenta ? (
              <View style={[estilos.aviso, { backgroundColor: tema.accion, borderColor: tema.fondo }]}>
                <Texto nivel="pie" mono style={{ color: tema.sobreAccion, lineHeight: 14 }}>
                  {String(cuenta)}
                </Texto>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    flexDirection: "row",
    minHeight: medida.tabbarAlto,
    paddingHorizontal: espacio[2],
    borderTopWidth: 1,
  },
  pestana: {
    flex: 1,
    minWidth: 0,
    minHeight: medida.tabbarAlto,
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[1],
  },
  activa: { fontFamily: familiaPara(600) },
  crear: { width: 40, height: 28, marginVertical: -2, alignItems: "center", justifyContent: "center" },
  aviso: {
    position: "absolute",
    top: 6,
    left: "50%",
    marginLeft: 6,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
