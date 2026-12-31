/** Las filas y tarjetas del buscador: rifadores y rifas con lo buscado resaltado. */
import { detalleDeRifa, detalleDeRifador, pesos, resaltar, type RifadorHallado, type RifaHallada } from "@clover/datos-compradores";
import { Avatar, BotonIcono, Icono, Verificado } from "@clover/ui-movil";
import type { NombreIcono } from "@clover/tokens/iconos";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { SinTraducir, useIdioma } from "@/idiomas";
import { Boton, Enlace, Tarjeta, Texto, useTema, type PropsTexto } from "@/locales";
import { color, espacio, esquina, sombra } from "@/tema";
import { FotoRifa } from "../comun/rifa";
import { mensajeError } from "../cuenta/textos";
import { AvatarAsistente } from "../f3/comun/piezas";

/** Los nombres se ven como los publicaron: en esta pieza nada se traduce solo. */
export function Marcado({ texto, palabras, ...resto }: Omit<PropsTexto, "children"> & { texto: string; palabras: readonly string[] }) {
  return (
    <SinTraducir>
      <Texto {...resto}>
        {resaltar(texto, palabras).map((p, i) =>
          p.marcado ? (
            <Texto key={i} nivel={resto.nivel} tono={resto.tono} style={[resto.style, { backgroundColor: color.energia }]}>
              {p.texto}
            </Texto>
          ) : (
            p.texto
          ),
        )}
      </Texto>
    </SinTraducir>
  );
}

export function GrupoBuscar({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
        <Texto nivel="h3" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {titulo}
        </Texto>
        {accion}
      </View>
      {children}
    </View>
  );
}

/** Todas las filas en una sola tarjeta blanca. Sirve también por partes, en una lista larga. */
export function Renglon({ i, total, children }: { i: number; total: number; children: ReactNode }) {
  const tema = useTema();
  const primero = i === 0;
  const ultimo = i === total - 1;
  return (
    <View
      style={[
        { backgroundColor: tema.superficieElevada, borderColor: tema.borde, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1 },
        primero ? { borderTopWidth: 1, borderTopLeftRadius: 20 } : null,
        ultimo ? { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 } : null,
      ]}
    >
      {children}
    </View>
  );
}

export const Lista = ({ filas }: { filas: ReactNode[] }) => (
  <View>
    {filas.map((f, i) => (
      <Renglon key={i} i={i} total={filas.length}>
        {f}
      </Renglon>
    ))}
  </View>
);

const FILA: ViewStyle = { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3], paddingHorizontal: 14, minHeight: 72 };

/** El lector de pantalla no lee «@» ni «·». */
const leible = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(", ");

export function FilaRifador({ r, palabras, onPress, seguir }: { r: RifadorHallado; palabras: readonly string[]; onPress: () => void; /** Con el botón de seguir en vez de cuántas rifas tiene. */ seguir?: ReactNode }) {
  const { t } = useIdioma();
  const cuantas = r.rifasEnVenta ? t(r.rifasEnVenta === 1 ? "1 rifa" : `${r.rifasEnVenta} rifas`) : t("Sin rifas hoy");
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={leible(r.nombre, r.verificado ? t("Verificado") : undefined, r.alias, r.ciudad, cuantas)}
        style={({ pressed }) => [FILA, { flex: 1, minWidth: 0, opacity: pressed ? 0.6 : 1 }]}
      >
        <Avatar nombre={r.nombre} iniciales={r.iniciales} imagen={r.foto} rifador tamano={48} decorativo />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Marcado texto={r.nombre} palabras={palabras} nivel="cuerpoFuerte" style={{ fontSize: 15, lineHeight: 20, flexShrink: 1 }} />
            {r.verificado ? <Verificado soloIcono style={{ alignSelf: "center" }} /> : null}
          </View>
          <Marcado texto={detalleDeRifador(r)} palabras={palabras} nivel="pie" tono="2" style={{ fontSize: 13, lineHeight: 18 }} />
        </View>
        {seguir ? null : (
          <SinTraducir>
            <Texto nivel="pie" tono={r.rifasEnVenta ? "verde" : "2"} style={{ fontSize: 13 }}>
              {r.rifasEnVenta ? (
                <Texto nivel="dato" style={{ fontSize: 17 }}>
                  {String(r.rifasEnVenta)}
                </Texto>
              ) : null}
              {r.rifasEnVenta ? cuantas.replace(/^\d+/, "") : cuantas}
            </Texto>
          </SinTraducir>
        )}
      </Pressable>
      {seguir ? <View style={{ paddingRight: 14 }}>{seguir}</View> : null}
    </View>
  );
}

