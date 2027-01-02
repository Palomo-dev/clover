/**
 * TA1–TA4 contra `/admin/transparencia`: conducir el sorteo con número aleatorio, su transmisión, el sellado
 * de los boletos y lo que mira la autoridad. El número nunca se pide ni se escribe desde aquí.
 */
import type { Aprobacion, ClavePersona, IdRifa, Resultado } from "../tipos/comun";
import type {
  DetalleLote, DetalleSelloFiscal, DetalleSorteoFiscal, DetalleTransmision, EstadoLote, EstadoSelloFiscal, FilaLote, FilaSelloFiscal, FilaSorteoFiscal, FilaTransmision,
  RepositorioDinero, ResultadoSorteoFiscal, RifaSorteo,
} from "../tipos/dinero";
import type {
  AccionOfrecida, AccionSorteoAleatorio, AccionTransmision, FilaSorteoAleatorio, MomentoSorteoAleatorio, RepositorioOperacion, RevisionArmado, SenalTransmision, SorteoAleatorio,
  Transmision,
} from "../tipos/operacion";
import type { AvisosAutoridad, RepositorioAvisosAutoridad, RepositorioReprogramacion } from "../tipos/servidor";
import { textoMotivo } from "../tipos/dinero";
import { QUITAR_AVISO } from "../tipos/operacion";
import {
  clavePersona, coincide, corta, falla, fechaHora, hecho, leido, lista, numero, obj, oNada, paginar, r, si, texto, textos, type J, type Nucleo, type SesionNucleo,
} from "./comun";
import { loteriaDe } from "./mapeo";

export type OperacionesTransparencia = Pick<
  RepositorioOperacion,
  | "sorteosAleatorios" | "detalleSorteoAleatorio" | "armarSorteo" | "aprobarArmado" | "detenerSorteo" | "firmarActa" | "proponerFalla" | "aprobarFalla"
  | "transmision" | "pasarSenalAlterna" | "mostrarAvisoEnPantalla" | "guardarPruebaTransmision"
> &
  Pick<
    RepositorioDinero,
    | "colaSellado" | "detalleLote" | "reintentarLote" | "marcarLoteRevision" | "fiscalSorteos" | "detalleSorteoFiscal" | "fiscalSellos" | "detalleSelloFiscal"
    | "fiscalTransmisiones" | "detalleTransmision"
  > &
  RepositorioAvisosAutoridad &
  RepositorioReprogramacion;

const BASE = "/admin/transparencia";

const MOMENTO: Record<string, MomentoSorteoAleatorio> = {
  programado: "por_armar",
  armando: "armado_1",
  armado: "armado",
  solicitado: "esperando",
  sin_respuesta: "falla",
  ganador: "resultado",
  sin_vender: "resultado",
  detenido: "detenido",
  suspendido: "suspendido",
  no_armado: "suspendido",
  reprogramado: "suspendido",
  cancelado: "detenido",
};
const REVISION: Record<string, RevisionArmado["codigo"]> = {
  ventas_cerradas: "ventas",
  boleteria_reportada: "boleteria",
  lista_sellada: "lista",
  contrato: "contrato",
  saldo: "saldo",
  transmision: "transmision",
  reloj: "reloj",
};

/** Algunos textos del servidor nombran el generador simulado: la pantalla dice lo mismo sin ese nombre. */
const limpio = (t: string | undefined): string =>
  (t ?? "").replace(/(auditor[ií]a\s*)?\[?(?:ensayo|simulado):?\s*sin auditor[ií]a\]?/gi, "sin auditoría todavía").replace(/ENSA…\w+\s*·?\s*/g, "").replace(/ENSAYO-?/g, "").trim();

function firma(v: unknown): Aprobacion | undefined {
  const x = obj(v);
  if (!x || !texto(x.nombre)) return undefined;
  return { quien: clavePersona(x), cuando: fechaHora(x.en) ?? "" };
}

const NOMBRE_SENAL: Record<SenalTransmision["tipo"], string> = { principal: "Señal principal", alterna: "Señal alterna" };

export function sorteoAleatorioDe(x: J, s: SesionNucleo): SorteoAleatorio {
  const rifa = obj(x.rifa) ?? {};
  const so = obj(x.sorteo) ?? {};
  const doble = obj(x.doble_control) ?? {};
  const sellada = obj(x.lista_vendidos) ?? {};
  const sol = obj(x.solicitud) ?? {};
  const res = obj(x.resultado);
  const pub = obj(x.publicacion) ?? {};
  const f = obj(x.falla) ?? {};
  const acta = obj(x.acta);
  const tx = obj(x.transmision) ?? {};
  const acc = obj(x.acciones) ?? {};
  const estado = texto(so.estado) ?? "programado";
  const momento = MOMENTO[estado] ?? "por_armar";
  const sorteo = fechaHora(so.programado_para) ?? "";
  const cifras = numero(so.cifras) ?? 0;
  const decisiones = lista(x.decisiones);
  const propuesta = decisiones.filter((d) => d.estado === "propuesta").at(-1);
  const ultima = propuesta ?? decisiones.at(-1);
  const dePersona = (d: J) => {
    const primera = firma(d.propuesta);
    if (!primera) return undefined;
    const segunda = d.estado === "aprobada" ? firma(d.resuelta) : undefined;
    const motivo = { codigo: "otro", detalle: texto(d.motivo) ?? "" };
    return {
      opcion: d.accion === "suspender" ? ("suspender_reprogramar" as const) : ("seguir_esperando" as const),
      motivo,
      primera,
      ...(segunda ? { segunda } : {}),
      ...si("hasta", fechaHora(d.hasta)),
    };
  };
  const detencion = ultima?.accion === "detener" && ultima.estado !== "rechazada" ? dePersona(ultima) : undefined;
  const decision = ultima && ultima.accion !== "detener" && ultima.estado !== "rechazada" ? dePersona(ultima) : undefined;
  const armo = firma(doble.persona_1);
  const aprobo = firma(doble.persona_2);
  const vendidos = numero(sellada.vendidos) ?? 0;
  const proponer = textos(acc.proponer);
  const puede = s.permisos.includes("sorteos.armar") && !s.soloLectura;
  const acciones: AccionOfrecida<AccionSorteoAleatorio>[] = [];
  const sinPermiso = { razon: "sin_permiso" as const, texto: "Tu rol no puede conducir el sorteo." };
  const ofrecer = (accion: AccionSorteoAleatorio, si_: boolean, texto_: string) =>
    acciones.push(!puede ? { accion, bloqueo: sinPermiso } : si_ ? { accion } : { accion, bloqueo: { razon: "estado" as const, texto: texto_ } });
  if (momento === "por_armar") ofrecer("armar", acc.armar === true, "Todavía no es hora de armar el sorteo.");
  if (momento === "armado_1") ofrecer("aprobar_armado", acc.confirmar === true, "Lo confirma una persona distinta de quien lo armó.");
  if (proponer.includes("detener") && !propuesta) ofrecer("detener", true, "");
  if (acta && acta.firmada !== true) ofrecer("firmar_acta", acc.firmar_acta === true, "Ya firmaste. Falta la otra persona.");
  if (momento === "falla" && !propuesta) ofrecer("proponer_falla", true, "");
  if (propuesta) ofrecer("aprobar_falla", firma(propuesta.propuesta)?.quien !== s.persona.clave, "La aprueba una persona distinta de quien la propuso.");
  const boletos = numero(so.emitidos) ?? 0;
  const PUBLICO: Record<string, string> = { registro: "Registro público", pagina_publica: "Página pública", ganador: "Quien ganó", pagina: "Página pública", app: "App de compradores", autoridad: "Autoridad", transmision: "Transmisión", rifador: "Rifador", compradores: "Compradores" };
  return {
    id: (texto(rifa.codigo) ?? "") as IdRifa,
    nombre: texto(rifa.nombre) ?? "",
    rifador: texto(rifa.rifador) ?? "",
    autorizacion: texto(rifa.autorizacion) ?? "",
    sorteo,
    boletos,
    vendidos,
    cifras,
    momento,
    limiteArmado: fechaHora(so.armar_hasta) ?? sorteo,
    revision: lista(x.revision).flatMap((c) => {
      const codigo = REVISION[texto(c.clave) ?? ""];
      return codigo ? [{ codigo, que: texto(c.que) ?? "", enOrden: c.ok === true, detalle: limpio(texto(c.detalle)) }] : [];
    }),
    listaSellada: { boletos: vendidos, huella: texto(sellada.huella) ?? "" },
    ...(armo ? { armo } : {}),
    ...(aprobo ? { aprobo } : {}),
    puedenAprobar: [],
    ...(texto(sol.ref)
      ? {
          solicitud: {
            transaccion: texto(sol.ref) ?? "",
            enviada: fechaHora(sol.enviada_en) ?? "",
            confirmaciones: res ? (numero(sol.confirmaciones_pedidas) ?? 0) : 0,
            ...si("confirmacionesRequeridas", numero(sol.confirmaciones_pedidas)),
            contrato: texto(sol.contrato) ?? "",
            servicio: texto(sol.servicio) ?? "",
            explorador: texto(sol.explorador) ?? "",
            tiempoMaximoSegundos: (numero(sol.espera_maxima_minutos) ?? 0) * 60,
          },
        }
      : {}),
    ...(res
      ? {
          respuesta: {
            numero: texto(res.numero_aleatorio) ?? String(res.numero_aleatorio ?? ""),
            transaccion: texto(res.transaccion) ?? "",
            llego: fechaHora(res.recibido_en) ?? "",
            pruebaVerificada: res.prueba_verificada === true,
          },
          ganador: {
            numero: texto(res.numero_ganador) ?? "",
            cifras: numero(res.cifras) ?? cifras,
            vendido: res.vendido === true,
            ...si("comprador", texto(res.ganador_publico)),
            marcado: fechaHora(res.recibido_en) ?? "",
          },
        }
      : {}),
    publicaciones: Object.entries(pub).flatMap(([donde, hora]) => (texto(hora) ? [{ donde: PUBLICO[donde] ?? donde.replaceAll("_", " "), hora: fechaHora(hora) ?? "" }] : [])),
    acta: { firmas: [firma(acta?.firma_1), firma(acta?.firma_2)].filter((a): a is Aprobacion => !!a), requeridas: 2 },
    ...(momento === "falla" || (momento === "suspendido" && decision)
      ? {
          falla: {
            desde: fechaHora(f.desde) ?? "",
            yaPaso: [
              ...(texto(sol.enviada_en) ? [{ que: "Solicitud enviada", hora: fechaHora(sol.enviada_en) as string }] : []),
              ...(texto(f.desde) ? [{ que: "Sin respuesta", hora: fechaHora(f.desde) as string }] : []),
            ],
            ...(decision ? { decision } : {}),
          },
        }
      : {}),
    ...(detencion ? { detencion } : {}),
    transmision: {
      alAire: tx.estado === "en_vivo",
      ...si("conectados", numero(tx.conectados)),
      senalesTexto: tx.principal === "lista" && tx.alterna === "lista" ? "Principal y alterna listas" : tx.senal_activa === "alterna" ? "Al aire por la alterna" : "Al aire por la principal",
      empieza: sorteo,
    },
    pasos: lista(x.pasos).map((p) => ({
      titulo: texto(p.titulo) ?? "",
      estado: p.estado === "hecho" ? "hecho" : p.estado === "en_curso" ? "actual" : "pendiente",
      detalle: [texto(p.hora), texto(p.detalle)].filter(Boolean).join(" · "),
    })),
    historial: [],
    acciones,
  };
}

const ANCHO_BANDA = (v: unknown) => (numero(v) ? `${numero(v)} Mbps` : undefined);

