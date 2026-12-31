/**
 * A11 · Configuración contra `/admin/configuracion`. En el servidor TODO cambio espera a una segunda persona,
 * también categorías, permisos y roles; los valores que vienen de la ley piden el motivo «norma o autoridad».
 */
import type { ClavePersona, Rol } from "../tipos/comun";
import type {
  Ajuste, Bloqueo, CambioConfiguracion, CategoriaPremio, ClaveAjuste, Configuracion, DiaSemana, IdCambioConfiguracion, LoteriaConfigurada, ObjetoCambio, ObjetoServidor, RepositorioDinero,
  UnidadAjuste, ValorCambio,
} from "../tipos/dinero";
import type { RepositorioPaises, TextoPais } from "../tipos/servidor";
import type * as C from "./contrato";
import { clavePersona, falla, fecha, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, textos, type J, type Nucleo } from "./comun";
import { loteriaDe, personaDeEquipo, tamanoConfigurado } from "./mapeo";
import { cambioDePais, pedido } from "./respaldos";

const DIAS: DiaSemana[] = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];

interface DefAjuste {
  clave: ClaveAjuste;
  api: string;
  nombre: string;
  ayuda: string;
  unidad: UnidadAjuste;
}
/** Los porcentajes y límites que se manejan en A11, con su parámetro del servidor. Los mínimos de la revisión automática viven en su pantalla. */
export const AJUSTES: DefAjuste[] = [
  { clave: "derechos", api: "derechos_explotacion_pb", nombre: "Derechos de explotación", ayuda: "Del total de boletos emitidos. Los paga el rifador por adelantado.", unidad: "porcentaje" },
  { clave: "premio_minimo", api: "premio_minimo_pb", nombre: "Premio mínimo", ayuda: "Valor del premio frente al total emitido. Rige para todas las rifas.", unidad: "porcentaje" },
  { clave: "comision", api: "comision_plataforma_pb", nombre: "Comisión de Clover", ayuda: "De lo vendido. Se descuenta del desembolso.", unidad: "porcentaje" },
  { clave: "pasarela", api: "pasarela_pb", nombre: "Costo de la pasarela", ayuda: "De lo vendido, por transacción. Se descuenta del desembolso.", unidad: "porcentaje" },
  { clave: "rifas_mes", api: "max_rifas_mes", nombre: "Rifas al mes por rifador, autorizadas", ayuda: "Cuenta las creadas en el mes.", unidad: "rifas" },
  { clave: "rifas_mes_verificada", api: "verificada_max_rifas_mes", nombre: "Rifas al mes por rifador, verificadas", ayuda: "Cuenta las creadas en el mes.", unidad: "rifas" },
  { clave: "dias_sorteo", api: "dias_minimos_sorteo", nombre: "Días entre la creación y el sorteo, autorizadas", ayuda: "El sorteo queda a más de estos días.", unidad: "dias" },
  { clave: "dias_sorteo_verificada", api: "verificada_dias_minimos_sorteo", nombre: "Días entre la creación y el sorteo, verificadas", ayuda: "El sorteo queda a más de estos días.", unidad: "dias" },
  { clave: "compra_minima_pesos", api: "compra_minima_tope_pesos", nombre: "Compra mínima, tope en pesos", ayuda: "Lo más que un rifador puede pedir como compra mínima.", unidad: "pesos" },
  { clave: "compra_minima_boletos", api: "compra_minima_tope_boletos", nombre: "Compra mínima, tope en boletos", ayuda: "Lo más que un rifador puede pedir como compra mínima.", unidad: "boletos" },
  { clave: "combo_tope", api: "combo_tope_sin_poliza", nombre: "Combo sin póliza", ayuda: "Si los premios suman más, Clover pide una póliza.", unidad: "pesos" },
  { clave: "plazo_entrega", api: "plazo_entrega_dias", nombre: "Plazo para entregar el premio", ayuda: "Desde que se confirma el sorteo.", unidad: "dias" },
  { clave: "umbral_desembolso", api: "umbral_doble_aprobacion", nombre: "Desembolso con doble aprobación", ayuda: "Por encima de este valor, dos personas aprueban.", unidad: "pesos" },
  { clave: "pago_solo_tope", api: "pago_solo_tope", nombre: "Pago que sale solo, tope", ayuda: "Hasta este valor, un pago que cumple todo sale sin que nadie lo apruebe.", unidad: "pesos" },
  { clave: "archivos_cupo", api: "archivos_cupo_mb", nombre: "Cupo de archivos por persona", ayuda: "Lo que puede tener guardado entre fotos, videos y papeles.", unidad: "mb" },
  { clave: "regalo_dinero", api: "regalos_dinero_activo", nombre: "Regalo en dinero", ayuda: "Lo pasa el rifador, directo a quien gana. Clover no recibe esa plata.", unidad: "si_no" },
];
const POR_API = new Map(AJUSTES.map((a) => [a.api, a]));

const ROLES: { rol: Rol; texto: string }[] = [
  { rol: "operaciones", texto: "Operaciones" },
  { rol: "finanzas", texto: "Finanzas" },
  { rol: "moderacion", texto: "Moderación" },
  { rol: "cumplimiento", texto: "Cumplimiento" },
  { rol: "superadministrador", texto: "Superadministrador" },
  { rol: "fiscalizacion", texto: "Fiscalización · solo lectura" },
];
/** Filas de la matriz y el permiso del servidor que las decide. */
const FILAS_MATRIZ: [string, string, string][] = [
  ["tablero", "Ver el tablero y las colas", "tablero.ver"],
  ["perfiles", "Aprobar o rechazar perfiles", "perfiles.decidir"],
  ["documento", "Ver un documento completo", "perfiles.ver_documento"],
  ["rifas", "Aprobar, devolver o rechazar rifas", "rifas.decidir"],
  ["autorizaciones", "Radicar y registrar autorizaciones", "autorizaciones.tramitar"],
  ["sorteos", "Confirmar resultados de sorteos", "sorteos.confirmar"],
  ["entregas", "Cerrar entregas", "entregas.cerrar"],
  ["pedir_desembolsos", "Pedir desembolsos", "finanzas.pedir"],
  ["aprobar_desembolsos", "Aprobar desembolsos", "finanzas.aprobar"],
  ["devoluciones", "Pedir y aprobar devoluciones", "finanzas.devolver"],
  ["casos", "Resolver casos y alertas de fraude", "reclamos.resolver"],
  ["moderar", "Moderar videos y reportes", "videos.decidir"],
  ["sancionar", "Sancionar usuarios", "sanciones.decidir"],
  ["respaldos", "Atender los respaldos de Clover", "respaldos.gestionar"],
  ["regalos", "Resolver regalos", "regalos.gestionar"],
  ["juego", "Atender juego responsable", "juego.gestionar"],
  ["revision", "Encender la revisión automática", "revision.encender"],
  ["bitacora", "Ver la bitácora", "bitacora.ver"],
  ["exportar", "Exportar reportes y bitácora", "bitacora.exportar"],
  ["suspender", "Suspender todas las ventas", "ventas.suspender"],
  ["reanudar", "Aprobar que se reanuden", "ventas.reanudar"],
  ["porcentajes", "Cambiar porcentajes y loterías", "configuracion.editar"],
  ["roles", "Gestionar roles y permisos", "configuracion.editar"],
  ["fiscalizacion", "Consultar la fiscalización", "fiscalizacion.ver"],
];

/** «pb» → %. */
const enPanel = (def: DefAjuste | undefined, v: unknown): ValorCambio =>
  def?.unidad === "si_no" && typeof v === "boolean" ? Number(v) : typeof v === "number" ? (def?.unidad === "porcentaje" ? v / 100 : v) : typeof v === "boolean" || typeof v === "string" ? v : Array.isArray(v) ? v.join(", ") : "";

interface Nombres {
  categorias: Map<string, string>;
  personas: Map<string, string>;
  paises: Map<string, string>;
  parametros: Map<string, string>;
  unidades: Map<string, string>;
}

const siNo = (v: unknown) => (v === true ? "Sí" : "No");
/** Lo que se puede cambiar de una lotería: su clave, cómo se llama, cómo se lee y si siempre va con palabras. */
const CAMBIOS_LOTERIA: [clave: string, nombre: string, de: (v: unknown) => string, palabras?: true][] = [
  ["habilitada", "Habilitada", siNo],
  ["dia_semana", "Día", (v) => (DIAS[numero(v) ?? -1] ?? "").replace("miercoles", "miércoles").replace("sabado", "sábado")],
  ["hora_sorteo", "Hora", (v) => (texto(v) ?? "").slice(0, 5)],
  ["resultados_url", "Página de resultados", (v) => texto(v) ?? "Sin página", true],
  ["regla_festivo", "Si es festivo", (v) => (v === "siguiente_habil" ? "Juega el siguiente día hábil" : "No se sabe"), true],
  ["lee_oficial", "Clover lee la página oficial", siNo, true],
  ["lee_segunda", "Clover lee la segunda fuente", siNo, true],
];