const MINI = 60;

export function FilaRifa({ r, palabras, onPress }: { r: RifaHallada; palabras: readonly string[]; onPress: () => void }) {
  const { t } = useIdioma();
  const detalle = t(detalleDeRifa(r, palabras));
  const precio = t(pesos(r.precioBoleto, r.moneda));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={leible(r.nombre, r.rifadorNombre, detalle, `${precio} ${t("por boleto")}`)}
      style={({ pressed }) => [FILA, { opacity: pressed ? 0.6 : 1 }]}
    >
      <FotoRifa rifa={r} aire={0.95} style={{ width: MINI }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Marcado texto={r.nombre} palabras={palabras} nivel="cuerpoFuerte" style={{ fontSize: 15, lineHeight: 20 }} />
        <Marcado texto={r.rifadorNombre} palabras={palabras} nivel="pie" tono="2" style={{ fontSize: 13, lineHeight: 18 }} />
        <Marcado texto={detalle} palabras={palabras} nivel="pie" tono="2" style={{ fontSize: 13, lineHeight: 18 }} />
      </View>
      <SinTraducir>
        <View style={{ alignItems: "flex-end" }}>
          <Texto nivel="dato" style={{ fontSize: 17 }}>
            {precio}
          </Texto>
          <Texto nivel="datoPie" tono="2">
            {t("por boleto")}
          </Texto>
        </View>
      </SinTraducir>
    </Pressable>
  );
}

/** Al buscar por código: la rifa en grande. */
export function RifaPorCodigo({ r, onPress }: { r: RifaHallada; onPress: () => void }) {
  const { t } = useIdioma();
  const pie = [r.rifadorNombre, r.estado === "en_venta" ? r.loteria && t(r.loteria) : t(r.estadoTexto)].filter(Boolean).join(" · ");
  return (
    <Tarjeta style={{ padding: 0 }}>
      <View style={{ overflow: "hidden", borderTopLeftRadius: 24 }}>
        <FotoRifa rifa={r} proporcion="16:9" style={{ width: "100%", borderRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderTopLeftRadius: 0 }} />
      </View>
      <View style={{ padding: 20, gap: 2 }}>
        <SinTraducir>
          <Texto nivel="h2" accessibilityRole="header">
            {r.nombre}
          </Texto>
          <Texto nivel="pie" tono="2">
            {pie}
          </Texto>
        </SinTraducir>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: espacio[3], marginTop: 14 }}>
          <View>
            <Texto nivel="h1">{pesos(r.precioBoleto, r.moneda)}</Texto>
            <Texto nivel="pie" tono="2">
              por boleto
            </Texto>
          </View>
          <Boton variante="compra" onPress={onPress}>
            Ver la rifa
          </Boton>
        </View>
      </View>
    </Tarjeta>
  );
}

