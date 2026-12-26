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
import { Calendario } from "@clover/ui-movil";
import * as Clipboard from "expo-clipboard";
import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, Share, StyleSheet, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import {
  AvisoSinRed,
  Bloque,
  Boton,
  BotonIcono,
  Campo,
  CifraMonumental,
  Enlace,
  ErrorCarga,
  Fila,
  Grupo,
  Hoja,
  Icono,
  MiniaturaPremio,
  Pantalla,
  Pasos,
  Seccion,
  Tarjeta,
  Texto,
  Vacio,
  type TonoMiniatura,
} from "@/locales";
import { claro, color, conLuz, espacio, margen, negativo, radio } from "@/tema";
import { leerHoraTexto } from "@/flujos/f5/tipo-sorteo";
import { BloqueGanador, NumeroSuelto } from "./ganador";
import { elegirVariante, urlDe } from "./logica";
import { FilasDato, PastillaEnlace, Silueta, useAviso, useCargaViva, useCuentaRegresiva, type Paso } from "./partes";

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

export interface PasoDia {
  titulo: string;
  estado: DiaSorteo["preparacion"][number]["estado"];
  detalle?: string;
  nota?: string;
}

/** Pasos de la API para la línea de tiempo: fecha y detalle si ya pasó; si no, el detalle como nota. */
export function pasosDia(pasos: DiaSorteo["preparacion"], fechaSorteo: string, soloHora = false): PasoDia[] {
  return pasos.map((p) => {
    const cuando = p.fecha
      ? soloHora
        ? horaConSegundos(p.fecha)
        : `${p.fecha.slice(0, 10) === fechaSorteo ? "Hoy" : formatearFecha(p.fecha)} ${p.fecha.slice(0, 10) === fechaSorteo ? formatearHora(p.fecha) : `· ${formatearHora(p.fecha)}`}`
      : undefined;
    const hecho = p.estado === "hecho";
    const detalle = [cuando, hecho ? p.detalle : undefined].filter(Boolean).join(" · ");
    return {
      titulo: p.titulo,
      estado: p.estado,
      ...(detalle ? { detalle } : {}),
      ...(!hecho && p.detalle ? { nota: p.detalle } : {}),
    };
  });
}

const aPasos = (pasos: PasoDia[]): Paso[] => pasos.map((p) => ({ titulo: p.titulo, estado: p.estado, fecha: p.detalle, texto: p.nota }));

const compartirSorteo = (dia: DiaSorteo) =>
  void Share.share({ message: `Mira en vivo el sorteo «${dia.titulo}», el ${formatearFecha(dia.fecha)} a las ${dia.hora}: ${urlDe(dia.enlace)}`, title: dia.titulo });

// ---------------------------------------------------------------- Pantalla

export function DiaSorteoAleatorio({ id, variante: param }: { id: string; variante?: string | string[] }) {
  const variante: Variante = elegirVariante(param, VARIANTES, "datos");
  const repo = useRepositorio();
  const carga = useCargaViva(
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
  const { aviso, avisar } = useAviso();
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<DiaSorteo | null>(null);

  // En vivo se actualiza solo cada 5 segundos (supuesto). Antes, desde un minuto antes de la hora: así pasa a «en vivo» sin salir.
  const { recargar } = carga;
  const diaLeido = carga.estado === "listo" ? carga.datos.datos.dia : null;
  const estadoDatos = diaLeido?.estado;
  const inicia = diaLeido ? Date.parse(diaLeido.instante) : NaN;
  useEffect(() => {
    if (variante !== "datos" || (estadoDatos !== "en_vivo" && estadoDatos !== "preparacion")) return;
    const t = setInterval(() => {
      if (estadoDatos === "en_vivo" || Date.now() > inicia - 60_000) recargar();
    }, 5000);
    return () => clearInterval(t);
  }, [variante, estadoDatos, inicia, recargar]);

  const volver = () => (router.canGoBack() ? router.back() : router.replace(`/rifa/${id}/panel`));

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Día del sorteo", atras: volver }}>
        <ErrorCarga titulo="No pudimos cargar el sorteo" mensaje="El sorteo sigue su curso. Revisa tu conexión e intenta de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Día del sorteo", atras: volver }}>
        <Silueta etiqueta="Cargando el día del sorteo" bloque={200} />
      </Pantalla>
    );
  }

  const { rifa, reglas } = carga.datos.datos;
  const forzada = FORZADAS[variante];
  const base: DiaSorteo | null =
    variante === "sin-vender-enviada"
      ? DIA_SORTEO_SIN_VENDER.reprogramacion
        ? { ...DIA_SORTEO_SIN_VENDER, reprogramacion: { ...DIA_SORTEO_SIN_VENDER.reprogramacion, enviada: "2027-02-05T20:12:00-05:00" } }
        : DIA_SORTEO_SIN_VENDER
      : (forzada ?? carga.datos.datos.dia);
  const dia = enviado ?? base;

  if (!dia) {
    return (
      <Pantalla cabecera={{ titulo: "Día del sorteo", atras: volver }}>
        <Vacio icono="reloj" titulo="Todavía no hay nada que ver" texto="Aquí sigues el sorteo de esta rifa cuando se acerque la fecha." />
      </Pantalla>
    );
  }

  const comun = { dia, rifa, volver, aviso, avisar };
  switch (dia.estado) {
    case "preparacion":
      return <Preparacion {...comun} escenaForzada={variante === "preparacion"} />;
    case "en_vivo":
      return <EnVivo {...comun} viejos={carga.datos.viejos} onReintentar={recargar} />;
    case "con_ganador":
      return <ConGanador {...comun} />;
    case "sin_vender":
      return (
        <SinVender
          {...comun}
          reglas={reglas}
          enviando={enviando}
          onEnviar={async (propuesta) => {
            setEnviando(true);
            try {
              setEnviado(await repo.pedirReprogramacion(id, propuesta));
            } catch (e) {
              avisar(e instanceof Error ? e.message : "No pudimos enviar la solicitud. Intenta de nuevo.", "alerta");
            } finally {
              setEnviando(false);
            }
          }}
        />
      );
  }
}

