import type { ReactNode } from "react";
import { Cifra, Datos, Detalle, Pliegue, SeccionDetalle } from "@clover/ui-web";
import {
  aprobarCorreccionResultado, confirmarResultado, enviarReportePrevio, pedirConfirmacion, pedirNuevaCaptura, rechazarCorreccionResultado,
} from "@/acciones/operacion";
import { descartarLectura, fechaEstaBien, volverALeer } from "@/acciones/lectura";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { IdRifa, Loteria } from "@/datos/tipos/comun";
import type { LecturaSorteo } from "@/datos/tipos/lectura";
import type { DetalleSorteo, DudaSorteo, FaltaSorteo, FilaSorteo, FilaSorteoAleatorio, MomentoSorteoAleatorio, PestanaSorteos } from "@/datos/tipos/operacion";
import { MOTIVOS_CORRECCION, MOTIVOS_RECHAZO_CORRECCION } from "@/datos/tipos/operacion";
import { Historial, Razon } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, ColaVacia, DetalleVacio } from "@/locales/estados";
import { fecha, fechaCorta, fechaHora, hora, NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceQuieto, EnlaceTexto, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, type Filtro,
} from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { exigirPantalla } from "@/locales/sesion";
import { CampoNota, DialogoCapturar, DialogoPedirCorreccion, type DatosDelSorteo } from "@/locales/operacion/captura";
import {
  BotonAccion, BotonDecidir, CamposDelCambio, CamposEscritos, CasillaRevise, DialogoFecha, ErrorDecision, FormaDecision, OpcionesNumero,
} from "@/locales/operacion/decidir";
import { diaCorto, diaLargo, vence, venceLargo } from "@/locales/operacion/fechas-sorteo";
import {
  DialogoCopia, DosLecturas, FechaCambiada, FechaPorFirmar, FechaPropuesta, JugoOtroDia, Leyendo, LineaDelResultado, LoQueSigue, PorQueHayDuda, QuienDecide,
  ResultadoPosible,
} from "@/locales/operacion/lecturas";
import { ConducirSorteo } from "@/locales/operacion/ConducirSorteo";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { esHoy, ESTADO_RIFA, Etiq, EtiquetaEstado, minuscula, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import {
  BoletoGrande, BoleteriaCierre, Calendario, corta, Correccion, DialogoEvidencia, DosFuentes, Flecha, larga, LineaDeTiempo, MasDelSorteo, NuevaFecha, QuienPuede, ResultadoSorteo,
} from "@/locales/operacion/sorteos";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { DialogosPedido } from "@/locales/servidor/DialogosPedido";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";

export const metadata = { title: "Sorteos" };

const RUTA = "/sorteos";
const diaSiguiente = (iso: string) => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
/** Se quedan al buscar y al filtrar. */
const CONSERVAR = ["pestana", "mes", "dia"];
const LOT_CORTA = (l: Loteria) => NOMBRE_LOTERIA[l].replace(/^Lotería del? /, "");

const FILTROS: Filtro[] = [
  {
    nombre: "loteria",
    etiqueta: "Lotería",
    opciones: [{ valor: "", texto: "Todas" }, ...Object.entries(NOMBRE_LOTERIA).map(([valor, texto]) => ({ valor, texto }))],
  },
];

const MOMENTO_ALEATORIO: Record<MomentoSorteoAleatorio, string> = {
  por_armar: "por armar", armado_1: "armado 1 de 2", armado: "armado", esperando: "esperando el número",
  resultado: "resultado y acta", falla: "falla, sin respuesta", suspendido: "suspendido", detenido: "detenido",
};

const DUDA: Record<DudaSorteo, string> = {
  no_coinciden: "No coinciden", una_fuente: "Falta una fuente", sin_lectura: "Escribir a mano", otro_dia: "Jugó otro día", por_confirmar: "Falta otra persona",
};
/** «Daniel Cárdenas» → «D. Cárdenas». */
const abreviado = (nombre: string) => nombre.replace(/^(\S)\S* (?=\S)/, "$1. ");

/** Derecha de la fila: el plazo o el avance, y qué se espera. */
function datoDeFila(f: FilaSorteo, ahora: string): [string, string] {
  const x = f.falta;
  if (f.cambioFecha === "espera_firma") return ["1 de 2", "Cambio de fecha"];
  if (f.cambioFecha === "por_decidir") return ["Cambia de día", "Es festivo"];
  if (x.tipo === "cierre_ventas" && f.vendidos !== undefined) return [`${numero(f.vendidos)} de ${numero(f.boletos)}`, f.cambioFecha === "cambiada" ? "Fecha cambiada" : "En venta"];
  switch (x.tipo) {
    case "decidir":
      return ["Hay una duda", DUDA[x.duda]];
    case "leyendo":
      return ["Ya jugó", "Leyendo las fuentes"];
    case "confirmar":
      return [corta(x.antes, ahora), "Por confirmar"];
    case "reporte_previo":
      return [corta(x.antes, ahora), "Reporte previo"];
    case "sorteo":
      return [corta(x.a, ahora), "Juega"];
    case "capturar_fuentes":
      return [x.faltan.length === 2 ? "2 fuentes" : `Fuente ${x.faltan[0]}`, "Por capturar"];
    case "correccion":
      return [`${x.aprobacion} de 2`, "Corrección"];
    case "reprogramar":
      return [{ esperando: "Sin ganador", aprobada: "Fecha aprobada", negada: "Fecha negada" }[x.respuesta], "Se reprograma"];
    case "cierre_ventas":
      return [corta(f.sorteo, ahora), `Cierra ${esHoy(x.a, ahora) ? `hoy ${hora(x.a)}` : fechaCorta(x.a).slice(0, 5)}`];
    case "nada":
      return f.confirmado ? [f.confirmado.numero, `Confirmó ${abreviado(f.confirmado.quien)}`] : ["Confirmado", f.estado === "sorteada" ? "Pasó a Entregas" : ESTADO_RIFA[f.estado].texto];
  }
}

/** «Verificada por Clover» o «Con autorización»: de eso depende cuántas personas mueven la fecha. */
const NivelRifa = ({ conAutorizacion }: { conAutorizacion: boolean }) =>
  conAutorizacion ? <Etiq texto="Con autorización" icono="autorizacion" /> : <Etiq texto="Verificada por Clover" tono="exito" icono="verificado" />;

const correccionAbierta = (d: DetalleSorteo) => !!d.correccion && !d.correccion.doble.segunda && !d.correccion.doble.rechazo;

function Etiquetas({ d }: { d: DetalleSorteo }) {
  const r = d.reprogramacion;
  if (correccionAbierta(d)) {
    return (
      <>
        <Etiq texto="Corrección 1 de 2" tono="activa" />
        <Etiq texto="Entrega en pausa" icono="pausa" />
      </>
    );
  }
  if (r) {
    return (
      <>
        <Etiq texto="Se reprograma" tono="activa" />
        {!r.respuesta ? (
          <Etiq texto="Esperando al operador" />
        ) : r.respuesta.tipo === "aprobada" ? (
          <Etiq texto="Fecha aprobada" tono="exito" icono="check" />
        ) : (
          <Etiq texto="Fecha negada" tono="alerta" icono="cerrar" />
        )}
      </>
    );
  }
  const f = d.fecha;
  if (f?.pedido || (f?.propuesta && d.falta.tipo !== "decidir")) {
    return (
      <>
        {f.pedido ? <Etiq texto="Falta la segunda firma" tono="activa" icono="firma" /> : <Etiq texto="Cambia de día" tono="alerta" icono="fecha" />}
        <NivelRifa conAutorizacion={f.conAutorizacion} />
      </>
    );
  }
  switch (d.falta.tipo) {
    case "decidir":
      return (
        <>
          <Etiq texto="Hay una duda" tono="alerta" icono="alerta" />
          {d.coinciden && <Etiq texto="Las 2 fuentes coinciden" tono="exito" icono="check" />}
          {d.falta.duda === "por_confirmar" && <Etiq texto="Falta otra persona" tono="activa" />}
        </>
      );
    case "leyendo":
      return (
        <>
          <Etiq texto="Ya jugó" />
          <Etiq texto="Clover está leyendo" tono="activa" icono="reloj" />
        </>
      );
    case "confirmar":
      return (
        <>
          <Etiq texto="Resultado por confirmar" tono="activa" />
          {d.coinciden === false ? <Etiq texto="Las fuentes no coinciden" tono="alerta" icono="cerrar" /> : d.coinciden && <Etiq texto="Las 2 fuentes coinciden" tono="exito" icono="check" />}
        </>
      );
    case "reporte_previo":
      return (
        <>
          <Etiq texto="Ventas cerradas" />
          <Etiq texto="Falta el reporte previo" tono="activa" />
        </>
      );
    case "sorteo":
      return (
        <>
          <Etiq texto="Ventas cerradas" />
          <Etiq texto="Reporte enviado" tono="exito" icono="check" />
        </>
      );
    case "capturar_fuentes":
      return (
        <>
          <Etiq texto="Ya jugó" />
          <Etiq texto={d.falta.faltan.length === 2 ? "Faltan las 2 fuentes" : `Falta la fuente ${d.falta.faltan[0]}`} tono="activa" />
        </>
      );
    case "cierre_ventas":
      return f && fechaMovida(d) ? (
        <>
          <Etiq texto="Fecha cambiada" tono="exito" icono="check" />
          <NivelRifa conAutorizacion={f.conAutorizacion} />
        </>
      ) : (
        <Etiq texto="A la venta" tono="exito" icono="check" />
      );
    default:
      return (
        <>
          <Etiq texto={d.confirmado?.deClover ? "Confirmado por Clover" : "Resultado confirmado"} tono="exito" icono="check" />
          {d.confirmado?.deClover && <Etiq texto="Nadie tuvo que escribir nada" />}
          {d.correccion && <Etiq texto={d.correccion.doble.segunda ? "Corregido" : "Corrección rechazada"} />}
          {d.estado !== "sorteada" && <EtiquetaEstado estado={d.estado} />}
        </>
      );
  }
}

/** Ya se movió y todavía no juega. */
const fechaMovida = (d: DetalleSorteo) => Boolean(d.fecha?.cambios[0]?.despues) && !d.fecha?.propuesta && !d.fecha?.pedido && ["cierre_ventas", "reporte_previo", "sorteo"].includes(d.falta.tipo);

function venceDe(d: DetalleSorteo, ahora: string): { etiqueta: string; valor: string } {
  const cierre = d.fecha?.cierre;
  if (d.fecha?.pedido) return { etiqueta: "Firmar antes de", valor: vence(cierre && cierre > ahora ? cierre : d.fecha.pedido.antes) };
  if (d.falta.tipo === "decidir") return d.falta.antes ? { etiqueta: "Decidir antes de", valor: corta(d.falta.antes, ahora) } : { etiqueta: "Jugó", valor: corta(d.sorteo, ahora) };
  if (d.fecha?.propuesta && cierre) return { etiqueta: new Date(cierre) > new Date(ahora) ? "Cierra la venta" : "Cerró la venta", valor: vence(cierre) };
  if (fechaMovida(d)) return { etiqueta: "Se sortea el", valor: vence(d.sorteo) };
  if (d.falta.tipo === "nada" && d.confirmadoEn) return { etiqueta: "Confirmado", valor: larga(d.confirmadoEn, ahora) };
  if (d.correccion && correccionAbierta(d)) return { etiqueta: "Pedida", valor: corta(d.correccion.doble.primera.cuando, ahora) };
  const f: FaltaSorteo = d.falta;
  if (f.tipo === "confirmar") return { etiqueta: "Confirmar antes de", valor: corta(f.antes, ahora) };
  if (f.tipo === "reporte_previo") return { etiqueta: "Reporte antes de", valor: corta(f.antes, ahora) };
  return new Date(d.sorteo) > new Date(ahora) ? { etiqueta: "Juega", valor: larga(d.sorteo, ahora) } : { etiqueta: "Jugó", valor: corta(d.sorteo, ahora) };
}

function NumeroAleatorio({ filas }: { filas: FilaSorteoAleatorio[] }) {
  return (
    <section className="pn-tarjeta" aria-labelledby="a6-aleatorio">
      <div className="pn-tarjeta__cabeza pn-aleatorios__cabeza">
        <h2 className="cl-h3" id="a6-aleatorio">
          Con número aleatorio
        </h2>
        <Icono nombre="azar" />
      </div>
      <ul className="pn-aleatorios" role="list">
        {filas.map((x) => (
          <li key={x.id}>
            <EnlaceQuieto href={`${RUTA}?id=${x.id}`}>
              <b>{hora(x.sorteo)}</b>
              <span>
                <span>{x.nombre}</span>
                <small>
                  {x.id} · {MOMENTO_ALEATORIO[x.momento]}
                </small>
              </span>
              <Icono nombre="adelante" tam={16} />
            </EnlaceQuieto>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A la venta o recién cerrada: cuántos boletos se han vendido y cómo se gana. */
function Vendidos({ d, ahora }: { d: DetalleSorteo; ahora: string }) {
  const dias = Math.round((Date.parse(`${d.sorteo.slice(0, 10)}T00:00:00Z`) - Date.parse(`${ahora.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  const enVenta = d.falta.tipo === "cierre_ventas";
  return (
    <SeccionDetalle>
      <Cifra
        etiqueta="Boletos vendidos"
        valor={`${numero(d.vendidos)} de ${numero(d.boletos)}`}
        detalle={enVenta ? (dias === 1 ? "Falta 1 día para el sorteo" : `Quedan ${dias} días para el sorteo`) : `Gana el que coincida con ${minuscula(d.tamano.regla)}`}
        {...(enVenta ? { medida: { valor: (d.vendidos / d.boletos) * 100, limite: 100, cumple: true } } : {})}
      />
    </SeccionDetalle>
  );
}

/** Qué puede elegir la persona y si hace falta que escriba. */
function eleccionDe(d: DetalleSorteo, l: LecturaSorteo) {
  const distintas = new Set(l.opciones.map((o) => `${o.numero}-${o.serie}`)).size;
  const deOtra = l.duda === "por_confirmar";
  // Con una sola lectura no se confirma: la persona mira la fuente que falta.
  const escribe = !deOtra && !(d.fuentes[1] && d.fuentes[2]);
  const elige = !escribe && (distintas > 1 || deOtra);
  const primera = String(l.opciones[0]?.fuente ?? "escribir");
  // Lo que escribió una persona es lo que falta confirmar.
  const escrita = l.opciones.find((o) => o.numero === l.escrita?.premio.numero && o.serie === l.escrita.premio.serie);
  return { escribe, elige, inicial: escribe ? "escribir" : deOtra && escrita ? String(escrita.fuente) : primera };
}

/** Lo que se decide en una duda: los días, el número y lo que la persona ve. */
function CuerpoDeLaDuda({ d, l, ahora, yo, hrefCopia }: { d: DetalleSorteo; l: LecturaSorteo; ahora: string; yo: string; hrefCopia: (lectura: string) => string }) {
  const { escribe, elige } = eleccionDe(d, l);
  const vistas = new Set<string>();
  const opciones = l.opciones
    .filter((o) => !vistas.has(`${o.numero}-${o.serie}`) && vistas.add(`${o.numero}-${o.serie}`))
    .map((o) => {
      const pagina = d.fuentes[o.fuente === 2 ? 2 : 1];
      const leida = pagina?.deClover && o.fuente !== 3;
      return { valor: String(o.fuente), numero: o.numero, titulo: leida ? `El de ${pagina.tipo}` : `El que escribió ${l.escrita ? NOMBRE_PERSONA[l.escrita.quien] : "una persona"}` };
    });
  const falta = l.fuentes.find((f) => !d.fuentes[f.fuente]);
  const nadie = !d.fuentes[1] && !d.fuentes[2];
  return (
    <>
      <SeccionDetalle>
        <PorQueHayDuda d={d} l={l} />
        <JugoOtroDia d={d} l={l} />
      </SeccionDetalle>
      {!escribe && !elige && <ResultadoPosible d={d} l={l} />}
      {!(nadie && escribe) && <DosLecturas d={d} l={l} ahora={ahora} href={hrefCopia} />}
      {elige && (
        <SeccionDetalle titulo="¿Cuál es el número?">
          <OpcionesNumero opciones={opciones} {...(l.puede ? { ninguno: opciones.length === 2 ? "Ninguno de los dos" : opciones.length === 1 ? "No es ese" : "Ninguno de estos" } : {})} />
          {l.puede && (
            <>
              <CasillaRevise texto={l.duda === "por_confirmar" ? "Abrí la evidencia y la comparé con el video del sorteo." : "Abrí las dos copias y comparé con el video del sorteo."} />
              <CamposEscritos soloSi />
            </>
          )}
        </SeccionDetalle>
      )}
      {escribe &&
        l.puede &&
        (nadie ? (
          <SeccionDetalle titulo="Escribe el resultado">
            <CamposEscritos fecha={d.sorteo.slice(0, 10)} />
          </SeccionDetalle>
        ) : (
          falta && (
            <SeccionDetalle titulo={`Lo que ves tú en la fuente ${falta.fuente}`}>
              <CamposEscritos origen={falta.nombre} {...(falta.pagina ? { pagina: falta.pagina } : {})} />
            </SeccionDetalle>
          )
        ))}
      {l.jugoEl && l.puede && (
        <SeccionDetalle>
          <CamposDelCambio motivo={`La ${NOMBRE_LOTERIA[d.loteria]} jugó el ${diaCorto(l.jugoEl)}`} />
        </SeccionDetalle>
      )}
      {nadie && escribe ? <LoQueSigue l={l} yo={yo} /> : <QuienDecide d={d} l={l} />}
    </>
  );
}

/**
 * A6 · Sorteos. ?id=RF-00139 (por confirmar) · ?id=RF-00168 (corrección) · ?id=RF-00163 (hoy) · ?id de una rifa con número aleatorio: la cabina.
 * ?accion=confirmar | pedir-confirmacion | nueva-captura | capturar-1 | capturar-2 | reporte-previo | pedir-correccion | aprobar-correccion |
 * rechazar-correccion | evidencia (con `fuente=1|2` y `de=correccion`) | copia (con `lectura`) | cambiar-fecha | firmar-fecha | rechazar-fecha.
 */
export default async function Sorteos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A6", "sorteos.ver");
  const repo = obtenerRepositorio();
  const ahora = sesion.ahora;
  const accion = param(p, "accion");
  const conApi = fuenteDeDatos() === "api";
  const equipo = await repo.equipo();
  // Quien no está en la lista fija del panel llega por su nombre.
  const roles = Object.fromEntries(equipo.flatMap((x) => [[x.clave, x.rol], [x.nombre, x.rol]]));

  // TA1: una rifa con sorteo por número aleatorio se conduce en su propia vista (sin cola).
  const idPedido = param(p, "id");
  if (idPedido && /^RF-\d{5}$/.test(idPedido)) {
    const aleatorio = await repo.detalleSorteoAleatorio(token, idPedido as IdRifa);
    if (aleatorio) {
      const otra = conApi ? await repo.reprogramacionAzar(token, aleatorio.id) : null;
      const conOtraFecha = otra?.ok && (otra.valor.abierta || otra.valor.filas.length > 0);
      return <ConducirSorteo {...(conOtraFecha ? { hrefReprogramar: `/sorteos/reprogramar?id=${aleatorio.id}`, ...(otra.valor.abierta ? {} : { textoReprogramar: "Ver el cambio de fecha" }) } : {})} d={aleatorio} ahora={ahora} persona={sesion.persona} ruta={`${RUTA}?id=${aleatorio.id}`} roles={roles} {...(accion ? { accion } : {})} />;
    }
  }

  const pestana = (param(p, "pestana") ?? "pendientes") as PestanaSorteos;
  const dia = param(p, "dia");
  const filtroBase = {
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "loteria") ? { loteria: param(p, "loteria") as Loteria } : {}),
  };
  const [parametros, aleatorios, cola, pendientes, cal] = await Promise.all([
    repo.parametros(),
    repo.sorteosAleatorios(token),
    repo.colaSorteos(token, { ...filtroBase, pestana, pagina: Number(param(p, "pagina") ?? 1) }),
    repo.colaSorteos(token, { pestana: "pendientes", porPagina: 200 }),
    repo.calendarioSorteos(token, param(p, "mes") ?? ahora.slice(0, 7)),
  ]);
  let filas: FilaSorteo[] = cola.elementos;
  if (dia) {
    const todas = await Promise.all((["pendientes", "proximos", "confirmados"] as const).map((x) => repo.colaSorteos(token, { ...filtroBase, pestana: x, porPagina: 200 })));
    const vistos = new Set<string>();
    filas = todas.flatMap((c) => c.elementos).filter((f) => f.sorteo.startsWith(dia) && !vistos.has(f.id) && vistos.add(f.id));
  }
  const id = idPedido ?? filas[0]?.id;
  const d = id ? await repo.detalleSorteo(token, id as IdRifa) : null;
  const r = cola.resumen;
  const total = dia ? filas.length : cola.total;

  const con = (a: string, mas: Record<string, string> = {}) => urlCon(RUTA, p, { id: d?.id, accion: a, fuente: undefined, de: undefined, lectura: undefined, ...mas });
  const volver = urlCon(RUTA, p, { accion: undefined, fuente: undefined, de: undefined, lectura: undefined });
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const confirmar = ofrece("confirmar");
  const pedirConf = ofrece("pedir_confirmacion");
  const nueva = ofrece("pedir_nueva_captura");
  const reporte = ofrece("enviar_reporte_previo");
  const pedirCorr = ofrece("pedir_correccion");
  const aprobarCorr = ofrece("aprobar_correccion");
  const rechazarCorr = ofrece("rechazar_correccion");
  const capturas = ([1, 2] as const).flatMap((n) => {
    const a = ofrece(`capturar_fuente_${n}`);
    return a ? [{ n, bloqueo: a.bloqueo }] : [];
  });
  const aQuienPedir = (d?.aQuienPedir ?? d?.separacion.puedenConfirmar.map((x) => ({ id: x as string, nombre: NOMBRE_PERSONA[x] })) ?? [])
    // A quien ya se le pidió no se le pide dos veces.
    .filter((x) => x.nombre !== d?.pedidoConfirmacion?.a);
  const fuenteFalla = 2;
  const capturan = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("sorteos.capturar") && x.clave !== d?.separacion.aprobo.quien);

  // Lo más urgente de la cola, siempre a la vista: «Confirmar antes de 12:00».
  const urgente = pendientes.elementos.flatMap((f) => (f.falta.tipo === "confirmar" ? [f.falta.antes] : [])).sort()[0];
  const duda = pendientes.elementos.flatMap((f) => (f.falta.tipo === "decidir" && f.falta.antes ? [f.falta.antes] : [])).sort()[0];
  const plazo = (x: string) => (esHoy(x, ahora) || x.slice(0, 10) === diaSiguiente(ahora) ? `las ${hora(x)}` : fechaCorta(x));
  const marca: { texto: string; icono: "reloj" | "fecha" | "firma" } | undefined = duda
    ? { texto: `Decidir antes de ${plazo(duda)}`, icono: "reloj" }
    : urgente
      ? { texto: `${r.porConfirmar > 1 ? `${r.porConfirmar} por confirmar` : "Confirmar"} antes de ${esHoy(urgente, ahora) ? hora(urgente) : fechaCorta(urgente)}`, icono: "reloj" }
      : r.esperanFirma
        ? { texto: r.esperanFirma === 1 ? "1 de 2 firmas" : `${r.esperanFirma} esperan firma`, icono: "firma" }
        : r.cambianDeDia
          ? { texto: r.cambianDeDia === 1 ? "1 cambia de día" : `${r.cambianDeDia} cambian de día`, icono: "fecha" }
          : undefined;
  const correcciones = filas.filter((f) => f.enCorreccion).length;

  const l = d?.lectura;
  const f = d?.fecha;
  const hrefCopia = (lectura: string) => con("copia", { lectura });
  const permisos = PERMISOS_POR_ROL[sesion.persona.rol];
  const ofreceLeer = permisos.includes("sorteos.confirmar");
  const abrirEntrega =
    d?.confirmado && d.ganador && d.ganador.vendido !== false && permisos.includes("entregas.ver") ? (
      <BotonEnlace tono="aprobar" href={`/entregas?id=${d.id}`}>
        Abrir la entrega
      </BotonEnlace>
    ) : null;
  const enDuda = Boolean(d && l && d.falta.tipo === "decidir");
  const cambiarFecha = f?.puede ? (
    <BotonEnlace icono="fecha" href={con("cambiar-fecha")} scroll={false}>
      Cambiar la fecha
    </BotonEnlace>
  ) : null;

  const barra = (() => {
    if (!d) return null;
    const deNuevo = { id: d.id, volver };
    if (f?.pedido) {
      const { puedesFirmar, puedesRechazar, razon } = f.pedido;
      return (
        <BarraDecision responsable="Si la rifa tiene autorización, el cambio lleva acto y dos firmas." notas={!puedesFirmar && razon && <Razon id="s-firma-razon">{razon}</Razon>}>
          {puedesRechazar && (
            <BotonEnlace href={con("pedido-no")} scroll={false}>
              Rechazar
            </BotonEnlace>
          )}
          {puedesFirmar ? (
            <BotonEnlace tono="aprobar" href={con("pedido-si")} scroll={false}>
              Firmar el cambio
            </BotonEnlace>
          ) : (
            <BotonConCandado id="s-firma">Firmar el cambio</BotonConCandado>
          )}
        </BarraDecision>
      );
    }
    if (enDuda && l) {
      const lee = l.fuentes.some((x) => x.leeSola);
      const { escribe } = eleccionDe(d, l);
      const nadie = !d.fuentes[1] && !d.fuentes[2];
      const aprobo = l.aprobaron[0];
      return (
        <BarraDecision
          responsable={
            l.jugoEl
              ? `Las ventas ya habían cerrado el ${diaCorto(d.cierreVentas)}: nadie compró después.`
              : nadie && aprobo
                ? `${aprobo} aprobó la rifa: no puede escribir ni confirmar.`
                : nadie && escribe
                  ? "Lo confirma otra persona."
                  : escribe
                  ? "Si no coincide, lo confirma otra persona."
                  : "Al confirmar avisamos a quien ganó y a los compradores."
          }
          campo={l.puede && <ErrorDecision />}
          notas={l.razon && <Razon id="s-decidir-razon">{l.razon}</Razon>}
        >
          {l.puede && l.jugoEl && (d.fuentes[1]?.deClover || d.fuentes[2]?.deClover) && (
            <BotonAccion accion={descartarLectura} datos={deNuevo}>
              No es este sorteo
            </BotonAccion>
          )}
          {l.puede && lee && !l.jugoEl && (
            <BotonAccion accion={volverALeer} datos={deNuevo}>
              {escribe ? "Volver a leer las fuentes" : "Esperar otra lectura"}
            </BotonAccion>
          )}
          {pedirConf && aQuienPedir.length > 0 && l.duda === "por_confirmar" && !l.puede && (
            <BotonEnlace {...(d.pedidoConfirmacion ? {} : { tono: "negro" as const })} href={con("pedir-confirmacion")} scroll={false}>
              {d.pedidoConfirmacion ? "Pedírselo a otra persona" : "Pedir que lo confirmen"}
            </BotonEnlace>
          )}
          {l.puede ? <BotonDecidir {...(l.jugoEl ? { alDia: diaCorto(l.jugoEl) } : {})} /> : <BotonConCandado id="s-decidir">Confirmar</BotonConCandado>}
        </BarraDecision>
      );
    }
    if (f?.propuesta) {
      return (
        <BarraDecision responsable="Clover propone la fecha. La cambia una persona." notas={!f.puede && f.razon && <Razon id="s-fecha-razon">{f.razon}</Razon>}>
          {f.puede ? (
            <>
              <BotonAccion accion={fechaEstaBien} datos={deNuevo}>
                La fecha está bien
              </BotonAccion>
              <BotonEnlace tono="aprobar" href={con("cambiar-fecha")} scroll={false}>
                {f.conAutorizacion ? "Pedir el cambio" : "Cambiar la fecha"}
              </BotonEnlace>
            </>
          ) : (
            <BotonConCandado id="s-fecha">Cambiar la fecha</BotonConCandado>
          )}
        </BarraDecision>
      );
    }
    if (aprobarCorr || rechazarCorr) {
      const b = aprobarCorr?.bloqueo ?? rechazarCorr?.bloqueo;
      return (
        <BarraDecision responsable={b ? "Falta la segunda aprobación." : "Puedes dar la segunda aprobación."} notas={b && <Razon id="s-corr-razon">{b.texto}</Razon>}>
          {rechazarCorr &&
            (rechazarCorr.bloqueo ? (
              <BotonConCandado id="s-corr">Rechazar</BotonConCandado>
            ) : (
              <BotonEnlace tono="rechazar" href={con("rechazar-correccion")} scroll={false}>
                Rechazar
              </BotonEnlace>
            ))}
          {aprobarCorr &&
            (aprobarCorr.bloqueo ? (
              <BotonConCandado id="s-corr">Dar la segunda aprobación</BotonConCandado>
            ) : (
              <BotonEnlace tono="aprobar" href={con("aprobar-correccion")} scroll={false}>
                Dar la segunda aprobación
              </BotonEnlace>
            ))}
        </BarraDecision>
      );
    }
    if (confirmar || pedirConf) {
      const noCoincide = d.coinciden === false;
      return (
        <BarraDecision
          responsable={noCoincide || confirmar?.bloqueo ? undefined : !confirmar ? "Confirma alguien que no aprobó la rifa ni capturó una fuente." : "No aprobaste esta rifa ni capturaste una fuente."}
          notas={confirmar?.bloqueo && <Razon id="s-confirmar-razon">{confirmar.bloqueo.texto}</Razon>}
        >
          {capturas
            .filter((c) => !c.bloqueo)
            .map((c) => (
              <BotonEnlace key={c.n} href={con(`capturar-${c.n}`)} scroll={false} {...(d.pedidoNuevaCaptura?.fuente === c.n ? { tono: "negro" as const } : {})}>
                {d.fuentes[c.n] ? "Capturar de nuevo la fuente" : "Capturar la fuente"} {c.n}
              </BotonEnlace>
            ))}
          {nueva && !d.pedidoNuevaCaptura && (
            <BotonEnlace href={con("nueva-captura")} scroll={false} {...(noCoincide ? { tono: "negro" as const } : {})}>
              Pedir nueva captura
            </BotonEnlace>
          )}
          {pedirConf && aQuienPedir.length > 0 && (
            <BotonEnlace {...((!confirmar || confirmar.bloqueo) && !d.pedidoConfirmacion ? { tono: "negro" as const } : {})} href={con("pedir-confirmacion")} scroll={false}>
              {d.pedidoConfirmacion ? "Pedírselo a otra persona" : "Pedir que lo confirmen"}
            </BotonEnlace>
          )}
          {confirmar &&
            (confirmar.bloqueo ? (
              <BotonConCandado id="s-confirmar">Confirmar</BotonConCandado>
            ) : (
              <BotonEnlace tono="aprobar" href={con("confirmar")} scroll={false}>
                Confirmar el resultado
              </BotonEnlace>
            ))}
        </BarraDecision>
      );
    }
    if (reporte) {
      return (
        <BarraDecision responsable={d.falta.tipo === "cierre_ventas" ? "Nada que decidir todavía." : "Lleva la lista de boletos y compradores al operador."} notas={reporte.bloqueo && <Razon id="s-reporte-razon">{reporte.bloqueo.texto}</Razon>}>
          {reporte.bloqueo ? (
            <BotonConCandado id="s-reporte">Enviar el reporte previo</BotonConCandado>
          ) : (
            <BotonEnlace tono="negro" href={con("reporte-previo")} scroll={false}>
              Enviar el reporte previo
            </BotonEnlace>
          )}
          {cambiarFecha}
        </BarraDecision>
      );
    }
    if (capturas.length > 0) {
      const razones = [...new Set(capturas.flatMap((c) => (c.bloqueo ? [c.bloqueo.texto] : [])))];
      return (
        <BarraDecision
          responsable="Dos personas distintas capturan el resultado, cada una por su lado."
          notas={razones.length > 0 && <Razon id="s-captura-razon">{razones.join(" ")}</Razon>}
        >
          {capturas.map((c, i) =>
            c.bloqueo ? (
              <BotonConCandado key={c.n} id="s-captura">
                Capturar la fuente {c.n}
              </BotonConCandado>
            ) : (
              <BotonEnlace key={c.n} tono={capturas.slice(0, i).some((x) => !x.bloqueo) ? "blanco" : "negro"} href={con(`capturar-${c.n}`)} scroll={false}>
                Capturar la fuente {c.n}
              </BotonEnlace>
            ),
          )}
        </BarraDecision>
      );
    }
    if (pedirCorr) {
      return (
        <BarraDecision responsable={d.confirmado ? "Corregirlo pide dos aprobaciones, como hoy." : "Corregir este resultado pide doble aprobación."} notas={pedirCorr.bloqueo && <Razon id="s-pedir-corr-razon">{pedirCorr.bloqueo.texto}</Razon>}>
          {pedirCorr.bloqueo ? (
            <BotonConCandado id="s-pedir-corr">Pedir una corrección</BotonConCandado>
          ) : (
            <BotonEnlace href={con("pedir-correccion")} scroll={false}>
              {d.confirmado ? "Corregir el resultado" : "Pedir una corrección"}
            </BotonEnlace>
          )}
          {abrirEntrega}
        </BarraDecision>
      );
    }
    if (d.falta.tipo === "sorteo") {
      // El reporte ya salió: quien va a capturar ve su botón, que se abre cuando juegue la lotería.
      const { fuente1, fuente2 } = d.separacion.asignados;
      const mia = fuente1 === sesion.persona.clave ? 1 : fuente2 === sesion.persona.clave ? 2 : undefined;
      const cuando = `${esHoy(d.sorteo, ahora) ? "hoy" : `el ${fecha(d.sorteo)}`} a las ${hora(d.sorteo)}`;
      return (
        <BarraDecision responsable={mia ? "El reporte previo ya le llegó al operador." : `Las fuentes se capturan desde ${cuando}.`} notas={mia && <Razon id="s-espera-razon">Se abre {cuando}, cuando juegue la lotería.</Razon>}>
          {mia && <BotonConCandado id="s-espera">Capturar la fuente {mia}</BotonConCandado>}
          {cambiarFecha}
        </BarraDecision>
      );
    }
    if (abrirEntrega) return <BarraDecision responsable="Corregirlo pide dos aprobaciones, como hoy.">{abrirEntrega}</BarraDecision>;
    if (d.falta.tipo === "leyendo") {
      return (
        <BarraDecision responsable="Si las dos páginas dicen lo mismo, Clover confirma sola.">
          {l?.fuentes.some((x) => x.leeSola) && ofreceLeer && (
            <BotonAccion accion={volverALeer} datos={deNuevo}>
              Leer ahora
            </BotonAccion>
          )}
        </BarraDecision>
      );
    }
    return d.falta.tipo === "cierre_ventas" ? (
      <BarraDecision responsable={fechaMovida(d) ? "Si la lotería vuelve a cambiar, se puede mover otra vez." : "Nada que decidir todavía."}>
        {fechaMovida(d) && f?.puede ? (
          <BotonEnlace icono="fecha" href={con("cambiar-fecha")} scroll={false}>
            Cambiar de nuevo
          </BotonEnlace>
        ) : (
          cambiarFecha
        )}
      </BarraDecision>
    ) : null;
  })();

  const evidencia = (fuente: 1 | 2) => con("evidencia", { fuente: String(fuente) });
  const evidenciaNueva = (fuente: 1 | 2) => con("evidencia", { fuente: String(fuente), de: "correccion" });
  const premioFalla = d?.comparacion.find((c) => !c.coinciden && (c.campo === "numero" || c.campo === "serie"));

  const correccionCerrada = (x: DetalleSorteo) =>
    x.correccion && (
      <SeccionDetalle>
        <Pliegue className="pn-secciones-pliegue" icono="reloj" titulo="La corrección" detalle={x.correccion.doble.segunda ? "Aprobada por dos personas" : "Rechazada"}>
          <Correccion d={x} ahora={ahora} hrefEvidencia={evidenciaNueva} />
        </Pliegue>
      </SeccionDetalle>
    );
  const cuerpo = (x: DetalleSorteo): ReactNode => {
    const quien = <QuienPuede d={x} roles={roles} ahora={ahora} />;
    const linea = <LineaDeTiempo d={x} />;
    const boleteria = x.boleteria && <BoleteriaCierre reporte={x.boleteria} cifras={x.tamano.cifras} href={`${RUTA}/${x.id}/boleteria`} />;
    if (correccionAbierta(x)) {
      return (
        <>
          <Correccion d={x} ahora={ahora} hrefEvidencia={evidenciaNueva} />
          <MasDelSorteo d={x} parametros={parametros}>
            <DosFuentes d={x} ahora={ahora} hrefEvidencia={evidencia} />
            {boleteria}
            {quien}
            {linea}
          </MasDelSorteo>
        </>
      );
    }
    if (f?.pedido || (f?.propuesta && !enDuda)) {
      return (
        <>
          {f.pedido ? <FechaPorFirmar d={x} f={f} yo={sesion.persona.nombre} /> : <FechaPropuesta d={x} f={f} ahora={ahora} href={hrefCopia} />}
          <MasDelSorteo d={x} parametros={parametros}>
            {boleteria}
            {quien}
            {linea}
          </MasDelSorteo>
        </>
      );
    }
    if (enDuda && l) {
      return (
        <>
          <CuerpoDeLaDuda d={x} l={l} ahora={ahora} yo={sesion.persona.nombre} hrefCopia={hrefCopia} />
          <MasDelSorteo d={x} parametros={parametros}>
            {boleteria}
            {linea}
          </MasDelSorteo>
        </>
      );
    }
    if (l && x.falta.tipo === "leyendo") {
      return (
        <>
          <Leyendo l={l} ahora={ahora} />
          <Vendidos d={x} ahora={ahora} />
          <DosLecturas d={x} l={l} ahora={ahora} href={hrefCopia} />
          {boleteria}
          {linea}
          <MasDelSorteo d={x} parametros={parametros} />
        </>
      );
    }
    if (l && x.confirmado && !x.reprogramacion) {
      return (
        <>
          <ResultadoSorteo d={x} />
          <DosLecturas d={x} l={l} ahora={ahora} href={hrefCopia} />
          <LineaDelResultado d={x} {...(f ? { compradores: f.compradores } : {})} />
          {correccionCerrada(x)}
          <MasDelSorteo d={x} parametros={parametros}>
            {f && <FechaCambiada d={x} f={f} />}
            {boleteria}
            {quien}
          </MasDelSorteo>
        </>
      );
    }
    return (
      <>
        {f && fechaMovida(x) && <FechaCambiada d={x} f={f} />}
        {x.coinciden === false && x.fuentes[1] && x.fuentes[2] && premioFalla ? (
          <SeccionDetalle>
            <div className="pn-nota is-mal pn-nota-fuentes" role="alert">
              <Icono nombre="alerta" />
              <p>
                <b>
                  {premioFalla.campo === "numero" ? "El premio mayor" : "La serie"} no coincide: {premioFalla.fuente1} y {premioFalla.fuente2}.
                </b>{" "}
                No hay boleto ganador hasta que las dos fuentes digan lo mismo.
              </p>
            </div>
          </SeccionDetalle>
        ) : (
          <ResultadoSorteo d={x} />
        )}
        {!x.fuentes[1] && !x.fuentes[2] && <Vendidos d={x} ahora={ahora} />}
        <NuevaFecha d={x} />
        <DosFuentes d={x} ahora={ahora} hrefEvidencia={evidencia} />
        {x.reprogramacion ? (
          <>
            {boleteria}
            <MasDelSorteo d={x} parametros={parametros}>
              {quien}
              {linea}
            </MasDelSorteo>
          </>
        ) : (
          <>
            {x.fuentes[1] || x.fuentes[2] ? (
              <>
                {quien}
                {boleteria}
              </>
            ) : (
              <>
                {boleteria}
                {quien}
              </>
            )}
            {linea}
            {correccionCerrada(x)}
            <MasDelSorteo d={x} parametros={parametros} />
          </>
        )}
      </>
    );
  };

  const alDia = pestana === "pendientes" && !dia && pendientes.total === 0;
  const siguiente = alDia ? (await repo.colaSorteos(token, { pestana: "proximos", porPagina: 1 })).elementos[0]?.sorteo : undefined;
  const lista = (
    <Cola
      etiqueta="Cola de sorteos"
      ruta={RUTA}
      parametros={p}
      rotulos={dia || pestana === "confirmados" ? ["Rifa y sorteo", "Estado"] : pestana === "proximos" ? ["Rifa y lotería", "Juega"] : ["Rifa y sorteo", "Vence"]}
      total={total}
      pagina={dia ? 1 : cola.pagina}
      porPagina={dia ? Math.max(1, filas.length) : cola.porPagina}
      herramientas={
        <>
          {cal && <Calendario cal={cal} ruta={RUTA} p={p} {...(d ? { abierto: d.sorteo.slice(0, 10) } : {})} {...(r.diasPorDecidir ? { porDecidir: r.diasPorDecidir } : {})} />}
          <Herramientas ruta={RUTA} parametros={p} buscar="Rifa, Id o lotería" etiquetaBuscar="Buscar por rifa, Id o lotería" filtros={FILTROS} conservar={CONSERVAR} />
        </>
      }
      nota={
        dia ? (
          <>
            Sorteos del {fecha(`${dia}T12:00:00-05:00`)}.{" "}
            <EnlaceTexto href={urlCon(RUTA, p, { dia: undefined, id: undefined, accion: undefined })} scroll={false}>
              Ver todos
            </EnlaceTexto>
          </>
        ) : pestana !== "pendientes" && correcciones > 0 ? (
          `${correcciones} ${correcciones === 1 ? "corrección incluida" : "correcciones incluidas"}`
        ) : undefined
      }
      vacia={
        dia && !filtroBase.busqueda && !filtroBase.loteria ? (
          <ColaVacia
            icono="fecha"
            titulo="Ese día no hay sorteos."
            texto="Elige otro día del calendario."
            accion={
              <BotonEnlace compacto href={urlCon(RUTA, p, { dia: undefined })} scroll={false}>
                Ver todos
              </BotonEnlace>
            }
          />
        ) : (
          <ColaSinFilas
            ruta={RUTA}
            parametros={p}
            filtros={FILTROS}
            ninguno="Ningún sorteo"
            titulo={alDia ? "Nada pendiente" : pestana === "hoy" ? "Hoy no juega ninguna lotería." : "No hay sorteos aquí."}
            texto={siguiente ? `El próximo sorteo juega el ${fecha(siguiente)}.` : "Los sorteos aparecen aquí apenas una rifa sale a la venta."}
          />
        )
      }
    >
      {filas.map((f) => {
        const [dato, datoDetalle] = datoDeFila(f, ahora);
        return (
          <Fila
            key={f.id}
            href={urlCon(RUTA, p, { id: f.id, accion: undefined, fuente: undefined, de: undefined, filtros: undefined })}
            elegida={f.id === id}
            titulo={f.nombre}
            detalle={[f.id, LOT_CORTA(f.loteria), (dia || pestana !== "proximos") && corta(f.sorteo, ahora)].filter(Boolean).join(" · ")}
            dato={dato}
            datoDetalle={datoDetalle}
          />
        );
      })}
    </Cola>
  );

  const sorteo: DatosDelSorteo | null = d && {
    id: d.id,
    fecha: d.sorteo.slice(0, 10),
    tipos: [`Publicación oficial de la ${NOMBRE_LOTERIA[d.loteria]}`, "Grabación de la transmisión en vivo del sorteo"],
    ...(d.numeroSorteo ? { numeroSorteo: d.numeroSorteo } : {}),
  };
  const c = d?.correccion;
  const vista = accion === "evidencia" && d ? (param(p, "de") === "correccion" ? c?.fuentes.find((f) => String(f.fuente) === param(p, "fuente")) : d.fuentes[param(p, "fuente") === "2" ? 2 : 1]) : undefined;
  const g = d?.ganador;
  const sinGanador = g?.vendido === false;
  const lecturaPedida = accion === "copia" ? param(p, "lectura") : undefined;
  const copia = lecturaPedida ? await repo.copiaGuardada(token, lecturaPedida) : undefined;
  const conDecision = (hoja: ReactNode) =>
    d && enDuda && l ? (
      <FormaDecision key={`${d.id}-${l.duda}-${l.opciones.length}`} id={d.id} volver={volver} opciones={l.opciones} inicial={eleccionDe(d, l).inicial} pasaDia={Boolean(l.jugoEl)}>
        {hoja}
      </FormaDecision>
    ) : (
      hoja
    );

  return (
    <Pagina
      titulo="Sorteos"
      marcas={marca && <Etiq texto={marca.texto} tono="activa" icono={marca.icono} />}
      descripcion={
        r.pendientes === 0 && !r.cambianDeDia && !r.confirmoClover
          ? "Nada pendiente"
          : [
              r.confirmoClover && `Clover confirmó ${r.confirmoClover} ${r.confirmoClover === 1 ? "sorteo" : "sorteos"}`,
              r.esperanPersona && `${r.esperanPersona} ${r.esperanPersona === 1 ? "sorteo espera" : "sorteos esperan"} a una persona`,
              r.esperanFirma && `${r.esperanFirma} ${r.esperanFirma === 1 ? "cambio de fecha espera" : "cambios de fecha esperan"} otra firma`,
              r.cambianDeDia && `${r.cambianDeDia} ${r.cambianDeDia === 1 ? "rifa cambia" : "rifas cambian"} de día por un festivo`,
              r.pendientes > (r.esperanPersona ?? 0) + (r.esperanFirma ?? 0) && `${r.pendientes} ${r.pendientes === 1 ? "pendiente" : "pendientes"}`,
              r.hoy > 0 && `${r.hoy} ${r.hoy === 1 ? "sorteo" : "sorteos"} hoy`,
              r.correcciones > 0 && `${r.correcciones} ${r.correcciones === 1 ? "corrección" : "correcciones"} con doble aprobación`,
            ]
              .filter(Boolean)
              .join(" · ")
      }
      {...(conApi ? { acciones: <BotonEnlace href="/sorteos/avisos">Avisos a la autoridad</BotonEnlace> } : {})}
      pestanas={
        <Pestanas
          etiqueta="Sorteos por estado"
          ruta={RUTA}
          parametros={p}
          actual={dia ? "" : pestana}
          soltar={["dia", "fuente", "de"]}
          pestanas={[
            { codigo: "pendientes", texto: "Pendientes", conteo: cola.pestanas.pendientes },
            { codigo: "hoy", texto: "Hoy", conteo: cola.pestanas.hoy },
            { codigo: "proximos", texto: "Próximos" },
            { codigo: "confirmados", texto: "Confirmados" },
          ]}
        />
      }
      cola={
        pestana === "hoy" && !dia && aleatorios.length > 0 ? (
          <div className="pn-pila">
            {lista}
            <NumeroAleatorio filas={aleatorios} />
          </div>
        ) : (
          lista
        )
      }
    >
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={FILTROS} conservar={[...CONSERVAR, "q"]} resultado={`${total} ${total === 1 ? "sorteo" : "sorteos"} con estos filtros`} />
      ) : !d ? (
        alDia ? (
          <DetalleVacio titulo="Quedaste al día" texto="Los resultados por confirmar aparecen aquí apenas juega la lotería." />
        ) : (
          <DetalleVacio titulo="Elige un sorteo" texto="Ábrelo desde la cola o elige un día del calendario." />
        )
      ) : (
        conDecision(<Detalle
          estado={<Etiquetas d={d} />}
          inicio={<MiniPremio nombre={d.nombre} rifa={d.id} lado={64} />}
          titulo={d.nombre}
          referencia={[d.id, d.rifador, NOMBRE_LOTERIA[d.loteria], !["Juega", "Jugó"].includes(venceDe(d, ahora).etiqueta) && larga(d.sorteo, ahora)].filter(Boolean).join(" · ")}
          vence={venceDe(d, ahora)}
          acciones={barra}
        >
          {cuerpo(d)}
          <Historial eventos={d.historial} hrefBitacora={`/bitacora?rifa=${d.id}`} />
        </Detalle>)
      )}

      {vista && <DialogoEvidencia f={vista} hrefCerrar={volver} />}
      {copia?.ok && <DialogoCopia c={copia.valor} hrefCerrar={volver} />}
      {d && f?.puede && accion === "cambiar-fecha" && !f.pedido && (
        <DialogoFecha
          id={d.id}
          abierto
          hrefCerrar={volver}
          detalle={`${d.nombre} · ${d.id}. Hoy dice ${diaLargo(d.sorteo)}.`}
          inicial={f.propuesta?.despues?.slice(0, 10) ?? ""}
          minima={ahora.slice(0, 10)}
          hora={hora(d.sorteo)}
          loteria={NOMBRE_LOTERIA[d.loteria]}
          diasDeJuego={f.diasDeJuego}
          motivo={f.propuesta?.motivo ?? ""}
          deClover={Boolean(f.propuesta?.despues)}
          conAutorizacion={f.conAutorizacion}
          efectos={[
            { icono: "boleto", fuerte: d.vendidos === 1 ? "El boleto vendido sigue valiendo" : `Los ${numero(d.vendidos)} boletos siguen valiendo`, resto: "con el mismo número." },
            { icono: "candado", fuerte: "Las ventas cierran igual:", resto: `${venceLargo(f.cierre ?? d.cierreVentas).toLowerCase()}.` },
            {
              icono: "mensajes",
              fuerte: `Avisamos a ${numero(f.compradores)} ${f.compradores === 1 ? "comprador" : "compradores"} y al rifador`,
              resto: f.conAutorizacion ? "cuando otra persona lo firme." : "apenas lo cambies.",
            },
          ]}
        />
      )}
      {f?.pedido && (
        <DialogosPedido
          pedido={{ codigo: f.pedido.codigo, accion: "sorteo.cambiar_fecha", titulo: `La rifa pasa del ${diaLargo(f.pedido.antes)} al ${diaLargo(f.pedido.despues)}`, motivo: f.pedido.motivo, puedeAprobar: f.pedido.puedesFirmar, puedeRechazar: f.pedido.puedesRechazar }}
          accion={accion}
          volver={volver}
        />
      )}
      {d && sorteo && (
        <>
          <DialogoAccion
            titulo="¿Confirmar el resultado del sorteo?"
            detalle={
              sinGanador
                ? "El boleto ganador no se vendió: no hay ganador. La rifa queda por reprogramar y pedimos al operador una nueva fecha."
                : "Avisamos a quien ganó y a todos los compradores, y la entrega pasa a Entregas. Corregirlo después pide doble aprobación."
            }
            abierto={accion === "confirmar" && !!confirmar && !confirmar.bloqueo}
            hrefCerrar={volver}
            accion={confirmarResultado}
            ocultos={{ id: d.id }}
            textoBoton="Confirmar el resultado"
            tono="aprobar"
            {...(d.fuentes[1]
              ? { casilla: { nombre: "revise", texto: `Revisé las dos evidencias: premio mayor ${d.fuentes[1].premio.numero}, serie ${d.fuentes[1].premio.serie}${d.fuentes[1].numeroSorteo ? `, sorteo N.º ${d.fuentes[1].numeroSorteo}` : ""}.` } }
              : {})}
          >
            {g && (
              <div className="pn-gana-dialogo">
                <BoletoGrande numero={g.numero} gris={sinGanador} />
                <div>
                  <h3 className="cl-h3">{sinGanador ? "Número no vendido" : (g.comprador?.nombre ?? g.comprador?.alias ?? "Comprador por consultar en Finanzas")}</h3>
                  <p className="pn-tenue">{sinGanador && d.resultado ? `Premio mayor ${d.resultado.premio.numero} · serie ${d.resultado.premio.serie}` : `Gana: ${d.nombre}`}</p>
                </div>
              </div>
            )}
          </DialogoAccion>
          <DialogoServidor
            titulo="¿A quién le pides que confirme?"
            detalle={`Le llega un correo. El sorteo sigue sin confirmar: ${d.confirmarAntes < ahora ? "el plazo venció" : "hay hasta"} ${esHoy(d.confirmarAntes, ahora) ? "hoy" : `el ${fecha(d.confirmarAntes)}`} a las ${hora(d.confirmarAntes)}.`}
            abierto={accion === "pedir-confirmacion" && !!pedirConf && aQuienPedir.length > 0}
            hrefCerrar={volver}
            accion={pedirConfirmacion}
            ocultos={{ id: d.id }}
            textoBoton="Pedir la confirmación"
            campos={[
              {
                nombre: "a", tipo: "opciones", etiqueta: "Persona", opciones: aQuienPedir.map((x) => ({ valor: x.id, texto: x.nombre })),
                ...(aQuienPedir.length === 1 && aQuienPedir[0] ? { valor: aQuienPedir[0].id } : {}),
              },
              { nombre: "nota", tipo: "area", etiqueta: "Nota", opcional: true, maximo: 500, filas: 2, ayuda: "Va en el correo." },
            ]}
          />
          <DialogoAccion
            titulo={`¿Pedir una nueva captura de la fuente ${fuenteFalla}?`}
            detalle={`${d.fuentes[fuenteFalla] ? NOMBRE_PERSONA[d.fuentes[fuenteFalla].quien] : "Quien capturó"} recibe un aviso. La captura anterior queda en el historial.`}
            abierto={accion === "nueva-captura" && !!nueva}
            hrefCerrar={volver}
            accion={pedirNuevaCaptura}
            ocultos={{ id: d.id, fuente: String(fuenteFalla) }}
            textoBoton="Pedir la captura"
          >
            <CampoNota etiqueta="Qué debe revisar (obligatorio)" ayuda="La vuelve a capturar alguien que no aprobó la rifa ni capturó la fuente 1." />
          </DialogoAccion>
          {capturas
            .filter((x) => !x.bloqueo)
            .map((x) => (
              <DialogoCapturar key={x.n} fuente={x.n} abierto={accion === `capturar-${x.n}`} hrefCerrar={volver} sorteo={sorteo} />
            ))}
          <DialogoAccion
            titulo="¿Enviar el reporte previo?"
            detalle={`Enviamos al operador la lista de los ${numero(d.vendidos)} boletos vendidos y sus compradores, antes de que juegue la lotería. El operador devuelve un acuse.`}
            abierto={accion === "reporte-previo" && !!reporte && !reporte.bloqueo}
            hrefCerrar={volver}
            accion={enviarReportePrevio}
            ocultos={{ id: d.id }}
            textoBoton="Enviar el reporte"
          >
            <Datos
              columnas={2}
              filas={[
                { etiqueta: "Boletos", valor: numero(d.vendidos) },
                { etiqueta: "Se recibe hasta", valor: corta(d.reportePrevioAntes, ahora) },
              ]}
            />
          </DialogoAccion>
          <DialogoPedirCorreccion
            abierto={accion === "pedir-correccion" && !!pedirCorr && !pedirCorr.bloqueo}
            hrefCerrar={volver}
            sorteo={sorteo}
            // El servidor deja a quien pide la corrección como quien capturó: ahí no se pregunta.
            quienes={conApi ? [] : capturan.map((x) => ({ clave: x.clave, nombre: NOMBRE_PERSONA[x.clave] }))}
            motivos={MOTIVOS_CORRECCION}
          />
          {c && (
            <>
              <DialogoAccion
                titulo="¿Dar la segunda aprobación?"
                detalle={`El resultado de «${d.nombre}» pasa del boleto ${c.antes.numero} al ${c.despues.numero}. Avisamos a todos los compradores y la entrega empieza de nuevo.`}
                abierto={accion === "aprobar-correccion" && !!aprobarCorr && !aprobarCorr.bloqueo}
                hrefCerrar={volver}
                accion={aprobarCorreccionResultado}
                ocultos={{ id: d.id }}
                textoBoton="Dar la segunda aprobación"
                tono="aprobar"
                casilla={{ nombre: "revise", texto: "Revisé las dos nuevas evidencias." }}
                despues={<CampoNota etiqueta="Tu nota (obligatoria)" />}
              >
                <div className="pn-gana-dialogo">
                  <BoletoGrande numero={c.antes.numero} gris tamano="chico" />
                  <Flecha />
                  <BoletoGrande numero={c.despues.numero} tamano="chico" />
                  <h3 className="cl-h3">{c.despues.ganador?.nombre ?? c.despues.ganador?.alias}</h3>
                </div>
                <Datos
                  columnas={1}
                  filas={[{ etiqueta: "Motivo de la solicitud", valor: MOTIVOS_CORRECCION.find((m) => m.codigo === c.doble.motivo.codigo)?.texto ?? c.doble.motivo.codigo, nota: `La pidió ${NOMBRE_PERSONA[c.doble.primera.quien]} el ${fechaHora(c.doble.primera.cuando)}` }]}
                />
              </DialogoAccion>
              <DialogoAccion
                titulo="¿Rechazar esta corrección?"
                detalle={`El resultado confirmado se mantiene y la entrega sale de la pausa. ${NOMBRE_PERSONA[c.doble.primera.quien]} recibe tu motivo.`}
                abierto={accion === "rechazar-correccion" && !!rechazarCorr && !rechazarCorr.bloqueo}
                hrefCerrar={volver}
                accion={rechazarCorreccionResultado}
                ocultos={{ id: d.id }}
                textoBoton="Rechazar la corrección"
                tono="rechazar"
                motivo={{ opciones: MOTIVOS_RECHAZO_CORRECCION, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Tu nota (obligatoria)" }}
              />
            </>
          )}
        </>
      )}
    </Pagina>
  );
}
