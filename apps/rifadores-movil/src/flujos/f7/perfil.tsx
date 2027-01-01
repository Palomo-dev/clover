/**
 * Perfil público (R19): la ficha que ven los compradores, con los botones apagados, y las ciudades del formulario.
 * Es la misma pieza que el perfil del rifador en la app de compradores.
 */
import { InsigniaVerificado, LineaResponsable, SelloGarantias } from "@clover/ui-movil";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { formatearBoleto, formatearFecha, formatearPesos, type Rifa, type Rifador, type RifaPasada, type Video } from "@clover/datos-rifadores";
import { Avatar, Boton, Grupo, Icono, MiniaturaDePremio, type PremioConFoto, Progreso, Seccion, Texto, useTema } from "@/locales";
import { useIdiomaApp } from "@/idiomas";
import { espacio, margen } from "@/tema";
import { FilaMetricas, MiniaturaVideo } from "@/flujos/f7/video";

/** Nombre para el Avatar sin artículos: «Motos del Valle S.A.S.» → «MV». */
export const paraAvatar = (nombre: string) => nombre.replace(/\s(del|de|la|las|los|el|y)\s/gi, " ");

/** `2025-03` → `03/2025`. */
export const mesAnio = (aaaamm: string) => {
  const [a, m] = aaaamm.split("-");
  return `${m}/${a}`;
};

/** Ciudades que se ofrecen de una vez; las demás se escriben con «Otra ciudad». */
export const CIUDADES = [
  "Armenia",
  "Barranquilla",
  "Bogotá",
  "Bucaramanga",
  "Buenaventura",
  "Cali",
  "Cartagena",
  "Cúcuta",
  "Florencia",
  "Ibagué",
  "Manizales",
  "Medellín",
  "Montería",
  "Neiva",
  "Palmira",
  "Pasto",
  "Pereira",
  "Popayán",
  "Quibdó",
  "Riohacha",
  "Santa Marta",
  "Sincelejo",
  "Tuluá",
  "Tunja",
  "Valledupar",
  "Villavicencio",
  "Yopal",
] as const;

/** Seguir a alguien. En el diccionario, «Seguir» es pasar al paso que sigue. */
const SEGUIR = { es: "Seguir", en: "Follow", pt: "Acompanhar" } as const;

