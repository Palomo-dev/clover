/**
 * Piezas de perfiles, mensajes y asistente. Se arman con las compartidas de `@clover/ui-movil`: avatar con su sello,
 * pestañas, opción, menú en hoja, sugerencia, contador de no leídos, boleto en fila y cifras del perfil.
 */
import { fecha, numeroBoleto, type EstadoBoleto, type Rifa } from "@clover/datos-compradores";
import { Avatar as AvatarBase, InsigniaVerificado, Opcion, Pestanas } from "@clover/ui-movil";
import { type ReactNode } from "react";
import { Image, Pressable, ScrollView, View, type ViewStyle } from "react-native";
import { aDataUrl } from "@/datos/documentos";
import { fotoEnAncho } from "@clover/tokens/fotos";
import { useCarga } from "@/datos/repositorio";
import { FichaNumero } from "@/pantallas/f2/comun/componentes";
import { Chip, Etiqueta, Fila, Hoja, Icono, Interruptor, Logo, Tarjeta, Texto, useTema, type NombreIcono } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { iniciales as siglas } from "./datos";
import { bajarFotoPropia, esFotoPropia } from "./estadoLocal";

/* ---------- Avatar ---------- */

/** La foto de un grupo se baja con la sesión. Mientras llega, o si falla, se ve el dibujo. */
export function FotoGrupo({ ruta, tamano, mientras }: { ruta: string; tamano: number; mientras: ReactNode }) {
  const c = useCarga(async (r) => (ruta.startsWith("/") ? aDataUrl((await r.descargar(fotoEnAncho(ruta, 320))).contenido) : ruta), [ruta]);
  if (c.estado !== "listo") return <>{mientras}</>;
  return <Image source={{ uri: c.datos }} accessibilityElementsHidden importantForAccessibility="no" style={{ width: tamano, height: tamano, borderRadius: tamano / 2 }} />;
}

/** Grupo en la bandeja y en la cabecera de su chat. */
export function AvatarChatGrupo({ foto, tamano }: { foto?: string; tamano: number }) {
  const dibujo = (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: tamano, height: tamano, borderRadius: tamano / 2, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }}>
      <Icono nombre="usuarios" tamano={24} color={color.sobreEnergia} />
    </View>
  );
  return foto ? <FotoGrupo ruta={foto} tamano={tamano} mientras={dibujo} /> : dibujo;
}

const TAMANOS = [32, 40, 48, 64, 72] as const;

/** La foto propia se baja con la sesión: puede estar oculta para los demás. Mientras llega se ven las iniciales. */
function AvatarPropio({ foto, ...resto }: PropsAvatarF3 & { foto: string }) {
  const c = useCarga((r) => bajarFotoPropia(r, foto), [foto]);
  return <AvatarF3 {...resto} foto={c.estado === "listo" ? c.datos : null} />;
}

interface PropsAvatarF3 {
  iniciales?: string;
  tamano?: number;
  empresa?: boolean;
  /** Grupo o canal. */
  icono?: NombreIcono;
  foto?: string | null;
  /** Atenuado (perfil bloqueado). */
  gris?: boolean;
  /** Rifador verificado. */
  sello?: boolean;
}

/** Personas en círculo Menta; rifadores, grupos y canales en Pino con la Esquina Ganadora. El sello va en la esquina. */
export function AvatarF3(props: PropsAvatarF3) {
  const { iniciales = "", tamano = 40, empresa, icono, foto, gris, sello } = props;
  if (esFotoPropia(foto)) return <AvatarPropio {...props} foto={foto} />;
  const cercano = TAMANOS.reduce((a, b) => (Math.abs(b - tamano) < Math.abs(a - tamano) ? b : a));
  const medidaSello = tamano >= 64 ? 24 : 16;
  const forma = tamano >= 64 ? esquina.tarjeta : tamano <= 32 ? { borderRadius: 10, borderTopRightRadius: 0 } : esquina.celda;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: tamano, height: tamano, alignItems: "center", justifyContent: "center", opacity: gris ? 0.45 : 1 }}>
      {icono && !foto ? (
        <View style={[{ width: tamano, height: tamano, alignItems: "center", justifyContent: "center", backgroundColor: color.autoridad }, forma]}>
          <Icono nombre={icono} tamano={tamano >= 64 ? 32 : tamano >= 40 ? 24 : 16} color={color.energia} />
        </View>
      ) : (
        <View style={cercano === tamano ? null : { transform: [{ scale: tamano / cercano }] }}>
          <AvatarBase nombre={iniciales} iniciales={iniciales} tamano={cercano} rifador={empresa || Boolean(icono)} imagen={foto ?? undefined} decorativo />
        </View>
      )}
      {sello ? (
        <View style={{ position: "absolute", right: -medidaSello / 4, bottom: -medidaSello / 4 }}>
          <InsigniaVerificado tamano={medidaSello} decorativo />
        </View>
      ) : null}
    </View>
  );
}

/** El símbolo de Clover en negativo sobre un círculo negro: el asistente y los avisos de Clover. */
export function AvatarAsistente({ tamano = 48 }: { tamano?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: tamano, height: tamano, borderRadius: tamano / 2, backgroundColor: color.estructura, alignItems: "center", justifyContent: "center", overflow: "hidden" }}
    >
      <Logo nombre="appicon_1024_negativo" ancho={tamano} />
    </View>
  );
}

/* ---------- Pestañas y opciones ---------- */

export function PestanasSeccion<T extends string>({ opciones, valor, onCambio, etiqueta }: { opciones: readonly { valor: T; texto: string }[]; valor: T; onCambio: (v: T) => void; etiqueta: string }) {
  return <Pestanas pestanas={opciones.map((o) => ({ clave: o.valor, etiqueta: o.texto }))} activa={valor} alCambiar={onCambio} etiqueta={etiqueta} />;
}

export function BotonOpcion({ texto, elegido, onPress, detalle, deshabilitado }: { texto: string; elegido: boolean; onPress: () => void; detalle?: string; deshabilitado?: boolean }) {
  return (
    <Opcion seleccionada={elegido} alElegir={onPress} descripcion={detalle} deshabilitado={deshabilitado}>
      {texto}
    </Opcion>
  );
}

/** Una persona para invitar a un grupo. Quien no recibe invitaciones se ve, pero no se puede elegir. */
export function FilaInvitar({ alias, foto, recibe, elegida, onCambio, linea }: { alias: string; foto?: string | null; recibe: boolean; elegida: boolean; onCambio: (v: boolean) => void; linea: boolean }) {
  const tema = useTema();
  const detalle = recibe ? "Recibe invitaciones" : "No recibe invitaciones de ti";
  return (
    <Pressable
      disabled={!recibe}
      onPress={() => onCambio(!elegida)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: elegida, disabled: !recibe }}
      aria-checked={elegida}
      accessibilityLabel={`${alias}. ${detalle}`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingVertical: 10, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
    >
      <AvatarF3 iniciales={siglas(alias)} tamano={48} foto={foto} gris={!recibe} />
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{alias}</Texto>
        <Texto nivel="pie" tono="2">
          {detalle}
        </Texto>
      </View>
      {elegida ? <Icono nombre="check" tamano={24} color={color.autoridad} /> : null}
    </Pressable>
  );
}

/* ---------- Menú en hoja ---------- */

export interface OpcionMenu {
  texto: string;
  detalle?: string;
  icono: NombreIcono;
  onPress: () => void;
  /** Es algo que se prende y se apaga: sale con interruptor y el menú sigue abierto. */
  activo?: boolean;
}

/** Menú «más»: una hoja con las acciones en una tarjeta. */
export function MenuHoja({ visible, onCerrar, opciones, titulo = "Opciones", children }: { visible: boolean; onCerrar: () => void; opciones: OpcionMenu[]; titulo?: string; children?: ReactNode }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={titulo}>
      {children}
      <View>
        {opciones.map((o, i) =>
          o.activo === undefined ? (
            <Fila
              key={o.texto}
              titulo={o.texto}
              detalle={o.detalle}
              icono={o.icono}
              linea={i < opciones.length - 1}
              onPress={() => {
                onCerrar();
                o.onPress();
              }}
            />
          ) : (
            <View key={o.texto} style={{ borderBottomWidth: i < opciones.length - 1 ? 1 : 0, borderBottomColor: color.borde }}>
              <Interruptor etiqueta={o.texto} detalle={o.detalle} icono={o.icono} activo={o.activo} onCambio={o.onPress} />
            </View>
          ),
        )}
      </View>
    </Hoja>
  );
}

/* ---------- Sugerencias ---------- */

/** Una pregunta lista: al tocarla se envía. */
export function ChipSugerencia({ texto, onPress, icono }: { texto: string; onPress: () => void; icono?: NombreIcono }) {
  return (
    <Chip onPress={onPress} icono={icono}>
      {texto}
    </Chip>
  );
}

export function FilaSugerencias({ sugerencias, onElegir }: { sugerencias: string[]; onElegir: (s: string) => void }) {
  return (
    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: espacio[1] }}>
      {sugerencias.map((s) => (
        <ChipSugerencia key={s} texto={s} onPress={() => onElegir(s)} />
      ))}
    </ScrollView>
  );
}

/* ---------- Contador de no leídos ---------- */

export function ContadorNoLeidos({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <View accessible accessibilityLabel={`${n} sin leer`} style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: color.protagonista, alignItems: "center", justifyContent: "center" }}>
      <Texto nivel="datoPie" style={{ color: color.sobreProtagonista }}>
        {n > 99 ? "99+" : String(n)}
      </Texto>
    </View>
  );
}

/** Nota corta, en gris. */
export function Nota({ children, centrada }: { children: string; centrada?: boolean }) {
  return (
    <Texto nivel="pie" tono="2" alineacion={centrada ? "center" : undefined}>
      {children}
    </Texto>
  );
}

/* ---------- Boleto en fila ---------- */

const ESTADO_BOLETO: Record<EstadoBoleto, { texto: string; tono: "activa" | "pendiente" | "ganador" | "neutra"; icono?: NombreIcono }> = {
  en_venta: { texto: "En venta", tono: "activa" },
  sorteo_pendiente: { texto: "Por confirmar", tono: "pendiente", icono: "reloj" },
  ganador: { texto: "Ganador", tono: "ganador", icono: "ganador" },
  no_ganador: { texto: "No ganó", tono: "neutra" },
};

/** Un boleto en una línea: su número, la rifa y cuándo se sortea. */
export function BoletoCompacto({ numero, rifa, estado, onPress }: { numero: string; rifa: Rifa; estado: EstadoBoleto; onPress?: () => void }) {
  const e = ESTADO_BOLETO[estado];
  const num = numeroBoleto(numero, rifa.cifras);
  const cuando = `${estado === "en_venta" ? "Sortea" : "Se sorteó"} el ${fecha(rifa.fechaSorteo)}`;
  return (
    <Tarjeta onPress={onPress} etiqueta={`Boleto ${num}, ${rifa.nombre}, ${cuando}, ${e.texto}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <FichaNumero numero={num} tono={estado === "ganador" ? "ganador" : estado === "no_ganador" ? "apagado" : "normal"} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1}>
            {rifa.nombre}
          </Texto>
          <Texto nivel="pie" tono="2">
            {cuando}
          </Texto>
          {estado === "en_venta" ? null : (
            <Etiqueta tono={e.tono} icono={e.icono} style={{ marginTop: 6 }}>
              {e.texto}
            </Etiqueta>
          )}
        </View>
      </View>
    </Tarjeta>
  );
}

/* ---------- Cifras del perfil ---------- */

export interface CifraPerfil {
  valor: string;
  texto: string;
  onPress?: () => void;
}

/** Cifras grandes con su nombre debajo; en `columnas` parejas y alineadas a la izquierda. */
export function Cifras({ cifras, columnas = 3 }: { cifras: CifraPerfil[]; columnas?: 2 | 3 }) {
  const estilo: ViewStyle = { width: columnas === 2 ? "50%" : "33.33%", minHeight: 48, justifyContent: "center" };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: espacio[2] }}>
      {cifras.map((c) => {
        const contenido = (
          <>
            <Texto nivel="h2">{c.valor}</Texto>
            <Texto nivel="pie" tono="2">
              {c.texto}
            </Texto>
          </>
        );
        return c.onPress ? (
          <Pressable key={c.texto} style={estilo} onPress={c.onPress} accessibilityRole="button" accessibilityLabel={`${c.valor} ${c.texto}`}>
            {contenido}
          </Pressable>
        ) : (
          <View key={c.texto} style={estilo} accessible accessibilityLabel={`${c.valor} ${c.texto}`}>
            {contenido}
          </View>
        );
      })}
    </View>
  );
}
