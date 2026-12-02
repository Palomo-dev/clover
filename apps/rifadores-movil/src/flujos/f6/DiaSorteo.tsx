/**
 * TR2 · Día del sorteo con número aleatorio (amplía R15, `diseno/sorteo/p/TR2a,c,d,e.html`). Rige la variante A:
 * Clover conduce y transmite; el rifador comparte el enlace. Lee `repo.obtenerDiaSorteo(id)` y pinta según `estado`:
 * - `preparacion` (TR2a): «Hoy a las 20:00», lo que deja listo el sorteo, «Comparte el enlace», «Ver la transmisión».
 * - `en_vivo` (TR2c): marco negro «En vivo» con la audiencia, «Quién lo está viendo» y «Paso a paso».
 * - `con_ganador` (TR2d): boleto ganador, número al azar, registro y prueba; «Lo que sigue» e «Ir a la entrega».
 * - `sin_vender` (TR2e): número sorteado sin vender y «Pide una nueva fecha» → `repo.pedirReprogramacion`.
 * Variantes de revisión: preparacion · en-vivo · ganador · sin-vender · sin-vender-enviada · cargando · error (las
 * cuatro primeras usan los datos de ejemplo del paquete).
 */
import {
  formatearCantidad,
  formatearFecha,
  formatearHora,
  type DiaSorteo,
  type InstanteISO,
  type ReglasRifa,
  type Rifa,
} from "@clover/datos-rifadores";
import { DIA_SORTEO_EN_VIVO, DIA_SORTEO_GANADOR, DIA_SORTEO_PREPARACION, DIA_SORTEO_SIN_VENDER } from "@clover/datos-rifadores/ejemplo";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Share, StyleSheet, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Campo, ErrorCarga, Etiqueta, Icono, Pantalla, Texto } from "@/locales";
import { color, esquina, espacio } from "@/tema";
import { leerFechaTexto, leerHoraTexto } from "@/flujos/f5/tipo-sorteo";
import { Esqueleto, Hueso, HuesosFilas, LineaTiempo, Rotulo, Toast, useCuentaRegresiva, useToast, type PasoLinea } from "./componentes";
import { IconoSorteo } from "./iconos-sorteo";
import { elegirVariante } from "./logica";
import { BotonSorteo, Datos, EtiquetaClara, Huella, NumeroGrande, SeccionTR } from "./transparencia";

const VARIANTES = ["datos", "preparacion", "en-vivo", "ganador", "sin-vender", "sin-vender-enviada", "cargando", "error"] as const;
type Variante = (typeof VARIANTES)[number];

const FORZADAS: Partial<Record<Variante, DiaSorteo>> = {
  preparacion: DIA_SORTEO_PREPARACION,
  "en-vivo": DIA_SORTEO_EN_VIVO,
  ganador: DIA_SORTEO_GANADOR,
  "sin-vender": DIA_SORTEO_SIN_VENDER,
};

/** Escena de la mesa TR2a: faltan 3 h 12 min (16:48 del día del sorteo). Solo para la variante de revisión. */
const MINUTOS_ANTES_ESCENA = 192;

// ---------------------------------------------------------------- Formatos

/** «20:03:12» de un instante ISO con zona de Bogotá. */
export function horaConSegundos(i: InstanteISO): string {
  return /T(\d{2}:\d{2}:\d{2})/.exec(i)?.[1] ?? formatearHora(i);
}

