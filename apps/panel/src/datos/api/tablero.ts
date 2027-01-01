/** A2 y el menú: las colas, los sorteos del día y lo que espera una segunda firma. Todo sale del servidor. */
import type { Fecha, IdRifa, Pantalla, PantallaCola, Pendientes, Permiso } from "../tipos/comun";
import type { Alerta, GrupoCola, RepositorioOperacion, ResumenCola, SorteoDelDia, Tablero } from "../tipos/operacion";
import type * as C from "./contrato";
import { falla, fechaHora, lista, numero, obj, si, texto, type J, type Nucleo } from "./comun";
import { confirmarAntesDe, estadoRifa, fechaDe, loteriaDe } from "./mapeo";

interface DefCola {
  cola: PantallaCola;
  grupo: GrupoCola;
  nombre: string;
  ruta: string;
  permiso: Permiso;
}

const COLAS: DefCola[] = [
  { cola: "A3", grupo: "operacion", nombre: "Perfiles", ruta: "/perfiles", permiso: "perfiles.ver" },
  { cola: "A4", grupo: "operacion", nombre: "Revisión de rifas", ruta: "/rifas", permiso: "rifas.ver" },
  { cola: "A5", grupo: "operacion", nombre: "Autorizaciones", ruta: "/autorizaciones", permiso: "autorizaciones.ver" },
  { cola: "A6", grupo: "operacion", nombre: "Sorteos", ruta: "/sorteos", permiso: "sorteos.ver" },
  { cola: "A7", grupo: "dinero", nombre: "Finanzas", ruta: "/finanzas", permiso: "finanzas.ver" },
  { cola: "A8", grupo: "dinero", nombre: "Entregas", ruta: "/entregas", permiso: "entregas.ver" },
  { cola: "A9", grupo: "dinero", nombre: "Reclamos y fraude", ruta: "/reclamos", permiso: "reclamos.ver" },
  { cola: "A13", grupo: "moderacion", nombre: "Videos", ruta: "/videos", permiso: "videos.ver" },
  { cola: "A14", grupo: "moderacion", nombre: "Reportes", ruta: "/reportes", permiso: "reportes.ver" },
  { cola: "A15", grupo: "moderacion", nombre: "Sanciones", ruta: "/sanciones", permiso: "sanciones.ver" },
  { cola: "A16", grupo: "moderacion", nombre: "Calidad del asistente", ruta: "/asistente", permiso: "asistente.ver" },
];

type Conteo = Pick<ResumenCola, "pendientes" | "vencenHoy" | "riesgoAlto"> & { masAntiguo?: string };
const VACIO: Conteo = { pendientes: 0, vencenHoy: null, riesgoAlto: null };

/** Dónde se decide cada cosa que pide dos personas. */
function destino(accion: string, objeto: string, rifa: string | undefined): { origen: Pantalla; texto: string; ruta: string } | null {
  const id = encodeURIComponent(rifa ?? objeto);
  if (accion === "respaldo.comprar") return { origen: "RC", texto: "Abrir en Respaldos", ruta: `/respaldos?caso=${encodeURIComponent(objeto)}` };
  if (accion.startsWith("respaldo.")) return { origen: "RC", texto: "Abrir en Respaldos", ruta: accion.startsWith("respaldo.fondo") ? "/respaldos?pestana=fondo" : `/respaldos?id=${encodeURIComponent(objeto)}` };
  if (accion.startsWith("regalo.")) return { origen: "RG", texto: "Abrir en Regalos", ruta: `/regalos?id=${encodeURIComponent(objeto)}` };
  if (accion.startsWith("autoexclusion.")) return { origen: "JR", texto: "Abrir en Juego responsable", ruta: "/juego" };
  if (accion.startsWith("revision")) return { origen: "RV", texto: "Abrir en Revisión automática", ruta: "/automatica" };
  if (accion.startsWith("configuracion.") || accion.startsWith("descubrir.")) return { origen: "A11", texto: "Abrir en Configuración", ruta: "/configuracion" };
  if (accion.startsWith("desembolso.")) return { origen: "A7", texto: "Abrir en Finanzas", ruta: `/finanzas?segmento=por_aprobar&id=${id}` };
  if (accion.startsWith("derechos.")) return { origen: "A7", texto: "Abrir en Finanzas", ruta: `/finanzas?pestana=derechos&segmento=por_girar&q=${id}` };
  if (accion.startsWith("devolucion.")) return { origen: "A7", texto: "Abrir en Finanzas", ruta: `/finanzas?pestana=devoluciones&id=${encodeURIComponent(objeto)}` };
  if (accion.startsWith("sorteo") || accion.startsWith("transparencia.")) return { origen: "A6", texto: "Abrir en Sorteos", ruta: `/sorteos?id=${id}` };
  if (accion.startsWith("rifa.")) return { origen: "A4", texto: "Abrir en Revisión de rifas", ruta: `/rifas?id=${id}` };
  if (accion.startsWith("premio.")) return { origen: "A4", texto: "Abrir en Revisión de rifas", ruta: `/rifas?id=${id}` };
  if (accion.startsWith("sancion")) return { origen: "A15", texto: "Abrir en Sanciones", ruta: `/sanciones?id=${encodeURIComponent(objeto)}` };
  return null;
}

export function alertaDe(a: J): Alerta | null {
  const objeto = texto(a.objeto_id) ?? "";
  const rifa = texto(a.rifa_codigo);
  const d = destino(texto(a.accion) ?? "", objeto, rifa);
  const cuando = fechaHora(obj(a.primera)?.cuando);
  if (!d || !cuando) return null;
  const quien = texto(obj(obj(a.primera)?.quien)?.nombre);
  return {
    id: texto(a.codigo) ?? "",
    cuando,
    texto: `Falta la segunda aprobación: ${(texto(a.titulo) ?? "").replace(/ \(segunda aprobación\)$/, "")}${rifa ? ` · ${rifa}` : ""}.${quien ? ` La pidió ${quien}.` : ""}`,
    origen: d.origen,
    enlace: { texto: d.texto, ruta: d.ruta },
    ...(rifa ? { rifa: rifa as IdRifa } : {}),
    estado: "abierta",
    fija: true,
  };
}

function sorteoDelDia(s: C.SorteoResumen, ahora: string): SorteoDelDia {
  const sorteo = fechaHora(s.fecha_sorteo) ?? "";
  const pasado = new Date(ahora) >= new Date(sorteo);
  const x = s as unknown as J;
  return {
    rifa: s.rifa_codigo as IdRifa,
    nombre: s.rifa_nombre ?? s.rifa_codigo,
    loteria: loteriaDe(s.loteria),
    sorteo,
    estado: s.estado === "confirmado" ? estadoRifa(s.rifa_estado) : pasado ? "sorteo_por_confirmar" : estadoRifa(s.rifa_estado),
    boletos: s.emitidos ?? 0,
    vendidos: numero(x.vendidos) ?? 0,
    ...si("cierreVentas", fechaHora(x.cierre_ventas_en)),
    capturan: [],
    fuentesCapturadas: numero(x.fuentes_capturadas) ?? 0,
    coinciden: typeof x.coinciden === "boolean" ? x.coinciden : null,
    confirmarAntes: confirmarAntesDe(s.fecha_sorteo),
    alAzar: x.tipo_sorteo !== undefined && x.tipo_sorteo !== "loteria",
    ...(s.duda ? { duda: true as const } : {}),
    ruta: `/sorteos?id=${s.rifa_codigo}`,
  };
}

const sumarDias = (dia: string, n: number): Fecha => new Date(Date.parse(`${dia}T12:00:00-05:00`) + n * 86_400_000).toISOString().slice(0, 10);