function juegoDe(l: J): LoteriaConfigurada["juego"] {
  const p = obj(l.proximo_sorteo);
  if (!p) return undefined;
  return {
    proximo: { fecha: texto(p.fecha) ?? "", ...si("enVezDe", texto(p.en_vez_de)) },
    siguienteHabil: l.regla_festivo === "siguiente_habil",
    fuentes: lista(l.fuentes).map((f) => ({
      fuente: f.fuente === 2 ? 2 : 1,
      ...si("nombre", texto(f.nombre)),
      ...si("pagina", texto(f.pagina)),
      tieneLector: f.tiene_lector === true,
      leeSola: f.lee_sola === true,
      ...si("falla", texto(f.falla)),
    })),
  };
}

/** Un pedido o un cambio del historial, con la misma forma. */
function cambioDe(
  x: { id: string; seccion: string; objeto: string; antes: unknown; despues: unknown; desde?: string; estado: CambioConfiguracion["estado"]; doble: CambioConfiguracion["doble"] },
  nom: Nombres,
): CambioConfiguracion {
  let objeto: ObjetoCambio | ObjetoServidor = { tipo: "parametro", codigo: x.objeto };
  let nombre = nom.parametros.get(x.objeto) ?? x.objeto;
  let anterior: ValorCambio = enPanel(undefined, x.antes);
  let nuevo: ValorCambio = enPanel(undefined, x.despues);
  // Los puntos básicos se leen como porcentaje: 9000 es «90 %».
  if (nom.unidades.get(x.objeto) === "pb") [anterior, nuevo] = [x.antes, x.despues].map((v) => (typeof v === "number" ? `${(v / 100).toLocaleString("es-CO")} %` : enPanel(undefined, v))) as [ValorCambio, ValorCambio];
  const a = obj(x.antes) ?? {};
  const d = obj(x.despues) ?? {};
  if (x.seccion === "parametro") {
    const def = POR_API.get(x.objeto);
    if (def) {
      objeto = { tipo: "ajuste", clave: def.clave };
      nombre = def.nombre;
      anterior = enPanel(def, x.antes);
      nuevo = enPanel(def, x.despues);
    } else if (x.objeto === "correo_autoridad") {
      nombre = "Correo de la autoridad";
      [anterior, nuevo] = [texto(x.antes) || "Sin correo", texto(x.despues) || "Sin correo"];
    }
  } else if (x.seccion === "loteria") {
    const deLoteria = `Lotería ${{ medellin: "de Medellín", manizales: "de Manizales", bogota: "de Bogotá", boyaca: "de Boyacá", tolima: "del Tolima", huila: "del Huila" }[x.objeto] ?? `de ${x.objeto}`}`;
    // Un solo cambio puede traer varias cosas; las que ya tenían su propio renglón siguen igual.
    const partes = CAMBIOS_LOTERIA.filter(([k]) => k in d && JSON.stringify(a[k]) !== JSON.stringify(d[k]));
    if (partes.length > 1 || (partes[0] && partes[0][3])) {
      const en = (q: J) => partes.map(([k, , de]) => de(q[k])).join(" · ");
      return {
        id: x.id as IdCambioConfiguracion, objeto: { tipo: "cambio_loteria", codigo: x.objeto }, nombre: `${deLoteria} · ${partes.map(([, n], i) => (i ? `${n.charAt(0).toLowerCase()}${n.slice(1)}` : n)).join(", ")}`,
        anterior: en(a), nuevo: en(d), vigenteDesde: x.desde ?? "", doble: x.doble, estado: x.estado,
      };
    }
    const campo = "habilitada" in d ? "habilitada" : "dia_semana" in d ? "dia" : "hora";
    const de = (q: J): ValorCambio => (campo === "habilitada" ? q.habilitada === true : campo === "dia" ? (DIAS[numero(q.dia_semana) ?? -1] ?? "") : (texto(q.hora_sorteo) ?? "").slice(0, 5));
    objeto = { tipo: "loteria", loteria: loteriaDe(x.objeto), campo };
    nombre = `${deLoteria} · ${campo === "habilitada" ? "Habilitada" : campo === "dia" ? "Día" : "Hora"}`;
    anterior = de(a);
    nuevo = de(d);
  } else if (x.seccion === "tamano") {
    objeto = { tipo: "tamano", boletos: Number(x.objeto) };
    nombre = `Rifas de ${Number(x.objeto).toLocaleString("es-CO")} boletos`;
  } else if (x.seccion === "categoria") {
    const estado = (q: J) => (texto(q.estado) === "habilitada" ? "Habilitada" : "Deshabilitada");
    objeto = { tipo: "categoria", codigo: x.objeto };
    nombre = `Categoría ${nom.categorias.get(x.objeto) ?? texto(d.nombre) ?? x.objeto}`;
    anterior = x.antes ? estado(a) : "No estaba";
    nuevo = estado(d);
  } else if (x.seccion === "permiso") {
    const permiso = texto(d.permiso) ?? "";
    const fila = FILAS_MATRIZ.find((f) => f[2] === permiso);
    objeto = { tipo: "permiso", codigo: `${x.objeto}:${permiso}` };
    nombre = `${ROLES.find((q) => q.rol === x.objeto)?.texto ?? x.objeto} · ${fila?.[1] ?? permiso}`;
    anterior = d.dar === true ? "No" : "Sí";
    nuevo = d.dar === true ? "Sí" : "No";
  } else if (x.seccion === "rol_persona") {
    const rol = (v: unknown) => ROLES.find((q) => q.rol === v)?.texto ?? texto(v) ?? "";
    objeto = { tipo: "rol_persona", codigo: x.objeto };
    nombre = `Rol de ${nom.personas.get(x.objeto) ?? x.objeto}`;
    anterior = (Array.isArray(x.antes) ? x.antes : []).map(rol).join(", ");
    nuevo = rol(d.rol);
  } else if (x.seccion === "pais") {
    objeto = { tipo: "pais", codigo: x.objeto };
    nombre = nom.paises.get(x.objeto) ?? x.objeto;
    // `antes` trae el país entero: se compara solo lo que cambia.
    const cambian = Object.keys(d).filter((k) => a[k] !== d[k]);
    const de = (q: J) => cambioDePais(Object.fromEntries((cambian.length ? cambian : Object.keys(d)).map((k) => [k, q[k]])));
    anterior = de(a);
    nuevo = de(d);
  }
  return { id: x.id as IdCambioConfiguracion, objeto, nombre, anterior, nuevo, vigenteDesde: x.desde ?? "", doble: x.doble, estado: x.estado };
}