export function VistaPreviaPerfil({
  rifador,
  nombre,
  descripcion,
  ciudad,
  foto,
  rifas = [],
  pasadas = [],
  videos: propios = [],
}: {
  rifador: Rifador;
  nombre: string;
  descripcion: string;
  ciudad: string;
  foto?: string;
  rifas?: readonly Rifa[];
  pasadas?: readonly RifaPasada[];
  videos?: readonly Video[];
}) {
  const idioma = useIdiomaApp();
  // Las cifras que la API aún no trae (null) no se muestran.
  const cifras = [
    { etiqueta: "Seguidores", valor: rifador.seguidores },
    { etiqueta: "Rifas", valor: rifador.rifasRealizadas },
    { etiqueta: "Entregados", valor: rifador.premiosEntregados },
  ].filter((c): c is { etiqueta: string; valor: number } => c.valor !== null);
  const activas = rifas.filter((r) => r.estado === "En venta");
  const videos = propios.filter((v) => v.estado === "Publicado");
  const visible = nombre.trim() || rifador.nombre;

  return (
    <View style={{ gap: espacio[4] }}>
      <View style={{ flexDirection: "row", gap: espacio[4], alignItems: "center" }}>
        <Avatar nombre={paraAvatar(visible)} tamano={76} imagen={foto} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto nivel="h2">{visible}</Texto>
          {rifador.verificado ? (
            <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
              <InsigniaVerificado tamano={18} decorativo />
              <Texto nivel="pieFuerte" tono="verde">
                Rifador verificado
              </Texto>
            </View>
          ) : null}
          <Texto nivel="pie" tono="secundario">
            {ciudad ? `${ciudad} · ` : ""}En Clover desde {mesAnio(rifador.enCloverDesde)}
          </Texto>
        </View>
      </View>
      <FilaMetricas metricas={cifras} arriba />
      {descripcion ? <Texto>{descripcion}</Texto> : null}
      <View style={{ flexDirection: "row", gap: 10, opacity: 0.5 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Boton texto={SEGUIR[idioma]} onPress={() => undefined} style={{ flex: 1 }} />
        <Boton texto="Escribir" variante="secundario" onPress={() => undefined} style={{ flex: 1 }} />
      </View>

      {videos.length > 0 ? (
        <Seccion titulo="Videos">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -margen }} contentContainerStyle={{ paddingHorizontal: margen, gap: 10 }}>
            {videos.map((v) => (
              <VistaConEtiqueta key={v.id} accessible accessibilityLabel={`Video: ${v.titulo}, dura ${v.duracion}`}>
                <MiniaturaVideo video={v} ancho={132} alto={212} duracion={v.duracion} premio={rifas.find((r) => r.id === v.rifaId)?.premio ?? { categoria: v.titulo }} />
              </VistaConEtiqueta>
            ))}
          </ScrollView>
        </Seccion>
      ) : null}

      {activas.length > 0 ? (
        <Seccion titulo="Rifas activas">
          <Grupo>
            {activas.map((r, i) => {
              const vendido = Math.round((r.vendidos / r.boletos) * 100);
              return (
                <FilaRifa key={r.id} titulo={r.titulo} detalle={`${formatearPesos(r.precio)} · Sorteo ${formatearFecha(r.fechaSorteo)}`} premio={r.premio} tono="pino" linea={i > 0}>
                  <View style={{ marginTop: espacio[2] }}>
                    <Progreso valor={vendido} fina etiqueta={`${vendido} % vendido`} />
                  </View>
                  <SelloGarantias transparente nivel={r.autorizacion ? "cinco" : "verificada"} resolucion={r.autorizacion} style={{ marginTop: espacio[1] }} />
                </FilaRifa>
              );
            })}
          </Grupo>
        </Seccion>
      ) : null}

      {pasadas.length > 0 ? (
        <Seccion titulo="Rifas pasadas">
          <Grupo>
            {pasadas.map((p, i) => (
              <FilaRifa
                key={p.id}
                titulo={p.titulo}
                detalle={`${p.boletoGanador >= 0 ? `Ganó el ${formatearBoleto(p.boletoGanador, p.cifras)}` : `Sorteo ${formatearFecha(p.fechaSorteo)}`}${p.entregado ? " · Entregado" : ""}`}
                premio={{ categoria: p.titulo, fotosRef: p.fotosRef }}
                tono={tonoPremio(i)}
                linea={i > 0}
              >
                <SelloGarantias transparente style={{ marginTop: espacio[1] }} />
              </FilaRifa>
            ))}
          </Grupo>
        </Seccion>
      ) : null}

      <LineaResponsable />
    </View>
  );
}

/** Fila de una rifa con el dibujo de su premio. Se usa en el perfil y en el historial. */
export function FilaRifa({
  titulo,
  detalle,
  dato,
  premio,
  tono,
  lado = 72,
  linea,
  onPress,
  children,
}: {
  titulo: string;
  detalle: string;
  /** Lo que pesa: «$ 51.200.000 vendidos». */
  dato?: string;
  premio: PremioConFoto;
  tono: TonoPremio;
  lado?: number;
  /** Línea arriba: todas menos la primera. */
  linea?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const tema = useTema();
  const contenido = (
    <>
      <MiniaturaDePremio premio={premio} tono={tono} lado={lado} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="h3" accessibilityRole="text">
          {titulo}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
        {dato ? <Texto nivel="pieFuerte">{dato}</Texto> : null}
        {children}
      </View>
      {onPress ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
    </>
  );
  const estilo = { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderTopWidth: linea ? 1 : 0, borderTopColor: tema.borde } as const;
  if (!onPress) return <View style={estilo}>{contenido}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[titulo, detalle, dato].filter(Boolean).join(", ")} style={({ pressed }) => [estilo, pressed ? { opacity: 0.7 } : null]}>
      {contenido}
    </Pressable>
  );
}

type TonoPremio = "pino" | "trebol" | "tinta" | "menta";
const TONOS: readonly TonoPremio[] = ["trebol", "tinta", "pino", "menta"];
/** Fondos que se turnan en una lista de premios sin foto. */
export const tonoPremio = (i: number): TonoPremio => TONOS[i % TONOS.length] ?? "trebol";
