/** Regalos · lo que comparten la lista, el formulario y el detalle. */
import type { InstanteISO, RegalosDeRifa, RepositorioRifadores } from "@clover/datos-rifadores";
import { useIsFocused } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";
import { AppState, Pressable, View } from "react-native";
import { CajaIcono, Fila, Grupo, Icono, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina } from "@/tema";

export const rutaRegalos = (rifaId: string) => `/rifa/${encodeURIComponent(rifaId)}/regalos` as const;
export const rutaRegalo = (rifaId: string, codigo: string) => `${rutaRegalos(rifaId)}/${encodeURIComponent(codigo)}` as const;

/** El momento de la pantalla: con el ejemplo, la escena; con la API, el reloj en hora de Colombia. */
export async function ahoraDe(r: RepositorioRifadores): Promise<InstanteISO> {
  if (r.origen === "ejemplo") return `${(await r.obtenerSesion())?.hoy ?? "2026-11-30"}T09:41:00-05:00`;
  return `${new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 19)}-05:00`;
}

export function NotaRegalo({ children = "Un regalo no es el premio de la rifa ni lo reemplaza. Lo pagas tú, directo a quien gane." }: { children?: string }) {
  return (
    <Texto nivel="pie" tono="secundario">
      {children}
    </Texto>
  );
}

/** Rondas de esta rifa: 2 de 5. */
export function RondasDeLaRifa({ de }: { de: Pick<RegalosDeRifa, "usadas" | "maximo"> }) {
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View accessible accessibilityLabel={`Rondas de esta rifa: ${de.usadas} de ${de.maximo}`} style={{ gap: espacio[3] }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
          <Texto nivel="h3" accessibilityRole="text" style={{ flexShrink: 1 }}>
            Rondas de esta rifa
          </Texto>
          <Texto nivel="h3" accessibilityRole="text">
            {`${de.usadas} de ${de.maximo}`}
          </Texto>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {Array.from({ length: de.maximo }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < de.usadas ? color.protagonista : claro.superficieHundida }} />
          ))}
        </View>
      </View>
    </Tarjeta>
  );
}

export function ComoFunciona() {
  return (
    <Grupo>
      <Fila icono="perfil" titulo="Una oportunidad por persona" detalle="No importa cuántos boletos tenga" />
      <Fila icono="azar" titulo="Elige el sistema, no tú" detalle="Queda una prueba que cualquiera revisa" />
      <Fila icono="camara" titulo="Subes la prueba en 3 días" detalle="Foto, video o comprobante" />
    </Grupo>
  );
}

/** Dos cifras una al lado de la otra. */
export function DosCifras({ pares }: { pares: readonly { rotulo: string; valor: string }[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {pares.map((p) => (
        <Tarjeta key={p.rotulo} style={{ flex: 1 }}>
          <View accessible accessibilityLabel={`${p.rotulo}: ${p.valor}`} style={{ gap: espacio[1] }}>
            <Texto nivel="pieFuerte">{p.rotulo}</Texto>
            <Texto nivel="h1" accessibilityRole="text">
              {p.valor}
            </Texto>
          </View>
        </Tarjeta>
      ))}
    </View>
  );
}

/** Bloque ámbar: algo pide atención. Mismo cuerpo que `Bloque`, con el color de aviso. */
export function BloqueAviso({ children }: { children: ReactNode }) {
  return <View style={[{ backgroundColor: color.reserva, padding: espacio[5], gap: espacio[2], overflow: "hidden" }, esquina.bloque]}>{children}</View>;
}

/** Tarjeta que se elige: caja, título, detalle y radio. */
export function TarjetaTipo({ icono, titulo, detalle, marcado, apagado, derecha, onPress }: { icono: NombreIcono; titulo: string; detalle: string; marcado: boolean; apagado?: boolean; derecha?: ReactNode; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      role="radio"
      aria-checked={marcado}
      accessibilityState={{ checked: marcado }}
      accessibilityLabel={`${titulo}, ${detalle}${apagado ? ", no disponible" : ""}`}
      style={({ pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4], backgroundColor: claro.superficieElevada, borderWidth: marcado ? 2 : 1, margin: marcado ? -1 : 0, borderColor: marcado ? claro.accion : claro.borde },
        esquina.tarjeta,
        pressed ? { opacity: 0.8 } : null,
      ]}
    >
      <CajaIcono icono={icono} style={[{ width: 52, height: 52 }, marcado ? { backgroundColor: color.protagonista } : apagado ? { opacity: 0.5 } : null]}>
        {marcado ? <Icono nombre={icono} tamano={24} color={color.sobreProtagonista} /> : undefined}
      </CajaIcono>
      <View style={{ flex: 1 }}>
        <Texto nivel="h3" accessibilityRole="text" tono={apagado ? "secundario" : "primario"}>
          {titulo}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      {derecha ?? <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: marcado ? 8 : 2, borderColor: marcado ? claro.accion : claro.bordeCampo }} />}
    </Pressable>
  );
}

/** Vuelve a pedir lo mismo cada tanto mientras `activo`, con la pantalla a la vista y la app abierta. */
export function useSondeo(activo: boolean, cada: number, hacer: () => void) {
  const enFoco = useIsFocused();
  const ref = useRef(hacer);
  useEffect(() => {
    ref.current = hacer;
  });
  useEffect(() => {
    if (!activo || !enFoco) return;
    const i = setInterval(() => AppState.currentState !== "background" && ref.current(), cada);
    return () => clearInterval(i);
  }, [activo, enFoco, cada]);
}

