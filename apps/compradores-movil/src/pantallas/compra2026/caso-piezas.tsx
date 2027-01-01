/** Piezas de la entrega y del respaldo: el bloque de estado, la página Trébol de cierre, el QR y a quién escribirle. */
import { modulosQr } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { dibujoInsignia } from "@clover/tokens/insignia";
import { router } from "expo-router";
import { useCallback, useMemo, type ReactNode } from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { useRepositorio } from "@/datos/repositorio";
import { BotonIcono, CajaIcono, Desplazable, Fila, Grupo, Pantalla, ProveedorTema, Texto, useTema, type NombreIcono } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { color, esquina, espacio, margen } from "@/tema";
import { Pastilla } from "../cuenta/piezas";
import { IconoLugar } from "./iconos";

/* ---------- Bloque de estado ---------- */

/** Chapa, título grande y qué pasa. El ámbar es para lo que ya venció. */
export function BloqueCaso({ tono, chapa, icono, titulo, texto, children }: { tono: "ambar" | "menta" | "trebol" | "pino"; chapa?: string; icono?: NombreIcono; titulo: string; texto: string; children?: ReactNode }) {
  const dentro = (
    <View accessibilityLiveRegion="polite" style={{ gap: espacio[2] }}>
      {chapa ? <Pastilla texto={chapa} icono={icono} clara={tono === "pino"} /> : null}
      <Texto nivel="h1" style={{ marginTop: chapa ? espacio[2] : 0 }}>
        {titulo}
      </Texto>
      <Texto nivel="cuerpoFuerte" tono={tono === "pino" ? "2" : "1"} style={{ fontSize: 15, lineHeight: 22 }}>
        {texto}
      </Texto>
      {children}
    </View>
  );
  if (tono !== "ambar") return <Bloque tono={tono}>{dentro}</Bloque>;
  return (
    <ProveedorTema nombre="trebol">
      <View style={[{ backgroundColor: color.reserva, padding: espacio[5] }, esquina.bloque]}>{dentro}</View>
    </ProveedorTema>
  );
}

/* ---------- Filas con ícono ---------- */

/** Ícono, título y explicación, sin acción. */
export function FilaQue({ icono, titulo, texto, linea = true }: { icono: NombreIcono; titulo: string; texto?: string; linea?: boolean }) {
  const tema = useTema();
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 10, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      <CajaIcono icono={icono} />
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        {texto ? (
          <Texto nivel="pie" tono="2">
            {texto}
          </Texto>
        ) : null}
      </View>
    </View>
  );
}

/* ---------- Cierre ---------- */

/** Página Trébol de cierre: «Clover cumplió», «Ya son tuyos los 3». */
export function PaginaCumplida({ icono, titulo, texto, respaldo, capas, children }: { icono: "insignia" | "corona"; titulo: string; texto: string; respaldo: string; capas?: ReactNode; children: ReactNode }) {
  const d = dibujoInsignia(40);
  return (
    <Pantalla style={{ backgroundColor: color.protagonista }} testID="cumplida">
      <ProveedorTema nombre="trebol">
        <View style={{ paddingHorizontal: margen, paddingVertical: espacio[2], alignItems: "flex-start" }}>
          <BotonIcono variante="relleno" icono="atras" etiqueta="Volver" onPress={() => volverAtras(respaldo)} />
        </View>
        <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: espacio[5] }}>
          {icono === "insignia" ? (
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Svg width={96} height={96} viewBox={d.viewBox}>
                <Path fill={color.estructura} d={d.silueta} />
                <Path d={d.chulo} fill="none" stroke={color.protagonista} strokeWidth={d.grosorChulo} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
          ) : (
            <View style={[{ width: 96, height: 96, alignItems: "center", justifyContent: "center", backgroundColor: color.estructura }, esquina.bloque]}>
              <IconoLugar nombre="corona" tamano={40} tinta={color.protagonista} />
            </View>
          )}
          <View style={{ gap: espacio[2] }} accessibilityLiveRegion="polite">
            <Texto nivel="h1" accessibilityRole="header">
              {titulo}
            </Texto>
            <Texto>{texto}</Texto>
          </View>
          <View style={{ gap: 10 }}>{children}</View>
        </Desplazable>
      </ProveedorTema>
      {capas}
    </Pantalla>
  );
}

/* ---------- QR ---------- */

/** La dirección corta que trae el QR del boleto: quien lo escanea ve si es válido, sin cuenta. */
export const enlaceBoleto = (b: { codigo: string; codigoCorto?: string | undefined }): string => `https://goclover.app/v/${b.codigoCorto ?? b.codigo}`;

/** El código QR de un enlace corto. Si no cabe, no se pinta: el enlace va escrito al lado. */
export function QrEnlace({ enlace, lado = 120, blanco = 4, etiqueta }: { enlace: string; lado?: number; /** Margen blanco, en módulos: 0 si la caja ya lo trae. */ blanco?: number; etiqueta?: string }) {
  const modulos = useMemo(() => modulosQr(enlace), [enlace]);
  if (!modulos) return null;
  const n = modulos.length;
  const trazo = modulos.flatMap((fila, y) => fila.flatMap((negro, x) => (negro ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={etiqueta ?? `Código QR de ${enlace.replace(/^https:\/\//, "")}`} style={{ width: lado, height: lado }}>
      <Svg width={lado} height={lado} viewBox={`${-blanco} ${-blanco} ${n + 2 * blanco} ${n + 2 * blanco}`}>
        <Rect x={-blanco} y={-blanco} width={n + 2 * blanco} height={n + 2 * blanco} fill={color.lienzo} />
        <Path d={trazo} fill={color.estructura} />
      </Svg>
    </View>
  );
}

/* ---------- El plazo venció ---------- */

/** Lleva a pedir que respondan cuando el rifador no entregó a tiempo. */
export function FilaPlazoVencido({ boletoId, premioId, clover }: { boletoId: string; premioId?: string; clover: boolean }) {
  return (
    <Grupo>
      <Fila
        icono="poliza"
        titulo="El plazo del rifador ya venció"
        detalle={clover ? "Clover responde por la entrega" : "Mira qué puedes hacer"}
        onPress={() => router.push(`/premio/${boletoId}/respaldo${premioId ? `?premio=${encodeURIComponent(premioId)}` : ""}`)}
        linea={false}
      />
    </Grupo>
  );
}

/* ---------- A quién escribirle ---------- */

/** Abre el chat con el rifador o, si todavía no hay, su perfil. */
export function useChatRifador(rifadorId: string | undefined): () => Promise<void> {
  const repo = useRepositorio();
  return useCallback(async () => {
    if (!rifadorId) return;
    const c = await repo.conversaciones().then(
      (lista) => lista.find((x) => x.tipo === "rifador" && x.contraparteId === rifadorId),
      () => undefined,
    );
    router.push(c ? `/chat/${c.id}` : `/rifador/${rifadorId}`);
  }, [repo, rifadorId]);
}

/** Un reclamo sobre la entrega: así se le escribe a Clover y queda registro. */
export const escribirAClover = (boletoId: string) => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } });
