/** Lo que el servidor sabe de cada rifa en A4: reglas con sus palabras, semáforo, premios, papeles y documentos. */
import type { Sugerencia } from "../tipos/comun";
import type { DocumentoServidor, PremioRevision, RepositorioRifasServidor, RifaServidor } from "../tipos/servidor";
import { falla, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, revisionDe, si, texto, textos, type J, type Nucleo } from "./comun";
import { pedidoDe } from "./respaldos";

export function premiosDe(d: J): PremioRevision[] {
  const revisiones = obj(obj(d.revision_automatica)?.premios) ?? {};
  return lista(obj(d.plan_premios)?.premios).map((p) => {
    const revision = revisionDe(revisiones[texto(p.id) ?? ""]);
    return {
      id: texto(p.id) ?? "",
      orden: numero(p.orden) ?? 0,
      nombre: texto(p.nombre) ?? "",
      valor: numero(p.valor) ?? 0,
      ...si("detalle", texto(p.descripcion) ?? texto(p.detalle)),
      ...si("categoria", texto(p.categoria)),
      estado: texto(p.estado) ?? "",
      estadoTexto: texto(p.estado_texto) ?? "",
      cumple: p.cumple === true,
      fotos: textos(p.fotos),
      papeles: lista(p.papeles).map((x) => ({ nombre: texto(x.nombre) ?? "", listo: x.listo === true, ...si("archivo", texto(x.archivo_ref)) })),
      reglas: lista(p.chequeo).map((c) => ({
        clave: texto(c.clave) ?? "",
        texto: texto(c.regla) ?? "",
        detalle: texto(c.dato) ?? "",
        cumple: c.cumple === true,
        ...(c.por_confirmar === true ? { porConfirmar: true } : {}),
        aceptada: c.aceptada === true,
        aceptable: c.aceptable === true,
      })),
      ...si("factura", facturaLeida(p)),
      ...(revision ? { revision } : {}),
    };
  });
}

/** Lo leído en la factura del premio; nada si no se leyó. */
function facturaLeida(p: J): PremioRevision["factura"] {
  const l = obj(lista(p.papeles).find((x) => x.tipo === "factura")?.lectura);
  if (!l || texto(l.motivo)) return undefined;
  const dian = texto(l.enlace_dian);
  return {
    ...si("numero", texto(l.numero)),
    ...si("fecha", texto(l.fecha)),
    ...si("vendedor", texto(l.vendedor)),
    ...si("vendedorNit", texto(l.vendedor_nit)),
    ...si("total", numero(l.total)),
    ...si("serial", texto(l.serial)),
    ...si("motor", texto(l.motor)),
    ...si("enlaceDian", dian?.startsWith("https://") ? dian : undefined),
  };
}

function videoDe(v: J | undefined): RifaServidor["video"] {
  const estado = texto(v?.estado);
  if (!v || (estado !== "preparando" && estado !== "listo" && estado !== "no_se_pudo")) return undefined;
  return { estado, ...si("archivo", texto(v.archivo)), ...si("duracion", numero(v.duracion_segundos)) };
}

export function rifaServidorDe(x: unknown, pedidos: J[] = []): RifaServidor {
  const d = obj(x) ?? {};
  const plan = obj(d.plan_premios) ?? {};
  const minima = obj(obj(d.numeros)?.compra_minima_detalle);
  const sorteo = obj(d.sorteo) ?? {};
  const revision = revisionDe(d.revision_automatica);
  return {
    reglas: lista(d.chequeo).map((c) => ({ clave: texto(c.clave) ?? "", texto: texto(c.regla) ?? "", detalle: texto(c.dato) ?? "", cumple: c.cumple === true, ...(c.por_confirmar === true ? { porConfirmar: true } : {}) })),
    comprobaciones: lista(d.comprobaciones).map((c) => ({
      clave: texto(c.clave) ?? "",
      texto: texto(c.texto) ?? "",
      ...si("premio", texto(c.premio)),
      ...si("premioId", texto(c.premio_id)),
      evidencias: textos(c.evidencias),
      exigeNota: c.exige_nota === true,
      notaMinima: numero(c.nota_minima) ?? 0,
      hecha: c.hecha === true,
    })),
    ...(revision ? { revision } : {}),
    combo: plan.es_combo === true,
    premios: premiosDe(d),
    ...(plan.es_combo === true ? si("suma", texto(plan.suma_texto)) : {}),
    ...si("gastos", texto(obj(plan.gastos)?.texto)),
    ...(minima
      ? {
          compraMinima: {
            texto: texto(minima.texto) ?? "",
            ...((numero(minima.cantidad) ?? 1) > 1 ? si("pago", numero(minima.pago_minimo)) : {}),
            cumple: minima.cumple !== false,
            ...si("mensaje", texto(minima.mensaje)),
          },
        }
      : {}),
    ...si("lugar", texto(obj(sorteo.lugar)?.texto)),
    ...si("video", videoDe(obj(obj(d.premio)?.video_revision) ?? undefined)),
    ...(texto(obj(d.premio)?.video) && !obj(obj(d.premio)?.video_revision) ? { videoSinEnviar: true as const } : {}),
    numeroAlAzar: sorteo.tipo_sorteo !== undefined && sorteo.tipo_sorteo !== "loteria",
    pedidos: pedidos.map(pedidoDe),
  };
}

