/** A6 contra el servidor: lo que Clover leyó en las páginas de las loterías, las dudas y el cambio de fecha. */
import type { FechaHora, IdRifa } from "../tipos/comun";
import type { CapturaFuente, EventoDetalle } from "../tipos/operacion";
import type { CambioEnLista, CambioPedido, DecisionSorteo, FechaSorteo, LecturaSorteo, PropuestaFecha, RepositorioLectura } from "../tipos/lectura";
import { clavePersona, falla, fechaHora, hecho, leido, r, si, texto, type Nucleo } from "./comun";
import type * as C from "./contrato";
import { subir } from "./respaldos";
import { aBogota, capturaFuente } from "./mapeo";

const deFuente = (n: number): 1 | 2 => (n === 2 ? 2 : 1);
const cuando = (v: string | null | undefined): FechaHora | undefined => aBogota(v ?? undefined);

/** `yo`: quien mira, para saber si ya escribió el resultado. */
export function lecturaDe(s: C.SorteoDetalle, puedeConfirmar: boolean, yo: string | undefined): LecturaSorteo | undefined {
  const x = s.lectura;
  if (!x) return undefined;
  const aprobaron = s.separacion.aprobaron_la_rifa.map((p) => p.nombre);
  const deUnaPersona = s.capturas.find((c) => c.origen !== "clover");
  const { fuente: _fuente, ...escrita } = deUnaPersona ? capturaFuente(deUnaPersona, s.fecha_sorteo) : ({} as CapturaFuente);
  const loEscribiste = s.capturas.some((c) => c.capturado_por && clavePersona(c.capturado_por) === yo);
  const apruebo = aprobaron.some((a) => clavePersona(a) === yo);
  const razon = !puedeConfirmar
    ? "Tu rol no puede decidir el resultado."
    : apruebo
      ? "Aprobaste esta rifa: decide otra persona."
      : loEscribiste && x.duda === "por_confirmar"
        ? "Tú escribiste el resultado: lo confirma otra persona."
        : undefined;
  return {
    ...si("duda", x.duda),
    ...si("titulo", x.titulo),
    ...si("decidirAntes", cuando(x.decidir_antes)),
    ...si("jugoEl", x.jugo_el),
    fuentes: x.fuentes.map((f) => ({
      fuente: deFuente(f.fuente),
      nombre: f.nombre,
      ...si("pagina", f.pagina),
      leeSola: f.lee_sola,
      ...si("ultimoIntento", cuando(f.ultimo_intento_en)),
      ...si("falla", f.falla),
    })),
    opciones: x.opciones.map((o) => ({ fuente: o.fuente, numero: o.numero_premio_mayor, serie: o.serie ?? "", boleto: o.boleto, ...si("titular", o.titular) })),
    ...(deUnaPersona ? { escrita } : {}),
    puedenDecidir: (s.pueden_confirmar ?? []).map((p) => p.nombre),
    aprobaron,
    loEscribiste,
    puede: razon === undefined,
    ...si("razon", razon),
  };
}

function propuestaDe(p: C.PropuestaFecha): PropuestaFecha {
  const c = p.caso_anterior;
  return {
    antes: aBogota(p.antes),
    ...si("despues", cuando(p.despues)),
    ...si("festivo", p.festivo),
    ...si("numeroSorteo", p.numero_sorteo),
    loAnuncia: p.lo_anuncia,
    ...si("pagina", p.pagina),
    ...(c ? { casoAnterior: { tocaba: c.tocaba, jugo: c.jugo, lectura: c.lectura_id, ...si("numeroSorteo", c.numero_sorteo) } } : {}),
    ...si("motivo", p.motivo),
  };
}

function pedidoDe(a: C.AprobacionSalida): CambioPedido {
  const d = a.datos;
  return {
    codigo: a.codigo,
    antes: fechaHora(d.antes) ?? "",
    despues: fechaHora(d.despues) ?? "",
    motivo: texto(d.motivo) ?? "",
    ...si("enlace", texto(d.enlace)),
    ...si("acto", texto(d.acto)),
    primera: { quien: clavePersona(a.primera.quien), cuando: cuando(a.primera.cuando) ?? "" },
    puedesFirmar: a.puedes_aprobar,
    puedesRechazar: a.puedes_rechazar,
    ...si("razon", a.razon),
  };
}

export function fechaSorteoDe(f: C.FechaDelSorteo | null | undefined): FechaSorteo | undefined {
  if (!f) return undefined;
  return {
    ...si("vigente", cuando(f.vigente)),
    ...si("cierre", cuando(f.cierre_ventas_en)),
    conAutorizacion: f.con_autorizacion,
    ...(f.propuesta ? { propuesta: propuestaDe(f.propuesta) } : {}),
    ...(f.pendiente ? { pedido: pedidoDe(f.pendiente) } : {}),
    puede: f.puedes_cambiar,
    ...si("razon", f.razon),
    compradores: f.compradores,
    diasDeJuego: f.dias_de_juego,
    cambios: f.cambios.map((c) => ({
      antes: aBogota(c.antes),
      ...si("despues", cuando(c.despues)),
      motivo: c.motivo ?? "",
      ...si("enlace", c.enlace),
      ...si("acto", c.acto),
      ...si("hechoPor", c.hecho_por?.nombre),
      hechoEn: aBogota(c.hecho_en),
      ...si("avisos", c.avisos),
    })),
  };
}

