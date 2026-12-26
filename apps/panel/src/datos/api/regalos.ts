/** Regalos de los rifadores contra `/admin/regalos`. Casi todo va solo: aquí llega lo que el sistema no pudo cerrar. */
import type { IdRifa } from "../tipos/comun";
import type { DetalleRegalo, FilaRegalo, GanadorRegalo, RepositorioRegalos, SegmentoRegalos } from "../tipos/servidor";
import { falla, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, type J, type Nucleo } from "./comun";

const SIN_PERMISO = falla("sin_permiso", "Tu rol no puede ver los regalos.");
export const MOTIVO_REGALO: Record<string, string> = {
  prueba_no_coincide: "La prueba no coincide",
  prueba_ilegible: "La prueba no se lee",
  prueba_repetida: "La prueba ya se usó",
  no_llego: "Dice que no le llegó",
  no_veo: "Dice que no lo ve",
  llego_menos: "Dice que le llegó menos",
  datos_mal: "Los datos estaban mal",
  atrasado: "El rifador se atrasó",
};
const frase = (m: string | undefined) => (m ? (MOTIVO_REGALO[m] ?? m.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())) : "");

function fila(x: J): FilaRegalo {
  const rifa = obj(x.rifa);
  return {
    codigo: texto(x.codigo) ?? "",
    nombre: texto(x.nombre) ?? "",
    que: texto(x.que) ?? "",
    rifa: (texto(rifa?.codigo) ?? texto(x.rifa) ?? "") as IdRifa,
    premio: texto(rifa?.premio) ?? texto(x.premio) ?? "",
    rifador: texto(obj(x.rifador)?.nombre) ?? texto(x.rifador) ?? "",
    estado: texto(x.estado) ?? "",
    estadoTexto: texto(x.estado_texto) ?? "",
    ...si("elegir", fechaHora(x.elegir_en)),
    ...si("vence", fechaHora(x.vence_en)),
    porResolver: lista(x.por_resolver).map((p) => ({ id: texto(p.id) ?? "", alias: texto(p.alias) ?? "", motivo: frase(texto(p.motivo)) })),
  };
}

function ganador(x: J): GanadorRegalo {
  const rec = obj(x.reclamo);
  const per = obj(x.persona);
  const a = obj(x.acciones) ?? {};
  const freno = obj(x.freno);
  return {
    id: texto(x.id) ?? "",
    alias: texto(x.alias) ?? "",
    puesto: numero(x.puesto) ?? 0,
    boleto: texto(x.boleto) ?? "",
    suplente: x.suplente === true,
    estado: texto(x.estado) ?? "",
    estadoTexto: texto(x.estado_texto) ?? "",
    ...si("entregarHasta", fechaHora(x.entregar_hasta)),
    ...si("enviado", fechaHora(x.enviado_en)),
    ...si("datos", texto(x.datos)),
    diasAtraso: numero(x.dias_atraso) ?? 0,
    ...(typeof x.a_tiempo === "boolean" ? { aTiempo: x.a_tiempo } : {}),
    pruebas: lista(x.pruebas).map((p) => ({
      archivo: texto(p.archivo_ref) ?? "",
      ...si("subida", fechaHora(p.subida_en)),
      coincide: p.coincide === true,
      chequeos: lista(p.chequeos).map((c) => ({ codigo: texto(c.codigo) ?? "", texto: texto(c.texto) ?? "", cumple: c.cumplido === true })),
    })),
    ...(rec
      ? {
          reclamo: {
            motivo: texto(rec.motivo_texto) ?? frase(texto(rec.motivo)),
            ...si("detalle", texto(rec.detalle)),
            ...si("cuando", fechaHora(rec.cuando ?? rec.en ?? rec.reclamado_en)),
            ...si("respuesta", texto(rec.respuesta) ?? texto(rec.respuesta_rifador) ?? texto(obj(rec.respuesta)?.texto)),
            informacion: lista(rec.informacion).map((i) => ({ id: texto(i.id) ?? "", ...si("texto", texto(i.texto)), ...si("archivo", texto(i.archivo_ref)), ...si("cuando", fechaHora(i.cuando)) })),
          },
        }
      : {}),
    ...(per ? { persona: { motivo: frase(texto(per.motivo)), ...si("vence", fechaHora(per.vence)) } } : {}),
    ...si("decision", texto(obj(x.decision)?.texto)),
    ...(freno && !texto(freno.levantado_en) ? { freno: fechaHora(freno.desde) ?? "" } : {}),
    acciones: {
      escribir: a.escribir === true,
      ultimoPlazo: a.ultimo_plazo === true,
      sancionar: a.sancionar === true,
      resolver: a.resolver === true,
      revisarPrueba: a.revisar_prueba === true,
      levantarFreno: a.levantar_freno === true,
    },
  };
}