const SECCION: Record<string, string> = {
  "configuracion.cambiar_parametro": "parametro",
  "configuracion.parametro": "parametro",
  "configuracion.loteria": "loteria",
  "configuracion.tamano": "tamano",
  "configuracion.categoria": "categoria",
  "configuracion.permiso": "permiso",
  "configuracion.rol_persona": "rol_persona",
  "configuracion.pais": "pais",
};

function pedidoDe(a: J, nom: Nombres): CambioConfiguracion {
  const datos = obj(a.datos) ?? {};
  const seccion = texto(datos.seccion) ?? SECCION[texto(a.accion) ?? ""] ?? "parametro";
  const m = obj(a.motivo) ?? {};
  const pr = obj(a.primera) ?? {};
  const se = obj(a.segunda);
  const estado = texto(a.estado);
  const cuando = fechaHora(pr.cuando) ?? "";
  const despues =
    seccion === "parametro" ? datos.valor
    : seccion === "tamano" ? datos.estado
    : seccion === "permiso" ? { permiso: datos.permiso, dar: datos.dar }
    : seccion === "rol_persona" ? { rol: datos.rol }
    : datos.cambio;
  return cambioDe(
    {
      id: texto(a.codigo) ?? "",
      seccion,
      objeto: texto(datos.objeto) ?? texto(a.objeto_id) ?? "",
      antes: datos.valor_anterior ?? datos.antes,
      despues,
      desde: fecha(datos.vigente_desde) ?? cuando.slice(0, 10),
      estado: estado === "aprobada" ? "aprobado" : estado === "rechazada" || estado === "cancelada" ? "rechazado" : "pendiente",
      doble: {
        accion: "cambiar_porcentajes",
        motivo: { codigo: texto(m.codigo) ?? "", detalle: texto(m.detalle) ?? "" },
        primera: { quien: clavePersona(pr.quien), cuando },
        ...(se && texto(se.cuando) ? { segunda: { quien: clavePersona(se.quien), cuando: fechaHora(se.cuando) ?? "" } } : {}),
      },
    },
    nom,
  );
}

/** La reanudación de las ventas: espera a otra persona, como los demás cambios. */
function reanudacionDe(a: J, nom: Nombres): CambioConfiguracion {
  const c = pedidoDe(a, nom);
  return { ...c, objeto: { tipo: "ventas" }, nombre: "Reanudar las ventas", anterior: true, nuevo: false, doble: { ...c.doble, accion: "reanudar_ventas" } };
}