/** «3 h 12 min», «45 min», «12 días». */
export function textoFalta(segundos: number): string {
  const s = Math.max(0, segundos);
  const dias = Math.floor(s / 86_400);
  if (dias >= 1) return `${formatearCantidad(dias)} ${dias === 1 ? "día" : "días"}`;
  // Los minutos se cuentan hacia arriba: a 3 h 11 min 57 s todavía «faltan 3 h 12 min».
  const min = Math.ceil(s / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** Fecha de hoy en Bogotá (AAAA-MM-DD). */
function hoyBogota(): string {
  return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Pasos de la API para la línea de tiempo: fecha y detalle en mono si ya pasó; si no, el detalle como texto. */
export function pasosDia(pasos: DiaSorteo["preparacion"], fechaSorteo: string, soloHora = false): PasoLinea[] {
  return pasos.map((p) => {
    const cuando = p.fecha
      ? soloHora
        ? horaConSegundos(p.fecha)
        : `${p.fecha.slice(0, 10) === fechaSorteo ? "Hoy" : formatearFecha(p.fecha)} ${p.fecha.slice(0, 10) === fechaSorteo ? formatearHora(p.fecha) : `· ${formatearHora(p.fecha)}`}`
      : undefined;
    const enMono = p.estado === "hecho";
    const detalle = [cuando, enMono ? p.detalle : undefined].filter(Boolean).join(" · ");
    return {
      titulo: p.titulo,
      estado: p.estado,
      ...(detalle ? { detalle } : {}),
      ...(!enMono && p.detalle ? { nota: p.detalle } : {}),
    };
  });
}

// ---------------------------------------------------------------- Pantalla

export function DiaSorteoAleatorio({ id, variante: param }: { id: string; variante?: string | string[] }) {
  const variante: Variante = elegirVariante(param, VARIANTES, "datos");
  const repo = useRepositorio();
  const carga = useCarga(
    async (r) => {
      const [dia, rifa, reglas] = await Promise.all([
        r.obtenerDiaSorteo(id),
        r.obtenerRifa(id).catch(() => null),
        r.obtenerReglas().catch(() => null),
      ]);
      return { dia, rifa, reglas };
    },
    [id],
  );
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<DiaSorteo | null>(null);

  // En vivo se actualiza solo cada 5 segundos (supuesto), salvo en las variantes de revisión.
  const { recargar } = carga;
  const estadoDatos = carga.estado === "listo" ? carga.datos.dia?.estado : undefined;
  useEffect(() => {
    if (variante !== "datos" || estadoDatos !== "en_vivo") return;
    const t = setInterval(recargar, 5000);
    return () => clearInterval(t);
  }, [variante, estadoDatos, recargar]);

  const volver = () => (router.canGoBack() ? router.back() : router.replace(`/rifa/${id}/panel`));

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Día del sorteo", atras: volver }}>
        <ErrorCarga mensaje={carga.estado === "error" ? carga.error : "No pudimos cargar el sorteo. Revisa tu conexión."} onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Día del sorteo", atras: volver }}>
        <Esqueleto>
          <Hueso ancho="40%" />
          <Hueso ancho="70%" alto={32} />
          <Hueso alto={180} />
          <HuesosFilas n={4} alto={40} />
        </Esqueleto>
      </Pantalla>
    );
  }

  const { rifa, reglas } = carga.datos;
  const forzada = FORZADAS[variante];
  const base: DiaSorteo | null =
    variante === "sin-vender-enviada"
      ? DIA_SORTEO_SIN_VENDER.reprogramacion
        ? { ...DIA_SORTEO_SIN_VENDER, reprogramacion: { ...DIA_SORTEO_SIN_VENDER.reprogramacion, enviada: "2027-02-05T20:12:00-05:00" } }
        : DIA_SORTEO_SIN_VENDER
      : (forzada ?? carga.datos.dia);
  const dia = enviado ?? base;

  if (!dia) {
    return (
      <Pantalla cabecera={{ titulo: "Día del sorteo", atras: volver }}>
        <Aviso icono="reloj" texto="Todavía no hay datos del día del sorteo de esta rifa." />
      </Pantalla>
    );
  }

  switch (dia.estado) {
    case "preparacion":
      return <Preparacion dia={dia} escenaForzada={variante === "preparacion"} volver={volver} toast={toast} />;
    case "en_vivo":
      return <EnVivo dia={dia} rifa={rifa} volver={volver} />;
    case "con_ganador":
      return <ConGanador dia={dia} volver={volver} />;
    case "sin_vender":
      return (
        <SinVender
          dia={dia}
          reglas={reglas}
          volver={volver}
          enviando={enviando}
          onEnviar={async (propuesta) => {
            setEnviando(true);
            try {
              const r = await repo.pedirReprogramacion(id, propuesta);
              setEnviado(r);
            } catch (e) {
              toast.mostrar(e instanceof Error ? e.message : "No pudimos enviar la solicitud. Intenta de nuevo.");
            } finally {
              setEnviando(false);
            }
          }}
          toast={toast.texto}
        />
      );
  }
}

// ---------------------------------------------------------------- TR2a · Antes

function Preparacion({ dia, escenaForzada, volver, toast }: { dia: DiaSorteo; escenaForzada: boolean; volver: () => void; toast: ReturnType<typeof useToast> }) {
  const hoy = escenaForzada ? dia.fecha : hoyBogota();
  const esHoy = hoy === dia.fecha;
  const desde = escenaForzada ? new Date(Date.parse(dia.instante) - MINUTOS_ANTES_ESCENA * 60_000).toISOString() : new Date().toISOString();
  const falta = useCuentaRegresiva(desde, dia.instante);
  const enlace = dia.enlace;
  const redes = dia.redes.length > 1 ? `${dia.redes.slice(0, -1).join(", ")} y ${dia.redes[dia.redes.length - 1]}` : (dia.redes[0] ?? "");

  const copiar = async () => {
    await Clipboard.setStringAsync(`https://${enlace}`);
    toast.mostrar("Enlace copiado");
  };
  const compartir = () => void Share.share({ message: `Mira el sorteo de la ${dia.titulo} en vivo, el ${formatearFecha(dia.fecha)} a las ${dia.hora}: https://${enlace}`, title: dia.titulo });

  return (
    <Pantalla
      cabecera={{ titulo: esHoy ? "Sorteo de hoy" : "Día del sorteo", atras: volver }}
      accion={
        <>
          <Toast texto={toast.texto} />
          <BotonSorteo texto="Ver la transmisión" icono="en-vivo" bloque onPress={() => void Linking.openURL(`https://${enlace}`)} etiqueta="Ver la transmisión en la página del sorteo" />
        </>
      }
    >
      <View style={{ gap: espacio[1] }}>
        <Rotulo>{dia.titulo}</Rotulo>
        <Texto nivel="h2">{esHoy ? `Hoy a las ${dia.hora}` : `El ${formatearFecha(dia.fecha)} a las ${dia.hora}`}</Texto>
        <Texto nivel="pie" mono tono="secundario" accessibilityLabel={`Faltan ${textoFalta(falta)}, número aleatorio en vivo`}>
          Faltan{" "}
          <Texto nivel="pie" mono>
            {textoFalta(falta)}
          </Texto>{" "}
          · número aleatorio en vivo
        </Texto>
      </View>

      <SeccionTR titulo="Todo listo para el sorteo">
        <LineaTiempo pasos={pasosDia(dia.preparacion, dia.fecha)} />
      </SeccionTR>

      <SeccionTR titulo="Comparte el enlace">
        <Huella texto={enlace} etiqueta={`Enlace del sorteo: ${enlace}`} />
        <View style={estilos.botones}>
          <Boton texto="Copiar" variante="secundario" icono="copiar" onPress={() => void copiar()} etiqueta={`Copiar el enlace ${enlace}`} />
          <Boton texto="Compartir" variante="secundario" icono="compartir" onPress={compartir} etiqueta="Compartir el enlace del sorteo" />
        </View>
        <Texto nivel="pie" tono="secundario">
          {redes ? `También sale en ${redes} de Clover. ` : ""}Ya avisamos a los <Texto nivel="pie" mono tono="secundario">{formatearCantidad(dia.avisados)}</Texto> compradores.
        </Texto>
      </SeccionTR>
    </Pantalla>
  );
}

// ---------------------------------------------------------------- TR2c · En vivo

function EnVivo({ dia, rifa, volver }: { dia: DiaSorteo; rifa: Rifa | null; volver: () => void }) {
  const total = dia.transmision?.total;
  const numero = dia.resultado?.numero;
  return (
    <Pantalla cabecera={{ titulo: "Sorteo en vivo", atras: volver }}>
      <View
        style={estilos.video}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Transmisión en vivo${total !== undefined ? `, ${formatearCantidad(total)} personas conectadas` : ""}. ${numero ? `Número: ${numero}` : "Esperando el número"}.`}
      >
        <View style={estilos.videoArriba}>
          <View style={estilos.vivo}>
            <View style={estilos.vivoPunto} />
            <Texto nivel="rotulo" mono style={{ color: color.tinta }}>
              En vivo
            </Texto>
          </View>
          {total !== undefined ? (
            <View style={estilos.conectados}>
              <Icono nombre="usuarios" tamano={16} color={color.papel} />
              <Texto nivel="pie" mono tono="sobreTinta">
                {formatearCantidad(total)}
              </Texto>
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: "center", gap: espacio[2] }}>
          <Texto nivel="rotulo" mono style={{ color: "rgba(255,255,255,0.78)" }}>
            {numero ? "Número" : "Esperando el número"}
          </Texto>
          <Texto mono style={estilos.numeroMedio}>
            {numero ?? "· · · · ·"}
          </Texto>
        </View>
        <View style={estilos.franja}>
          <Texto nivel="pie" tono="sobreTinta" numberOfLines={1} style={{ flexShrink: 1 }}>
            {rifa?.autorizacion ?? ""}
          </Texto>
          <Texto nivel="pie" tono="sobreTinta" numberOfLines={1}>
            +18 · Juega con responsabilidad
          </Texto>
        </View>
      </View>

      {dia.transmision ? (
        <SeccionTR titulo="Quién lo está viendo">
          <Datos filas={dia.transmision.audiencia.map((a) => ({ etiqueta: a.canal, valor: formatearCantidad(a.personas), mono: true }))} />
          <Texto nivel="pie" tono="secundario">
            Las cifras de cada red las da la red; pueden tardar en actualizarse.
          </Texto>
        </SeccionTR>
      ) : null}

      {dia.pasos ? (
        <SeccionTR titulo="Paso a paso" vivo>
          <LineaTiempo pasos={pasosDia(dia.pasos, dia.fecha, true)} />
        </SeccionTR>
      ) : null}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- TR2d · Hay ganador

function ConGanador({ dia, volver }: { dia: DiaSorteo; volver: () => void }) {
  const r = dia.resultado;
  if (!r) return null;
  return (
    <Pantalla
      cabecera={{ titulo: "Resultado", atras: volver }}
      accion={<Boton texto="Ir a la entrega del premio" bloque onPress={() => router.push(`/rifa/${dia.rifaId}/entrega`)} />}
    >
      <NumeroGrande
        rotulo="Boleto ganador"
        numero={r.numero}
        leer={`Boleto ganador ${r.numero}, vendido`}
        etiqueta={<Etiqueta texto="Vendido" tipo="ganador" />}
      />
      <Datos
        filas={[
          ...(r.ganador ? [{ etiqueta: "Quién ganó", valor: `${r.ganador.nombre} · ${r.ganador.ciudad}` }] : []),
          { etiqueta: "Número al azar", valor: r.numeroAlAzar, mono: true },
          { etiqueta: "Registrado", valor: `${formatearFecha(r.registrado)} · ${horaConSegundos(r.registrado)}`, mono: true },
          { etiqueta: "Prueba", valor: r.prueba, mono: true },
        ]}
      />
      <Aviso
        titulo="No tienes que registrar nada"
        texto="Con número aleatorio el sistema registra el ganador y el enlace a la prueba solo. Con lotería, tú los escribes."
      />
      <SeccionTR titulo="Lo que sigue">
        <LineaTiempo
          pasos={[
            { titulo: "Clover verifica a quien ganó", nota: "Identidad y boleto, antes de la entrega.", estado: "actual" },
            { titulo: "Entregas el premio", nota: "Coordina fecha y lugar en Mensajes.", estado: "pendiente" },
          ]}
        />
      </SeccionTR>
    </Pantalla>
  );
}

// ---------------------------------------------------------------- TR2e · Sin vender: pedir una nueva fecha

function SinVender({
  dia,
  reglas,
  volver,
  enviando,
  onEnviar,
  toast,
}: {
  dia: DiaSorteo;
  reglas: ReglasRifa | null;
  volver: () => void;
  enviando: boolean;
  onEnviar: (p: { fecha: string; hora: string }) => Promise<void>;
  toast: string | null;
}) {
  const r = dia.resultado;
  const rep = dia.reprogramacion;
  const [fecha, setFecha] = useState(rep ? formatearFecha(rep.fechaPropuesta) : "");
  const [hora, setHora] = useState(rep?.horaPropuesta ?? "");
  const [errores, setErrores] = useState<{ fecha?: string; hora?: string }>({});
  if (!r) return null;
  const enviada = rep?.enviada;
  const desde = reglas?.sorteoAleatorio?.horaDesde;
  const hasta = reglas?.sorteoAleatorio?.horaHasta;

  const enviar = () => {
    const e: { fecha?: string; hora?: string } = {};
    const f = leerFechaTexto(fecha);
    const h = leerHoraTexto(hora);
    if (!f) e.fecha = "Escribe la fecha así: dd/mm/aaaa.";
    else if (f <= dia.fecha) e.fecha = `Elige una fecha después del ${formatearFecha(dia.fecha)}.`;
    if (!h) e.hora = "Escribe la hora así: hh:mm.";
    else if ((desde && h < desde) || (hasta && h > hasta)) e.hora = `Entre las ${desde ?? "00:00"} y las ${hasta ?? "23:59"}.`;
    setErrores(e);
    if (e.fecha || e.hora || !f || !h) return;
    void onEnviar({ fecha: f, hora: h });
  };

  return (
    <Pantalla
      cabecera={{ titulo: "Resultado", atras: volver }}
      accion={
        enviada ? undefined : (
          <>
            <Toast texto={toast} />
            <Boton texto="Enviar la solicitud" bloque cargando={enviando} onPress={enviar} />
          </>
        )
      }
    >
      <NumeroGrande
        rotulo="Número sorteado"
        numero={r.numero}
        leer={`Número sorteado ${r.numero}, sin vender, próximo a reprogramar`}
        etiqueta={<EtiquetaClara texto="Sin vender · próximo a reprogramar" />}
      />

      {enviada && rep ? (
        <>
          <View accessibilityLiveRegion="polite">
            <Aviso
              icono="check-circulo"
              titulo="Enviaste la solicitud"
              texto={`Pediste el sorteo para el ${formatearFecha(rep.fechaPropuesta)} a las ${rep.horaPropuesta}. Te avisamos aquí cuando la autoridad responda; puede pedir otra fecha.`}
            />
          </View>
          <Datos
            filas={[
              { etiqueta: "Nueva fecha propuesta", valor: `${formatearFecha(rep.fechaPropuesta)} · ${rep.horaPropuesta}`, mono: true },
              { etiqueta: "Enviada", valor: `${formatearFecha(enviada)} · ${formatearHora(enviada)}`, mono: true },
              { etiqueta: "Motivo", valor: rep.motivo },
              { etiqueta: "Soporte", valor: rep.soporte },
              { etiqueta: "Boletos que siguen", valor: formatearCantidad(rep.boletosQueSiguen), mono: true },
            ]}
          />
        </>
      ) : (
        <>
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="h3">Pide una nueva fecha</Texto>
            <Texto>
              El <Texto mono>{r.numero}</Texto> no se vendió, así que no hay ganador en este intento. La norma te pide solicitar a la autoridad la
              reprogramación del sorteo. Ya llenamos lo que sabemos.
            </Texto>
          </View>
          <View style={{ gap: espacio[4] }}>
            <Campo
              etiqueta="Nueva fecha propuesta"
              value={fecha}
              onChangeText={(t) => (setFecha(t), setErrores((e) => ({ ...e, fecha: undefined })))}
              placeholder="dd/mm/aaaa"
              mono
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              ayuda="La autoridad puede pedir otra."
              error={errores.fecha}
            />
            <Campo
              etiqueta="Hora"
              value={hora}
              onChangeText={(t) => (setHora(t), setErrores((e) => ({ ...e, hora: undefined })))}
              placeholder="hh:mm"
              mono
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={errores.hora}
            />
            {rep ? (
              <Datos
                filas={[
                  { etiqueta: "Motivo", valor: rep.motivo },
                  { etiqueta: "Soporte", valor: rep.soporte },
                  { etiqueta: "Boletos que siguen", valor: formatearCantidad(rep.boletosQueSiguen), mono: true },
                ]}
              />
            ) : null}
          </View>
        </>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  botones: { flexDirection: "row", gap: espacio[3], flexWrap: "wrap" },
  video: { ...esquina.m, aspectRatio: 16 / 9, backgroundColor: color.tinta, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  videoArriba: { position: "absolute", top: espacio[3], left: espacio[3], right: espacio[3], flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  vivo: { ...esquina.s, flexDirection: "row", alignItems: "center", gap: 6, height: 24, paddingHorizontal: espacio[2], backgroundColor: color.papel },
  vivoPunto: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.tinta },
  conectados: { flexDirection: "row", alignItems: "center", gap: 6 },
  numeroMedio: { fontSize: 40, lineHeight: 43, letterSpacing: -0.4, color: color.papel },
  franja: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 6,
    paddingHorizontal: espacio[3],
    backgroundColor: "rgba(0,0,0,0.72)",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: espacio[2],
  },
});

/** Ícono de «en vivo» para filas y tarjetas que llevan a esta pantalla. */
export function IconoEnVivo({ tamano = 20 }: { tamano?: 16 | 20 | 24 }) {
  return <IconoSorteo nombre="en-vivo" tamano={tamano} />;
}
