/** Juego responsable contra `/admin/juego`: límites, pausas y autoexclusiones. Nadie del equipo quita ni acorta nada desde aquí. */
import type {
  CobroTarde, CuentaComparada, DetalleExclusion, DetalleIntento, FilaExclusion, FilaIntento, PedidoExclusion, PlazoExclusion, ReglaJuego, RepositorioJuego, ResumenJuego,
} from "../tipos/servidor";
import { falla, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, type J, type Nucleo } from "./comun";

const SIN_PERMISO = falla("sin_permiso", "Solo Cumplimiento y Superadministrador. Protege la reserva de quien pidió ayuda.");
const BASE = "/admin/juego";
const VER = "juego.ver" as const;

const plazo = (v: unknown): PlazoExclusion => (v === "1_ano" || v === "sin_fecha" ? v : "6_meses");
const cadena = (v: unknown) => texto(v) ?? "";
const cuenta = (v: unknown) => numero(v) ?? 0;

export function filaExclusion(x: J): FilaExclusion {
  const g = obj(x.regreso);
  return {
    codigo: cadena(x.codigo),
    usuario: cadena(x.usuario),
    estado: x.estado === "volviendo" || x.estado === "terminada" ? x.estado : "activa",
    plazo: plazo(x.plazo),
    plazoTexto: cadena(x.plazo_texto),
    origen: cadena(x.origen),
    origenTexto: cadena(x.origen_texto),
    ...si("aplicadaPor", texto(x.aplicada_por)),
    desde: fechaHora(x.desde) ?? "",
    ...si("hasta", fechaHora(x.hasta)),
    ...si("diasRestantes", numero(x.dias_restantes)),
    cumplida: x.cumplida === true,
    ...si("volverDesde", fechaHora(x.volver_desde)),
    ...(g
      ? {
          regreso: {
            ...si("pedido", fechaHora(g.pedido_en)),
            ...si("desde", fechaHora(g.confirmar_desde)),
            ...si("hasta", fechaHora(g.confirmar_hasta)),
            ...si("limite", numero(g.limite)),
            ...si("periodo", texto(g.periodo)),
            moneda: texto(g.moneda) ?? "COP",
          },
        }
      : {}),
    ...si("terminada", fechaHora(x.terminada_en)),
  };
}

function cobro(x: J): CobroTarde {
  const d = obj(x.devolucion);
  return {
    referencia: cadena(x.referencia),
    usuario: cadena(x.usuario),
    ...si("autoexclusion", texto(x.autoexclusion)),
    ...si("rifa", texto(x.rifa_codigo)),
    ...si("premio", texto(x.rifa)),
    moneda: texto(x.moneda) ?? "COP",
    ...si("sorteo", fechaHora(x.fecha_sorteo)),
    valor: cuenta(x.valor),
    medio: cadena(x.medio),
    devuelto: x.estado === "devuelto",
    ...si("pagado", fechaHora(x.pagado_en)),
    ...si("excluida", fechaHora(x.autoexclusion_en)),
    ...si("confirmado", fechaHora(x.confirmado_en)),
    ...(d ? { devolucion: { codigo: cadena(d.codigo), estado: cadena(d.estado), ...si("pedida", fechaHora(d.pedida_en)) } } : {}),
  };
}

const ESTADOS_INTENTO = ["frenado", "por_revisar", "verificacion_pedida", "otra_persona", "misma_persona"] as const;
function intento(x: J): FilaIntento {
  return {
    id: cadena(x.id),
    coincide: x.coincide === "celular" ? "celular" : "documento",
    titulo: cadena(x.titulo),
    estado: ESTADOS_INTENTO.find((e) => e === x.estado) ?? "por_revisar",
    veces: cuenta(x.veces),
    usuario: cadena(x.usuario),
    autoexclusion: cadena(x.autoexclusion),
    ...si("creado", fechaHora(x.creado_en)),
    ...si("vence", fechaHora(x.vence_en)),
  };
}