function historico(c: J, nom: Nombres): CambioConfiguracion {
  const aprobado = fechaHora(c.aprobado_en) ?? "";
  return cambioDe(
    {
      id: texto(c.aprobacion_codigo) ?? texto(c.id) ?? "",
      seccion: texto(c.seccion) ?? "",
      objeto: texto(c.objeto) ?? "",
      antes: c.antes,
      despues: c.despues,
      desde: fecha(c.vigente_desde) ?? fecha(c.aplicado_en) ?? aprobado.slice(0, 10),
      estado: "aprobado",
      doble: {
        accion: "cambiar_porcentajes",
        motivo: { codigo: texto(c.motivo_codigo) ?? "", detalle: texto(c.motivo_detalle) ?? "" },
        primera: { quien: clavePersona(c.pedido_por), cuando: "" },
        segunda: { quien: clavePersona(c.aprobado_por), cuando: aprobado },
      },
    },
    nom,
  );
}

export type OperacionesConfiguracion = Pick<
  RepositorioDinero,
  "configuracion" | "proponerCambioConfiguracion" | "aprobarCambioConfiguracion" | "rechazarCambioConfiguracion" | "guardarConfiguracion" | "suspenderVentas"
>;

export function operacionesConfiguracion(n: Nucleo, alCambiar: () => void): OperacionesConfiguracion {
  const leer = (token: string) => n.get(token, "/admin/configuracion");
  const nombres = (x: J): Nombres => ({
    categorias: new Map(lista(x.categorias).map((c) => [texto(c.codigo) ?? "", texto(c.nombre) ?? ""])),
    personas: new Map(lista(x.equipo).map((p) => [texto(p.codigo) ?? "", texto(p.nombre) ?? ""])),
    paises: new Map(lista(x.paises).map((p) => [texto(p.codigo) ?? "", texto(p.nombre) ?? ""])),
    parametros: new Map(lista(x.parametros).map((p) => [texto(p.clave) ?? "", (texto(p.descripcion) ?? "").replace(/\.$/, "")])),
    unidades: new Map(lista(x.parametros).map((p) => [texto(p.clave) ?? "", texto(p.unidad) ?? ""])),
  });
  const pedir = (token: string, seccion: string, objeto: string, cambio: J, m: { codigo: string; detalle: string }, desde?: string) =>
    n.pedir("POST", "/admin/configuracion/cambios", token, { cuerpo: { seccion, objeto, cambio, ...si("vigente_desde", desde), ...motivoApi(m) } });

  return {
    async configuracion(token) {
      const s = await n.lectura(token, "configuracion.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver la configuración.");
      return leido(async (): Promise<Configuracion> => {
        const [x, hist, v] = await Promise.all([leer(token), n.get(token, "/admin/configuracion/historial", { por_pagina: 20 }), n.get(token, "/admin/ventas/suspension")]);
        const nom = nombres(x);
        const reanudacion = obj(v.reanudacion);
        // Los de «Tu control» salen en su pestaña, con su país.
        const pendientes = [...(reanudacion ? [reanudacion] : []), ...lista(x.pendientes).filter((p) => p.codigo !== reanudacion?.codigo && !texto(p.objeto_id)?.startsWith("juego_"))];
        const pedidos = pendientes.map((p) => (p === reanudacion ? reanudacionDe(p, nom) : pedidoDe(p, nom)));
        const motivoVentas = obj(v.motivo);
        const segunda = obj(x.segunda_aprobacion);
        const yaPedidos = new Set(pedidos.map((p) => p.id));
        const programados = lista(x.programados).map((c) => historico(c, nom));
        const viejos = lista(hist.items).map((c) => historico(c, nom)).filter((c) => !programados.some((q) => q.id === c.id) && !yaPedidos.has(c.id));
        const pendienteDe = (v: unknown) => texto(obj(v)?.codigo) as IdCambioConfiguracion | undefined;
        const porClave = new Map(lista(x.parametros).map((p) => [texto(p.clave), p]));
        const ajustes = AJUSTES.flatMap((def): Ajuste[] => {
          const p = porClave.get(def.api);
          const deAjuste = (v: unknown) => (def.unidad === "si_no" && typeof v === "boolean" ? Number(v) : numero(v));
          const valor = deAjuste(p?.valor);
          if (!p || valor === undefined) return [];
          const prog = obj(p.programado);
          const progValor = deAjuste(prog?.despues);
          return [
            {
              clave: def.clave,
              nombre: def.nombre,
              ayuda: def.ayuda,
              unidad: def.unidad,
              valor: enPanel(def, valor) as number,
              ...si("pendiente", pendienteDe(p.pendiente)),
              ...(progValor !== undefined ? { programado: { valor: enPanel(def, progValor) as number, desde: fecha(prog?.vigente_desde) ?? "" } } : {}),
            },
          ];
        });
        const matriz = obj(x.matriz) ?? {};
        const tiene = (rol: string, p: string) => textos(matriz[rol]).includes(p);
        const puedes = obj(x.puedes) ?? {};
        const no: Bloqueo = { razon: s.soloLectura ? "solo_lectura" : "sin_permiso" };
        return {
          ...si("vigenteDesde", fecha(x.vigente_desde)),
          loterias: lista(x.loterias).map((l) => ({
            loteria: loteriaDe(texto(l.codigo)),
            dia: DIAS[numero(l.dia_semana) ?? 0] ?? "lunes",
            hora: (texto(l.hora_sorteo) ?? "").slice(0, 5),
            cifras: [2, 3, 4],
            rifasAbiertas: [],
            cuantasAbiertas: numero(l.rifas_abiertas) ?? 0,
            habilitada: l.habilitada === true,
            ...si("paginaResultados", texto(l.resultados_url)),
            ...si("juego", juegoDe(l)),
            ...si("pendiente", pendienteDe(l.pendiente)),
          })),
          festivos: lista(x.festivos_loterias).map((q) => ({
            festivo: texto(q.festivo) ?? "",
            nombre: texto(q.nombre) ?? "",
            loteria: loteriaDe(texto(q.loteria_codigo)),
            ...si("juegaEl", texto(q.juega_el)),
            loAnuncia: q.lo_anuncia === true,
            rifasPorMover: numero(q.rifas_por_mover) ?? 0,
          })),
          ajustes,
          ventas: {
            suspendidas: v.suspendidas === true,
            ...(v.suspendidas === true && texto(v.desde)
              ? {
                  cambio: {
                    quien: clavePersona(v.por),
                    cuando: fechaHora(v.desde) ?? "",
                    ...(motivoVentas ? { motivo: { codigo: texto(motivoVentas.codigo) ?? "", detalle: texto(motivoVentas.detalle) ?? "" } } : {}),
                  },
                }
              : {}),
            ...si("pendiente", texto(reanudacion?.codigo) as IdCambioConfiguracion | undefined),
            ...si("aviso", texto(v.aviso)),
          },
          ...(segunda?.falta === true ? si("faltaSegunda", texto(segunda.texto)) : {}),
          tamanos: lista(x.tamanos).map((t) => ({ ...tamanoConfigurado({ ...t, regla_texto: (texto(t.regla_texto) ?? texto(t.descripcion) ?? "").replace(/^Gana el boleto que coincida con /, "").replace(/\.$/, ""), referencia: null } as unknown as C.TamanoSalida, numero(t.rifas_abiertas) ?? 0), ...si("pendiente", pendienteDe(t.pendiente)) })),
          categorias: {
            permitidas: lista(x.categorias).map((c): CategoriaPremio => ({ codigo: texto(c.codigo) ?? "", nombre: texto(c.nombre) ?? "", habilitada: c.estado === "habilitada" })),
            prohibidas: textos(x.categorias_prohibidas),
          },
          matriz: FILAS_MATRIZ.map(([codigo, permiso, p]) => ({
            codigo,
            permiso,
            valores: Object.fromEntries(
              ROLES.map(({ rol }) => [
                rol,
                tiene(rol, p) || (codigo === "exportar" && tiene(rol, "fiscalizacion.exportar"))
                  ? codigo === "fiscalizacion" && rol !== "superadministrador" && !tiene(rol, "fiscalizacion.exportar") ? "ver" : "si"
                  : codigo === "porcentajes" && tiene(rol, "configuracion.proponer") ? "proponer"
                  : codigo === "bitacora" && tiene(rol, "fiscalizacion.ver") ? "ver"
                  : "no",
              ]),
            ) as Configuracion["matriz"][number]["valores"],
          })),
          roles: ROLES,
          equipo: lista(x.equipo).flatMap((p) => {
            const persona = personaDeEquipo({ ...p, rol: textos(p.roles)[0] ?? null } as unknown as C.PersonaEquipo);
            return persona
              ? [
                  {
                    clave: persona.clave,
                    nombre: persona.nombre,
                    rol: persona.rol,
                    rolTexto: persona.rolTexto,
                    ...si("ultimoIngreso", fechaHora(p.ultimo_ingreso)),
                    segundoPaso: p.segundo_factor === "activo" ? ("activo" as const) : ("inactivo" as const),
                  },
                ]
              : [];
          }),
          cambios: [...pedidos, ...programados, ...viejos],
          reglasFijas: ["Quien aprobó una rifa no confirma su sorteo.", "Quien pide un desembolso no lo aprueba.", "Estas reglas no se pueden apagar."],
          acciones: {
            proponer: puedes.proponer === true || puedes.editar === true ? true : no,
            guardar: puedes.editar === true ? true : no,
            guardarPideDos: true,
            suspender: v.puedes_suspender === true ? true : no,
            reanudar: v.puedes_suspender === true ? true : no,
            cambios: Object.fromEntries(
              pendientes.map((a) => {
                const b: Bloqueo = { razon: /pediste|propusiste/i.test(texto(a.razon) ?? "") ? "propusiste_el_cambio" : "sin_permiso" };
                return [texto(a.codigo), { aprobar: a.puedes_aprobar === true ? true : b, rechazar: a.puedes_rechazar === true ? true : b }];
              }),
            ) as Configuracion["acciones"]["cambios"],
          },
        };
      });
    },

    proponerCambioConfiguracion: (token, e) =>
      n.escribir(token, async () => {
        const o = e.objeto;
        let x: J;
        if (o.tipo === "ajuste") {
          const def = AJUSTES.find((a) => a.clave === o.clave);
          if (!def) return falla("estado_invalido", "Ese valor no se cambia desde aquí.");
          x = await pedir(token, "parametro", def.api, { valor: def.unidad === "si_no" ? e.nuevo === 1 : def.unidad === "porcentaje" && typeof e.nuevo === "number" ? Math.round(e.nuevo * 100) : e.nuevo }, e.motivo, e.vigenteDesde);
        } else if (o.tipo === "loteria") {
          const cambio: J = o.campo === "habilitada" ? { habilitada: e.nuevo } : o.campo === "dia" ? { dia_semana: DIAS.indexOf(e.nuevo as DiaSemana) } : { hora_sorteo: e.nuevo };
          x = await pedir(token, "loteria", o.loteria, cambio, e.motivo, e.vigenteDesde);
        } else if (o.tipo === "tamano") {
          x = await pedir(token, "tamano", String(o.boletos), { estado: e.nuevo }, e.motivo, e.vigenteDesde);
        } else {
          const v = await n.pedir<J>("DELETE", "/admin/ventas/suspension", token, { cuerpo: motivoApi(e.motivo) });
          alCambiar();
          const aviso = texto(v.aviso);
          return hecho(reanudacionDe(obj(v.reanudacion) ?? {}, nombres(await leer(token))), null, `Pediste que se reanuden. ${aviso ?? "Falta que otra persona lo apruebe."}`);
        }
        return hecho(pedidoDe(x, nombres(await leer(token))), null, pedido(x));
      }),
    aprobarCambioConfiguracion: (token, id, e) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/aprobaciones/${r(id)}/aprobacion`, token, { cuerpo: { nota: e.comentario?.trim() || null } });
        alCambiar();
        return hecho(pedidoDe(x, nombres(await leer(token))), null, "Aprobaste el cambio. Queda en la bitácora.");
      }),
    rechazarCambioConfiguracion: (token, id, m) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/aprobaciones/${r(id)}/rechazo`, token, { cuerpo: motivoApi(m) });
        return hecho(pedidoDe(x, nombres(await leer(token))), null, "Rechazaste el cambio. Sigue el valor de hoy.");
      }),
    guardarConfiguracion: (token, e) =>
      n.escribir(token, async () => {
        let cambios = 0;
        for (const c of e.categorias ?? []) {
          await pedir(token, "categoria", c.codigo, { estado: c.habilitada ? "habilitada" : "por_validar" }, e.motivo);
          cambios++;
        }
        if (e.roles?.length) {
          const equipo = lista((await leer(token)).equipo);
          for (const q of e.roles) {
            const codigo = texto(equipo.find((p) => (texto(p.clave) as ClavePersona | undefined) === q.clave)?.codigo);
            if (!codigo) return falla("no_encontrado", "No encontramos a esa persona en el equipo.");
            await pedir(token, "rol_persona", codigo, { rol: q.rol }, e.motivo);
            cambios++;
          }
        }
        for (const m of e.matriz ?? []) {
          const permiso = FILAS_MATRIZ.find((f) => f[0] === m.codigo)?.[2];
          if (!permiso) return falla("estado_invalido", "Ese permiso no se cambia desde aquí.");
          await pedir(token, "permiso", m.rol, { permiso, dar: m.valor === "si" }, e.motivo);
          cambios++;
        }
        if (!cambios) return falla("estado_invalido", "No hay cambios para guardar.");
        return { ok: true, valor: { cambios }, mensaje: `${cambios === 1 ? "Pediste el cambio" : `Pediste ${cambios} cambios`}. Falta que otra persona ${cambios === 1 ? "lo apruebe" : "los apruebe"}.` };
      }),
    suspenderVentas: (token, m) =>
      n.escribir(token, async () => {
        await n.pedir("POST", "/admin/ventas/suspension", token, { cuerpo: motivoApi(m) });
        alCambiar();
        return hecho(undefined, null, "Suspendiste las ventas. Nadie puede reservar ni pagar.");
      }),
  };
}