interface Comun {
  dia: DiaSorteo;
  rifa: Rifa | null;
  volver: () => void;
  aviso: ReactNode;
  avisar: (texto: string) => void;
}

const cabeceraDe = ({ dia, rifa, volver }: Comun, tono: TonoMiniatura) => ({
  titulo: dia.titulo,
  atras: volver,
  inicio: rifa ? <MiniaturaPremio categoria={rifa.premio.categoria} tono={tono} lado={40} /> : undefined,
});

// ---------------------------------------------------------------- TR2a · Antes

function Preparacion({ escenaForzada, ...c }: Comun & { escenaForzada: boolean }) {
  const { dia } = c;
  const esHoy = (escenaForzada ? dia.fecha : hoyBogota()) === dia.fecha;
  const [desde] = useState(() => (escenaForzada ? new Date(Date.parse(dia.instante) - MINUTOS_ANTES_ESCENA * 60_000) : new Date()).toISOString());
  const falta = textoFalta(useCuentaRegresiva(desde, dia.instante));
  const cuando = `${esHoy ? "Hoy," : "El"} ${formatearFecha(dia.fecha)} a las ${dia.hora}`;
  const redes = dia.redes.length > 1 ? `${dia.redes.slice(0, -1).join(", ")} y ${dia.redes[dia.redes.length - 1]}` : (dia.redes[0] ?? "");

  const copiar = async () => {
    await Clipboard.setStringAsync(urlDe(dia.enlace));
    c.avisar("Enlace copiado.");
  };

  return (
    <Pantalla
      cabecera={cabeceraDe(c, "menta")}
      encima={c.aviso}
      contenidoStyle={{ gap: 14 }}
      accion={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Boton texto="Ver la transmisión" icono="reproducir" bloque onPress={() => void Linking.openURL(urlDe(dia.enlace))} etiqueta="Ver la transmisión en la página del sorteo" />
          </View>
          <BotonIcono icono="compartir" etiqueta="Compartir el enlace del sorteo" relleno onPress={() => compartirSorteo(dia)} />
        </View>
      }
    >
      <Bloque tono="menta" style={{ gap: 0 }}>
        <View accessible accessibilityLabel={`Falta ${falta}. ${cuando}, número al azar en vivo`}>
          <Texto nivel="pieFuerte" tono="verde">
            Falta
          </Texto>
          <CifraMonumental valor={falta} tono="verde" />
          <Texto nivel="pieFuerte" tono="verde">
            {cuando}
          </Texto>
        </View>
        {/* Sin el dato no se afirma que se avisó. */}
        {dia.avisados > 0 ? <View style={estilos.avisados}>
          <Icono nombre="check" tamano={20} color={color.sobreEnergia} />
          <Texto nivel="cuerpoFuerte" tono="verde" style={{ flex: 1, fontSize: 15 }}>
            Ya avisamos a los {formatearCantidad(dia.avisados)} compradores
          </Texto>
        </View> : null}
      </Bloque>

      <Seccion titulo="Cómo será" style={{ marginTop: espacio[2] }}>
        <Tarjeta>
          <Pasos pasos={aPasos(pasosDia(dia.preparacion, esHoy ? dia.fecha : ""))} />
        </Tarjeta>
      </Seccion>

      <Seccion titulo="Compártelo" style={{ marginTop: espacio[2] }}>
        <PastillaEnlace enlace={dia.enlace} onCopiar={() => void copiar()} />
        {redes ? (
          <Texto nivel="pie" tono="secundario">
            También sale en {redes} de Clover.
          </Texto>
        ) : null}
      </Seccion>
    </Pantalla>
  );
}