/** Quiénes no participan, por motivo. Uno que no conocemos cuenta en `otros`: nadie se pierde de la suma. */
export function porFueraDe(x: J): DetalleRegalo["porFuera"] {
  const { misma_cuenta, misma_persona, rifador_y_equipo, misma_direccion, ...resto } = x;
  return {
    mismaCuenta: numero(misma_cuenta) ?? 0,
    mismaPersona: numero(misma_persona) ?? 0,
    rifadorYEquipo: numero(rifador_y_equipo) ?? 0,
    mismaDireccion: numero(misma_direccion) ?? 0,
    otros: Object.values(resto).reduce<number>((s, v) => s + (numero(v) ?? 0), 0),
  };
}

export function operacionesRegalos(n: Nucleo): RepositorioRegalos {
  const mandar = (token: string, ruta: string, cuerpo: unknown, mensaje: string) =>
    n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/regalos/${ruta}`, token, { cuerpo }), mensaje));
  const de = (codigo: string, g: string, paso: string) => `${r(codigo)}/ganadores/${r(g)}/${paso}`;
  return {
    async colaRegalos(token, f) {
      if (!(await n.lectura(token, "regalos.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const porPagina = f.porPagina ?? 8;
        const x = await n.get(token, "/admin/regalos", { segmento: f.segmento ?? "por_resolver", q: f.busqueda, pagina: f.pagina ?? 1, por_pagina: porPagina });
        const s = obj(x.segmentos) ?? {};
        const c = (k: SegmentoRegalos) => numero(s[k]) ?? 0;
        return {
          segmentos: { por_resolver: c("por_resolver"), en_curso: c("en_curso"), cumplidos: c("cumplidos"), todos: c("todos") },
          filas: { elementos: lista(x.items).map(fila), total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? 1, porPagina },
        };
      });
    },
    async metricasRegalos(token) {
      if (!(await n.lectura(token, "regalos.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const x = await n.get(token, "/admin/regalos/metricas");
        const par = (v: unknown) => ({ cuantos: numero(obj(v)?.cuantos) ?? 0, de: numero(obj(v)?.de) ?? 0 });
        return {
          regalos: numero(x.regalos) ?? 0,
          personas: numero(x.personas) ?? 0,
          aTiempo: par(x.a_tiempo),
          sinIntervenir: par(x.sin_intervenir),
          valorEntregado: numero(x.valor_entregado) ?? 0,
          ...si("nota", texto(x.nota)),
        };
      });
    },
    async detalleRegalo(token, codigo) {
      const s = await n.lectura(token, "regalos.ver");
      if (!s) return SIN_PERMISO;
      return leido(async (): Promise<DetalleRegalo> => {
        const x = await n.get(token, `/admin/regalos/${r(codigo)}`);
        const fuera = obj(x.por_fuera) ?? {};
        const comp = obj(x.compromiso);
        const ganadores = lista(x.ganadores).map(ganador);
        return {
          ...fila(x),
          porResolver: ganadores.filter((g) => g.persona).map((g) => ({ id: g.id, alias: g.alias, motivo: g.persona?.motivo ?? "" })),
          ...si("vence", ganadores.flatMap((g) => (g.persona?.vence ? [g.persona.vence] : [])).sort()[0]),
          ...si("descripcion", texto(x.descripcion)),
          valor: numero(x.valor) ?? 0,
          cantidad: numero(x.cantidad) ?? 0,
          total: numero(x.total) ?? 0,
          participan: numero(x.participantes) ?? numero(x.participan) ?? 0,
          porFuera: porFueraDe(fuera),
          ...si("listaCerrada", fechaHora(x.lista_cerrada_en)),
          ...si("elegidos", fechaHora(x.elegidos_en)),
          ...(texto(comp?.texto) ? { compromiso: { texto: texto(comp?.texto) ?? "", ...si("cuando", fechaHora(comp?.cuando)) } } : {}),
          ...si("nota", texto(x.nota)),
          puede: s.permisos.includes("regalos.gestionar") && !s.soloLectura,
          puedeDetener: x.puede_detener === true,
          ganadores,
        };
      });
    },
    async comprobarRegalo(token, codigo) {
      if (!(await n.lectura(token, "regalos.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const x = await n.get(token, `/admin/regalos/${r(codigo)}/comprobacion`);
        const c = obj(x.comprobacion);
        return {
          coincide: c ? c.da_lo_mismo === true : null,
          pasos: lista(x.pasos).map((p) => ({ titulo: texto(p.titulo) ?? "", detalle: texto(p.texto) ?? "" })),
          elegidos: lista(x.ganadores).map((g) => ({ puesto: numero(g.puesto) ?? 0, alias: texto(g.alias) ?? "", ...si("boleto", texto(g.boleto)) })),
          datos: [
            ...(numero(x.participantes) !== undefined ? [{ etiqueta: "Participaron", valor: String(numero(x.participantes)) }] : []),
            ...(texto(x.huella_en_grupos) ? [{ etiqueta: "Huella de la lista", valor: texto(x.huella_en_grupos) as string }] : []),
            ...(texto(x.numero_aleatorio) ? [{ etiqueta: "Número al azar", valor: texto(x.numero_aleatorio) as string }] : []),
          ],
        };
      });
    },
    detenerRegalo: (token, c, m) => mandar(token, `${r(c)}/detencion`, motivoApi(m), "Detuviste el regalo. Ya le avisamos al rifador."),
    escribirRegalo: (token, c, g, mensaje) => mandar(token, de(c, g, "mensaje"), { mensaje }, "Le escribiste al rifador."),
    ultimoPlazoRegalo: (token, c, g, hasta, que_dijo) => mandar(token, de(c, g, "ultimo-plazo"), { hasta, que_dijo }, "Le diste un último plazo."),
    resolverRegalo: (token, c, g, respuesta, explicacion) => mandar(token, de(c, g, "resolucion"), { respuesta, explicacion }, "Resolviste el reclamo. Ya les avisamos a los dos."),
    aceptarPruebaRegalo: (token, c, g, m) => mandar(token, de(c, g, "prueba/aceptacion"), motivoApi(m), "Aceptaste la prueba."),
    pedirPruebaRegalo: (token, c, g, mensaje) => mandar(token, de(c, g, "prueba/pedido"), { mensaje }, "Le pediste otra prueba al rifador."),
    sancionarRegalo: (token, c, g, tipo, m) => mandar(token, de(c, g, "sancion"), { tipo, ...motivoApi(m) }, "Propusiste la sanción. Falta que otra persona la apruebe."),
    levantarFrenoRegalo: (token, c, g, m) => mandar(token, de(c, g, "freno/levantamiento"), motivoApi(m), "El rifador ya puede crear regalos y rifas."),
  };
}