const puntosDe = (v: unknown) => lista(v).map((p) => ({ titulo: texto(p.titulo) ?? "", texto: texto(p.texto) ?? "" }));
export const textoPaisDe = (x: J): TextoPais => ({
  id: texto(x.id) ?? "",
  nombre: texto(x.nombre) ?? "",
  idioma: texto(x.idioma) ?? "",
  vale: x.vale === true,
  version: texto(x.version) ?? "",
  desde: (texto(x.vigente_desde) ?? "") as TextoPais["desde"],
  titulo: texto(x.titulo) ?? "",
  corto: puntosDe(x.corto),
  puntos: puntosDe(x.puntos),
  publicado: x.publicado === true,
  revisado: x.revision === "revisado",
  ...si("abogado", texto(x.abogado)),
  puedoRevisar: x.puedo_revisar === true,
});

/** Los países con la autoridad de cada uno. Los datos de la moneda y el indicativo salen de su lista; lo que se puede cambiar, de la configuración. */
export function operacionesPaises(n: Nucleo): RepositorioPaises {
  return {
    async paises(token) {
      if (!(await n.lectura(token, "configuracion.ver"))) return falla("sin_permiso", "Tu rol no puede ver la configuración.");
      return leido(async () => {
        const [paises, cfg] = await Promise.all([n.get(token, "/admin/configuracion/paises"), n.get(token, "/admin/configuracion")]);
        const mas = new Map(lista(cfg.paises).map((p) => [texto(p.codigo), p]));
        return lista(paises).map((x) => ({
          codigo: texto(x.codigo) ?? "",
          nombre: texto(x.nombre) ?? "",
          activo: x.activo === true,
          moneda: texto(x.moneda) ?? "",
          simbolo: texto(x.moneda_simbolo) ?? "",
          zonaHoraria: texto(x.zona_horaria) ?? "",
          indicativo: texto(x.indicativo) ?? "",
          idiomaLegal: texto(x.idioma_legal) ?? "",
          interesados: numero(x.interesados) ?? 0,
          queFalta: lista(mas.get(texto(x.codigo))?.que_falta).map((f) => ({ clave: texto(f.clave) ?? "", texto: texto(f.texto) ?? "", listo: f.listo === true })),
          ...si("autoridad", texto(x.autoridad)),
          ...(mas.get(texto(x.codigo))?.se_puede_abrir === false ? si("porQueNo", texto(mas.get(texto(x.codigo))?.por_que_no) ?? "Todavía no se puede abrir.") : {}),
          ...si("avisosGuardados", numero(mas.get(texto(x.codigo))?.avisos_guardados)),
          ...si("pendiente", texto(obj(mas.get(texto(x.codigo))?.pendiente)?.codigo)),
        }));
      });
    },
    async textosDePais(token, codigo) {
      if (!(await n.lectura(token, "configuracion.ver"))) return falla("sin_permiso", "Tu rol no puede ver la configuración.");
      return leido(async () => lista(await n.get(token, `/admin/configuracion/paises/${r(codigo)}/textos`)).map(textoPaisDe));
    },
    cargarTextoPais: (token, codigo, t) =>
      n.escribir(token, async () => {
        const cuerpo = { clave: t.clave, idioma: t.idioma, titulo: t.titulo, corto: t.corto, puntos: t.puntos, ...si("vigente_desde", t.desde) };
        await n.pedir("POST", `/admin/configuracion/paises/${r(codigo)}/textos`, token, { cuerpo });
        return hecho(undefined, null, "Texto cargado. Nadie lo ve hasta que otra persona anote quién lo revisó.");
      }),
    revisarTextoPais: (token, codigo, id, abogado, tarjeta) =>
      n.escribir(token, async () => {
        const cuerpo = { revisado_por_abogado: abogado, tarjeta_profesional: tarjeta };
        await n.pedir("POST", `/admin/configuracion/paises/${r(codigo)}/textos/${r(id)}/revision`, token, { cuerpo });
        return hecho(undefined, null, "Texto publicado con su revisión.");
      }),
    proponerPais: (token, codigo, c, m) =>
      n.escribir(token, async () => {
        const cambio = { ...("autoridad" in c ? { autoridad: c.autoridad } : {}), ...si("idioma_legal", c.idiomaLegal), ...si("activo", c.activo) };
        return hecho(undefined, null, pedido(await n.pedir("POST", "/admin/configuracion/cambios", token, { cuerpo: { seccion: "pais", objeto: codigo, cambio, ...motivoApi(m) } })));
      }),
  };
}
