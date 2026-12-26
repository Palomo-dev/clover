/** Revisión automática contra `/admin/revision-automatica`. */
import type {
  AreaRevision, CambioArea, CasoRevision, ColorRevision, DetalleArea, FilaMuestra, FilaRevisionAutomatica, MinimoArea, ModoRevision,
  RepositorioAutomatica, ResumenArea,
} from "../tipos/automatica";
import { fechaHora, hecho, leido, lista, numero, obj, r, si, texto, textos, type J, type Nucleo } from "./comun";

const RUTA = "/admin/revision-automatica";
const pct = (v: unknown) => {
  const n = numero(v);
  return n === undefined ? undefined : n / 100;
};
const modo = (v: unknown): ModoRevision => (v === "encendida" || v === "observacion" ? v : "apagada");
const color = (v: unknown): ColorRevision | null => (v === "verde" || v === "amarillo" || v === "rojo" ? v : null);

const cambio = (x: J): CambioArea => ({
  desde: modo(x.desde),
  hacia: modo(x.hacia),
  cuando: fechaHora(x.en) ?? "",
  ...si("quien", texto(x.por)),
  ...si("aprobo", texto(x.aprobado_por)),
  ...si("explicacion", texto(x.explicacion)),
});

export function areaDe(x: J): ResumenArea {
  const n = (k: string) => numero(x[k]) ?? 0;
  const ultimo = obj(x.ultimo_cambio);
  return {
    area: (texto(x.area) ?? "identidad") as AreaRevision,
    nombre: texto(x.nombre) ?? "",
    estado: x.estado === "sin_respuesta" ? "sin_respuesta" : modo(x.estado),
    modo: modo(x.modo),
    texto: texto(x.texto) ?? "",
    enEspera: n("en_espera"),
    llegaron: n("llegaron"),
    sistema: n("sistema"),
    listas: n("listas_para_aprobar"),
    persona: n("persona"),
    frenadas: n("frenadas"),
    soloAnotadas: n("solo_anotadas"),
    porRevisar: n("por_revisar"),
    ...(ultimo ? { ultimoCambio: cambio(ultimo) } : {}),
    ...si("pedidoEncender", texto(x.pedido_encender)),
  };
}

export function filaRevision(x: J): FilaRevisionAutomatica {
  return {
    codigo: texto(x.codigo) ?? "",
    area: (texto(x.area) ?? "identidad") as AreaRevision,
    areaNombre: texto(x.area_nombre) ?? "",
    objeto: texto(x.objeto) ?? "",
    nombre: texto(x.nombre) ?? texto(x.objeto) ?? "",
    color: color(x.color),
    accion: texto(x.accion) ?? "",
    accionTexto: texto(x.accion_texto) ?? "",
    creada: fechaHora(x.creada_en) ?? "",
    ...si("colorTexto", texto(x.color_texto)),
    ...si("razon", texto(x.razon)),
    ...si("revisada", fechaHora(x.revisada_en)),
    ...(x.decision_persona === "aprobo" || x.decision_persona === "no_aprobo" ? { decisionPersona: x.decision_persona } : {}),
    ...si("decididaPor", texto(x.decidida_por)),
  };
}

function muestra(x: J): FilaMuestra {
  return {
    codigo: texto(x.revision) ?? "",
    area: (texto(x.area) ?? "identidad") as AreaRevision,
    objeto: texto(x.objeto) ?? "",
    nombre: texto(x.nombre) ?? texto(x.objeto) ?? "",
    origen: texto(x.origen) ?? "azar",
    estado: x.estado === "bien" || x.estado === "error" ? x.estado : "pendiente",
    elegida: fechaHora(x.elegida_en) ?? "",
    ...si("miradaPor", texto(x.mirada_por)),
    ...si("mirada", fechaHora(x.mirada_en)),
    ...si("condicion", texto(x.condicion)),
    ...si("explicacion", texto(x.explicacion)),
  };
}

