/** El respaldo de Clover contra `/admin/respaldos`: la cola, cada caso con su compra, y el fondo. */
import { valorDe } from "./juego";
import type { Aprobacion, Fecha, IdRifa, IdUsuario } from "../tipos/comun";
import type { DiaSemana } from "../tipos/dinero";
import type {
  ArchivoSubido, CambioLoteria, CasoRespaldo, DetalleRespaldo, EstadoCasoRespaldo, FilaRespaldo, GiroDerechos, LlamadaRespaldo, PedidoAprobacion, RepositorioPedidos, RepositorioRespaldos,
  SegmentoRespaldos,
} from "../tipos/servidor";
import { CLAVES_PESO, NOMBRE_PESO } from "../tipos/servidor";
import { clavePersona, falla, fecha, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, type J, type Nucleo } from "./comun";

const SIN_PERMISO = falla("sin_permiso", "Tu rol no puede ver los respaldos.");

/** Sube un archivo y devuelve su referencia `ARC-…`. */
export async function subir(n: Nucleo, token: string, proposito: string, a: ArchivoSubido): Promise<string> {
  const formulario = new FormData();
  formulario.set("proposito", proposito);
  formulario.set("archivo", new Blob([a.bytes], { type: a.tipo }), a.nombre);
  const x = await n.pedir("POST", "/archivos", token, { formulario });
  return texto(x.referencia) ?? texto(x.codigo) ?? "";
}

const SEMANA: DiaSemana[] = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
const cambioDeLoteria = (c: CambioLoteria): J => ({
  ...(c.dia ? { dia_semana: SEMANA.indexOf(c.dia) } : {}),
  ...si("hora_sorteo", c.hora),
  ...si("resultados_url", c.pagina),
  ...(c.siguienteHabil !== undefined ? { regla_festivo: c.siguienteHabil ? "siguiente_habil" : "sin_regla" } : {}),
  ...si("lee_oficial", c.leeOficial),
  ...si("lee_segunda", c.leeSegunda),
});

const IDIOMA: Record<string, string> = { es: "español", en: "inglés", pt: "portugués" };
/** «Autoridad: Coljuegos · Textos legales en español». */
export const cambioDePais = (c: J | null | undefined): string =>
  [
    c && "autoridad" in c && `Autoridad: ${texto(c.autoridad) ?? "sin definir"}`,
    texto(c?.idioma_legal) && `Textos legales en ${IDIOMA[texto(c?.idioma_legal) ?? ""] ?? texto(c?.idioma_legal)}`,
    typeof c?.activo === "boolean" && (c.activo ? "Queda abierto" : "Queda cerrado"),
  ].filter(Boolean).join(" · ");

/** Lo que se dice al pedir: si nadie más puede aprobar, se avisa ahí mismo. */
export const pedido = (x: unknown): string => {
  const aviso = texto(obj(x)?.aviso);
  return aviso ? `Pediste el cambio. ${aviso}` : "Pediste el cambio. Falta que otra persona lo apruebe.";
};

/** El giro de los derechos, ya aprobado (`girado_en`) o todavía en el pedido (`fecha`). */
export function giroDe(x: J | null): GiroDerechos | undefined {
  const dia = fecha(x?.girado_en ?? x?.fecha);
  if (!x || !dia) return undefined;
  return { valor: numero(x.valor) ?? 0, fecha: dia, referencia: texto(x.referencia) ?? "", ...si("soporte", texto(x.soporte_ref)) };
}