export function operacionesTablero(
  n: Nucleo,
  memo: <T>(clave: string, fn: () => Promise<T>) => Promise<T>,
): Pick<RepositorioOperacion, "tablero" | "descartarAlerta" | "reabrirAlerta"> & { pendientesDe(token: string): Promise<Pendientes> } {
  async function contar(token: string, d: DefCola, primeras: () => Promise<J>): Promise<Conteo> {
    if (d.cola === "A3" || d.cola === "A4" || d.cola === "A5" || d.cola === "A6" || d.cola === "A7") {
      const x = obj((await primeras())[d.cola]) ?? {};
      return { pendientes: numero(x.pendientes) ?? 0, vencenHoy: numero(x.vencen_hoy) ?? null, riesgoAlto: null, ...si("masAntiguo", fechaHora(x.mas_antiguo)) };
    }
    if (d.cola === "A8") return { ...VACIO, pendientes: numero(obj((await n.get(token, "/admin/entregas", { por_pagina: 1 })).resumen)?.pendientes) ?? 0 };
    if (d.cola === "A9") return { ...VACIO, pendientes: numero((await n.get(token, "/admin/casos/resumen")).pendientes) ?? 0 };
    if (d.cola === "A13") {
      const x = obj((await n.get(token, "/admin/videos")).resumen) ?? {};
      return { ...VACIO, pendientes: numero(x.por_revisar) ?? 0, riesgoAlto: numero(x.riesgo_alto) ?? null, ...si("masAntiguo", fechaHora(x.mas_antiguo)) };
    }
    if (d.cola === "A14") {
      const x = obj((await n.get(token, "/admin/reportes", { por_pagina: 1 })).resumen) ?? {};
      return { ...VACIO, pendientes: numero(x.por_revisar) ?? 0, vencenHoy: numero(x.vencen_hoy) ?? null, riesgoAlto: numero(obj(x.riesgo)?.alto) ?? null };
    }
    if (d.cola === "A15") return { ...VACIO, pendientes: numero(obj((await n.get(token, "/admin/sanciones", { por_pagina: 1 })).resumen)?.pendientes) ?? 0 };
    return { ...VACIO, pendientes: numero(obj((await n.get(token, "/admin/asistente/casos", { por_pagina: 1 })).conteos)?.por_revisar) ?? 0 };
  }

  /** Lo que hay en cada cola. La que el rol no ve, o la que falla, queda sin contar (`null`) y las demás siguen. */
  const conteos = (token: string) =>
    memo(`pendientes:${token}`, async () => {
      let primeras: Promise<J> | undefined;
      const s = await n.lectura(token, ...COLAS.map((c) => c.permiso), "tablero.ver");
      return Promise.all(
        COLAS.map(async (c) => {
          const conAcceso = Boolean(s?.permisos.includes(c.permiso));
          const conteo = conAcceso ? await contar(token, c, () => (primeras ??= n.get(token, "/admin/pendientes"))).catch(() => null) : null;
          return { ...c, conAcceso, conteo };
        }),
      );
    });

  /** Cuántos están en vivo ahora; `null` si el rol no los ve o no se pudo leer. */
  const alAire = (token: string) =>
    memo(`pendientes:envivo:${token}`, async () => {
      if (!(await n.lectura(token, "en_vivo.ver"))) return null;
      return numero((await n.get(token, "/admin/en-vivos", { filtro: "ahora", por_pagina: 1 })).total) ?? 0;
    }).catch(() => null);

  return {
    async pendientesDe(token) {
      const [cs, EV] = await Promise.all([conteos(token), alAire(token)]);
      const salida = Object.fromEntries(cs.map((c) => [c.cola, c.conteo?.pendientes ?? 0]));
      return { ...salida, ...(EV === null ? {} : { EV }) } as Pendientes;
    },

    async tablero(token) {
      const s = await n.lectura(token, "tablero.ver");
      if (!s) return null;
      const ahora = await n.ahora();
      const hoy = fechaDe(ahora);
      const [cs, sorteos, dobles] = await Promise.all([
        conteos(token),
        s.permisos.includes("sorteos.ver") ? memo(`pendientes:sorteos:${token}`, () => n.todas(token, "/admin/sorteos")).catch(() => []) : Promise.resolve([]),
        memo(`pendientes:dobles:${token}`, () => n.todas(token, "/admin/aprobaciones", { estado: "pendiente" })).catch(() => []),
      ]);
      const colas: ResumenCola[] = cs.map((c) => ({
        cola: c.cola,
        grupo: c.grupo,
        nombre: c.nombre,
        ruta: c.ruta,
        pendientes: c.conteo?.pendientes ?? null,
        vencenHoy: c.conteo?.vencenHoy ?? null,
        ...(c.conteo?.masAntiguo ? { masAntiguo: c.conteo.masAntiguo } : {}),
        riesgoAlto: c.conteo?.riesgoAlto ?? null,
        conAcceso: c.conAcceso,
      }));
      const delDia = (dia: string) =>
        (sorteos as unknown as C.SorteoResumen[])
          .filter((x) => fechaDe(x.fecha_sorteo) === dia)
          .map((x) => sorteoDelDia(x, ahora))
          .sort((a, b) => a.sorteo.localeCompare(b.sorteo));
      const deHoy = delDia(hoy);
      const manana = delDia(sumarDias(hoy, 1));
      const primero = deHoy[0];
      const primeroManana = manana[0];
      const alertas = lista(dobles)
        .map(alertaDe)
        .filter((a): a is Alerta => a !== null)
        .sort((a, b) => b.cuando.localeCompare(a.cuando));
      const visibles = colas.filter((c) => c.conAcceso);
      const tablero: Tablero = {
        ahora,
        cifras: {
          pendientes: visibles.reduce((t, c) => t + (c.pendientes ?? 0), 0),
          colas: visibles.length,
          vencenHoy: visibles.reduce((t, c) => t + (c.vencenHoy ?? 0), 0),
          sorteosHoy: deHoy.length,
          ...(primero ? { loteriaHoy: { loteria: primero.loteria, hora: primero.sorteo } } : {}),
          alertasAbiertas: alertas.length,
          alertasDelAsistente: 0,
        },
        colas,
        sorteosDelDia: {
          fecha: hoy,
          hoy: deHoy,
          anoche: delDia(sumarDias(hoy, -1)),
          ...(primeroManana ? { manana: { fecha: sumarDias(hoy, 1), loteria: primeroManana.loteria, hora: primeroManana.sorteo, cantidad: manana.length } } : {}),
        },
        alertas,
      };
      return tablero;
    },

    descartarAlerta: () => Promise.resolve(falla("estado_invalido", "Estas alertas se cierran solas cuando otra persona decide.")),
    reabrirAlerta: () => Promise.resolve(falla("estado_invalido", "Estas alertas se cierran solas cuando otra persona decide.")),
  };
}