export function transmisionDe(x: J, s: SesionNucleo): Transmision {
  const rifa = obj(x.rifa) ?? {};
  const t = obj(x.transmision) ?? {};
  const se = obj(x.senales) ?? {};
  const aud = obj(x.audiencia);
  const propia = obj(aud?.propia);
  const prueba = obj(x.prueba);
  const portada = obj(x.portada);
  const grab = obj(x.grabacion);
  const monitor = obj(x.monitor) ?? {};
  const sorteo = fechaHora(obj(x.sorteo)?.programado_para) ?? "";
  const vivo = t.estado === "en_vivo";
  const activa = t.senal_activa === "alterna" ? "alterna" : "principal";
  const reparto = (v: unknown): { nombre: string; porcentaje: number }[] => {
    if (Array.isArray(v)) return lista(v).map((q) => ({ nombre: texto(q.nombre) ?? "", porcentaje: numero(q.porcentaje) ?? 0 }));
    const pares = Object.entries(obj(v) ?? {}).flatMap(([nombre, n]) => (numero(n) !== undefined ? [{ nombre, n: numero(n) as number }] : []));
    const total = pares.reduce((a, p) => a + p.n, 0);
    return pares.map((p) => ({ nombre: p.nombre, porcentaje: total ? Math.round((p.n / total) * 100) : 0 }));
  };
  const puede = s.permisos.includes("transmision.operar") && !s.soloLectura;
  // Con video de verdad el servidor dice si las señales están creadas y si les llega algo.
  const conexion = obj(x.conexion);
  const acciones: AccionOfrecida<AccionTransmision>[] = [];
  const ofrecer = (accion: AccionTransmision) => acciones.push(puede ? { accion } : { accion, bloqueo: { razon: "sin_permiso" as const, texto: "Tu rol no puede operar la transmisión." } });
  if (vivo) {
    ofrecer(activa === "principal" ? "pasar_alterna" : "volver_principal");
    ofrecer("mostrar_aviso");
    ofrecer("terminar");
  } else if (t.estado === "programada") {
    if (conexion && conexion.creadas !== true) ofrecer("crear_senales");
    ofrecer("guardar_prueba");
    if (t.puede_empezar !== false) ofrecer("empezar");
  }
  if (conexion?.creadas === true && t.estado !== "finalizada") ofrecer("ver_claves");
  const numeroRecibido = texto(monitor.numero_recibido);
  const quien = obj(prueba?.hecha_por);
  return {
    id: (texto(rifa.codigo) ?? "") as IdRifa,
    nombre: texto(rifa.nombre) ?? "",
    autorizacion: texto(rifa.autorizacion) ?? "",
    sorteo,
    momento: !vivo ? "prueba" : activa === "alterna" ? "alterna" : "en_vivo",
    ...si("alAireDesde", fechaHora(t.al_aire_desde)),
    ...(t.estado === "finalizada" ? { terminada: fechaHora(t.fin) ?? sorteo } : {}),
    senales: (["principal", "alterna"] as const).map((tipo) => {
      const q = obj(se[tipo]) ?? {};
      const caida = q.estado === "caida";
      return {
        tipo,
        nombre: NOMBRE_SENAL[tipo],
        detalle: [texto(q.via), ANCHO_BANDA(q.mbps), texto(q.calidad)].filter(Boolean).join(" · ") || "—",
        estado: caida ? "caida" : vivo ? (tipo === activa ? "al_aire" : "en_espera") : conexion && q.recibe !== true ? (q.via === "Sin crear" ? "sin_crear" : "sin_video") : "lista",
      };
    }),
    datos: {
      audioVideo: numero(se.desfase_audio_video_ms) !== undefined ? `${numero(se.desfase_audio_video_ms)} ms de diferencia` : "Sin medir",
      retraso: numero(se.retraso_publico_s) !== undefined ? `${numero(se.retraso_publico_s)} segundos` : "Sin medir",
      portada: portada?.lista === true ? "Lista" : "Pendiente",
      grabacion: texto(grab?.guardada_hasta_texto) ?? (vivo ? "Grabando" : "Empieza al salir al aire"),
    },
    destinos: lista(x.destinos).map((d) => ({
      destino: texto(d.nombre) ?? "",
      estado: d.estado === "al_aire" ? "al_aire" : d.estado === "caido" || d.estado === "caida" ? "caido" : d.estado === "sin_conectar" ? "sin_conectar" : "privado",
      ...si("ahora", numero(d.ahora)),
    })),
    ...(conexion ? { conexion: { creadas: conexion.creadas === true, ...si("minutosMaximo", numero(conexion.minutos_maximo)) } } : {}),
    ...(aud && propia
      ? {
          audiencia: {
            conectados: numero(propia.conectados) ?? 0,
            total: numero(aud.total) ?? 0,
            unicos: numero(propia.unicos) ?? 0,
            pico: numero(aud.pico) ?? numero(propia.pico) ?? 0,
            dispositivos: reparto(propia.por_dispositivo),
            ubicaciones: reparto(propia.por_ubicacion),
          },
        }
      : {}),
    monitor: { rotulo: "En pantalla", texto: texto(t.aviso_pantalla) ? (texto(obj(x.avisos)?.[t.aviso_pantalla as string]) ?? (t.aviso_pantalla as string)) : (texto(monitor.estado) ?? ""), ...si("numero", numeroRecibido) },
    avisos: Object.values(obj(x.avisos) ?? {}).map(String),
    ...si("avisoPuesto", texto(t.aviso_pantalla)),
    ...(t.estado === "programada" && t.puede_empezar === false ? { sinHora: true } : {}),
    fallas: lista(x.eventos)
      .filter((e) => /caida|cambio|sin_senal|vuelve|sin_grabacion/.test(texto(e.tipo) ?? ""))
      .map((e) => ({ hora: fechaHora(e.en) ?? "", que: FALLA[texto(e.tipo) ?? ""] ?? texto(e.detalle) ?? "" })),
    ...(prueba || !vivo
      ? {
          prueba: {
            cuando: fechaHora(prueba?.hecha_en) ?? sorteo,
            lista: prueba
              ? lista(prueba.items).map((i) => ({ codigo: texto(i.clave) ?? "", texto: texto(i.que) ?? "", ok: i.ok === true }))
              : Object.entries(obj(x.lista_prueba) ?? {}).map(([codigo, q]) => ({ codigo, texto: String(q), ok: false })),
            ...(texto(prueba?.notas) && !/ensayo/i.test(texto(prueba?.notas) ?? "") ? { notas: texto(prueba?.notas) as string } : {}),
            ...(prueba?.hecha === true && quien ? { guardada: { quien: clavePersona(quien), cuando: fechaHora(prueba.hecha_en) ?? "" } } : {}),
          },
        }
      : {}),
    acciones,
  };
}
const FALLA: Record<string, string> = {
  principal_caida: "Se cayó la señal principal",
  alterna_caida: "Se cayó la señal alterna",
  cambio_alterna: "Pasó a la señal alterna",
  cambio_principal: "Volvió a la señal principal",
  sin_senal: "Sin ninguna señal",
  sin_grabacion: "No quedó grabación",
};