/** El único rifador hallado, que hoy no tiene rifas: se le puede seguir. */
export function RifadorSinRifas({ r, onVer, alSeguir }: { r: RifadorHallado; onVer: () => void; alSeguir: (id: string, si: boolean) => void }) {
  return (
    <Tarjeta style={{ padding: 20, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <Avatar nombre={r.nombre} iniciales={r.iniciales} imagen={r.foto} rifador tamano={72} decorativo />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <SinTraducir>
              <Texto nivel="h3" accessibilityRole="header" style={{ flexShrink: 1 }}>
                {r.nombre}
              </Texto>
            </SinTraducir>
            {r.verificado ? <Verificado soloIcono style={{ alignSelf: "center" }} /> : null}
          </View>
          <SinTraducir>
            <Texto nivel="pie" tono="2">
              {detalleDeRifador(r)}
            </Texto>
          </SinTraducir>
          <Texto nivel="pie" tono="2">
            Hoy no tiene rifas en venta
          </Texto>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <BotonSeguir r={r} alSeguir={alSeguir} grande />
        </View>
        <View style={{ flex: 1 }}>
          <Boton variante="secundario" bloque onPress={onVer}>
            Ver perfil
          </Boton>
        </View>
      </View>
      <Texto nivel="pie" tono="2">
        {r.loSigo ? "Te avisamos cuando publique una rifa." : "Si sigues a este rifador, te avisamos cuando publique una rifa."}
      </Texto>
    </Tarjeta>
  );
}

/** Se ve de una vez; si no se guarda, vuelve atrás. Sin cuenta queda en este teléfono. */
export function BotonSeguir({ r, alSeguir, grande }: { r: RifadorHallado; alSeguir: (id: string, si: boolean) => void; grande?: boolean }) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { t } = useIdioma();
  const [ocupado, setOcupado] = useState(false);
  const si = r.loSigo;
  const cambiar = async () => {
    if (ocupado) return;
    setOcupado(true);
    alSeguir(r.id, !si);
    try {
      await repo.seguir(r.id, !si);
    } catch (e) {
      alSeguir(r.id, si);
      avisar(mensajeError(e, "No pudimos guardar el cambio. Intenta de nuevo."), "falla");
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Boton
      compacto={!grande}
      style={grande ? undefined : { alignSelf: "center" }}
      bloque={grande}
      variante={grande && !si ? "principal" : "secundario"}
      icono={si ? "check" : grande ? "seguir" : undefined}
      etiqueta={`${t(si ? "Siguiendo" : "Seguir")}, ${r.nombre}`}
      onPress={() => void cambiar()}
    >
      {si ? "Siguiendo" : "Seguir"}
    </Boton>
  );
}

/** Lo que buscó antes, o una pista de qué se puede buscar. */
export function FilaTexto({ icono, texto, detalle, onPress, onQuitar }: { icono: NombreIcono; texto: string; detalle?: string; onPress: () => void; onQuitar?: () => void }) {
  const { t } = useIdioma();
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingRight: onQuitar ? espacio[1] : 0 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={leible(texto, detalle && t(detalle))} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingVertical: espacio[2], paddingLeft: 14, opacity: pressed ? 0.6 : 1 })}>
        <Icono nombre={icono} tamano={20} color={tema.textoTerciario} />
        <View style={{ flex: 1 }}>
          <SinTraducir>
            <Texto nivel="cuerpo" style={{ fontSize: 15, lineHeight: 20 }}>
              {texto}
            </Texto>
          </SinTraducir>
          {detalle ? (
            <Texto nivel="pie" tono="2" style={{ fontSize: 13, lineHeight: 18 }}>
              {detalle}
            </Texto>
          ) : null}
        </View>
      </Pressable>
      {onQuitar ? <BotonIcono icono="cerrar" tamanoIcono={16} etiqueta={`${t("Quitar")} ${texto}`} onPress={onQuitar} /> : null}
    </View>
  );
}

export function NotaBuscar({ icono, alerta, children }: { icono: NombreIcono; alerta?: boolean; children: ReactNode }) {
  const tema = useTema();
  return (
    <View accessibilityLiveRegion="polite" style={[{ flexDirection: "row", gap: 10 }, alerta ? [esquina.tarjeta, { padding: espacio[4], backgroundColor: color.alertaSuave }] : null]}>
      <Icono nombre={icono} tamano={20} color={alerta ? tema.alertaTexto : tema.textoTerciario} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export function Huesos({ filas }: { filas: number }) {
  const tema = useTema();
  const hueso = (ancho: ViewStyle["width"]) => <View style={{ height: 12, width: ancho, borderRadius: 6, backgroundColor: tema.superficieHundida }} />;
  return (
    <Lista
      filas={Array.from({ length: filas }, (_, i) => (
        <View key={i} style={FILA}>
          <View style={[esquina.celda, { width: MINI, height: MINI, backgroundColor: tema.superficieHundida }]} />
          <View style={{ flex: 1, gap: 10 }}>
            {hueso("78%")}
            {hueso("48%")}
          </View>
        </View>
      ))}
    />
  );
}

export function PreguntarAsistente() {
  const tema = useTema();
  return (
    <View style={[esquina.tarjeta, sombra.tarjeta, { flexDirection: "row", alignItems: "center", gap: espacio[3], padding: 14, backgroundColor: tema.superficieElevada }]}>
      <AvatarAsistente tamano={48} />
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte" style={{ fontSize: 15, lineHeight: 20 }}>
          ¿No es lo que buscas?
        </Texto>
        <Texto nivel="pie" tono="2" style={{ fontSize: 13, lineHeight: 18 }}>
          Cuéntale al Asistente qué premio quieres.
        </Texto>
      </View>
      <Boton variante="secundario" compacto style={{ alignSelf: "center" }} onPress={() => router.push("/asistente")}>
        Preguntarle
      </Boton>
    </View>
  );
}

export const BorrarTodo = ({ onPress }: { onPress: () => void }) => <Enlace onPress={onPress}>Borrar todo</Enlace>;