export function pedidoDe(x: J): PedidoAprobacion {
  const datos = obj(x.datos) ?? {};
  const motivo = obj(x.motivo);
  const primera = obj(x.primera);
  const cambio = obj(datos.cambio);
  const pesos = lista(datos.pesos).length === 0 ? obj(datos.pesos) : null;
  // El correo viene suelto en `datos.valor`; los números van aparte, en `valor`.
  const correo = texto(x.objeto_id) === "correo_autoridad";
  const escrito = cambio?.valor ?? (correo ? (datos.valor ?? "") : undefined);
  const pidio: Aprobacion | undefined = primera ? { quien: clavePersona(primera.quien), cuando: fechaHora(primera.cuando) ?? "" } : undefined;
  const giro = texto(x.accion) === "derechos.registrar_giro" ? giroDe(datos) : undefined;
  return {
    codigo: texto(x.codigo) ?? "",
    accion: texto(x.accion) ?? "",
    titulo: correo ? "Cambiar el correo de la autoridad" : (texto(x.titulo) ?? ""),
    ...si("objeto", texto(x.rifa_codigo) ?? texto(x.objeto_id)),
    ...si("motivo", [texto(motivo?.texto)?.replace(/\.$/, ""), texto(motivo?.detalle)].filter(Boolean).join(". ") || undefined),
    ...si("valor", numero(datos.valor) ?? numero(datos.tope)),
    ...si(
      "cambio",
      giro
        ? [texto(x.rifa_codigo) ?? texto(datos.rifa_codigo), `$ ${giro.valor.toLocaleString("es-CO")}`, giro.referencia].filter(Boolean).join(" · ")
        : pesos
        ? CLAVES_PESO.flatMap((k) => (numero(pesos[k]) === undefined ? [] : [`${NOMBRE_PESO[k]} ${numero(pesos[k])}`])).join(" · ")
        : texto(x.accion) === "configuracion.pais"
          ? cambioDePais(cambio)
        : typeof escrito === "string"
          ? escrito || "Queda vacío"
          : undefined,
    ),
    ...(texto(x.objeto_id)?.startsWith("juego_") ? { regla: { antes: valorDe(datos.valor_anterior), despues: valorDe(datos.valor) } } : {}),
    ...si("giro", giro),
    ...(pidio ? { pidio } : {}),
    puedeAprobar: x.puedes_aprobar === true,
    puedeRechazar: x.puedes_rechazar === true,
    ...si("razon", texto(x.razon)),
  };
}

const filaDe = (x: J): FilaRespaldo => {
  const rifa = obj(x.rifa) ?? {};
  const rifador = obj(x.rifador) ?? {};
  const caso = lista(x.casos).at(-1);
  return {
    codigo: texto(x.codigo) ?? "",
    rifa: { id: (texto(rifa.codigo) ?? "") as IdRifa, nombre: texto(rifa.nombre) ?? "", combo: rifa.combo === true },
    rifador: { id: (texto(rifador.clave) ?? "") as IdUsuario, nombre: texto(rifador.nombre) ?? "" },
    estado: texto(x.estado) ?? "",
    estadoTexto: texto(x.estado_texto) ?? "",
    cubreHasta: numero(x.cubre_hasta) ?? 0,
    ...si("venceEntrega", fechaHora(x.vence_entrega)),
    ...si("pendiente", texto(x.pendiente)),
    ...(caso ? { caso: { codigo: texto(caso.codigo) ?? "", estado: (texto(caso.estado) ?? "por_llamar") as EstadoCasoRespaldo, ...si("pedido", fechaHora(caso.pedido_en)) } } : {}),
  };
};

export function casoRespaldoDe(x: J): CasoRespaldo {
  const premio = obj(x.premio) ?? {};
  const cot = obj(x.cotizacion);
  const com = obj(x.compra);
  const cita = obj(x.cita);
  const cobro = obj(x.cobro) ?? {};
  const a = obj(x.acciones) ?? {};
  return {
    codigo: texto(x.codigo) ?? "",
    estado: (texto(x.estado) ?? "por_llamar") as EstadoCasoRespaldo,
    premio: { nombre: texto(premio.nombre) ?? "", valor: numero(premio.valor) ?? 0 },
    ganador: texto(obj(x.ganador)?.nombre) ?? "",
    ...si("boleto", numero(x.boleto)),
    motivo: texto(x.motivo) ?? "",
    ...si("detalle", texto(x.detalle)),
    ...si("direccion", texto(x.direccion)),
    pedido: fechaHora(x.pedido_en) ?? "",
    ...si("vencio", fechaHora(x.vencio_en)),
    llamadas: lista(x.llamadas).map((l) => ({
      resultado: (texto(l.resultado) ?? "no_contesto") as LlamadaRespaldo["resultado"],
      ...si("nota", texto(l.nota)),
      quien: clavePersona(l.quien),
      cuando: fechaHora(l.cuando) ?? "",
    })),
    llamadasMinimas: numero(x.llamadas_minimas) ?? 0,
    ...(cot
      ? {
          cotizacion: {
            proveedor: texto(cot.proveedor) ?? "",
            descripcion: texto(cot.descripcion) ?? "",
            valor: numero(cot.valor) ?? 0,
            ...si("declarado", numero(cot.declarado)),
            mismoPremio: cot.mismo_premio === true,
            ...si("valorComercial", numero(cot.valor_comercial)),
            ...si("porQue", texto(cot.por_que)),
            ...si("cuando", fechaHora(cot.cuando)),
          },
        }
      : {}),
    ...si("respuestaGanador", texto(x.respuesta_ganador)),
    ...(com && numero(com.valor)
      ? {
          compra: {
            valor: numero(com.valor) ?? 0,
            deVentas: numero(com.de_ventas) ?? 0,
            deFondo: numero(com.de_fondo) ?? 0,
            ...si("quedaParaElRifador", numero(com.queda_para_el_rifador)),
            ...(com.primera ? { primera: clavePersona(com.primera) } : {}),
            ...(com.segunda ? { segunda: clavePersona(com.segunda) } : {}),
            ...si("aprobada", fechaHora(com.aprobada_en)),
          },
        }
      : {}),
    declaracionRecibida: x.declaracion_recibida === true,
    ...(cita ? { cita: { fecha: fecha(cita.fecha) ?? "", franja: texto(cita.franja) ?? "" } } : {}),
    ...si("entregado", fechaHora(x.entregado_en)),
    cobro: { debia: numero(cobro.debia) ?? 0, pago: numero(cobro.pago) ?? 0, debe: numero(cobro.debe) ?? 0 },
    acciones: {
      llamar: a.llamar === true,
      cotizar: a.cotizar === true,
      aprobarCompra: a.aprobar_compra === true,
      rechazarCompra: a.rechazar_compra === true,
      rifadorEntrego: a.rifador_entrego === true,
      entregar: a.entregar === true,
      cobrar: a.cobrar === true,
    },
  };
}