// ───────────────────────────── TA3 · Sellado ─────────────────────────────

const LOTE: Record<string, EstadoLote> = { pendiente: "en_cola", sellando: "esperando_bloque", sellado: "sellado", falla: "falla", revision: "falla" };

export function loteDe(x: J, maxIntentos: number): FilaLote {
  const ancla = obj(x.ancla);
  return {
    id: texto(x.codigo) ?? "",
    desde: fechaHora(x.desde) ?? "",
    hasta: fechaHora(x.hasta) ?? "",
    boletos: numero(x.cantidad) ?? 0,
    rifas: numero(x.rifas) ?? 0,
    estado: LOTE[texto(x.estado) ?? ""] ?? "en_cola",
    ancla: "opentimestamps",
    ...si("bloque", numero(ancla?.bloque)),
    intentos: numero(x.intentos) ?? 0,
    maxIntentos,
    ...si("proximo", fechaHora(x.proximo_intento)),
    ...si("error", texto(x.error)),
    ...(x.estado === "revision" ? { enRevision: true } : {}),
  };
}

const SELLO: Record<string, EstadoSelloFiscal> = { sellado: "confirmado", confirmado: "confirmado", demorado: "demorado", falla: "demorado", revision: "demorado" };

/** Cuántos boletos se miran al buscar por texto: el servidor no busca y es lento. */
/** «RF-00231-12» → el código público del boleto, de las listas ya leídas. */
const codigos = new Map<string, string>();