/** La señal de riesgo del servidor. Nunca decide. */
export function sugerenciaDe(x: unknown): Sugerencia | undefined {
  const s = obj(x);
  const motivo = texto(s?.motivo);
  if (!s || !motivo) return undefined;
  return {
    accion: (texto(s.accion) ?? "").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()),
    motivo,
    confianza: numero(s.confianza) ?? 0,
    senales: textos(s.senales),
    modelo: texto(s.modelo) ?? "",
    cuando: fechaHora(s.cuando) ?? "",
  } as Sugerencia;
}

const comprobaciones = (xs: { clave: string; nota?: string }[]) => xs.map((c) => ({ clave: c.clave, confirmado: true, ...si("nota", c.nota?.trim() || undefined) }));

export function operacionesRifas(n: Nucleo): RepositorioRifasServidor {
  const premio = (id: string, p: string) => `/admin/rifas/${r(id)}/premios/${r(p)}`;
  const mandar = (token: string, ruta: string, cuerpo: unknown, mensaje: string) => n.escribir(token, async () => hecho(undefined, await n.pedir("POST", ruta, token, { cuerpo }), mensaje));
  return {
    aprobarRifaCon: (token, id, e) =>
      mandar(token, `/admin/rifas/${r(id)}/decision`, { decision: "aprobar", ...(e.comprobaciones.length ? { comprobaciones: comprobaciones(e.comprobaciones) } : {}), ...si("motivo_detalle", e.explicacion?.trim() || undefined) }, "Rifa aprobada."),
    aprobarPremio: (token, id, p, e) => mandar(token, `${premio(id, p)}/aprobacion`, { comprobaciones: comprobaciones(e.comprobaciones), ...si("explicacion", e.explicacion?.trim() || undefined) }, "Aprobaste el premio."),
    devolverPremios: (token, id, premios, motivos, mensaje) => mandar(token, `/admin/rifas/${r(id)}/premios/devolucion`, { premios, motivos, motivo_detalle: mensaje.trim() }, "Devolviste el premio. Los demás siguen como estaban."),
    pedirAceptarPapel: (token, id, p, regla, m) => mandar(token, `${premio(id, p)}/aceptacion`, { regla, ...motivoApi(m) }, "Pediste aceptar el papel. Falta la segunda persona."),
    aprobarPapel: (token, id, p) => mandar(token, `${premio(id, p)}/aceptacion/aprobacion`, undefined, "Aceptaste el papel."),
    rechazarPapel: (token, id, p, m) => mandar(token, `${premio(id, p)}/aceptacion/rechazo`, motivoApi(m), "No aceptaste el papel."),
    documentosRifa: (token, id) =>
      leido(async () => {
        const x = await n.get(token, `/admin/rifas/${r(id)}/documentos`);
        return lista(x.documentos).map((d) => ({
          clave: texto(d.clave) ?? "",
          titulo: texto(d.titulo) ?? "",
          detalle: texto(d.detalle) ?? "",
          formatos: textos(d.formatos) as DocumentoServidor["formatos"],
          disponible: d.disponible === true,
        }));
      }),
    abrirVideo: (token, { video, archivo }, cabeceras) =>
      leido(() => n.abrir(token, video ? `/videos/${r(video)}/contenido` : `/archivos/${r(archivo ?? "")}/contenido`, { consulta: { enlace: "true" }, cabeceras })),
    abrirFotoPersona: (token, codigo, ancho, cabeceras) => leido(() => n.abrir(token, `/admin/personas/${r(codigo)}/foto`, { consulta: { ancho }, cabeceras })),
    abrirPortada: (token, codigo, ancho, cabeceras) => leido(() => n.abrir(token, `/admin/rifas/${r(codigo)}/portada`, { consulta: { ancho }, cabeceras })),
    bajarArchivo: (token, ref) => n.escribir(token, async () => ({ ok: true, valor: await n.bajar(token, "GET", `/archivos/${r(ref)}/contenido`, ref), mensaje: "" })),
    bajarDocumentoRifa: (token, id, clave, formato, p) =>
      n.escribir(token, async () => {
        const x = await n.get(token, `/admin/rifas/${r(id)}/documentos`);
        const d = lista(x.documentos).find((q) => q.clave === clave);
        const ruta = texto(d?.ruta);
        if (!d || !ruta || d.disponible !== true || !textos(d.formatos).includes(formato)) return falla("no_encontrado", texto(d?.detalle) ?? "Este documento todavía no existe.");
        const archivo = await n.bajar(token, "GET", ruta.replace(/\.\w+$/, `.${formato}`), `${clave}-${id}.${formato}`, p ? { consulta: { premio: p } } : {});
        return { ok: true, valor: archivo, mensaje: "" };
      }),
  };
}