// ---------------------------------------------------------------- TR2c · En vivo

function EnVivo({ viejos, onReintentar, ...c }: Comun & { viejos: string | null; onReintentar: () => void }) {
  const { dia, rifa } = c;
  const total = dia.transmision?.total;
  const numero = dia.resultado?.numero;
  const garantia = rifa?.autorizacion ?? "Verificada por Clover";
  return (
    <Pantalla cabecera={cabeceraDe(c, "trebol")} contenidoStyle={{ gap: 14 }} accion={<Boton texto="Compartir la transmisión" icono="compartir" bloque onPress={() => compartirSorteo(dia)} />}>
      <View
        style={[estilos.video, conLuz("negro")]}
        accessible
        accessibilityRole="image"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`Transmisión en vivo${total !== undefined ? `, ${formatearCantidad(total)} personas conectadas` : ""}. ${viejos ? "Se cortó tu conexión. " : ""}${numero ? `Número: ${numero}` : "Esperando el número"}. ${garantia}`}
      >
        <View style={estilos.videoArriba}>
          <View style={[estilos.pastilla, { backgroundColor: color.alerta }]}>
            <Texto nivel="rotulo" style={{ color: color.sobreAlerta }}>
              En vivo
            </Texto>
          </View>
          {viejos || total !== undefined ? (
            <View style={[estilos.pastilla, { backgroundColor: color.estructura }]}>
              <Texto nivel="rotulo" tono="sobreTinta">
                {viejos ?? `${formatearCantidad(total ?? 0)} conectados`}
              </Texto>
            </View>
          ) : null}
        </View>
        {viejos ? (
          <View style={estilos.centro}>
            <Texto nivel="h2" tono="sobreTinta" centrado>
              Se cortó tu conexión
            </Texto>
            <Texto nivel="pie" centrado style={{ color: negativo.textoSecundario }}>
              El sorteo sigue. Estamos volviendo a entrar.
            </Texto>
          </View>
        ) : (
          <View style={estilos.centro}>
            <Texto nivel="pieFuerte" style={{ color: negativo.textoSecundario }}>
              {numero ? "Número" : "Esperando el número"}
            </Texto>
            {numero ? (
              <Texto nivel="display" accessibilityRole="text" tono="sobreTinta" style={{ fontSize: 60, lineHeight: 66 }}>
                {numero}
              </Texto>
            ) : (
              <View style={{ flexDirection: "row", gap: 32, paddingVertical: espacio[5] }}>
                {Array.from({ length: String((rifa?.boletos ?? 100_000) - 1).length }, (_, i) => (
                  <View key={i} style={estilos.punto} />
                ))}
              </View>
            )}
          </View>
        )}
        <View style={estilos.franja}>
          <Texto nivel="rotulo" tono="sobreTinta" centrado>
            {garantia} · +18 · Juega con responsabilidad
          </Texto>
        </View>
      </View>

      {viejos ? <AvisoSinRed texto={`Últimos datos de las ${viejos}.`} onReintentar={onReintentar} /> : null}

      {dia.pasos ? (
        <View accessibilityLiveRegion="polite">
          <Seccion titulo="Paso a paso" style={{ marginTop: espacio[2] }}>
            <Tarjeta>
              <Pasos pasos={aPasos(pasosDia(dia.pasos, dia.fecha, true))} />
            </Tarjeta>
          </Seccion>
        </View>
      ) : null}

      {dia.transmision && !viejos ? (
        <Seccion titulo="Quién lo está viendo" style={{ marginTop: espacio[2] }}>
          <Tarjeta style={{ paddingVertical: espacio[1] }}>
            <FilasDato
              filas={[
                ...dia.transmision.audiencia.map((a) => ({ concepto: a.canal, valor: formatearCantidad(a.personas) })),
                { concepto: "Total", valor: formatearCantidad(dia.transmision.total), fuerte: true, detalle: "La cuenta de cada red la da la red y puede tardar" },
              ]}
            />
          </Tarjeta>
        </Seccion>
      ) : null}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- TR2d · Hay ganador

function ConGanador(c: Comun) {
  const { dia } = c;
  const r = dia.resultado;
  const [prueba, setPrueba] = useState(false);
  if (!r) return null;
  const registrado = `${formatearFecha(r.registrado)} · ${horaConSegundos(r.registrado)}`;
  return (
    <Pantalla cabecera={cabeceraDe(c, "trebol")} contenidoStyle={{ gap: 14 }} accion={<Boton texto="Ir a la entrega del premio" bloque onPress={() => router.push(`/rifa/${dia.rifaId}/entrega`)} />}>
      <BloqueGanador
        boleto={r.numero}
        definitivo
        nombre={r.ganador ? `${r.ganador.nombre} · ${r.ganador.ciudad}` : "Boleto vendido"}
        detalle="No tienes que registrar nada: el resultado y su prueba ya quedaron guardados."
      />
      <Seccion titulo="Lo que sigue" style={{ marginTop: espacio[2] }}>
        <Tarjeta>
          <Pasos
            pasos={[
              { titulo: "Clover verifica a quien ganó", texto: "Identidad y boleto, antes de la entrega", estado: "actual" },
              { titulo: "Entregas el premio", texto: "Coordina fecha y lugar", estado: "pendiente" },
              { titulo: "Te desembolsamos", texto: "Después de la entrega", estado: "pendiente" },
            ]}
          />
        </Tarjeta>
        <Grupo>
          <Fila icono="azar" titulo="Un número que nadie puede escoger" detalle={`${registrado} · Ver la prueba`} onPress={() => setPrueba(true)} />
        </Grupo>
      </Seccion>
      <Hoja
        visible={prueba}
        onCerrar={() => setPrueba(false)}
        titulo="Un número al azar que nadie puede escoger"
        accion={
          <Boton
            texto="Compartir la prueba"
            icono="compartir"
            bloque
            onPress={() => void Share.share({ title: dia.titulo, message: `Sorteo · ${dia.titulo}: boleto ganador ${r.numero}. Número al azar ${r.numeroAlAzar}, registrado el ${registrado}. Prueba: ${r.prueba}. ${urlDe(dia.enlace)}` })}
          />
        }
      >
        <Texto>Clover lo pide a un generador público. Cualquiera puede revisar que nadie lo cambió: ni tú, ni Clover.</Texto>
        <FilasDato
          filas={[
            { concepto: "Boleto ganador", valor: r.numero },
            { concepto: "Número al azar", valor: r.numeroAlAzar },
            { concepto: "Registrado", valor: registrado },
            { concepto: "Prueba", valor: r.prueba },
          ]}
        />
      </Hoja>
    </Pantalla>
  );
}

// ---------------------------------------------------------------- TR2e · Sin vender: proponer una nueva fecha

export function SinVender({ reglas, enviando, onEnviar, ...c }: Comun & { reglas: ReglasRifa | null; enviando: boolean; onEnviar: (p: { fecha: string; hora: string }) => Promise<void> }) {
  const { dia } = c;
  const r = dia.resultado;
  const rep = dia.reprogramacion;
  const [fecha, setFecha] = useState(rep?.fechaPropuesta ?? "");
  const [hora, setHora] = useState(rep?.horaPropuesta ?? "");
  const [errores, setErrores] = useState<{ fecha?: string; hora?: string }>({});
  if (!r) return null;
  const autorizada = Boolean(c.rifa?.autorizacion);
  const enviada = rep?.enviada;
  const desde = reglas?.sorteoAleatorio?.horaDesde;
  const hasta = reglas?.sorteoAleatorio?.horaHasta;
  const rango = desde || hasta ? `Entre las ${desde ?? "00:00"} y las ${hasta ?? "23:59"}.` : undefined;
  const cabecera = cabeceraDe(c, "menta");

  if (enviada && rep) {
    return (
      <Pantalla cabecera={cabecera} encima={c.aviso} contenidoStyle={{ gap: 14 }}>
        <View accessibilityLiveRegion="polite">
          <Bloque tono="menta" style={{ gap: espacio[2] }}>
            <Texto nivel="h1" tono="verde">
              {autorizada ? "Enviaste la solicitud" : "Clover está revisando tu fecha"}
            </Texto>
            <Texto nivel="cuerpoFuerte" tono="verde">
              {autorizada ? "Te avisamos aquí cuando la autoridad responda. Puede pedir otra fecha." : "Te avisamos aquí cuando responda. Puede proponerte otra."}
            </Texto>
          </Bloque>
        </View>
        <Tarjeta style={{ paddingVertical: espacio[1] }}>
          <FilasDato
            filas={[
              { concepto: "Fecha propuesta", valor: `${formatearFecha(rep.fechaPropuesta)} · ${rep.horaPropuesta}` },
              { concepto: "Motivo", valor: rep.motivo },
              { concepto: "Vuelven a participar", valor: formatearCantidad(rep.boletosQueSiguen) },
              { concepto: "Enviada", valor: `${formatearFecha(enviada)} · ${formatearHora(enviada)}` },
            ]}
          />
        </Tarjeta>
        <Grupo>
          <Fila icono="canal" titulo="Escribir en el canal" detalle="Les llega a todos tus compradores" onPress={() => router.push(`/mensajes/canal/${dia.rifaId}` as Href)} />
        </Grupo>
      </Pantalla>
    );
  }

  const enviar = () => {
    const e: { fecha?: string; hora?: string } = {};
    const h = leerHoraTexto(hora);
    if (!fecha) e.fecha = "Elige una fecha.";
    else if (fecha <= dia.fecha) e.fecha = `Elige una fecha después del ${formatearFecha(dia.fecha)}.`;
    if (!h) e.hora = "Escribe la hora así: hh:mm.";
    else if ((desde && h < desde) || (hasta && h > hasta)) e.hora = rango;
    setErrores(e);
    if (e.fecha || e.hora || !h) return;
    void onEnviar({ fecha, hora: h });
  };

  return (
    <Pantalla cabecera={cabecera} encima={c.aviso} accion={<Boton texto="Enviar la solicitud" variante="compra" bloque cargando={enviando} onPress={enviar} />}>
      <NumeroSuelto rotulo="Salió el número" numero={r.numero} titulo="Propón una nueva fecha">
        {`El ${r.numero} no se vendió, así que no hay ganador en este intento. ${autorizada ? "Con tu propuesta se le pide a la autoridad la nueva fecha; puede responder con otra." : "Clover revisa la fecha que propongas."}`}
      </NumeroSuelto>

      <View style={{ gap: espacio[2] }}>
        <Calendario
          etiqueta="Nueva fecha propuesta"
          valor={fecha || undefined}
          minimo={diaSiguiente(dia.fecha)}
          mesInicial={dia.fecha.slice(0, 7)}
          alElegir={(f) => (setFecha(f), setErrores((e) => ({ ...e, fecha: undefined })))}
        />
        {errores.fecha ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityRole="alert">
            <Icono nombre="alerta" tamano={16} color={claro.alertaTexto} />
            <Texto nivel="rotulo" tono="error" style={{ flex: 1 }}>
              {errores.fecha}
            </Texto>
          </View>
        ) : null}
      </View>

      <Campo
        etiqueta="Hora"
        value={hora}
        onChangeText={(t) => (setHora(t), setErrores((e) => ({ ...e, hora: undefined })))}
        placeholder="hh:mm"
        mono
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        ayuda={rango}
        error={errores.hora}
      />

      {rep ? (
        <Texto nivel="pie" tono="secundario">
          {`${rep.boletosQueSiguen === 1 ? "Vuelve a participar el boleto vendido" : `Vuelven a participar los ${formatearCantidad(rep.boletosQueSiguen)} boletos vendidos`}. ${autorizada ? "La autoridad" : "Clover"} puede proponerte otra fecha.`}
        </Texto>
      ) : null}
      <Enlace onPress={() => router.push("/cuenta/historial?segmento=soporte" as Href)}>Hablar con soporte</Enlace>
    </Pantalla>
  );
}

function diaSiguiente(iso: string): string {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

const estilos = StyleSheet.create({
  avisados: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: espacio[4], paddingTop: 14, borderTopWidth: 1, borderTopColor: color.energiaHundida },
  video: { marginHorizontal: -margen, minHeight: 254, backgroundColor: color.estructura, overflow: "hidden" },
  videoArriba: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: espacio[4], paddingTop: 14 },
  pastilla: { height: 28, justifyContent: "center", paddingHorizontal: espacio[3], borderRadius: radio.pildora },
  centro: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, padding: espacio[4] },
  punto: { width: 26, height: 26, borderRadius: 13, backgroundColor: color.lienzo },
  franja: { paddingVertical: espacio[2], paddingHorizontal: espacio[4], backgroundColor: color.estructura },
});