function comparada(x: J): CuentaComparada {
  return {
    usuario: cadena(x.usuario),
    ...si("documento", texto(x.documento)),
    ...si("correo", texto(x.correo)),
    ...si("celular", texto(x.celular)),
    ...si("creada", fechaHora(x.creada_en)),
    compras: cuenta(x.compras),
    comprado: cuenta(x.comprado),
  };
}

function pedidoDe(x: J, puede: boolean): PedidoExclusion {
  return {
    id: cadena(x.id),
    usuario: cadena(x.usuario),
    estado: x.estado === "aplicado" || x.estado === "descartado" ? x.estado : "abierto",
    canal: cadena(x.canal),
    mensaje: cadena(x.mensaje),
    desdeLaCuenta: x.desde_la_cuenta === true,
    ...si("codigoConfirmado", fechaHora(x.codigo_confirmado_en)),
    ...si("recibidoPor", texto(x.recibido_por)),
    ...si("recibido", fechaHora(x.recibido_en)),
    ...si("vence", fechaHora(x.vence_en)),
    ...si("resueltoPor", texto(x.resuelto_por)),
    ...si("resuelto", fechaHora(x.resuelto_en)),
    ...si("nota", texto(x.nota)),
    ...si("pausaHasta", fechaHora(x.pausa_hasta)),
    ...si("autoexclusion", texto(x.autoexclusion)),
    plazos: lista(x.plazos).map((p) => ({ plazo: plazo(p.plazo), nombre: cadena(p.nombre), ...si("hasta", fechaHora(p.hasta)) })),
    puede,
  };
}

const PAIS = /^(juego_.+)_(br|ec|mx|pe|us)$/;
/** El valor de una regla: un número, varios botones o un texto (la línea de ayuda). */
export const valorDe = (v: unknown): ReglaJuego["valor"] => (Array.isArray(v) ? v.map((n) => numero(n) ?? 0) : typeof v === "number" ? v : cadena(v));

/** Las reglas de «Tu control» que vienen en `/admin/configuracion`. La de un país lleva su sufijo: `juego_botones_dia_mx`. */
export function reglasDe(x: J): ReglaJuego[] {
  return lista(x.parametros)
    .filter((p) => cadena(p.clave).startsWith("juego_"))
    .map((p) => {
      const clave = cadena(p.clave);
      const m = PAIS.exec(clave);
      const g = obj(p.rango);
      return {
        clave,
        base: m?.[1] ?? clave,
        ...si("pais", m?.[2]?.toUpperCase()),
        valor: valorDe(p.valor),
        unidad: cadena(p.unidad),
        ...(g ? { rango: { cuantos: cuenta(g.cuantos), desde: cuenta(g.desde), hasta: cuenta(g.hasta) } } : {}),
        pendiente: Boolean(p.pendiente) || Boolean(p.programado),
      };
    });
}