export function detalleRespaldoDe(x: J): DetalleRespaldo {
  const comp = obj(x.compromiso);
  const tope = obj(x.tope) ?? {};
  const pol = obj(x.poliza);
  const c = obj(x.cuentas) ?? {};
  const a = obj(x.acciones) ?? {};
  const casos = lista(x.todos_los_casos).map(casoRespaldoDe);
  const abierto = casos.filter((q) => q.estado !== "cancelado").at(-1);
  return {
    ...filaDe(x),
    ...si("activado", fechaHora(x.activado_en)),
    ...(texto(comp?.texto)
      ? { compromiso: { texto: texto(comp?.texto) ?? "", huella: texto(comp?.huella) ?? "", firmante: texto(comp?.firmante) ?? "", ...si("firmado", fechaHora(comp?.firmado_en)) } }
      : {}),
    tope: { general: numero(tope.general) ?? 0, ...si("aprobado", numero(tope.aprobado)), superado: tope.superado === true, ...si("pedido", fechaHora(tope.pedido_en)) },
    ...(pol
      ? { poliza: { aseguradora: texto(pol.aseguradora) ?? "", numero: texto(pol.numero) ?? "", valor: numero(pol.valor_asegurado) ?? 0, ...si("hasta", fecha(pol.vigente_hasta)) } }
      : {}),
    cuentas: {
      vendido: numero(c.vendido) ?? 0,
      comision: numero(c.comision) ?? 0,
      pasarela: numero(c.pasarela) ?? 0,
      guardado: numero(c.guardado) ?? 0,
      pondriaElFondo: numero(c.pondria_el_fondo) ?? 0,
    },
    ...(abierto ? { casoAbierto: abierto } : {}),
    otrosCasos: casos.filter((q) => q !== abierto).map((q) => ({ codigo: q.codigo, estado: q.estado })),
    pedidos: lista(x.aprobaciones_pendientes).map(pedidoDe),
    ...si("motivoFinal", texto(x.motivo_final)),
    acciones: { pedirTope: a.pedir_tope === true, revisarPoliza: a.revisar_poliza === true, anular: a.anular === true },
  };
}