export const cambioEnLista = (p: C.ProximoSorteo): CambioEnLista | undefined =>
  p.espera_firma ? "espera_firma" : p.cambia_de_dia ? "por_decidir" : p.fecha_cambiada ? "cambiada" : undefined;

/** Lo que pasó con la fecha, más el aviso que salió con cada cambio. El más nuevo primero. */
export function historialDeFecha(p: C.ProximoSorteoDetalle): EventoDetalle[] {
  const pasos = p.historial.map((h): EventoDetalle => ({
    cuando: aBogota(h.cuando),
    actor: { tipo: "sistema" },
    accion: h.que,
    quien: h.quien?.nombre ?? "Clover",
  }));
  const avisos = (p.fecha?.cambios ?? []).flatMap((c): EventoDetalle[] =>
    c.avisos?.terminado
      ? [{ cuando: aBogota(c.hecho_en), actor: { tipo: "sistema" }, accion: `avisó a ${c.avisos.avisados === 1 ? "1 comprador" : `${c.avisos.avisados} compradores`} y al rifador`, quien: "Clover" }]
      : [],
  );
  return [...avisos, ...pasos].sort((a, b) => b.cuando.localeCompare(a.cuando));
}

export function operacionesLectura(n: Nucleo, sorteoDe: (token: string, id: IdRifa) => Promise<C.SorteoResumen | undefined>): RepositorioLectura {
  const sinSorteo = falla("estado_invalido", "Esta rifa todavía no tiene sorteo: se programa cuando cierren las ventas.");
  const alSorteo = (token: string, id: IdRifa, paso: string, cuerpo: () => Promise<unknown>, mensaje: string) =>
    n.escribir(token, async () => {
      const s = await sorteoDe(token, id);
      if (!s) return sinSorteo;
      return hecho(undefined, await n.pedir("POST", `/admin/sorteos/${s.id}/${paso}`, token, { cuerpo: await cuerpo() }), mensaje);
    });
  const nada = () => Promise.resolve(undefined);
  const fechaDe = (id: IdRifa) => `/admin/rifas/${r(id)}/fecha-sorteo`;
  return {
    decidirSorteo: (token, id, d) => alSorteo(token, id, "decision", () => cuerpoDecision(n, token, d), "Resultado confirmado. Queda en la bitácora."),
    volverALeer: (token, id) => alSorteo(token, id, "lectura", nada, "Leímos otra vez las páginas."),
    descartarLectura: (token, id) => alSorteo(token, id, "lectura/descarte", nada, "Quitamos esa lectura."),

    async copiaGuardada(token, lectura) {
      if (!(await n.lectura(token, "sorteos.ver"))) return falla("sin_permiso", "Tu rol no puede ver los sorteos.");
      return leido(async () => {
        const x = await n.get<C.CopiaGuardada>(token, `/admin/sorteos/lecturas/${r(lectura)}`);
        return { fuente: x.nombre_fuente, url: x.url, leida: aBogota(x.leida_en), resultado: x.resultado, huella: x.sha256, pagina: x.pagina };
      });
    },

    cambiarFechaSorteo: (token, id, e, conAutorizacion) =>
      n.escribir(token, async () => {
        const cuerpo = { fecha: e.fecha, motivo: e.motivo, ...si("enlace", e.enlace), ...si("acto", e.acto) };
        const x = await n.pedir("POST", `${fechaDe(id)}${conAutorizacion ? "/pedido" : ""}`, token, { cuerpo });
        return hecho(undefined, x, conAutorizacion ? "Pediste el cambio de fecha. Falta la firma de otra persona." : "Cambiaste la fecha. Ya estamos avisando a los compradores y al rifador.");
      }),
    fechaEstaBien: (token, id) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `${fechaDe(id)}/sin-cambio`, token), "La fecha queda como está.")),
  };
}

async function cuerpoDecision(n: Nucleo, token: string, d: DecisionSorteo): Promise<unknown> {
  const e = d.escrito;
  return {
    revise: d.revise,
    pasar_fecha: d.pasarFecha,
    ...si("motivo", d.motivo),
    ...si("enlace", d.enlace),
    ...(e
      ? {
          escrito: {
            nombre_fuente: e.fuente,
            numero_premio_mayor: e.numero,
            serie: e.serie,
            // La foto, si la hay; si no, la página donde lo vio.
            evidencia_ref: e.evidencia ? await subir(n, token, "evidencia_resultado", e.evidencia) : (e.enlace ?? ""),
            ...si("enlace", e.enlace),
            ...si("numero_sorteo_loteria", e.numeroSorteo),
            ...si("fecha_sorteo_loteria", e.fechaSorteo),
          },
        }
      : si("fuente", d.fuente)),
  };
}

export const tieneFecha = (f: C.FechaDelSorteo | null | undefined): boolean => Boolean(f && (f.propuesta || f.pendiente || f.cambios.length > 0));