export function operacionesTransparencia(n: Nucleo): OperacionesTransparencia {
  const mover = (token: string, id: string, ruta: string, cuerpo: unknown, mensaje: string): Promise<Resultado<SorteoAleatorio>> =>
    n.escribir(token, async (s) => {
      const x = await n.pedir("POST", `${BASE}/sorteos/${r(id)}${ruta}`, token, { cuerpo });
      return hecho(sorteoAleatorioDe(x, s), x, mensaje);
    });
  const detalle = (token: string, id: string) => n.get(token, `${BASE}/sorteos/${r(id)}`);
  const motivoDe = (m: { codigo: string; detalle: string }) => [m.codigo !== "otro" ? textoMotivo(m.codigo) : "", m.detalle.trim()].filter(Boolean).join(". ");
  const transmitir = (token: string, id: string, metodo: "POST" | "PUT", ruta: string, cuerpo: unknown, mensaje: string): Promise<Resultado<Transmision>> =>
    n.escribir(token, async (s) => {
      const x = await n.pedir(metodo, `${BASE}/transmisiones/${r(id)}${ruta}`, token, { cuerpo });
      return hecho(transmisionDe(x, s), x, mensaje);
    });

  /** La rifa con su nombre y tamaño: las tablas de la autoridad solo traen el código. */
  async function rifasPorCodigo(token: string): Promise<Map<string, RifaSorteo>> {
    const filas = await n.todas(token, "/fiscalizacion/rifas").catch(() => [] as J[]);
    return new Map(
      filas.map((f) => {
        const id = texto(f.codigo) ?? "";
        return [
          id,
          {
            id: id as IdRifa,
            nombre: texto(f.nombre) ?? id,
            rifador: texto(obj(f.rifador)?.nombre) ?? "",
            boletos: numero(f.emitidos) ?? 0,
            ...si("autorizacion", texto(f.autorizacion)),
          },
        ];
      }),
    );
  }
  const rifaDe = (mapa: Map<string, RifaSorteo>, x: J): RifaSorteo => {
    const id = texto(x.rifa) ?? texto(x.rifa_codigo) ?? texto(x.codigo) ?? "";
    return mapa.get(id) ?? { id: id as IdRifa, nombre: texto(x.nombre) ?? id, rifador: "", boletos: 0, ...si("autorizacion", texto(x.autorizacion)) };
  };
  const resultadoDe = (estado: string | undefined): ResultadoSorteoFiscal =>
    estado === "ganador" ? "ganador_vendido" : estado === "sin_vender" || estado === "reprogramado" ? "sin_vender" : "por_confirmar";

  async function filasSorteos(token: string): Promise<{ aleatorio: FilaSorteoFiscal[]; loteria: FilaSorteoFiscal[] }> {
    const [azar, loterias, mapa] = await Promise.all([n.todas(token, `${BASE}/sorteos`), n.todas(token, "/fiscalizacion/resultados"), rifasPorCodigo(token)]);
    const conAzar = new Set(azar.map((x) => texto(x.rifa)));
    return {
      aleatorio: azar.map((x) => ({
        rifa: rifaDe(mapa, x),
        tipo: "aleatorio",
        fecha: fechaHora(x.fecha) ?? "",
        ...si("numero", texto(x.numero)),
        ...si("transaccion", texto(x.transaccion)),
        resultado: resultadoDe(texto(x.estado)),
        reprogramado: (numero(x.intento) ?? 1) > 1 || x.estado === "sin_vender" || x.estado === "reprogramado",
        ...si("momento", texto(x.estado_texto)),
      })),
      loteria: loterias
        .filter((x) => !conAzar.has(texto(x.codigo)) && (texto(x.premio_mayor) || numero(x.intento)))
        .map((x) => {
          const ganador = numero(x.boleto_ganador);
          const sinVender = x.estado === "ganador_no_vendido";
          return {
            rifa: rifaDe(mapa, x),
            tipo: "loteria",
            fecha: fechaHora(x.fecha_sorteo) ?? "",
            ...(ganador !== undefined ? { numero: String(ganador) } : {}),
            ...si("premioMayor", texto(x.premio_mayor)),
            resultado: sinVender ? "sin_vender" : ganador !== undefined ? "ganador_vendido" : "por_confirmar",
            reprogramado: sinVender || (numero(x.intento) ?? 1) > 1,
          };
        }),
    };
  }

  const FUENTE_LOTE = async (token: string) => {
    const x = await n.get(token, `${BASE}/lotes`, { limite: 200 });
    const espera = Array.isArray(x.espera_entre_intentos_minutos) ? (x.espera_entre_intentos_minutos as unknown[]).map(Number) : [];
    return { x, espera, max: espera.length + 1, avisoHoras: numero(x.aviso_horas) ?? 24 };
  };
  const loteCambiado = (token: string, id: string, ruta: string, mensaje: string): Promise<Resultado<FilaLote>> =>
    n.escribir(token, async () => {
      const x = await n.pedir("POST", `${BASE}/lotes/${r(id)}/${ruta}`, token);
      return hecho(loteDe(x, (await FUENTE_LOTE(token)).max), x, mensaje);
    });

  return {
    async sorteosAleatorios(token) {
      if (!(await n.lectura(token, "sorteos.ver"))) return [];
      const filas = (await oNada(n.todas(token, `${BASE}/sorteos`))) ?? [];
      return filas.map(
        (x): FilaSorteoAleatorio => ({
          id: (texto(x.rifa) ?? "") as IdRifa,
          nombre: texto(x.nombre) ?? "",
          sorteo: fechaHora(x.fecha) ?? "",
          momento: MOMENTO[texto(x.estado) ?? ""] ?? "por_armar",
        }),
      );
    },
    async detalleSorteoAleatorio(token, id) {
      const s = await n.lectura(token, "sorteos.ver");
      if (!s) return null;
      const x = await oNada(detalle(token, id));
      if (!x) return null;
      // No se propone a nadie: quien aprobó la rifa no puede armar su sorteo, y eso solo lo sabe el servidor.
      return sorteoAleatorioDe(x, s);
    },
    armarSorteo: (token, id) => mover(token, id, "/armado", undefined, "Armaste el sorteo. Falta que otra persona lo confirme."),
    aprobarArmado: (token, id) => mover(token, id, "/confirmacion", undefined, "Sorteo armado. La solicitud sale sola a la hora autorizada."),
    detenerSorteo: (token, id, m) => mover(token, id, "/decisiones", { accion: "detener", motivo: motivoDe(m) }, "Propusiste detener el sorteo. Falta la segunda persona."),
    async firmarActa(token, id, o) {
      if (!o.vioElSorteo) return falla("motivo_requerido", "Marca la casilla «Vi el sorteo completo».");
      return mover(token, id, "/acta/firmas", {}, "Firmaste el acta.");
    },
    proponerFalla: (token, id, opcion, m) =>
      mover(token, id, "/decisiones", { accion: opcion === "suspender_reprogramar" ? "suspender" : "seguir_esperando", motivo: motivoDe(m) }, "Propusiste qué hacer. Falta la segunda persona."),
    aprobarFalla: (token, id) =>
      n.escribir(token, async (s) => {
        const d = lista((await detalle(token, id)).decisiones).filter((q) => q.estado === "propuesta").at(-1);
        if (!d) return falla("estado_invalido", "No hay una decisión por aprobar.");
        const x = await n.pedir("POST", `${BASE}/sorteos/${r(id)}/decisiones/${r(texto(d.id) ?? "")}/aprobacion`, token);
        return hecho(sorteoAleatorioDe(x, s), x, "Aprobaste la decisión.");
      }),

    // ───── Reprogramar: reglas, franja y pedido salen del servidor ─────
    async reprogramacionAzar(token, id) {
      const s = await n.lectura(token, "sorteos.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver los sorteos.");
      return leido(async () => {
        const x = await detalle(token, id);
        const g = obj(x.reglas_reprogramacion) ?? {};
        const estado = texto(obj(x.sorteo)?.estado) ?? "";
        const filas = lista(x.reprogramaciones).map((q) => ({
          id: texto(q.id) ?? "",
          estado: (texto(q.estado) ?? "registrada") as "solicitada" | "registrada" | "aprobada" | "rechazada",
          ...si("motivo", texto(q.motivo)),
          ...si("acto", texto(q.acto)),
          ...si("fechaPropuesta", fechaHora(q.fecha_propuesta)),
          ...si("nuevaFecha", fechaHora(q.nueva_fecha)),
          ...si("solicitada", firma(q.solicitada)),
          ...si("registrada", firma(q.registrada)),
          ...si("aprobada", firma(q.aprobada)),
        }));
        return {
          rifa: { id, nombre: texto(obj(x.rifa)?.nombre) ?? "", verificada: g.acto !== "obligatorio" },
          sorteo: fechaHora(obj(x.sorteo)?.programado_para) ?? "",
          porque: texto(x.motivo_cierre) ?? texto(obj(x.sorteo)?.estado_texto) ?? "",
          pideActo: g.acto === "obligatorio",
          pideMotivo: g.motivo === "obligatorio",
          personas: numero(g.personas) === 1 ? 1 : 2,
          horaDesde: texto(g.hora_desde) ?? "",
          horaHasta: texto(g.hora_hasta) ?? "",
          abierta: ["sin_vender", "detenido", "suspendido", "no_armado"].includes(estado),
          filas,
          puede: s.permisos.includes("sorteos.armar") && !s.soloLectura,
        };
      });
    },
    reprogramarAzar: (token, id, e) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `${BASE}/sorteos/${r(id)}/reprogramaciones`, token, {
          cuerpo: { nueva_fecha: e.nuevaFecha, ...si("acto", e.acto?.trim() || undefined), ...si("motivo", e.motivo?.trim() || undefined) },
        });
        return hecho(undefined, x, e.acto ? "Registraste la nueva fecha. Falta que otra persona la confirme." : "El sorteo quedó reprogramado.");
      }),
    aprobarReprogramacionAzar: (token, id, reprogramacion) =>
      n.escribir(token, async () =>
        hecho(undefined, await n.pedir("POST", `${BASE}/sorteos/${r(id)}/reprogramaciones/${r(reprogramacion)}/aprobacion`, token), "Confirmaste la nueva fecha. El sorteo quedó reprogramado."),
      ),

    async avisosAutoridad(token, soloPendientes) {
      if (!(await n.lectura(token, "sorteos.ver", "sellado.ver"))) return falla("sin_permiso", "Tu rol no puede ver los avisos a la autoridad.");
      return leido(async (): Promise<AvisosAutoridad> => {
        const x = await n.get(token, `${BASE}/avisos-autoridad`, soloPendientes ? { solo_pendientes: true } : undefined);
        return {
          correoConfigurado: x.correo_configurado === true,
          pendientes: numero(x.pendientes) ?? 0,
          ...si("mensaje", texto(x.mensaje)),
          avisos: lista(x.avisos).map((a) => ({
            id: texto(a.id) ?? "",
            ...si("rifa", texto(a.rifa) as IdRifa | undefined),
            asunto: texto(a.asunto) ?? "",
            texto: texto(a.texto) ?? "",
            creado: fechaHora(a.creado_en) ?? "",
            enviado: a.estado === "enviado",
            ...si("enviadoEn", fechaHora(a.enviado_en)),
            ...si("destino", texto(a.destino)),
            intentos: numero(a.intentos) ?? 0,
          })),
        };
      });
    },

    // ───── TA2 ─────
    async transmision(token, id) {
      const s = await n.lectura(token, "transmision.ver");
      if (!s) return null;
      const x = await oNada(n.get(token, `${BASE}/transmisiones/${r(id)}`));
      return x ? transmisionDe(x, s) : null;
    },
    pasarSenalAlterna: (token, id) =>
      n.escribir(token, async (s) => {
        const antes = await n.get(token, `${BASE}/transmisiones/${r(id)}`);
        const hacia = obj(antes.transmision)?.senal_activa === "alterna" ? "principal" : "alterna";
        const x = await n.pedir("POST", `${BASE}/transmisiones/${r(id)}/senal`, token, { cuerpo: { hacia } });
        return hecho(transmisionDe(x, s), x, `La transmisión sigue por la señal ${hacia}.`);
      }),
    mostrarAvisoEnPantalla: (token, id, t) =>
      n.escribir(token, async (s) => {
        const antes = await n.get(token, `${BASE}/transmisiones/${r(id)}`);
        const quitar = t === QUITAR_AVISO;
        const clave = quitar ? null : Object.entries(obj(antes.avisos) ?? {}).find(([k, v]) => k === t || v === t)?.[0];
        if (clave === undefined) return falla("estado_invalido", "Elige uno de los avisos.");
        const x = await n.pedir("POST", `${BASE}/transmisiones/${r(id)}/aviso`, token, { cuerpo: { aviso: clave } });
        return hecho(transmisionDe(x, s), x, quitar ? "Quitaste el aviso." : "El aviso ya está en pantalla.");
      }),
    guardarPruebaTransmision: (token, id, d) =>
      n.escribir(token, async () => {
        const antes = await n.get(token, `${BASE}/transmisiones/${r(id)}`);
        const items = Object.fromEntries(Object.keys(obj(antes.lista_prueba) ?? {}).map((k) => [k, d.ok.includes(k)]));
        return transmitir(token, id, "PUT", "/prueba", { items, ...si("notas", d.notas.trim() || undefined) }, "Guardaste la prueba.");
      }),

    // ───── TA3 ─────
    async colaSellado(token, f) {
      if (!(await n.lectura(token, "sellado.ver"))) return falla("sin_permiso", "Tu rol no puede ver el sellado.");
      return leido(async () => {
        const { x, max } = await FUENTE_LOTE(token);
        const filas = lista(x.lotes).map((l) => loteDe(l, max));
        const c = obj(x.lotes_por_estado) ?? {};
        const de = (k: string) => numero(c[k]) ?? 0;
        const conFalla = numero(x.con_falla) ?? 0;
        const hoy = (await n.ahora()).slice(0, 10);
        const pestana = f.pestana ?? "lotes";
        const visibles = filas
          .filter((l) => (pestana === "falla" ? l.estado === "falla" : pestana === "sellados" ? l.estado === "sellado" : l.estado !== "sellado"))
          .filter((l) => coincide(f.busqueda, l.id, l.bloque ? String(l.bloque) : undefined));
        return {
          resumen: {
            hoySellados: filas.filter((l) => l.estado === "sellado" && l.hasta.startsWith(hoy)).reduce((a, l) => a + l.boletos, 0),
            enCamino: filas.filter((l) => l.estado !== "sellado").reduce((a, l) => a + l.boletos, 0) + (numero(x.huellas_sin_lote) ?? 0),
            conFalla,
            pestanas: { lotes: de("pendiente") + de("sellando") + conFalla, falla: conFalla, sellados: de("sellado") },
          },
          ancla: "opentimestamps",
          filas: paginar(visibles, f.pagina, f.porPagina ?? 8),
        };
      });
    },
    async detalleLote(token, id) {
      const s = await n.lectura(token, "sellado.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver el sellado.");
      return leido(async (): Promise<DetalleLote> => {
        const [x, g] = await Promise.all([n.get(token, `${BASE}/lotes/${r(id)}`), FUENTE_LOTE(token)]);
        const fila = loteDe(x, g.max);
        const ancla = obj(x.ancla);
        const calendarios = lista(ancla?.calendarios);
        const porRifa = new Map<string, number[]>();
        for (const h of lista(x.huellas)) {
          const num = numero(h.numero);
          const nombre = texto(h.rifa);
          if (num === undefined || !nombre) continue;
          porRifa.set(nombre, [...(porRifa.get(nombre) ?? []), num]);
        }
        const intentos = lista(x.intentos_detalle).map((i) => ({
          numero: numero(i.intento) ?? 0,
          cuando: fechaHora(i.en) ?? "",
          resultado: i.resultado === "ok" ? "Enviado" : (texto(i.error) ?? "Falló"),
          ok: i.resultado === "ok",
        }));
        const enviado = intentos.find((i) => i.ok);
        const comprobacion = obj(x.comprobacion);
        const sellado = fila.estado === "sellado";
        const puede = s.permisos.includes("sellado.reintentar") && !s.soloLectura;
        const permitir = (ok: boolean) => (!puede ? ({ razon: s.soloLectura ? "solo_lectura" : "sin_permiso" } as const) : ok ? (true as const) : ({ razon: "estado" } as const));
        return {
          ...fila,
          rifas: porRifa.size,
          raiz: texto(x.raiz) ?? "",
          pasos: [
            { texto: "Boletos reunidos", cuando: fila.hasta, hecho: true },
            { texto: "Enviado", hecho: !!enviado, ...(enviado ? { cuando: enviado.cuando } : {}) },
            { texto: "Bloque confirmado", hecho: sellado, ...(fila.bloque ? { detalle: `Bloque ${fila.bloque}` } : {}) },
          ],
          calendarios: { respondieron: calendarios.filter((c) => c.respondio === true).length, total: calendarios.length },
          ...(comprobacion ? { comprobados: { boletos: numero(comprobacion.boletos) ?? 0, validos: numero(comprobacion.validos) ?? 0 } } : {}),
          ...(sellado ? {} : si("proximaRevision", fechaHora(ancla?.proxima_revision))),
          listaIntentos: intentos,
          boletosPorRifa: [...porRifa].map(([nombre, numeros]) => ({ rifa: { id: "" as IdRifa, nombre }, numeros })),
          esperaMinutos: g.espera,
          avisoHoras: g.avisoHoras,
          acciones: { reintentar: permitir(fila.estado === "falla"), marcarRevision: permitir(x.estado === "falla") },
        };
      });
    },
    reintentarLote: (token, id) => loteCambiado(token, id, "reintento", "Volvimos a enviar el lote."),
    marcarLoteRevision: (token, id) => loteCambiado(token, id, "revision", "El lote quedó para revisión de una persona."),

    // ───── TA4 ─────
    async fiscalSorteos(token, f) {
      if (!(await n.lectura(token, "sorteos.ver", "sellado.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver los sorteos.");
      return leido(async () => {
        const { aleatorio, loteria } = await filasSorteos(token);
        const reprogramados = [...aleatorio, ...loteria].filter((x) => x.reprogramado);
        const pestana = f.pestana ?? "aleatorio";
        const base = pestana === "loteria" ? loteria : pestana === "reprogramados" ? reprogramados : aleatorio;
        const filas = base.filter((x) => coincide(f.busqueda, x.rifa.nombre, x.rifa.id, x.numero)).sort((a, b) => b.fecha.localeCompare(a.fecha));
        return { resumen: { aleatorio: aleatorio.length, loteria: loteria.length, reprogramados: reprogramados.length }, filas: paginar(filas, f.pagina, f.porPagina ?? 8) };
      });
    },
    async detalleSorteoFiscal(token, id) {
      const s = await n.lectura(token, "sorteos.ver", "sellado.ver", "fiscalizacion.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver los sorteos.");
      return leido(async (): Promise<DetalleSorteoFiscal> => {
        const { aleatorio, loteria } = await filasSorteos(token);
        const azar = aleatorio.find((x) => x.rifa.id === id);
        if (azar) {
          const [c, x] = await Promise.all([n.get(token, `${BASE}/autoridad/sorteos/${r(id)}/comprobacion`), oNada(detalle(token, id))]);
          const li = obj(c.lista) ?? {};
          const acta = obj(c.acta) ?? obj(x?.acta);
          const firmas = [acta?.firma_1, acta?.firma_2].map((q) => firma(q)?.quien).filter((q): q is ClavePersona => !!q);
          return {
            ...azar,
            comprobacion: { cuando: fechaHora(c.comprobado_en) ?? "", coincide: c.coincide === true, texto: texto(c.texto) ?? "" },
            ...si("fechaHora", fechaHora(c.fecha_hora)),
            ...si("numeroCompleto", c.numero_aleatorio === null || c.numero_aleatorio === undefined ? undefined : String(c.numero_aleatorio)),
            horaAutorizada: fechaHora(c.hora_autorizada) ?? azar.fecha,
            ...si("solicitud", fechaHora(c.solicitud_en)),
            vendidos: { cantidad: numero(li.vendidos) ?? 0, huella: texto(li.huella) ?? "" },
            ...si("contrato", limpio(texto(obj(x?.solicitud)?.contrato)) || undefined),
            acta: { firmadaPor: firmas, ...si("fecha", fechaHora(acta?.generada_en)) },
            enlaces: [],
          };
        }
        const fila = loteria.find((x) => x.rifa.id === id);
        if (!fila) throw corta("no_encontrado", "Esta rifa todavía no tiene sorteo.");
        const ficha = await n.get(token, `/fiscalizacion/rifas/${r(id)}`);
        const res = obj(ficha.resultado) ?? {};
        const fuentes = numero(res.fuentes) ?? 0;
        return {
          ...fila,
          comprobacion: {
            cuando: fechaHora(res.confirmado_en) ?? "",
            coincide: !!texto(res.confirmado_en),
            texto: texto(res.confirmado_en) ? "Las dos fuentes coinciden." : "El resultado todavía no está confirmado.",
          },
          horaAutorizada: fila.fecha,
          vendidos: { cantidad: numero(obj(ficha.ventas)?.vendidos) ?? 0, huella: "" },
          fuentes: `${fuentes} de 2`,
          acta: { firmadaPor: [], ...si("fecha", fechaHora(res.confirmado_en)) },
          loteria: loteriaDe(texto(res.loteria)),
          enlaces: [],
        };
      });
    },
    async fiscalSellos(token, f) {
      if (!(await n.lectura(token, "sorteos.ver", "sellado.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver los sellos.");
      return leido(async () => {
        const rifa = /^RF-\d+$/i.test(f.busqueda?.trim() ?? "") ? f.busqueda?.trim().toUpperCase() : undefined;
        const porPagina = f.porPagina ?? 8;
        const pagina = Math.max(1, f.pagina ?? 1);
        const [x, l, mapa] = await Promise.all([
          n.get(token, `${BASE}/autoridad/boletos`, { pagina, por_pagina: Math.min(100, porPagina), ...(rifa ? { rifa } : { q: f.busqueda?.trim() || undefined }) }),
          n.get(token, `${BASE}/lotes`, { limite: 200 }),
          rifasPorCodigo(token),
        ]);
        const elementos = lista(x.boletos).map((b): FilaSelloFiscal => {
          const ri = rifaDe(mapa, b);
          codigos.set(`${ri.id}-${numero(b.numero) ?? 0}`, texto(b.codigo) ?? "");
          return {
            boleto: numero(b.numero) ?? 0,
            rifa: { id: ri.id, nombre: texto(b.rifa_nombre) ?? ri.nombre, boletos: ri.boletos },
            huella: texto(b.huella) ?? "",
            ...si("bloque", numero(b.bloque)),
            ...si("sellado", fechaHora(b.sellado_en)),
            estado: SELLO[texto(b.estado) ?? ""] ?? "pendiente",
            lote: texto(b.lote) ?? "",
          };
        });
        const lotes = lista(l.lotes);
        const enCamino = lotes.filter((q) => q.estado !== "sellado").reduce((a, q) => a + (numero(q.cantidad) ?? 0), 0) + (numero(l.huellas_sin_lote) ?? 0);
        const boletos = numero(x.total_sellados) ?? 0;
        return { resumen: { boletos, sellados: Math.max(0, boletos - enCamino), enCamino }, filas: { elementos, total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? pagina, porPagina } };
      });
    },
    async detalleSelloFiscal(token, rifa, boleto) {
      if (!(await n.lectura(token, "sorteos.ver", "sellado.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver los sellos.");
      return leido(async (): Promise<DetalleSelloFiscal> => {
        const conocido = codigos.get(`${rifa}-${boleto}`);
        const [x, mapa] = await Promise.all([conocido ? null : n.get(token, `${BASE}/autoridad/boletos`, { q: String(boleto), rifa, por_pagina: 100 }), rifasPorCodigo(token)]);
        const codigo = conocido ?? texto(lista(x?.boletos).find((b) => numero(b.numero) === boleto)?.codigo);
        if (!codigo) throw corta("no_encontrado", "No encontramos ese boleto en la rifa.");
        const d = await n.get(token, `${BASE}/autoridad/boletos/${r(codigo)}`);
        const b = obj(d.boleto) ?? {};
        const se = obj(d.sello) ?? {};
        const g = obj(d.registro) ?? {};
        const ri = rifaDe(mapa, { rifa });
        return {
          boleto,
          rifa: { id: rifa, nombre: texto(b.rifa) ?? ri.nombre, boletos: ri.boletos },
          huella: texto(d.huella_sellada) ?? "",
          ...si("bloque", numero(se.bloque)),
          ...si("sellado", fechaHora(se.sellado_en)),
          estado: SELLO[texto(se.estado) ?? ""] ?? "pendiente",
          lote: texto(se.lote) ?? "",
          titular: texto(b.titular) ?? "",
          coincide: d.huella_coincide === true,
          comprobado: fechaHora(d.comprobado_en) ?? "",
          registro: {
            idBlockchain: se.ensayo === true ? "Registro de prueba" : (texto(g.id_blockchain) ?? ""),
            ...si("fechaFirmaBlockchain", fechaHora(g.fecha_firma_blockchain)),
            registroAnchor: texto(g.registro_anchor) ?? "",
            ...si("idAnchor", limpio(texto(g.id_anchor)?.replace(/^ensayo-/i, "")) || undefined),
            estadoAnchor: g.estado_anchor === "confirmado" ? "confirmado" : g.estado_anchor === "fallido" ? "fallido" : "pendiente",
            ...si("rutaPdf", texto(g.ruta_pdf)),
            hashPdf: texto(g.hash_pdf) ?? "",
            ...si("alturaBlock", numero(g.altura_block)),
            ...si("rutaOts", texto(g.ruta_ots)),
            ...si("hashOts", texto(g.hash_ots)),
            firma: texto(g.firma) ?? "",
          },
        };
      });
    },
    async fiscalTransmisiones(token, f) {
      if (!(await n.lectura(token, "sorteos.ver", "sellado.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver las transmisiones.");
      return leido(async () => {
        const [xs, mapa] = await Promise.all([n.todas(token, `${BASE}/autoridad/transmisiones`), rifasPorCodigo(token)]);
        // Solo las que ya salieron al aire: antes no hay nada que revisar.
        const filas = xs.filter((x) => texto(obj(x.al_aire)?.desde)).map((x) => filaTransmision(x, rifaDe(mapa, x)));
        return { resumen: {}, filas: paginar(filas.filter((x) => coincide(f.busqueda, x.rifa.nombre, x.rifa.id)), f.pagina, f.porPagina ?? 8) };
      });
    },
    async detalleTransmision(token, id) {
      if (!(await n.lectura(token, "sorteos.ver", "sellado.ver", "fiscalizacion.ver"))) return falla("sin_permiso", "Tu rol no puede ver las transmisiones.");
      return leido(async (): Promise<DetalleTransmision> => {
        const [x, mapa] = await Promise.all([n.get(token, `${BASE}/autoridad/transmisiones/${r(id)}`), rifasPorCodigo(token)]);
        const g = obj(x.grabacion);
        const segundos = numero(g?.duracion_segundos);
        const pares = (v: unknown) => {
          const p = Object.entries(obj(v) ?? {}).flatMap(([nombre, q]) => (numero(q) !== undefined ? [{ nombre, q: numero(q) as number }] : []));
          const total = p.reduce((a, q) => a + q.q, 0);
          return p.map((q) => ({ nombre: q.nombre, porcentaje: total ? Math.round((q.q / total) * 100) : 0 }));
        };
        return {
          ...filaTransmision(x, rifaDe(mapa, x)),
          grabacion: { duracion: segundos ? `${Math.floor(segundos / 60)} min ${segundos % 60} s` : "Sin grabación", huella: texto(g?.huella) ?? "" },
          destinos: textos(x.destinos),
          ...si("pico", numero(x.pico)),
          dispositivos: pares(x.por_dispositivo),
          ubicaciones: pares(x.por_ubicacion),
          fallasLista: lista(x.fallas).map((q) => ({ cuando: fechaHora(q.en) ?? "", texto: FALLA[texto(q.tipo) ?? ""] ?? texto(q.detalle) ?? "" })),
          nota: texto(x.nota) ?? "",
        };
      });
    },
  };
}

function filaTransmision(x: J, rifa: RifaSorteo): FilaTransmision {
  const aire = obj(x.al_aire) ?? {};
  return {
    rifa,
    horaAutorizada: fechaHora(x.hora_autorizada) ?? "",
    alAire: { desde: fechaHora(aire.desde) ?? "", hasta: fechaHora(aire.hasta) ?? "" },
    ...si("unicos", numero(x.unicos)),
    fallas: { cantidad: numero(obj(x.cortes)?.total) ?? (Array.isArray(x.fallas) ? x.fallas.length : (numero(x.fallas) ?? 0)) },
  };
}
