import type { ReactNode } from "react";
import { Cifra, Datos, Detalle, Documentos, Pliegue, SeccionDetalle, type DocumentoPanel } from "@clover/ui-web";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import { LOTERIAS, type ClavePersona, type FechaHora, type Loteria, type ModoOperador, type Sesion } from "@/datos/tipos/comun";
import type { DetalleTramite, DocumentoTramite, FilaTramite, PasoTramite, PestanaAutorizaciones, Radicado } from "@/datos/tipos/operacion";
import { CONVENIO_ALIADO, DIAS_DE_RESPUESTA, MODO_POR_LOTERIA, MOTIVOS_DESISTIR, MOTIVOS_NEGACION, MOTIVOS_OBSERVACIONES } from "@/datos/tipos/operacion";
import { desistirTramite, radicar, registrarRespuesta, simularRespuesta } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Historial, Razon, Sugerencia } from "@/locales/bloques";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fecha, fechaHora, hora, NOMBRE_LOTERIA, numero, pesos, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceQuieto, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, Responsable, VencenHoy, type Filtro,
} from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { registrarTerritorio } from "@/acciones/servidor";
import { CamposTerritorio } from "@/locales/servidor/CamposTerritorio";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { DocumentosServidor } from "@/locales/servidor/rifas";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import { BotonRegistrar, CamposRadicado, DialogoRegistrar, EleccionRespuesta, RegistrarRespuesta, SimularRespuesta } from "@/locales/operacion/autorizaciones";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { DialogoPasar } from "@/locales/operacion/DialogoPasar";
import { paraPasar } from "@/locales/servidor/lista";
import { DialogoArchivo, EtiquetaNivel, Linea } from "@/locales/operacion/documentos";
import { hrefDocumentoRifa, hrefGuardado } from "@/locales/servidor/enlaces";
import { esHoy, Etiq, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { textoMotivo } from "@/locales/operacion/rifas";
import { HORA_CIERRE_VENTAS } from "@/reglas/dias-habiles";

export const metadata = { title: "Autorizaciones" };

const RUTA = "/autorizaciones";
const FORMA = "a5-formulario";
const LOTERIA = (l: Loteria) => NOMBRE_LOTERIA[l].replace(/^Lotería del? /, "");

/** Lo que dice cada fila a la derecha, bajo la fecha. */
const PASO: Record<PasoTramite, string> = {
  por_radicar: "Por radicar",
  esperando: "Esperando",
  respuesta_por_simular: "Por simular",
  respuesta_por_registrar: "Registrar respuesta",
  observaciones_por_registrar: "Con observaciones",
  negacion_por_registrar: "Negada",
  autorizada: "Autorizada",
  devuelta: "Con observaciones",
  negada: "Negada",
  desistida: "Desistida",
};

const TIPO = { autorizada: "Autorizada", con_observaciones: "Con observaciones", negada: "Negada" } as const;
const porRegistrar = (p: PasoTramite) => p.endsWith("_por_registrar");
const espera = (p: PasoTramite) => p === "esperando" || p === "respuesta_por_simular";
const vencido = (f: FilaTramite, ahora: string) => espera(f.paso) && Date.parse(f.vence) < Date.parse(ahora);
const dia = (f: string) => fecha(`${f.slice(0, 10)}T12:00:00-05:00`);
const cuandoLlego = (f: FechaHora, ahora: string) => (esHoy(f, ahora) ? `hoy a las ${hora(f)}` : `el ${fecha(f)} a las ${hora(f)}`);

function datoDeFila(f: FilaTramite, ahora: string): { dato: string; detalle: string } {
  if (espera(f.paso)) {
    const corta = fecha(f.vence).slice(0, 5);
    if (vencido(f, ahora)) return { dato: `venció ${corta}`, detalle: "Sin respuesta" };
    return { dato: corta, detalle: f.diasHabiles ? `Día ${f.diasHabiles.transcurridos} de ${f.diasHabiles.total}` : PASO[f.paso] };
  }
  return { dato: cuando(f.vence, ahora), detalle: f.paso === "autorizada" && f.estado === "en_venta" ? "A la venta" : PASO[f.paso] };
}

function Etiquetas({ d, ahora }: { d: DetalleTramite; ahora: string }) {
  const simulado = d.modo === "simulado" && <Etiq texto="Simulado" tono="activa" />;
  if (d.paso === "por_radicar") {
    return (
      <>
        <Etiq texto="Por radicar" tono="activa" />
        <Etiq texto="Aprobada" tono="exito" icono="check" />
        {d.modo === "simulado" && <Etiq texto="Simulado" />}
      </>
    );
  }
  if (espera(d.paso)) {
    return (
      <>
        {vencido(d, ahora) ? <Etiq texto="Plazo vencido" tono="activa" icono="reloj" /> : <Etiq texto="Esperando respuesta" />}
        {simulado}
      </>
    );
  }
  if (porRegistrar(d.paso)) {
    return (
      <>
        <Etiq texto="Respuesta por registrar" tono="activa" />
        <Etiq texto={d.modo === "simulado" ? "Simulado" : "Radicada"} />
      </>
    );
  }
  if (d.paso === "autorizada") {
    return (
      <>
        <Etiq texto={d.modo === "simulado" ? "Autorización simulada" : "Autorizada"} tono="exito" icono="check" />
        <EtiquetaNivel />
      </>
    );
  }
  return (
    <>
      {d.paso === "negada" ? <Etiq texto="Negada" tono="alerta" icono="cerrar" /> : <Etiq texto={d.paso === "devuelta" ? "Devuelta con observaciones" : "Desistida"} />}
      {simulado}
    </>
  );
}

function venceDe(d: DetalleTramite, ahora: string): { etiqueta: string; valor: string } | undefined {
  if (d.paso === "por_radicar") return { etiqueta: "Radicar antes de", valor: cuando(d.vence, ahora) };
  if (espera(d.paso)) return { etiqueta: vencido(d, ahora) ? "Venció" : "Vence", valor: fecha(d.vence) };
  if (porRegistrar(d.paso)) return { etiqueta: "Vence", valor: cuando(d.vence, ahora) };
  return d.registro && { etiqueta: "Registrada", valor: cuando(d.registro.cuando, ahora) };
}

/** Un archivo guardado: se abre en otra pestaña. */
function AbrirArchivo({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="cl-btn cl-btn--secundario" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** Por dónde se radica. */
function medio(ante: Radicado["ante"], convenio?: string): { valor: string; nota?: string } {
  if (ante === "operador_aliado") return { valor: "Operador aliado", ...(convenio ? { nota: `Convenio ${convenio}` } : {}) };
  return ante === "autoridad" ? { valor: "Clover, en la ventanilla" } : { valor: "Nadie", nota: "Es una simulación: no se envía nada" };
}

/** `href`: dónde se abre el archivo de verdad; sin él no sale «Ver». */
function documentoPanel(d: DocumentoTramite, derechos: string, href: string | undefined): DocumentoPanel {
  const [nombre, detalle]: [string, string | undefined] = {
    solicitud: ["Solicitud de autorización", "la genera Clover"] as [string, string],
    reglamento: ["Reglamento y plan de premios", undefined] as [string, undefined],
    factura: ["Factura del premio", d.referencia] as [string, string | undefined],
    poliza: ["Póliza", d.referencia] as [string, string | undefined],
    derechos: [`Derechos del ${derechos}`, [d.referencia, d.valor && pesos(d.valor)].filter(Boolean).join(" · ")] as [string, string],
    certificado: ["Certificado de existencia y representación", d.referencia] as [string, string | undefined],
  }[d.codigo];
  return {
    clave: d.codigo,
    nombre,
    ...(d.listo ? (detalle ? { detalle } : {}) : { detalle: "falta" }),
    ...(!d.listo ? { icono: "alerta" as const } : href ? { href } : {}),
  };
}

function DiasSinRespuesta({ d, ahora }: { d: DetalleTramite; ahora: string }) {
  if (!d.diasHabiles) return null;
  const { transcurridos, total } = d.diasHabiles;
  const fuera = vencido(d, ahora);
  const van = Math.min(transcurridos, total);
  return (
    <SeccionDetalle>
      <Cifra
        etiqueta="Días hábiles sin respuesta"
        valor={`${van} de ${total}`}
        detalle={fuera ? "Venció el plazo" : van === total ? "Vence hoy" : total - van === 1 ? "Queda 1" : `Quedan ${total - van}`}
        medida={{ valor: (van / total) * 100, limite: 100, cumple: !fuera }}
      />
      {d.modo !== "simulado" && (fuera || total - van <= 3) && (
        <p className="pn-nota pn-tras-datos" role="note">
          <Icono nombre="reloj" />
          <span>Escríbele a la autoridad desde la ventanilla para pedir el estado{d.radicado ? ` del radicado ${d.radicado}` : ""}.</span>
        </p>
      )}
    </SeccionDetalle>
  );
}

/** Los datos de la rifa que van en el trámite. */
function filasRifa(d: DetalleTramite) {
  const p = d.plazoMinimo;
  return [
    ...(d.autoriza
      ? [{ etiqueta: "La autoriza", valor: d.autoriza.nombre, ...(d.autoriza.clave === "sociedad_departamental" ? { nota: "Sociedad de capital público del departamento" } : {}) }]
      : []),
    { etiqueta: "Boletos", valor: `${numero(d.rifa.boletos)} × ${pesos(d.rifa.precio, d.rifa.moneda)}`, nota: `${pesos(d.rifa.total, d.rifa.moneda)} en total` },
    { etiqueta: "Premio", valor: `${pesos(d.rifa.premio, d.rifa.moneda)} · ${porcentaje(d.rifa.porcentaje, 1)}` },
    { etiqueta: "Sorteo", valor: `${LOTERIA(d.rifa.loteria)} · ${fechaHora(d.rifa.sorteo)}` },
    ...(p
      ? [{ etiqueta: d.radicadoDatos ? "De la radicación al sorteo" : "De hoy al sorteo", valor: `${p.dias} días · mínimo ${p.minimo}`, nota: p.cumple ? "Cumple" : "No cumple: el rifador debe elegir otra fecha" }]
      : []),
  ];
}

function SeccionRadicado({ d }: { d: DetalleTramite }) {
  const r = d.radicadoDatos;
  if (!r) return null;
  return (
    <SeccionDetalle titulo="Radicado">
      <Datos
        filas={[
          { etiqueta: "Radicado", valor: r.numero, ...(r.simulado ? { nota: "Simulado" } : {}) },
          { etiqueta: "Fecha", valor: fechaHora(r.fecha) },
          { etiqueta: "Radicó", valor: NOMBRE_PERSONA[r.quien] },
          { etiqueta: "Por medio de", ...medio(r.ante, r.convenio) },
          { etiqueta: "Plazo de respuesta", valor: fecha(r.venceRespuesta), nota: `${DIAS_DE_RESPUESTA} días hábiles` },
          ...filasRifa(d),
          ...(r.simulado ? [{ etiqueta: "Número de autorización", valor: d.respuesta?.numero ?? "—", nota: "Simulado" }] : []),
        ]}
      />
    </SeccionDetalle>
  );
}

function SeccionVenta({ d, regla }: { d: DetalleTramite; regla: string }) {
  const v = d.venta;
  if (!v) return null;
  return (
    <SeccionDetalle titulo="Venta y plazos">
      <Datos
        filas={[
          { etiqueta: "Empieza la venta", valor: v.inicio ? `Sola, el ${fechaHora(v.inicio)}` : "Sola, al cargar la autorización" },
          { etiqueta: "Fecha pedida", valor: fechaHora(v.inicioPedido) },
          { etiqueta: "Cierran las ventas", valor: fechaHora(v.cierre) },
        ]}
      />
      <p className="pn-pequeno pn-tenue pn-tras-lista">
        {`La venta empieza en la última entre la fecha pedida y el cargue de la autorización${v.acto ? ` (${fechaHora(v.acto)})` : ""}. Cierra ${regla.charAt(0).toLowerCase()}${regla.slice(1)}, a las ${HORA_CIERRE_VENTAS}. El día del sorteo no se vende.`}
      </p>
    </SeccionDetalle>
  );
}

function SeccionTramite({ d }: { d: DetalleTramite }) {
  const cerrado = ["devuelta", "negada", "desistida"].includes(d.paso);
  return (
    <SeccionDetalle titulo="Trámite">
      <Linea
        etiqueta="Pasos del trámite"
        pasos={d.pasos
          .filter((x) => !cerrado || x.estado === "hecho")
          .map((x) => ({
            titulo: x.titulo,
            estado: x.estado === "hecho" ? "hecho" : x.estado === "actual" ? "ahora" : "falta",
            ...(x.detalle || x.archivo ? { detalle: [x.detalle, x.archivo?.nombre].filter(Boolean).join(" · ") } : {}),
          }))}
      />
    </SeccionDetalle>
  );
}

/** Qué se registró al cerrar el trámite. */
function SeccionCierre({ d }: { d: DetalleTramite }) {
  const r = d.registro;
  if (!r) return null;
  const x = r.respuesta;
  const firma = (
    <p className="pn-pequeno pn-tenue pn-firma">
      La registró {NOMBRE_PERSONA[r.quien]} · {fechaHora(r.cuando)}
    </p>
  );
  if (x.tipo === "autorizada") {
    return (
      <SeccionDetalle>
        <Cifra
          className="pn-cifra-texto"
          etiqueta="Número de autorización"
          valor={x.numero}
          detalle={
            <>
              Del {dia(x.fechaResolucion)}
              <br />
              Vigente hasta el {dia(x.vigenteHasta)}
            </>
          }
        />
        {x.nota && <p className="pn-tras-lista">{x.nota}</p>}
      </SeccionDetalle>
    );
  }
  const negada = x.tipo === "negada";
  return (
    <SeccionDetalle titulo={negada ? "Por qué la negaron" : "Qué hay que corregir"}>
      <div className="pn-nota">
        <Icono nombre="mensajes" />
        <div>
          <p>{negada ? x.motivo.detalle : x.observacion}</p>
          <p className="pn-pequeno pn-tenue pn-firma">{textoMotivo(negada ? MOTIVOS_NEGACION : MOTIVOS_OBSERVACIONES, x.motivo.codigo)}</p>
        </div>
      </div>
      {!negada && <p className="pn-tras-lista">Le pedimos al rifador: {x.motivo.detalle}</p>}
      {negada && <p className="pn-tras-lista">Los derechos pagados se devuelven con doble aprobación en Finanzas.</p>}
      {firma}
    </SeccionDetalle>
  );
}

function NotaRespuesta({ d, ahora }: { d: DetalleTramite; ahora: string }) {
  const r = d.respuesta;
  if (!r) return null;
  const quien = r.simulada ? "La respuesta simulada es" : d.radicadoDatos?.ante === "autoridad" ? "La autoridad respondió" : "El operador aliado respondió";
  const sigue = {
    autorizada: "Registra el número y la venta empieza sola.",
    con_observaciones: "Regístralas para devolverle la rifa al rifador.",
    negada: "Registra la negación con su motivo.",
  }[r.tipo];
  return (
    <SeccionDetalle>
      <p className={`pn-nota${r.tipo === "autorizada" ? " is-bien" : ""}`} role="note">
        <Icono nombre={r.tipo === "autorizada" ? "check" : "alerta"} />
        <span>
          <b>
            {quien}: {TIPO[r.tipo]}.
          </b>{" "}
          Llegó {cuandoLlego(r.cuando, ahora)}. {sigue}
        </span>
      </p>
    </SeccionDetalle>
  );
}

const loteriasDe = (m: ModoOperador) =>
  LOTERIAS.filter((l) => MODO_POR_LOTERIA[l] === m)
    .map(LOTERIA)
    .join(", ")
    .replace(/, ([^,]*)$/, " y $1");

/** Con la API: quién radica hoy, según el servidor. No hay convenio ni reparto por lotería que mostrar. */
const QUIEN_RADICA: Record<NonNullable<Sesion["operador"]>, { boton: string; frase: string; titulo: string; texto: string }> = {
  aliado: {
    boton: "Operador aliado",
    frase: "radica el operador aliado",
    titulo: "Operador aliado",
    texto: "Un operador autorizado radica y responde por nosotros. El radicado vuelve solo.",
  },
  propio: {
    boton: "Clover radica",
    frase: "radica Clover",
    titulo: "Clover",
    texto: "Clover radica directamente ante la autoridad. El radicado lo escribe quien radicó.",
  },
  simulado: {
    boton: "Simulado",
    frase: "no se envía nada a ninguna autoridad",
    titulo: "Simulado · solo para probar",
    texto: "No se envía nada. Tú eliges la respuesta para ensayar el trámite.",
  },
  sin_operador: {
    boton: "Sin operador",
    frase: "todavía no hay operador que radique",
    titulo: "Sin operador",
    texto: "Todavía no hay un operador que radique. Solo se publican rifas Verificadas por Clover.",
  },
};

function DialogoModoServidor({ abierto, hrefCerrar, operador }: { abierto: boolean; hrefCerrar: string; operador: Sesion["operador"] }) {
  const q = operador ? QUIEN_RADICA[operador] : undefined;
  return (
    <Dialogo titulo="¿Quién radica los trámites?" detalle="Cada rifa se tramita como quedó guardada al crearla." abierto={abierto} hrefCerrar={hrefCerrar}>
      <ul role="list" className="pn-modos">
        <li>
          <b>{q?.titulo ?? "—"}</b>
          <p>{q?.texto ?? "No pudimos saber quién radica hoy."}</p>
        </li>
      </ul>
      <p className="pn-nota pn-tras-lista">
        <Icono nombre="info" />
        <span>Las rifas Verificadas por Clover no pasan por esta cola.</span>
      </p>
      <PieDialogo hrefCerrar={hrefCerrar} cancelar="Cerrar" />
    </Dialogo>
  );
}

/** Quién radica en los datos de ejemplo: lo define la lotería de cada rifa; en ensayo, nadie. */
function DialogoModo({ abierto, hrefCerrar, ensayo }: { abierto: boolean; hrefCerrar: string; ensayo: boolean }) {
  return (
    <Dialogo
      titulo="¿Quién radica los trámites?"
      detalle={ensayo ? "Aquí todo se simula. En producción depende de la lotería de cada rifa." : "Depende de la lotería con la que juega cada rifa."}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
    >
      <ul role="list" className="pn-modos">
        <li>
          <b>Operador aliado · {loteriasDe("aliado")}</b>
          <p>Un operador autorizado, con el convenio {CONVENIO_ALIADO}, radica y responde por nosotros. El radicado vuelve solo.</p>
        </li>
        <li>
          <b>Clover · {loteriasDe("propio")}</b>
          <p>Clover radica directamente ante la autoridad. El radicado lo escribe quien radicó.</p>
        </li>
        <li>
          <b>Simulado · solo para probar</b>
          <p>No se envía nada. Tú eliges la respuesta para ensayar el trámite.</p>
        </li>
      </ul>
      <p className="pn-nota pn-tras-lista">
        <Icono nombre="info" />
        <span>Las rifas Verificadas por Clover no pasan por esta cola.</span>
      </p>
      <PieDialogo hrefCerrar={hrefCerrar} cancelar="Cerrar" />
    </Dialogo>
  );
}

/**
 * A5 · Autorizaciones. Estados: ?id= · ?filtros=1 · ?pestana=por_registrar · por_radicar · esperando · autorizadas · negadas ·
 * ?accion=radicar · registrar · desistir · pasar · modo · documento (con ?doc=).
 */
export default async function Autorizaciones({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A5", "autorizaciones.ver");
  const repo = obtenerRepositorio();
  const parametros = await repo.parametros();
  const pestana = (param(p, "pestana") ?? "pendientes") as PestanaAutorizaciones;
  const cola = await repo.colaAutorizaciones(token, {
    pestana,
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "modo") ? { modo: param(p, "modo") as ModoOperador } : {}),
    ...(param(p, "loteria") ? { loteria: param(p, "loteria") as Loteria } : {}),
    ...(param(p, "responsable") ? { responsable: param(p, "responsable") as ClavePersona } : {}),
    pagina: Number(param(p, "pagina") ?? 1),
  });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const d = id ? await repo.detalleTramite(token, id as `RF-${string}`) : null;
  const docs = d && fuenteDeDatos() === "api" ? await repo.documentosRifa(token, d.id) : null;
  const paraBajar = docs?.ok ? docs.valor.filter((x) => x.disponible && ["solicitud_autorizacion", "derechos"].includes(x.clave)) : [];
  const accion = param(p, "accion");
  const pasar = await paraPasar(repo, token, "autorizacion", accion);
  // Solo las autorizadas tienen un territorio que registrar.
  const terr = d && fuenteDeDatos() === "api" && d.paso === "autorizada" ? await repo.territorio(token, d.id) : null;
  const territorio = terr?.ok ? terr.valor : null;
  const departamentos = territorio?.puede && param(p, "accion") === "territorio" ? await repo.departamentos(token) : null;
  const volver = urlCon(RUTA, p, { accion: undefined, doc: undefined });
  const con = (a: string) => urlCon(RUTA, p, { accion: a, doc: undefined });
  const hrefDocumento = (clave: string) => urlCon(RUTA, p, { accion: "documento", doc: clave });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const ensayo = sesion.entorno === "ensayo";
  const conApi = fuenteDeDatos() === "api";
  const equipo = await repo.equipo();
  const tramitan = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("autorizaciones.tramitar")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const cerradas = pestana === "autorizadas" || pestana === "negadas";
  const derechosPct = parametros.derechos_explotacion_pb?.texto ?? "14 %";
  const valorDerechos = d?.documentos.find((x) => x.codigo === "derechos")?.valor;
  const derechos = valorDerechos ? { derechos: pesos(valorDerechos, d?.rifa.moneda) } : {};

  const filtros: Filtro[] = [
    { nombre: "loteria", etiqueta: "Lotería", opciones: [{ valor: "", texto: "Todas" }, ...LOTERIAS.map((l) => ({ valor: l, texto: LOTERIA(l) }))] },
    { nombre: "responsable", etiqueta: "Responsable", opciones: [{ valor: "", texto: "Cualquiera" }, ...tramitan.map((c) => ({ valor: c, texto: NOMBRE_PERSONA[c] }))] },
    {
      nombre: "modo",
      etiqueta: "Modo",
      opciones: [{ valor: "", texto: "Todos" }, { valor: "aliado", texto: "Operador aliado" }, { valor: "propio", texto: "Clover radica" }, ...(ensayo ? [{ valor: "simulado", texto: "Simulado" }] : [])],
    },
  ];

  const VACIA = {
    autorizadas: ["No hay trámites autorizados", "Cuando registres una autorización, queda aquí con su número."],
    negadas: ["No hay trámites negados", "Si una autoridad niega una rifa, queda aquí con su motivo."],
    otras: [r.pendientes === 0 ? "Quedaste al día" : "No hay trámites en este paso.", "Lo nuevo aparece aquí apenas llegue."],
  }[pestana === "autorizadas" || pestana === "negadas" ? pestana : "otras"] as [string, string];

  const lista = (
    <Cola
      etiqueta="Cola de autorizaciones"
      ruta={RUTA}
      parametros={p}
      rotulos={["Trámite y rifador", cerradas ? "Registrada" : "Vence"]}
      total={cola.total}
      pagina={cola.pagina}
      porPagina={cola.porPagina}
      herramientas={
        <>
          <Herramientas ruta={RUTA} parametros={p} buscar="Rifa, Id o radicado" etiquetaBuscar="Buscar por rifa, Id o radicado" filtros={filtros} />
          {!cerradas && r.pendientes > 0 && (
            <nav className="pn-subcolas" aria-label="Paso del trámite">
              {(
                [
                  ["por_registrar", "Por registrar"],
                  ["por_radicar", "Por radicar"],
                  ["esperando", "Esperando"],
                ] as const
              ).map(([codigo, texto]) => (
                <EnlaceQuieto
                  key={codigo}
                  className={`cl-etiqueta ${pestana === codigo ? "cl-etiqueta--activa" : "cl-etiqueta--neutra"}`}
                  href={urlCon(RUTA, p, { pestana: pestana === codigo ? undefined : codigo, id: undefined, pagina: undefined, accion: undefined, doc: undefined })}
                  aria-current={pestana === codigo ? "page" : undefined}
                >
                  {texto} <b>{cola.pestanas[codigo]}</b>
                </EnlaceQuieto>
              ))}
            </nav>
          )}
        </>
      }
      vacia={<ColaSinFilas ruta={RUTA} parametros={p} filtros={filtros} ninguno="Ningún trámite" titulo={VACIA[0]} texto={VACIA[1]} />}
    >
      {cola.elementos.map((f) => {
        const x = datoDeFila(f, ahora);
        return (
          <Fila
            key={f.id}
            href={urlCon(RUTA, p, { id: f.id, accion: undefined, doc: undefined, filtros: undefined })}
            elegida={f.id === id}
            titulo={f.nombre}
            detalle={`${f.id} · ${f.modo === "simulado" ? "simulado" : f.rifador}`}
            dato={x.dato}
            datoDetalle={x.detalle}
          />
        );
      })}
    </Cola>
  );

  const bloqueo = ofrece("radicar")?.bloqueo;
  const resolucion = d?.registro?.respuesta.tipo === "autorizada" ? (d.registro.respuesta.documento ?? d.respuesta?.documento) : d?.respuesta?.documento;
  const hrefResolucion = hrefGuardado(resolucion?.nombre);
  const barra = !d ? null : d.acciones.length > 0 ? (
    <BarraDecision
      responsable={d.paso === "respuesta_por_simular" ? "Nada sale de aquí" : <Responsable {...(d.responsable ? { nombre: NOMBRE_PERSONA[d.responsable] } : {})} />}
      {...(ofrece("asignar") ? { hrefPasar: con("pasar") } : {})}
      notas={bloqueo && <Razon id="a5-radicar-razon">{bloqueo.texto}</Razon>}
    >
      {ofrece("desistir") && !porRegistrar(d.paso) && (
        <BotonEnlace tono="rechazar" href={con("desistir")}>
          Desistir
        </BotonEnlace>
      )}
      {ofrece("ver_radicado") && d.paso !== "respuesta_por_simular" && <BotonEnlace href={hrefDocumento("radicado")}>Ver el radicado</BotonEnlace>}
      {ofrece("radicar") &&
        (bloqueo ? (
          <BotonConCandado id="a5-radicar">Radicar</BotonConCandado>
        ) : (
          <BotonEnlace tono="aprobar" href={con("radicar")}>
            {d.modo === "propio" ? "Registrar el radicado" : "Radicar"}
          </BotonEnlace>
        ))}
      {ofrece("simular_respuesta") && (
        <button type="submit" form={`${FORMA}-simular`} className="cl-btn">
          Simular respuesta
        </button>
      )}
      {ofrece("registrar_respuesta") && porRegistrar(d.paso) && <BotonRegistrar formId={FORMA} />}
      {ofrece("registrar_respuesta") && d.paso === "esperando" && (
        <BotonEnlace tono="negro" href={con("registrar")}>
          Registrar respuesta
        </BotonEnlace>
      )}
    </BarraDecision>
  ) : d.paso === "autorizada" ? (
    <BarraDecision responsable="La ficha muestra el sello «5 garantías» y este número.">
      {hrefResolucion && <AbrirArchivo href={hrefResolucion}>Ver la resolución</AbrirArchivo>}
    </BarraDecision>
  ) : hrefResolucion && d.registro ? (
    <BarraDecision>
      <AbrirArchivo href={hrefResolucion}>Ver la respuesta</AbrirArchivo>
    </BarraDecision>
  ) : null;

  const regla = parametros.cierre_ventas_regla?.texto ?? "El día hábil anterior al sorteo";
  // El comprobante de los derechos lo arma el servidor; los demás son los que subió el rifador.
  const hrefDe = (x: DocumentoTramite) =>
    hrefGuardado(x.archivo) ?? (d && x.codigo === "derechos" && paraBajar.some((y) => y.clave === "derechos") ? hrefDocumentoRifa(d.id, "derechos") : undefined);
  const enviados = d && <Documentos items={d.documentos.map((x) => documentoPanel(x, derechosPct, hrefDe(x)))} />;
  const listos = d?.documentos.filter((x) => x.listo).length ?? 0;

  const doc = accion === "documento" ? param(p, "doc") : undefined;
  const comprobante = d?.radicadoDatos?.comprobante;

  return (
    <Pagina
      titulo="Autorizaciones"
      marcas={<VencenHoy n={r.vencenHoy ?? 0} />}
      descripcion={[
        r.pendientes === 0 ? "Nada pendiente" : `${r.pendientes} ${r.pendientes === 1 ? "trámite" : "trámites"}${ensayo ? (r.pendientes === 1 ? " simulado" : " simulados") : ""}`,
        conApi
          ? sesion.operador && QUIEN_RADICA[sesion.operador].frase
          : ensayo
            ? "no se envía nada a ninguna autoridad"
            : `radica el operador aliado, convenio ${CONVENIO_ALIADO}, o Clover`,
      ]
        .filter(Boolean)
        .join(" · ")}
      acciones={
        <EnlaceQuieto className="cl-btn cl-btn--secundario" href={con("modo")}>
          {conApi ? `Modo: ${sesion.operador ? QUIEN_RADICA[sesion.operador].boton : "—"}` : ensayo ? "Modo: Simulado" : "Modo: Según la lotería"}
          <Icono nombre="abajo" tam={16} />
        </EnlaceQuieto>
      }
      pestanas={
        <Pestanas
          etiqueta="Estado de los trámites"
          ruta={RUTA}
          parametros={p}
          actual={cerradas ? pestana : "pendientes"}
          soltar={["doc"]}
          pestanas={[
            { codigo: "pendientes", texto: "Pendientes", conteo: cola.pestanas.pendientes },
            { codigo: "autorizadas", texto: "Autorizadas" },
            { codigo: "negadas", texto: "Negadas" },
          ]}
        />
      }
      cola={lista}
    >
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={`${cola.total} ${cola.total === 1 ? "trámite" : "trámites"} con estos filtros`} />
      ) : !d ? (
        !cerradas && r.pendientes === 0 ? (
          <DetalleVacio titulo="Nada pendiente" texto="Las rifas Verificadas por Clover no pasan por aquí." />
        ) : (
          <DetalleVacio titulo="Elige un trámite" texto="Aquí ves la respuesta de la autoridad y la devolución de los derechos." />
        )
      ) : (
        <EleccionRespuesta key={d.id} {...(d.respuesta ? { inicial: d.respuesta.tipo } : {})}>
          <Detalle
            estado={<Etiquetas d={d} ahora={ahora} />}
            inicio={<MiniPremio nombre={d.nombre} rifa={d.id} lado={64} />}
            titulo={d.nombre}
            referencia={[d.id, d.rifador, d.radicado, d.radicadoDatos?.simulado && "simulado"].filter(Boolean).join(" · ")}
            {...(venceDe(d, ahora) ? { vence: venceDe(d, ahora) } : {})}
            acciones={barra}
          >
            {d.paso === "por_radicar" ? (
              <>
                <SeccionDetalle
                  titulo="Paquete para radicar"
                  accion={
                    <Etiq
                      texto={`${listos} de ${d.documentos.length} listos`}
                      {...(listos === d.documentos.length ? { tono: "exito" as const, icono: "check" as const } : { tono: "neutra" as const })}
                    />
                  }
                >
                  {enviados}
                </SeccionDetalle>
                <SeccionDetalle titulo="Datos del trámite">
                  <Datos
                    filas={[
                      { etiqueta: "Por medio de", ...medio(d.radicarAnte, d.convenio) },
                      { etiqueta: "Plazo de respuesta", valor: `${DIAS_DE_RESPUESTA} días hábiles`, nota: "Desde el radicado" },
                      { etiqueta: "Aprobada", valor: fechaHora(d.aprobacion.cuando), nota: NOMBRE_PERSONA[d.aprobacion.quien] },
                      ...filasRifa(d),
                    ]}
                  />
                </SeccionDetalle>
                <SeccionVenta d={d} regla={regla} />
              </>
            ) : (
              <>
                {espera(d.paso) && <DiasSinRespuesta d={d} ahora={ahora} />}
                {porRegistrar(d.paso) && <NotaRespuesta d={d} ahora={ahora} />}
                {d.sugerencia && (
                  <SeccionDetalle>
                    <Sugerencia sugerencia={d.sugerencia} />
                  </SeccionDetalle>
                )}
                {ofrece("simular_respuesta") && (
                  <SeccionDetalle titulo="Simular la respuesta">
                    <SimularRespuesta formId={`${FORMA}-simular`} accion={simularRespuesta} id={d.id} volver={volver} />
                  </SeccionDetalle>
                )}
                {ofrece("registrar_respuesta") && porRegistrar(d.paso) && (
                  <SeccionDetalle titulo="Registrar la respuesta">
                    <RegistrarRespuesta
                      formId={FORMA}
                      accion={registrarRespuesta}
                      id={d.id}
                      volver={volver}
                      rifador={d.rifador}
                      {...(d.respuesta ? { respuesta: d.respuesta } : {})}
                      {...derechos}
                      {...(hrefResolucion ? { hrefDocumento: hrefResolucion } : {})}
                    />
                  </SeccionDetalle>
                )}
                <SeccionCierre d={d} />
                {d.registro ? (
                  <>
                    <SeccionTramite d={d} />
                    <SeccionDetalle>
                      <Pliegue className="pn-secciones" icono="documento" titulo="Lo que se radicó" detalle="Radicado, venta y documentos">
                        <SeccionRadicado d={d} />
                        <SeccionVenta d={d} regla={regla} />
                        <SeccionDetalle titulo="Documentos enviados">{enviados}</SeccionDetalle>
                      </Pliegue>
                    </SeccionDetalle>
                  </>
                ) : (
                  <>
                    <SeccionRadicado d={d} />
                    <SeccionVenta d={d} regla={regla} />
                    <SeccionTramite d={d} />
                    <SeccionDetalle titulo="Documentos enviados">{enviados}</SeccionDetalle>
                  </>
                )}
              </>
            )}
            {territorio && (
              <SeccionDetalle
                titulo="Dónde se puede vender"
                {...(territorio.puede
                  ? {
                      accion: (
                        <BotonEnlace compacto href={con("territorio")} scroll={false}>
                          Registrar el territorio
                        </BotonEnlace>
                      ),
                    }
                  : {})}
              >
                <Datos
                  filas={[
                    { etiqueta: "Territorio", valor: territorio.lugar },
                    ...(territorio.fuente ? [{ etiqueta: "De dónde sale", valor: territorio.fuente }] : []),
                  ]}
                />
                {territorio.congelado && <p className="pn-tenue">La rifa ya se publicó: el territorio no cambia.</p>}
              </SeccionDetalle>
            )}
            <DocumentosServidor rifa={d.id} documentos={paraBajar} />
            <Historial eventos={d.historial} hrefBitacora={`/bitacora?rifa=${d.id}`} />
          </Detalle>
        </EleccionRespuesta>
      )}

      {conApi ? (
        <DialogoModoServidor abierto={accion === "modo"} hrefCerrar={volver} operador={sesion.operador} />
      ) : (
        <DialogoModo abierto={accion === "modo"} hrefCerrar={volver} ensayo={ensayo} />
      )}
      {d && territorio?.puede && departamentos && (
        <DialogoServidor
          titulo="Registrar el territorio"
          detalle="Cópialo de la resolución. Fuera de ese lugar nadie puede comprar."
          abierto
          hrefCerrar={volver}
          accion={registrarTerritorio}
          ocultos={{ id: d.id }}
          textoBoton="Registrar"
          campos={[{ nombre: "fuente", tipo: "texto", etiqueta: "De dónde sale", ayuda: "Por ejemplo, el número y la fecha de la resolución.", maximo: 300 }]}
        >
          <CamposTerritorio
            alcance={territorio.alcance}
            lugares={territorio.codigos.map((codigo, i) => ({ codigo, nombre: territorio.lugares[i] ?? codigo }))}
            departamentos={departamentos.ok ? departamentos.valor : []}
          />
        </DialogoServidor>
      )}
      {d && (
        <>
          {doc === "radicado" && d.radicadoDatos && (
            <DialogoArchivo
              abierto
              hrefCerrar={volver}
              archivo={{ nombre: comprobante?.nombre ?? d.radicadoDatos.numero }}
              detalle={
                comprobante
                  ? `${comprobante.peso} · lo subió ${NOMBRE_PERSONA[d.radicadoDatos.quien]}`
                  : d.radicadoDatos.simulado
                    ? "Radicado simulado"
                    : `Lo devolvió el operador aliado${d.radicadoDatos.recibido ? ` ${cuandoLlego(d.radicadoDatos.recibido, ahora)}` : ""}`
              }
            >
              <Datos
                columnas={2}
                filas={[
                  { etiqueta: "Radicado", valor: d.radicadoDatos.numero },
                  { etiqueta: "Fecha", valor: fechaHora(d.radicadoDatos.fecha) },
                  { etiqueta: "Radicó", valor: NOMBRE_PERSONA[d.radicadoDatos.quien] },
                  { etiqueta: "Por medio de", ...medio(d.radicadoDatos.ante, d.radicadoDatos.convenio) },
                ]}
              />
            </DialogoArchivo>
          )}
          <DialogoAccion
            key={`radicar-${d.id}`}
            titulo={d.modo === "propio" ? "Registra el radicado" : `¿Radicar el trámite de la ${d.id}?`}
            detalle={
              d.modo === "propio"
                ? `Radica primero en la ventanilla y escribe aquí el número que te dieron. Desde esa fecha cuentan ${DIAS_DE_RESPUESTA} días hábiles para la respuesta.`
                : d.modo === "simulado"
                  ? "Es una simulación: no se envía nada. Te damos un radicado simulado y eliges la respuesta."
                  : `Enviamos los ${d.documentos.length} documentos al operador aliado. El radicado llega en unos minutos y desde ahí cuentan ${DIAS_DE_RESPUESTA} días hábiles.`
            }
            abierto={accion === "radicar" && !!ofrece("radicar") && !bloqueo}
            hrefCerrar={volver}
            accion={radicar}
            ocultos={{ id: d.id }}
            textoBoton={d.modo === "propio" ? "Guardar el radicado" : "Radicar"}
            tono="aprobar"
          >
            {d.modo === "propio" ? (
              <CamposRadicado ahora={ahora} />
            ) : (
              <Datos
                columnas={2}
                filas={[
                  { etiqueta: "Juega con", valor: NOMBRE_LOTERIA[d.rifa.loteria] },
                  { etiqueta: "Por medio de", ...medio(d.radicarAnte, d.convenio) },
                ]}
              />
            )}
          </DialogoAccion>
          <DialogoRegistrar
            key={`registrar-${d.id}`}
            abierto={accion === "registrar" && d.paso === "esperando" && !!ofrece("registrar_respuesta")}
            hrefCerrar={volver}
            accion={registrarRespuesta}
            id={d.id}
            rifador={d.rifador}
            {...derechos}
          />
          <DialogoAccion
            titulo="¿Desistir de este trámite?"
            detalle="El trámite se cierra y la rifa vuelve al rifador. No se puede vender mientras no se radique de nuevo."
            abierto={accion === "desistir" && !!ofrece("desistir")}
            hrefCerrar={volver}
            accion={desistirTramite}
            ocultos={{ id: d.id }}
            textoBoton="Desistir"
            tono="rechazar"
            motivo={{ opciones: MOTIVOS_DESISTIR }}
          />
          <DialogoPasar
            abierto={accion === "pasar"}
            hrefCerrar={volver}
            pantalla="A5"
            id={d.id}
            que="este trámite"
            personas={pasar?.personas ?? tramitan}
            {...(pasar ? { motivos: pasar.motivos } : {})}
            {...(d.responsable ? { actual: d.responsable } : {})}
          />
        </>
      )}
    </Pagina>
  );
}