export function operacionesRespaldos(n: Nucleo): RepositorioRespaldos {
  const caso = (codigo: string) => `/admin/respaldos/casos/${r(codigo)}`;
  const mandar = (token: string, metodo: "POST" | "PUT", ruta: string, cuerpo: unknown, mensaje: string) =>
    n.escribir(token, async () => hecho(undefined, await n.pedir(metodo, ruta, token, { cuerpo }), mensaje));
  return {
    async colaRespaldos(token, f) {
      if (!(await n.lectura(token, "respaldos.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const porPagina = f.porPagina ?? 8;
        const x = await n.get(token, "/admin/respaldos", { segmento: f.segmento ?? "por_atender", q: f.busqueda, pagina: f.pagina ?? 1, por_pagina: porPagina });
        const s = obj(x.segmentos) ?? {};
        const de = (k: SegmentoRespaldos) => numero(s[k]) ?? 0;
        return {
          segmentos: { por_atender: de("por_atender"), activos: de("activos"), cerrados: de("cerrados") },
          filas: { elementos: lista(x.filas).map(filaDe), total: numero(x.total) ?? 0, pagina: f.pagina ?? 1, porPagina },
        };
      });
    },
    async detalleRespaldo(token, codigo) {
      if (!(await n.lectura(token, "respaldos.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const x = await n.get(token, `/admin/respaldos/${r(codigo)}`);
        const d = detalleRespaldoDe(x);
        if (d.pedidos.length === 0) return d;
        // El detalle solo trae el código del pedido: quién lo puede aprobar sale de la lista de aprobaciones.
        const todos = (await n.todas(token, "/admin/aprobaciones", { estado: "pendiente" })).map(pedidoDe);
        return { ...d, pedidos: d.pedidos.flatMap((q) => todos.find((t) => t.codigo === q.codigo) ?? []) };
      });
    },
    async fondoRespaldo(token) {
      if (!(await n.lectura(token, "respaldos.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const [x, pedidos] = await Promise.all([
          n.get(token, "/admin/respaldos/fondo"),
          n.todas(token, "/admin/aprobaciones", { estado: "pendiente", accion: "respaldo.fondo_aportar" }).catch(() => [] as J[]),
        ]);
        const v = (k: string) => numero(x[k]) ?? 0;
        return {
          saldo: v("saldo"),
          minimo: v("minimo"),
          bajoElMinimo: x.bajo_el_minimo === true,
          activos: v("activos"),
          casosAbiertos: v("casos_abiertos"),
          premiosCubiertos: v("premios_cubiertos"),
          ventasGuardadas: v("ventas_guardadas"),
          tendriaQuePoner: v("tendria_que_poner_hoy"),
          alcanza: x.alcanza === true,
          porCobrar: v("por_cobrar_a_rifadores"),
          tope: v("tope"),
          porcentaje: v("porcentaje_pb") / 100,
          ...si("nota", texto(x.nota)),
          movimientos: lista(x.movimientos).map((m) => ({ cuando: fechaHora(m.cuando) ?? "", que: texto(m.que) ?? "", ...si("rifa", texto(m.rifa_codigo) as IdRifa | undefined), valor: numero(m.valor) ?? 0 })),
          pedidos: pedidos.map(pedidoDe),
        };
      });
    },
    llamarRifadorRespaldo: (token, c, resultado, nota) => mandar(token, "POST", `${caso(c)}/llamadas`, { resultado, ...si("nota", nota?.trim() || undefined) }, "Registraste la llamada."),
    cotizarRespaldo: (token, c, e) =>
      n.escribir(token, async () => {
        const archivo_ref = await subir(n, token, "cotizacion_respaldo", e.archivo);
        const x = await n.pedir("PUT", `${caso(c)}/cotizacion`, token, {
          cuerpo: { proveedor: e.proveedor, descripcion: e.descripcion, valor: e.valor, mismo_premio: e.mismoPremio, ...si("por_que", e.porQue?.trim() || undefined), ...si("valor_comercial", e.valorComercial), archivo_ref },
        });
        return hecho(undefined, x, e.mismoPremio ? "Guardaste la cotización. Falta aprobar la compra." : "Guardaste la cotización. Falta que quien ganó la acepte.");
      }),
    aprobarCompraRespaldo: (token, c, e) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${caso(c)}/compra`, token, {
          cuerpo: {
            mismo_o_equivalente: e.mismoOEquivalente,
            rifador_no_entrego: e.rifadorNoEntrego,
            ...(e.motivo ? motivoApi(e.motivo) : {}),
            ...si("nota", e.nota?.trim() || undefined),
          },
        });
        // La primera de las dos aprobaciones llega con motivo.
        return hecho(undefined, x, e.motivo ? "Aprobaste la compra. Falta que otra persona la apruebe." : "Con tu aprobación se completan las dos. Ya se puede comprar.");
      }),
    devolverCompraRespaldo: (token, c, motivo) => mandar(token, "POST", `${caso(c)}/compra/rechazo`, { motivo }, "La compra volvió a cotización."),
    citarRespaldo: (token, c, dia: Fecha, franja) => mandar(token, "PUT", `${caso(c)}/cita`, { fecha: dia, franja }, "Agendaste la entrega. Ya le avisamos a quien ganó."),
    entregarRespaldo: (token, c, e) =>
      n.escribir(token, async () => {
        const [acta_ref, foto_ref] = [await subir(n, token, "acta_entrega", e.acta), await subir(n, token, "foto_entrega", e.foto)];
        const declaracion_ref = e.declaracion ? await subir(n, token, "declaracion_jurada", e.declaracion) : undefined;
        const x = await n.pedir("POST", `${caso(c)}/entrega`, token, { cuerpo: { acta_ref, foto_ref, ...si("declaracion_ref", declaracion_ref), ...si("serial", e.serial?.trim() || undefined), ...si("lugar", e.lugar?.trim() || undefined) } });
        return hecho(undefined, x, "El premio quedó entregado.");
      }),
    rifadorEntregoRespaldo: (token, c) => mandar(token, "POST", `${caso(c)}/rifador-entrego`, undefined, "El rifador ya entregó. El caso quedó cerrado."),
    cobrarRespaldo: (token, c, valor, referencia) => mandar(token, "POST", `${caso(c)}/cobros`, { valor, referencia }, "Registraste lo que devolvió el rifador."),
    pedirTopeRespaldo: (token, c, tope, m) => mandar(token, "POST", `/admin/respaldos/${r(c)}/tope`, { tope, ...motivoApi(m) }, "Pediste un tope mayor. Falta la segunda persona."),
    rechazarTopeRespaldo: (token, c, motivo) => mandar(token, "POST", `/admin/respaldos/${r(c)}/tope/rechazo`, { motivo }, "La rifa no se publica por encima del tope."),
    revisarPolizaRespaldo: (token, c, acepta, motivo) =>
      mandar(token, "POST", `/admin/respaldos/${r(c)}/poliza`, { acepta, ...si("motivo", motivo?.trim() || undefined) }, acepta ? "Aceptaste la póliza." : "Rechazaste la póliza."),
    anularRespaldo: (token, c, m) => mandar(token, "POST", `/admin/respaldos/${r(c)}/anulacion`, motivoApi(m), "Pediste anular el respaldo. Falta la segunda persona."),
    aportarFondoRespaldo: (token, valor, referencia, m) => mandar(token, "POST", "/admin/respaldos/fondo/aportes", { valor, referencia, ...motivoApi(m) }, "Pediste el aporte. Falta la segunda persona."),
    reporteRespaldos: (token, formato) =>
      n.escribir(token, async () => ({ ok: true, valor: await n.bajar(token, "GET", `/admin/respaldos/reporte.${formato}`, `respaldos.${formato}`), mensaje: "" })),
  };
}

export function operacionesPedidos(n: Nucleo): RepositorioPedidos {
  const resolver = (token: string, codigo: string, ruta: "aprobacion" | "rechazo", cuerpo: unknown, mensaje: string) =>
    n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/aprobaciones/${r(codigo)}/${ruta}`, token, { cuerpo }), mensaje));
  return {
    async pedidosAprobacion(token, accion) {
      return leido(async () => (await n.todas(token, "/admin/aprobaciones", { estado: "pendiente", accion })).map(pedidoDe));
    },
    aprobarPedido: (token, c, nota) => resolver(token, c, "aprobacion", { nota: nota?.trim() || null }, "Aprobaste el pedido."),
    rechazarPedido: (token, c, m) => resolver(token, c, "rechazo", motivoApi(m), "Rechazaste el pedido."),
    proponerCambioLoteria: (token, loteria, c, m, desde) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          null,
          pedido(await n.pedir("POST", "/admin/configuracion/cambios", token, { cuerpo: { seccion: "loteria", objeto: loteria, cambio: cambioDeLoteria(c), ...(desde ? { vigente_desde: desde } : {}), ...motivoApi(m) } })),
        ),
      ),
    proponerParametro: (token, clave, valor, m) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", "/admin/configuracion/cambios", token, { cuerpo: { seccion: "parametro", objeto: clave, cambio: { valor }, ...motivoApi(m) } });
        return hecho(undefined, null, pedido(x));
      }),
    actaAprobacion: (token, c) => n.escribir(token, async () => ({ ok: true, valor: await n.bajar(token, "GET", `/admin/aprobaciones/${r(c)}/acta.pdf`, `acta-${c}.pdf`), mensaje: "" })),
    motivos: (token, l) => leido(async () => (await n.todas(token, "/admin/motivos", { lista: l })).map((m) => ({ codigo: texto(m.codigo) ?? "", texto: (texto(m.texto) ?? texto(m.nombre) ?? "").replace(/\.$/, "") }))),
  };
}
