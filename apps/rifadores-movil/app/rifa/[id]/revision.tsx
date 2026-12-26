/**
 * R13 · Estado de la revisión («Tu rifa»). Arriba, un bloque dice en qué va; «Cómo va» trae los pasos con ícono, texto
 * y etiqueta para el lector (nada depende solo del color). Con observaciones → «Corregir» (R10 en modo corrección).
 * Aprobada → lo que verán los compradores y la hoja «¿Publicar tu rifa?»; al publicarse, «Tu rifa está al aire».
 *
 * Dos niveles: con número de autorización del operador se muestran las cinco garantías; sin él, «Verificada por Clover»
 * y la frase que dice que todavía no hay autorización. Los pasos del operador (Radicada, Autorizada) salen solo cuando
 * la rifa va por ese camino.
 *
 * Variantes: en-revision, observaciones, corregida, radicada, autorizada, aprobada, hoja-publicar, publicando,
 * error-publicar, publicada, vista-previa, cargando, sin-conexion.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Modal, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ErrorRepositorio,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria as datosLoteria,
  simular,
  type HitoRevision,
  type ReglasRifa,
  type Rifa,
} from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  AvisoSinRed,
  Bloque,
  Boton,
  BotonIcono,
  Enlace,
  ErrorCarga,
  Esqueleto,
  Fila,
  FotoPremio,
  Hoja,
  Icono,
  LineaResponsable,
  Lista,
  MiniaturaPremio,
  Pantalla,
  Pasos,
  Seccion,
  SelloGarantias,
  Separador,
  Tarjeta,
  Texto,
  Vidrio,
  dibujoCategoria,
  type NombreIcono,
} from "@/locales";
import { claro, color, espacio, esquina, margen, radio } from "@/tema";
import { FilaPago, Nota, sinCortar, useAvisoBreve } from "@/flujos/f5/componentes";
import { COMPROBANTE, POLIZA_NUMERO, RESOLUCION, soloNumero } from "@/flujos/f5/datos";
import { cierreDeVentas, type CierreVentas } from "@/flujos/f6/logica";

const SIN_PUBLICAR = "Tu rifa sigue aprobada y nada cambió. Revisa tu conexión e intenta de nuevo.";
const SIN_AUTORIZACION = "Esta rifa no tiene todavía autorización de operador.";

type Paso = Parameters<typeof Pasos>[0]["pasos"][number];
type HojaAbierta = null | "menu" | "publicar" | "comprobante" | "resolucion";

type Vista = "en-revision" | "observaciones" | "corregida" | "radicada" | "autorizada" | "en-venta" | "cerrada";

const VISTAS: readonly Vista[] = ["en-revision", "observaciones", "corregida", "radicada", "autorizada", "en-venta"];

/** Vista que corresponde al estado de la rifa y a su línea de hitos. */
function vistaDeRifa(r: Rifa): Vista {
  const corregida = r.linea.some((h) => h.nota === "Corregida");
  switch (r.estado) {
    case "En revisión":
      return corregida ? "corregida" : "en-revision";
    case "Con observaciones":
      return "observaciones";
    case "Radicada":
      return "radicada";
    case "Autorizada":
    case "Aprobada":
      return "autorizada";
    case "Rechazada":
    case "Cancelada":
      return "cerrada";
    case "Borrador":
      return "en-revision";
    default:
      return "en-venta";
  }
}