export function operacionesAutomatica(n: Nucleo): RepositorioAutomatica {
  return {
    resumenRevision: (token) =>
      leido(async () => {
        const x = await n.get(token, RUTA);
        return {
          dia: texto(x.dia) ?? "",
          porElSistema: numero(x.resueltas_por_el_sistema) ?? 0,
          total: numero(x.total) ?? 0,
          ...si("porcentaje", pct(x.porcentaje_pb)),
          areas: lista(x.areas).map(areaDe),
          pasaronAUnaPersona: lista(x.pasaron_a_una_persona).map(filaRevision),
          muestraPendiente: numero(x.muestra_pendiente) ?? 0,
        };
      }),
    areaRevision: (token, area) =>
      leido(async (): Promise<DetalleArea> => {
        const x = await n.get(token, `${RUTA}/areas/${area}`);
        const u = obj(x.ultimos_30_dias) ?? {};
        return {
          ...areaDe(x),
          version: texto(x.version_reglas) ?? "",
          minimos: lista(x.minimos).map((m): MinimoArea => ({
            clave: texto(m.clave) ?? "",
            valor: Array.isArray(m.valor) ? textos(m.valor) : ((m.valor ?? "") as MinimoArea["valor"]),
            unidad: texto(m.unidad) ?? "",
            descripcion: texto(m.descripcion) ?? "",
            simulable: (texto(m.clave) ?? "").endsWith("_pb"),
          })),
          siempreUnaPersona: textos(x.siempre_una_persona),
          ultimos30: {
            comparadas: numero(u.comparadas) ?? 0,
            coinciden: numero(u.coinciden) ?? 0,
            aprobadasDeMas: numero(u.habria_aprobado_de_mas) ?? 0,
            muestraBien: numero(u.muestra_bien) ?? 0,
            muestraErrores: numero(u.muestra_errores) ?? 0,
            muestraPendiente: numero(u.muestra_pendiente) ?? 0,
            ...si("coincidenPorcentaje", pct(u.coinciden_pb)),
            ...si("aciertosPorcentaje", pct(u.aciertos_pb)),
          },
          cambios: lista(x.cambios).map(cambio),
        };
      }),
    simularMinimo: (token, area, clave, valor) =>
      leido(async () => {
        const x = await n.get(token, `${RUTA}/areas/${area}/simulacion`, { clave, valor });
        return {
          clave,
          vigente: numero(x.vigente) ?? 0,
          valor: numero(x.valor) ?? valor,
          dias: numero(x.dias) ?? 7,
          revisadas: numero(x.revisadas) ?? 0,
          masAUnaPersona: numero(x.mas_a_una_persona) ?? 0,
          menosAUnaPersona: numero(x.menos_a_una_persona) ?? 0,
        };
      }),
    casosRevision: (token, f) =>
      leido(async () => {
        const porPagina = f.porPagina ?? 10;
        const x = await n.get(token, `${RUTA}/casos`, { area: f.area, color: f.color, accion: f.accion, objeto: f.busqueda, pagina: f.pagina ?? 1, por_pagina: porPagina });
        return { elementos: lista(x.items).map(filaRevision), total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? 1, porPagina };
      }),
    casoRevision: (token, codigo) =>
      leido(async (): Promise<CasoRevision> => {
        const x = await n.get(token, `${RUTA}/casos/${r(codigo)}`);
        const m = obj(x.muestra);
        return {
          ...filaRevision(x),
          condiciones: lista(x.condiciones).map((c) => ({
            clave: texto(c.clave) ?? "",
            titulo: texto(c.titulo) ?? "",
            color: color(c.color) ?? "amarillo",
            detalle: texto(c.detalle) ?? "",
            ...si("valorPb", numero(c.valor_pb)),
            ...si("minimoPb", numero(c.minimo_pb)),
          })),
          ...si("version", texto(x.version_reglas)),
          sinAnalisis: x.sin_analisis === true,
          intentos: numero(x.intentos) ?? 0,
          ...si("proximoIntento", fechaHora(x.proximo_intento_en)),
          ...(m ? { muestra: muestra(m) } : {}),
          anteriores: lista(x.anteriores).map(filaRevision),
        };
      }),
    muestraRevision: (token, f) =>
      leido(async () => {
        const porPagina = f.porPagina ?? 8;
        const x = await n.get(token, `${RUTA}/muestra`, { estado: "pendiente", pagina: f.pagina ?? 1, por_pagina: porPagina });
        return { elementos: lista(x.items).map(muestra), total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? 1, porPagina };
      }),
    apagarRevision: (token, area, m) =>
      n.escribir(token, async () =>
        hecho(undefined, await n.pedir("POST", `${RUTA}/areas/${area}/apagado`, token, { cuerpo: { motivo_codigo: m.codigo, explicacion: m.explicacion } }), "Área apagada. Desde ya, todo lo ve una persona."),
      ),
    pedirEncenderRevision: (token, area, modo, m) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `${RUTA}/areas/${area}/encendido`, token, { cuerpo: { modo, motivo_codigo: m.codigo, explicacion: m.explicacion } }),
          "Pedido enviado. Falta que otra persona lo apruebe.",
        ),
      ),
    reintentarRevision: (token, area) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${RUTA}/areas/${area}/reintento`, token);
        const c = numero(x.adelantados) ?? 0;
        return hecho(undefined, x, c > 0 ? `Volvemos a intentar ${c === 1 ? "1 caso" : `${c} casos`} ahora.` : "No hay nada esperando al análisis.");
      }),
    responderMuestra: (token, codigo, res) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `${RUTA}/muestra/${r(codigo)}/respuesta`, token, {
            cuerpo: { de_acuerdo: res.deAcuerdo, ...si("condicion", res.condicion), ...si("explicacion", res.explicacion) },
          }),
          "Respuesta guardada.",
        ),
      ),
  };
}
