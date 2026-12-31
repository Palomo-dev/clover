import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { color, medida, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { ProveedorTema, useTema, useTemaOscuro } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { useReducirMovimiento } from "../base/movimiento";
import { useTraduccion } from "../base/traduccion";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { Vidrio } from "../base/Vidrio";

/** `compradores-excluidos`: con la autoexclusión activa no hay rifas que mostrar. */
export type ConjuntoPestanas = "compradores" | "compradores-excluidos" | "rifadores";
export type ClaveCompradores = "descubrir" | "rifas" | "boletos" | "mensajes" | "control" | "perfil";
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
  "compradores-excluidos": [
    { clave: "boletos", etiqueta: "Boletos", icono: "boleto" },
    { clave: "mensajes", etiqueta: "Mensajes", icono: "mensajes" },
    { clave: "control", etiqueta: "Tu control", icono: "reloj" },
    { clave: "perfil", etiqueta: "Perfil", icono: "perfil" },
  ],
  rifadores: [
    { clave: "inicio", etiqueta: "Inicio", icono: "inicio" },
    { clave: "mis-rifas", etiqueta: "Mis rifas", icono: "tablero" },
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
  /** Sobre video: vidrio oscuro y la activa en Trébol (cl-tabbar--negativo). Dentro de <Negativo> ya se invierte sola. */
  negativo?: boolean;
  /** Margen inferior seguro (pásale `useSafeAreaInsets().bottom`). */
  margenInferior?: number;
  /** Va en el contenedor flotante. `{ position: "relative" }` la deja dentro del flujo (p. ej. en una galería). */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Aire bajo la barra: el margen seguro del teléfono, y nunca menos de 16. */
const aireInferior = (margenInferior: number): number => Math.max(margenInferior, medida.tabbarMargen);

/**
 * Lo que una pantalla debe dejar libre abajo para que la barra flotante no tape su contenido:
 * la barra, su aire inferior y 16 más encima. Úsalo en el `paddingBottom` del contenido desplazable.
 */
export const altoBarraPestanas = (margenInferior: number): number =>
  medida.tabbarAlto + aireInferior(margenInferior) + medida.tabbarMargen;

/**
 * Barra de cinco pestañas (equivale a cl-tabbar). Flota a 16 de los bordes, en vidrio claro; la activa va en
 * una cápsula negra. Sobre video el vidrio es oscuro y la activa, solo en Trébol. El contenido pasa por debajo:
 * deja libre `altoBarraPestanas(margenInferior)`.
 */
export function BarraPestanas({ negativo = false, ...resto }: BarraPestanasProps) {
  return negativo ? (
    <ProveedorTema nombre="negativo">
      <Barra {...resto} />
    </ProveedorTema>
  ) : (
    <Barra {...resto} />
  );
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
  const oscuro = useTemaOscuro();
  return (
    <View
      testID={testID}
      role="tablist"
      accessibilityRole="tablist"
      pointerEvents="box-none"
      style={[estilos.flotante, { paddingBottom: aireInferior(margenInferior) }, style]}
    >
      <Vidrio modo={oscuro ? "oscuro" : "claro"} forma="pildora" style={estilos.barra}>
        {PESTANAS[conjunto].map((p) => (
          <Pestana
            key={p.clave}
            pestana={p}
            activa={p.clave === activa}
            cuenta={insignias?.[p.clave]}
            alPulsar={() => alCambiar(p.clave)}
          />
        ))}
      </Vidrio>
    </View>
  );
}

interface PestanaProps {
  pestana: DefPestana;
  activa: boolean;
  cuenta?: number;
  alPulsar: () => void;
}

/** Va en su propio componente para leer los papeles del vidrio (negro sobre claro, blanco sobre oscuro). */
function Pestana({ pestana, activa, cuenta, alPulsar }: PestanaProps) {
  const tema = useTema();
  const oscuro = useTemaOscuro();
  const reducir = useReducirMovimiento();
  const traducir = useTraduccion();
  const nombre = traducir ? traducir(pestana.etiqueta) : pestana.etiqueta;
  const capsula = oscuro ? "transparent" : tema.accion;
  const tinta = activa ? (oscuro ? color.protagonista : tema.sobreAccion) : tema.texto;
  return (
    <Pressable
      role="tab"
      accessibilityRole="tab"
      accessibilityLabel={cuenta ? `${nombre}, ${traducir ? traducir(`${cuenta} sin leer`) : `${cuenta} sin leer`}` : nombre}
      accessibilityState={{ selected: activa }}
      aria-selected={activa}
      // La etiqueta tiene tope de tamaño (abajo): con letra grande, mantener el dedo la muestra ampliada en iOS.
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={nombre}
      android_ripple={reducir ? undefined : { color: tema.superficieHundida, borderless: true, radius: 32 }}
      onPress={alPulsar}
      style={(e: EstadoPulsable) => [estilos.pestana, estiloPulsado(e, reducir), estiloFoco(e, tema, -2)]}
    >
      {({ pressed }) => (
        <>
          {pestana.clave === "crear" ? (
            /* «Crear» no es un lugar sino una acción: cuadro Trébol con Esquina Ganadora, sin nombre a la vista. */
            <View style={[estilos.crear, pressed ? { backgroundColor: color.protagonistaHundido } : null]}>
              <Icono nombre="mas" tamano={24} color={color.sobreProtagonista} />
            </View>
          ) : (
          /* Sin aplanar: Android junta las vistas transparentes y, al pintarla de negro, salía sin las puntas redondas. */
          <View collapsable={false} style={[estilos.capsula, { backgroundColor: activa ? capsula : pressed ? tema.superficieHundida : "transparent" }]}>
            <Icono nombre={pestana.icono} tamano={ICONO} color={tinta} />
            {/*
             * Cinco etiquetas comparten el ancho y ninguna puede faltar: crecen hasta 1,2 y, si aun así no caben,
             * se encogen un poco en vez de cortarse. El nombre completo siempre lo dice el lector de pantalla.
             */}
            <Texto
              nivel="metadato"
              numberOfLines={1}
              maxFontSizeMultiplier={TOPE_ETIQUETA}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[estilos.etiqueta, estiloFamilia(activa ? 700 : 600), { color: tinta }]}
            >
              {pestana.etiqueta}
            </Texto>
          </View>
          )}
          {cuenta ? (
            <View style={estilos.aviso}>
              <Texto nivel="metadato" mono maxFontSizeMultiplier={TOPE_ETIQUETA} style={{ color: color.sobreProtagonista, letterSpacing: 0 }}>
                {String(cuenta)}
              </Texto>
            </View>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const TOPE_ETIQUETA = 1.2;
/** Aire entre el vidrio y la cápsula de la activa. */
const AIRE_CAPSULA = 6;
const ICONO = 22 as TamanoIcono;

const estilos = StyleSheet.create({
  flotante: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingHorizontal: medida.tabbarMargen,
  },
  barra: {
    flexDirection: "row",
    width: "100%",
    // En tableta la barra no se estira de lado a lado.
    maxWidth: 480,
    height: medida.tabbarAlto,
    paddingHorizontal: AIRE_CAPSULA,
  },
  pestana: { flex: 1, minWidth: 0, justifyContent: "center", borderRadius: radio.pildora },
  capsula: {
    flex: 1,
    marginVertical: AIRE_CAPSULA,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    borderRadius: radio.pildora,
  },
  etiqueta: { maxWidth: "100%", letterSpacing: 0, textAlign: "center" },
  crear: { width: 50, height: 50, alignSelf: "center", borderRadius: 18, borderTopRightRadius: 0, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista },
  aviso: {
    position: "absolute",
    top: 4,
    left: "50%",
    marginLeft: 4,
    minWidth: 20,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radio.pildora,
    alignItems: "center",
    backgroundColor: color.protagonista,
  },
});