export default function Revision() {
  const p = useLocalSearchParams<{ id: string; variante?: string; aviso?: string }>();
  const id = String(p.id ?? "");
  const variante = typeof p.variante === "string" ? p.variante : undefined;
  const repo = useRepositorio();
  const carga = useCarga((r) => r.obtenerRifa(id), [id]);
  const inicio = useCarga((r) => r.obtenerInicio(), []);
  const cuenta = useCarga((r) => r.obtenerRifador(), []);
  const reglas = useCarga((r) => r.obtenerReglas(), []).datos;
  const aviso = useAvisoBreve();
  const [hoja, setHoja] = useState<HojaAbierta>(variante && ["hoja-publicar", "publicando", "error-publicar"].includes(variante) ? "publicar" : null);
  const [previa, setPrevia] = useState(variante === "vista-previa");
  const [publicando, setPublicando] = useState(variante === "publicando");
  const [errorPublicar, setErrorPublicar] = useState<string | null>(variante === "error-publicar" ? SIN_PUBLICAR : null);
  const [publicada, setPublicada] = useState(variante === "publicada");
  const avisado = useRef(false);

  useEffect(() => {
    if (p.aviso === "correccion" && !avisado.current) {
      avisado.current = true;
      aviso.mostrar("Enviamos tu corrección.");
    }
  }, [p.aviso, aviso]);

  // La variante «aprobada» muestra la rifa del ejemplo sin número de autorización (nivel «Verificada por Clover»).
  const rifa = variante === "aprobada" && carga.datos ? { ...carga.datos, autorizacion: undefined } : carga.datos;
  const cargando = variante === "cargando" || carga.estado === "cargando";
  const sinConexion = variante === "sin-conexion";
  const volver = () => router.navigate("/mis-rifas");

  if (carga.estado === "error" && !sinConexion) {
    return (
      <Pantalla cabecera={{ titulo: "Tu rifa", atras: volver }}>
        <ErrorCarga mensaje={carga.error} onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  if (cargando || !rifa) {
    return (
      <Pantalla cabecera={{ titulo: "Tu rifa", atras: volver }}>
        <EsqueletoRevision />
      </Pantalla>
    );
  }

  const deAprobada = ["aprobada", "hoja-publicar", "publicando", "error-publicar", "vista-previa"];
  const forzada = VISTAS.find((v) => v === variante) ?? (variante && deAprobada.includes(variante) ? "autorizada" : sinConexion ? "en-revision" : undefined);
  const vista: Vista = forzada ?? vistaDeRifa(rifa);
  const conObservaciones = forzada ? ["corregida", "radicada", "autorizada"].includes(forzada) : rifa.linea.some((h) => h.estado === "Con observaciones");
  const cierre = reglas ? cierreDeVentas(rifa, reglas) : null;

  const adelanto = adelantoDe(rifa, reglas);

  const publicar = async () => {
    setPublicando(true);
    setErrorPublicar(null);
    try {
      await repo.publicarRifa(rifa.id);
      setHoja(null);
      setPublicada(true);
    } catch (e) {
      // El servidor dice qué falta (por ejemplo, firmar el respaldo del premio).
      setErrorPublicar(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : SIN_PUBLICAR);
    } finally {
      setPublicando(false);
    }
  };
  const irAlPanel = () => router.replace({ pathname: "/rifa/[id]/panel", params: { id } });
  const soporte = () => {
    setHoja(null);
    router.push("/mensajes");
  };

  if (publicada) {
    return <Publicada rifa={rifa} onCerrar={volver} onPanel={irAlPanel} />;
  }

  const barra =
    vista === "observaciones" ? (
      <Boton texto="Corregir" variante="compra" bloque onPress={() => router.push({ pathname: "/crear-rifa/evidencias", params: { modo: "correccion", rifa: id } })} />
    ) : vista === "autorizada" ? (
      <Boton texto="Publicar rifa" bloque onPress={() => setHoja("publicar")} />
    ) : vista === "en-venta" ? (
      <Boton texto="Ver el panel de ventas" bloque onPress={irAlPanel} />
    ) : undefined;

  const cupo = inicio.datos?.cupo ?? null;
  const restantes = cupo ? cupo.maximo - cupo.usadas : null;

  return (
    <Pantalla
      cabecera={{ titulo: "Tu rifa", atras: volver, acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones" onPress={() => setHoja("menu")} /> }}
      accion={barra}
      onActualizar={carga.recargar}
      actualizando={carga.actualizando}
      encima={aviso.nodo}
    >
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <MiniaturaPremio lado={72} categoria={rifa.premio.categoria} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="h3" accessibilityRole="header">
            {rifa.titulo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Sortea el {formatearFecha(rifa.fechaSorteo)}
          </Texto>
        </View>
      </View>

      {sinConexion ? <AvisoSinRed texto="Sin conexión. Es el último estado que tenemos." onReintentar={carga.recargar} /> : null}

      <Estado rifa={rifa} vista={vista} onPrevia={() => setPrevia(true)} />

      <Seccion titulo="Cómo va">
        <Tarjeta>
          <Pasos pasos={armarPasos(rifa, vista, conObservaciones, cierre, () => setHoja("resolucion"))} />
        </Tarjeta>
      </Seccion>

      {vista === "autorizada" ? (
        <Seccion titulo="Lo que verán los compradores">
          <Garantias rifa={rifa} onResolucion={() => setHoja("resolucion")} />
        </Seccion>
      ) : null}

      <View style={{ gap: espacio[3] }}>
        <Lista>
          {adelanto > 0 ? <Fila
            icono="derechos-pagados"
            titulo={sinCortar(`Pagaste ${formatearPesos(adelantoDe(rifa, reglas))}`)}
            detalle={`${formatearFecha(rifa.enviada ?? rifa.creada)} · ${soloNumero(rifa.comprobanteDerechos ?? COMPROBANTE).replace(" ", "\u00A0")}`}
            etiqueta={`Pagaste ${formatearPesos(adelantoDe(rifa, reglas))}, ver el comprobante`}
            onPress={() => setHoja("comprobante")}
          /> : null}
          <Fila icono="mensajes" titulo="¿Dudas? Escríbenos" onPress={soporte} />
        </Lista>
        {vista === "en-revision" && restantes !== null && cupo ? (
          <Texto nivel="pie" tono="secundario">
            {restantes === 1
              ? `Te queda 1 rifa en ${cupo.mes}.`
              : restantes > 1
                ? `Te quedan ${restantes} rifas en ${cupo.mes}.`
                : `Ya usaste tus ${cupo.maximo} rifas de ${cupo.mes}.`}
          </Texto>
        ) : null}
      </View>

      <Hoja visible={hoja === "menu"} onCerrar={() => setHoja(null)} titulo="Tu rifa">
        <Lista suelta>
          <Fila
            icono="ojo"
            titulo="Ver cómo la verán"
            onPress={() => {
              setHoja(null);
              setPrevia(true);
            }}
          />
          {adelanto > 0 ? <Fila icono="derechos-pagados" titulo="Ver el comprobante" onPress={() => setHoja("comprobante")} /> : null}
          <Fila icono="mensajes" titulo="Escribir a soporte" onPress={soporte} />
        </Lista>
      </Hoja>

      <Hoja
        visible={hoja === "publicar"}
        onCerrar={() => {
          setHoja(null);
          setErrorPublicar(null);
        }}
        titulo={errorPublicar ? "No pudimos publicarla" : "¿Publicar tu rifa?"}
        accion={
          <>
            <Boton texto={publicando ? "Publicando…" : errorPublicar ? "Intentar de nuevo" : "Publicar ahora"} variante="compra" cargando={publicando} bloque onPress={() => void publicar()} />
            <Boton
              texto={errorPublicar ? "Ahora no" : "Todavía no"}
              variante="secundario"
              bloque
              onPress={() => {
                setHoja(null);
                setErrorPublicar(null);
              }}
            />
          </>
        }
      >
        {errorPublicar ? (
          <Texto accessibilityRole="alert">{errorPublicar}</Texto>
        ) : (
          <>
            <View>
              <FilaPago etiqueta="Boletos" valor={`${formatearCantidad(rifa.boletos)} a ${formatearPesos(rifa.precio)}`} />
              {cierre ? <FilaPago etiqueta="Cierran las ventas" valor={`${formatearFecha(cierre.fecha)} · ${cierre.hora}`} /> : null}
              <FilaPago etiqueta="Sorteo" valor={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`} />
              <FilaPago etiqueta="Con" valor={datosLoteria(rifa.loteria).nombre} linea={false} />
            </View>
            <Nota texto={rifa.autorizacion ? `Los compradores verán «5 garantías» con el número ${rifa.autorizacion}.` : `${SIN_AUTORIZACION} Los compradores verán «Verificada por Clover».`} />
            <Texto nivel="pie" tono="secundario">
              Saldrá en Descubrir y en Rifas, y se abren las ventas. Después de publicarla no puedes cambiar el premio, el precio ni la fecha.
            </Texto>
          </>
        )}
      </Hoja>

      <Hoja
        visible={hoja === "comprobante"}
        onCerrar={() => setHoja(null)}
        titulo="Comprobante"
        accion={
          <Boton
            texto="Descargar comprobante"
            icono="descargar"
            bloque
            onPress={() =>
              void Share.share({
                message: `Comprobante ${soloNumero(rifa.comprobanteDerechos ?? COMPROBANTE)} · Valor ${formatearPesos(adelantoDe(rifa, reglas))} · Fecha ${formatearFecha(rifa.enviada ?? rifa.creada)} · ${rifa.titulo}`,
              }).catch(() => undefined)
            }
          />
        }
      >
        <View>
          <FilaPago etiqueta="Pagaste" valor={formatearPesos(adelantoDe(rifa, reglas))} grande />
          <FilaPago etiqueta="Fecha" valor={formatearFecha(rifa.enviada ?? rifa.creada)} />
          <FilaPago etiqueta="Comprobante" valor={soloNumero(rifa.comprobanteDerechos ?? COMPROBANTE)} linea={false} />
        </View>
        <Texto nivel="pie" tono="secundario">
          {rifa.poliza?.modo === "propia" ? "Derechos de explotación y comisión de Clover." : "Derechos de explotación, comisión de Clover y póliza."}
        </Texto>
      </Hoja>

      <Hoja visible={hoja === "resolucion"} onCerrar={() => setHoja(null)} titulo="Autorización del operador" accion={<Boton texto="Entendido" bloque onPress={() => setHoja(null)} />}>
        <Texto nivel="h2">{rifa.autorizacion ?? RESOLUCION}</Texto>
        <Texto tono="secundario">El operador autorizó la rifa «{rifa.titulo}». El documento de la resolución lo entrega el operador (marcador).</Texto>
      </Hoja>

      <VistaPrevia visible={previa} onCerrar={() => setPrevia(false)} rifa={rifa} rifador={cuenta.datos ? `${cuenta.datos.nombre} · ${cuenta.datos.ciudad}` : null} />
    </Pantalla>
  );
}

/** El bloque que dice en qué va la rifa. */
function Estado({ rifa, vista, onPrevia }: { rifa: Rifa; vista: Vista; onPrevia: () => void }) {
  if (vista === "cerrada") {
    const motivo = [...rifa.linea].reverse().find((h) => h.nota)?.nota;
    return (
      <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
        <Texto nivel="h2" accessibilityRole="header">
          {rifa.estado === "Cancelada" ? "Esta rifa se canceló" : "Clover no aprobó tu rifa"}
        </Texto>
        {motivo ? <Texto>{motivo}</Texto> : null}
      </Tarjeta>
    );
  }
  if (vista === "observaciones") {
    const obs = [...rifa.linea].reverse().find((h) => h.estado === "Con observaciones");
    return (
      <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
          <Texto nivel="h2" accessibilityRole="header">
            Qué corregir
          </Texto>
        </View>
        <Texto>{obs?.nota ?? "La factura no se lee: no se distinguen el número ni la fecha. Sube el PDF original que te dio el vendedor."}{rifa.nivelGarantias === "verificada" ? "" : " Lo demás está bien y no tienes que pagar de nuevo."}</Texto>
        <Texto nivel="pie" tono="secundario">
          Equipo de Clover{obs ? ` · ${formatearFecha(obs.fecha)}` : ""}
        </Texto>
      </Tarjeta>
    );
  }
  if (vista === "autorizada" || vista === "en-venta") {
    const venta = vista === "en-venta";
    return (
      <Bloque tono="trebol" style={{ padding: 20, gap: espacio[2] }}>
        <Texto nivel="h1" accessibilityRole="header">
          {venta ? "Tu rifa está en venta" : rifa.autorizacion ? "El operador autorizó tu\u00A0rifa" : "Clover aprobó tu\u00A0rifa"}
        </Texto>
        <Texto nivel="cuerpoFuerte">{venta ? "Está publicada y ya se puede comprar." : "Ya puedes publicarla. Desde ese momento se puede comprar."}</Texto>
        <Enlace onPress={onPrevia}>Ver cómo la verán</Enlace>
      </Bloque>
    );
  }
  const textos: Record<"en-revision" | "corregida" | "radicada", { titulo: string; texto: string }> = {
    "en-revision": { titulo: "La estamos revisando", texto: `El equipo de Clover revisa tu identidad, el premio${rifa.nivelGarantias === "verificada" ? " y las evidencias" : ", las evidencias y la póliza"}. Si falta algo, te avisamos aquí y por correo.` },
    corregida: { titulo: "Recibimos tu corrección", texto: "La revisamos y te avisamos aquí y por correo." },
    radicada: { titulo: "Esperamos al operador", texto: "Clover presentó tu rifa al operador para que la autorice. Te avisamos apenas responda." },
  };
  const t = textos[vista];
  return (
    <Bloque tono="menta" style={{ padding: 20, gap: espacio[2] }}>
      <Texto nivel="h1" tono="verde" accessibilityRole="header">
        {t.titulo}
      </Texto>
      <Texto nivel="cuerpoFuerte" tono="verde">
        {t.texto}
      </Texto>
    </Bloque>
  );
}

/** Lo que se pagó por adelantado, con el mismo simulador de R8 (las reglas del ejemplo). */
function adelantoDe(r: Rifa, reglas: ReglasRifa | undefined): number {
  // Una «Verificada por Clover» se envía sin pagar nada: no hay comprobante que mostrar.
  if (!reglas || r.nivelGarantias === "verificada") return 0;
  return simular({ boletos: r.boletos, precio: r.precio, valorPremio: r.premio.valor, polizaPropia: r.poliza?.modo === "propia", porcentajes: reglas.porcentajes }).adelanto.total;
}

function fechaDe(linea: HitoRevision[], f: (h: HitoRevision) => boolean): string | undefined {
  const h = linea.find(f);
  return h ? formatearFecha(h.fecha) : undefined;
}

/** Los pasos de «Cómo va». Los del operador salen solo si la rifa va por ese camino. */
function armarPasos(r: Rifa, vista: Vista, conObs: boolean, cierreVentas: CierreVentas | null, onResolucion: () => void): Paso[] {
  const enviada = fechaDe(r.linea, (h) => h.nota === "Enviada") ?? formatearFecha(r.enviada ?? r.creada);
  const observada = fechaDe(r.linea, (h) => h.estado === "Con observaciones") ?? enviada;
  const corregida = fechaDe(r.linea, (h) => h.nota === "Corregida") ?? observada;
  const radicada = fechaDe(r.linea, (h) => h.estado === "Radicada");
  const autorizada = fechaDe(r.linea, (h) => h.estado === "Autorizada" || h.estado === "Aprobada");
  const enVenta = fechaDe(r.linea, (h) => h.estado === "En venta");
  const notaObs = r.linea.find((h) => h.estado === "Con observaciones")?.nota;
  // Coljuegos (A-01): el cierre lo da la rifa (día hábil anterior al sorteo); la app no lo calcula.
  const hasta = cierreVentas ? `, hasta el ${formatearFecha(cierreVentas.fecha)} a las ${cierreVentas.hora}` : "";

  const pasos: Paso[] = [{ titulo: "Enviada", estado: "hecho", fecha: enviada }];
  const aprobadaPendiente: Paso = { titulo: "Aprobada por Clover", estado: "pendiente" };
  const ventaPendiente: Paso = { titulo: "En venta", estado: "pendiente" };

  if (vista === "en-revision") {
    return [
      ...pasos,
      { titulo: "En revisión", estado: "actual", texto: `Desde el ${enviada}` },
      { ...aprobadaPendiente, texto: "Cuando la aprobemos, la publicas" },
      { ...ventaPendiente, texto: `Cuando la publiques${hasta}` },
    ];
  }
  if (vista === "cerrada") {
    const fin = r.linea.find((h) => h.estado === r.estado);
    return [...pasos, { titulo: r.estado === "Cancelada" ? "Cancelada" : "No aprobada", estado: "observacion", ...(fin ? { fecha: formatearFecha(fin.fecha) } : {}), ...(fin?.nota ? { texto: fin.nota } : {}) }];
  }
  if (vista === "observaciones") {
    return [
      ...pasos,
      { titulo: "En revisión", estado: "hecho", fecha: enviada },
      { titulo: "Con observaciones", estado: "observacion", fecha: observada, texto: "Corrige la factura para seguir" },
      aprobadaPendiente,
      ventaPendiente,
    ];
  }

  if (conObs) pasos.push({ titulo: "Con observaciones", estado: "hecho", fecha: `Resuelta el ${corregida}`, ...(notaObs ? { texto: notaObs } : {}) });
  if (vista === "corregida") {
    return [...pasos, { titulo: "Corregida", estado: "actual", fecha: corregida, texto: "La estamos revisando otra vez" }, aprobadaPendiente, ventaPendiente];
  }

  const conOperador = vista === "radicada" || Boolean(r.autorizacion);
  const finRevision = (conOperador ? radicada : autorizada) ?? corregida;
  pasos.push({ titulo: "En revisión", estado: "hecho", texto: `Terminó el ${finRevision}` });
  if (vista === "radicada") {
    return [
      ...pasos,
      { titulo: "Radicada ante el operador", estado: "actual", ...(radicada ? { fecha: radicada } : {}), texto: "Esperamos su respuesta" },
      { titulo: "Autorizada", estado: "pendiente", texto: "Recibes el número de autorización" },
      ventaPendiente,
    ];
  }
  if (conOperador) {
    pasos.push({ titulo: "Radicada ante el operador", estado: "hecho", ...(radicada ? { fecha: radicada } : {}) });
    pasos.push({
      titulo: "Autorizada",
      estado: "hecho",
      fecha: [autorizada, r.autorizacion].filter(Boolean).join(" · "),
      accion: <Enlace onPress={onResolucion}>Ver la resolución</Enlace>,
    });
  } else {
    pasos.push({ titulo: "Aprobada por Clover", estado: "hecho", ...(autorizada ? { fecha: autorizada } : {}) });
  }
  pasos.push(
    vista === "en-venta"
      ? { titulo: "En venta", estado: "actual", ...(enVenta ? { fecha: enVenta } : {}), texto: "Tu rifa está publicada y vendiendo" }
      : { titulo: "En venta", estado: "actual", texto: `Cuando la publiques${hasta}` },
  );
  return pasos;
}

/** Las garantías tal como las ven los compradores: cinco con número, o «Verificada por Clover» con su aclaración. */
function Garantias({ rifa, onResolucion }: { rifa: Rifa; onResolucion: () => void }) {
  const cinco = Boolean(rifa.autorizacion);
  const filas: { titulo: string; detalle?: string; icono: NombreIcono; onPress?: () => void }[] = [
    { titulo: "Rifador verificado", icono: "perfil" },
    { titulo: "Premio verificado", detalle: "Factura, serial y prueba de propiedad", icono: "premio" },
    ...(cinco ? [{ titulo: "Autorizada", detalle: rifa.autorizacion, icono: "autorizacion" as const, onPress: onResolucion }] : []),
    ...(rifa.poliza?.vigente ? [{ titulo: "Póliza vigente", detalle: soloNumero(rifa.poliza.numero ?? POLIZA_NUMERO), icono: "poliza" as const }] : []),
    ...(cinco ? [{ titulo: "Derechos pagados", detalle: soloNumero(rifa.comprobanteDerechos ?? COMPROBANTE), icono: "derechos-pagados" as const }] : []),
  ];
  return (
    <Tarjeta style={{ gap: espacio[1] }}>
      <SelloGarantias nivel={cinco ? "cinco" : "verificada"} resolucion={rifa.autorizacion} />
      <Lista suelta>
        {filas.map((f) => (
          <Fila key={f.titulo} {...f} />
        ))}
      </Lista>
      {cinco ? null : (
        <>
          <Separador />
          <View style={{ paddingTop: espacio[3] }}>
            <Nota texto={SIN_AUTORIZACION} />
          </View>
        </>
      )}
    </Tarjeta>
  );
}

/** Pantalla de éxito al publicar. */
function Publicada({ rifa, onCerrar, onPanel }: { rifa: Rifa; onCerrar: () => void; onPanel: () => void }) {
  return (
    <Pantalla
      cabecera={{ titulo: "", cerrar: onCerrar }}
      accion={
        <>
          <Boton
            texto="Compartir mi rifa"
            icono="compartir"
            bloque
            onPress={() => void Share.share({ message: rifa.enlace ? `${rifa.titulo} · https://${rifa.enlace.replace(/^https?:\/\//, "")}` : rifa.titulo }).catch(() => undefined)}
          />
          <Boton texto="Ver el panel de ventas" variante="secundario" bloque onPress={onPanel} />
        </>
      }
    >
      <View style={{ gap: espacio[3] }}>
        <Bloque tono="trebol" style={{ padding: 20, gap: espacio[2] }} accessibilityLiveRegion="polite">
          <Texto nivel="pieFuerte">Ya está en venta</Texto>
          <Texto nivel="h1" accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 40, lineHeight: 44 }}>
            Tu rifa está al aire
          </Texto>
          <Texto nivel="cuerpoFuerte">Compártela para que lleguen los primeros compradores.</Texto>
        </Bloque>
        <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} alt={rifa.titulo} style={[{ aspectRatio: undefined, height: 210 }, esquina.tarjeta]} />
        <View style={{ gap: 2, marginTop: espacio[1] }}>
          <Texto nivel="h2">{rifa.titulo}</Texto>
          <Texto nivel="pie" tono="secundario">
            {sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Sortea el {formatearFecha(rifa.fechaSorteo)}
          </Texto>
        </View>
      </View>
    </Pantalla>
  );
}

/** La rifa como la verán los compradores, a pantalla completa. */
function VistaPrevia({ visible, onCerrar, rifa, rifador }: { visible: boolean; onCerrar: () => void; rifa: Rifa; rifador: string | null }) {
  const zona = useSafeAreaInsets();
  const datos = [
    { rotulo: "Boleto", valor: formatearPesos(rifa.precio) },
    { rotulo: "Sorteo", valor: formatearFecha(rifa.fechaSorteo) },
    { rotulo: "Boletos", valor: formatearCantidad(rifa.boletos) },
  ];
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCerrar}>
      <View style={{ flex: 1, backgroundColor: claro.pagina }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 140 + zona.bottom }}>
          <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} alt={rifa.titulo} tamanoIcono={48} style={{ aspectRatio: undefined, height: 360, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} />
          <View style={{ padding: margen, paddingTop: espacio[4], gap: espacio[4] }}>
            <View style={{ gap: espacio[2] }}>
              <SelloGarantias nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} />
              <Texto nivel="h1" accessibilityRole="header">
                {rifa.titulo}
              </Texto>
              {rifador ? (
                <Texto nivel="pie" tono="secundario">
                  {rifador}
                </Texto>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 28, rowGap: espacio[3] }}>
              {datos.map((d) => (
                <View key={d.rotulo} accessible accessibilityLabel={`${d.rotulo}: ${d.valor}`}>
                  <Texto nivel="rotulo" tono="secundario">
                    {d.rotulo}
                  </Texto>
                  <Texto nivel="h3" accessibilityRole="text">
                    {sinCortar(d.valor)}
                  </Texto>
                </View>
              ))}
            </View>
            {rifa.autorizacion ? null : <Nota texto={SIN_AUTORIZACION} />}
            <LineaResponsable style={{ marginTop: espacio[3] }} />
          </View>
        </ScrollView>
        <View style={{ position: "absolute", top: zona.top + espacio[2], left: margen, right: margen, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <BotonIcono relleno icono="cerrar" etiqueta="Cerrar la vista previa" onPress={onCerrar} />
          <View style={{ backgroundColor: color.estructura, borderRadius: radio.pildora, paddingHorizontal: espacio[3], paddingVertical: 6 }}>
            <Texto nivel="rotulo" tono="sobreTinta">
              Vista previa
            </Texto>
          </View>
        </View>
        {/* No es `BarraAccion`: dentro de este Modal mediría el dock de la pantalla de atrás. */}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <Vidrio modo="claro" forma="bandeja" style={{ paddingTop: 14, paddingHorizontal: margen, paddingBottom: 14 + zona.bottom }}>
            <Boton texto="Volver a mi rifa" bloque onPress={onCerrar} />
          </Vidrio>
        </View>
      </View>
    </Modal>
  );
}

function EsqueletoRevision() {
  return (
    <View style={{ gap: espacio[4] }} accessibilityLabel="Cargando el estado de la revisión" accessibilityLiveRegion="polite">
      <Esqueleto alto={190} style={esquina.bloque} />
      <Esqueleto ancho={158} alto={24} style={{ marginTop: espacio[3] }} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <Esqueleto ancho={52} alto={52} style={esquina.celda} />
          <View style={{ flex: 1, gap: espacio[2] }}>
            <Esqueleto ancho="88%" alto={16} />
            <Esqueleto ancho="55%" alto={12} />
          </View>
        </View>
      ))}
    </View>
  );
}