export function operacionesJuego(n: Nucleo): RepositorioJuego {
  const mandar = (token: string, ruta: string, cuerpo: unknown, mensaje: string) =>
    n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `${BASE}/${ruta}`, token, { cuerpo }), mensaje));
  /** Una página de una lista: `{items, total, pagina}`. */
  const pagina = <T>(token: string, ruta: string, f: { pagina?: number; porPagina?: number }, consulta: Record<string, string | undefined>, fila: (x: J) => T) =>
    leido(async () => {
      const porPagina = f.porPagina ?? 8;
      const x = await n.get(token, `${BASE}/${ruta}`, { ...consulta, pagina: f.pagina ?? 1, por_pagina: porPagina });
      return { elementos: lista(x.items).map(fila), total: cuenta(x.total), pagina: numero(x.pagina) ?? 1, porPagina };
    });
  const puede = async (token: string) => n.puede(await n.lectura(token, VER), "juego.gestionar");
  return {
    async resumenJuego(token) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return leido(async (): Promise<ResumenJuego> => {
        const x = await n.get(token, `${BASE}/resumen`);
        const c = obj(x.conteos) ?? {};
        return {
          conLimite: cuenta(x.con_limite),
          conLimitePorcentaje: cuenta(x.con_limite_porcentaje),
          enPausa: cuenta(x.en_pausa),
          pausasMes: cuenta(x.pausas_mes),
          autoexclusiones: cuenta(x.autoexclusiones),
          autoexclusionesMes: cuenta(x.autoexclusiones_mes),
          frenadas: cuenta(x.frenadas),
          limites: lista(x.limites_por_periodo).map((p) => ({ periodo: p.periodo === "dia" || p.periodo === "semana" ? p.periodo : "mes", personas: cuenta(p.personas) })),
          plazos: lista(x.por_plazo).map((p) => ({ plazo: plazo(p.plazo), nombre: cadena(p.nombre), personas: cuenta(p.personas) })),
          porSoporte: cuenta(x.por_soporte),
          conteos: { autoexclusiones: cuenta(c.autoexclusiones), devoluciones: cuenta(c.devoluciones), intentos: cuenta(c.intentos), regresos: cuenta(c.regresos), pedidos: cuenta(c.pedidos) },
          pendientes: lista(x.pendientes).map((p) => ({
            tipo: p.tipo === "pedido" || p.tipo === "intento" ? p.tipo : "devolucion",
            id: cadena(p.id),
            titulo: cadena(p.titulo),
            detalle: cadena(p.detalle),
            usuario: cadena(p.usuario),
            ...si("desde", fechaHora(p.desde)),
            ...si("vence", fechaHora(p.vence)),
          })),
        };
      });
    },
    async autoexclusiones(token, f) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return pagina(token, "autoexclusiones", f, { segmento: f.segmento ?? "activas", q: f.busqueda }, filaExclusion);
    },
    async autoexclusion(token, codigo) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return leido(async (): Promise<DetalleExclusion> => {
        const x = await n.get(token, `${BASE}/autoexclusiones/${r(codigo)}`);
        const d = obj(x.datos) ?? {};
        const pie = obj(x.en_pie) ?? {};
        const tarde = obj(x.cobro_tarde);
        return {
          ...filaExclusion(x),
          datos: { ...si("nombre", texto(d.nombre)), ...si("documento", texto(d.documento)), ...si("correo", texto(d.correo)), ...si("celular", texto(d.celular)) },
          reservasLiberadas: cuenta(x.reservas_liberadas),
          ...(tarde ? { cobroTarde: cobro(tarde) } : {}),
          enPie: { porSortear: cuenta(pie.por_sortear), premios: cuenta(pie.premios) },
          historia: lista(x.historia).map((h) => ({ cuando: fechaHora(h.cuando) ?? "", que: cadena(h.que) })),
          consultas: lista(x.consultas).map((h) => ({ quien: cadena(h.quien), motivo: cadena(h.motivo), cuando: fechaHora(h.cuando) ?? "" })),
          puede: await puede(token),
        };
      });
    },
    verDatosExclusion: (token, codigo, motivo) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${BASE}/autoexclusiones/${r(codigo)}/datos`, token, { cuerpo: motivoApi(motivo) });
        const tipo = texto(x.tipo_documento)?.toUpperCase();
        const documento = texto(x.documento);
        return hecho(
          {
            ...si("nombre", texto(x.nombre)),
            ...si("documento", documento && [tipo, documento].filter(Boolean).join(" ")),
            ...si("correo", texto(x.correo)),
            ...si("celular", texto(x.celular)),
            ...si("hasta", fechaHora(x.hasta)),
          },
          null,
          "",
        );
      }),
    async pedidosExclusion(token) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return leido(async () => {
        const p = await puede(token);
        return (await n.todas(token, `${BASE}/pedidos`, { abiertos: true })).map((x) => pedidoDe(x, p));
      });
    },
    anotarPedidoExclusion: (token, p) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${BASE}/pedidos`, token, { cuerpo: { usuario: p.usuario, canal: p.canal, mensaje: p.mensaje, desde_la_cuenta: p.desdeLaCuenta } });
        return hecho(cadena(x.id), null, p.desdeLaCuenta ? "Anotamos el pedido. Su cuenta queda en pausa mientras lo compruebas." : "Anotamos el pedido. Su cuenta sigue igual hasta comprobar que es la persona.");
      }),
    codigoPedidoExclusion: (token, id, cual) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${BASE}/pedidos/${r(id)}/codigo`, token, { cuerpo: { plazo: cual } });
        return hecho(undefined, null, `Enviamos el código a ${texto(x.destino) ?? "su contacto registrado"}.`);
      }),
    aplicarPedidoExclusion: (token, id, p) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${BASE}/pedidos/${r(id)}/aplicacion`, token, { cuerpo: { plazo: p.plazo, codigo: p.codigo, explicacion: p.explicacion, es_la_persona: p.esLaPersona } });
        return hecho(cadena(x.autoexclusion), null, "Aplicamos la autoexclusión. La persona recibe su constancia.");
      }),
    descartarPedidoExclusion: (token, id, nota) => mandar(token, `pedidos/${r(id)}/descarte`, { nota }, "Cerramos el pedido."),
    async cobrosTarde(token, f) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return pagina(token, "devoluciones", f, {}, cobro);
    },
    async intentosCuenta(token, f) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return pagina(token, "intentos", f, {}, intento);
    },
    async intentoCuenta(token, id) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return leido(async (): Promise<DetalleIntento> => {
        const x = await n.get(token, `${BASE}/intentos/${r(id)}`);
        const otra = obj(x.otra_cuenta);
        return {
          ...intento(x),
          conAutoexclusion: comparada(obj(x.con_autoexclusion) ?? {}),
          ...(otra ? { otraCuenta: comparada(otra) } : {}),
          ...si("verificacionPedida", fechaHora(x.verificacion_pedida_en)),
          ...si("documentoLeido", fechaHora(x.documento_leido_en)),
          ...si("resueltoPor", texto(x.resuelto_por)),
          ...si("resuelto", fechaHora(x.resuelto_en)),
          ...si("nota", texto(x.nota)),
          puede: await puede(token),
        };
      });
    },
    verificarIntento: (token, id) => mandar(token, `intentos/${r(id)}/verificacion`, {}, "Le pedimos que confirme su identidad. Mientras tanto no puede comprar."),
    decidirIntento: (token, id, decision, nota) =>
      mandar(token, `intentos/${r(id)}/decision`, { decision, nota }, decision === "otra_persona" ? "Listo: es otra persona y puede comprar." : "Listo: la autoexclusión también cubre esa cuenta."),
    constanciaExclusion: (token, codigo) =>
      n.escribir(token, async () => ({ ok: true, valor: await n.bajar(token, "GET", `${BASE}/autoexclusiones/${r(codigo)}/constancia.pdf`, `constancia-${codigo}.pdf`), mensaje: "" })),
    async informeJuego(token, f) {
      if (!(await n.lectura(token, VER))) return SIN_PERMISO;
      return leido(() => n.bajar(token, "GET", `${BASE}/informe.${f.formato}`, `juego-responsable-${f.pais.toLowerCase()}.${f.formato}`, { consulta: { desde: f.desde, hasta: f.hasta, pais: f.pais } }));
    },
    async reglasJuego(token) {
      if (!(await n.lectura(token, "configuracion.ver"))) return falla("sin_permiso", "Tu rol no puede ver la configuración.");
      return leido(async () => reglasDe(await n.get(token, "/admin/configuracion")));
    },
  };
}
