/**
 * A3 · Perfiles. Las 8 filas del diseño van escritas a mano; las 15 que faltan para
 * llegar a 23 son de relleno determinista (riesgo bajo, recibidas hoy antes de las
 * 10:42, así no cambian la primera página, los 3 de riesgo alto ni los 4 que vencen hoy).
 */
import type { ClavePersona, IdUsuario, Usuario } from "../../tipos/comun";
import type {
  DetallePerfil, FilaPerfil, PestanaPerfiles, PruebaIdentidad, RepositorioOperacion,
} from "../../tipos/operacion";
import {
  MINIMO_NOTA_PERFIL, MOTIVOS_RECHAZO_PERFIL, MOTIVOS_SIN_NUEVO_INTENTO, UMBRALES_IDENTIDAD,
} from "../../tipos/operacion";
import type { Contexto } from "../contexto";
import type { EstadoOperacion, Perfil } from "./estado";
import {
  P, SISTEMA, U, coincide, diasEntre, ev, exito, falla, fechaDe, historial, mismoDia, ms, nombre, paginar,
  RANGO_RIESGO, revisarMotivo, sumarHoras, textoOpcion, type Semilla,
} from "./utiles";

const T = (f: string, h: string) => `${f}T${h}:00-05:00`;

type SemillaPerfil = Omit<Perfil, "estado" | "orden" | "consulta" | "selfie" | "verificadoContacto" | "senales"> & {
  consulta?: Perfil["consulta"];
  selfie?: string;
  senales?: Perfil["senales"];
};

const DISENO: SemillaPerfil[] = [
  {
    id: "US-100745", nombre: "Andrés Muñoz", nombreCompleto: "Andrés Felipe Muñoz Ortega", alias: "andres.m",
    tipo: "rifador", pideSer: "Rifador · persona natural", riesgo: "alto", recibido: T("2026-12-03", "14:12"),
    motivoCola: "Prueba de vida 58 % y coincidencia del rostro 74 %", responsable: "agomez",
    documento: "1144054821", nacimiento: "1992-06-17", ciudad: "Cali", cuentaCreada: "2026-03-14",
    compras: { boletos: 9, rifas: 4 }, reportes: 0, intento: 2, puntajes: { rostro: 74, vida: 58, documento: 93 },
    datos: [3, 3], consulta: { id: "IDV-2026-118342", cuando: T("2026-12-03", "14:11") }, selfie: T("2026-12-03", "14:10"),
    sugerencia: {
      accion: "Rechazar y permitir un nuevo intento",
      motivo: "La selfie muestra el borde de una pantalla y reflejos: parece una foto tomada a otra pantalla. Por eso la prueba de vida da 58 %. El documento sí parece auténtico.",
      confianza: 81,
    },
    senales: [
      { rotulo: "Primer intento", valor: "02/12/2026 19:40 · rechazado solo por el proveedor: documento borroso" },
      { rotulo: "Celular y ciudad", valor: "Los mismos de sus compras desde 14/03/2026" },
      { rotulo: "Otras cuentas con este rostro o documento", valor: "Ninguna" },
    ],
  },
  {
    id: "US-409552", nombre: "Mónica Cifuentes", nombreCompleto: "Mónica Patricia Cifuentes Lara", alias: "monica.cl",
    tipo: "rifador", pideSer: "Rifador · persona natural", riesgo: "alto", recibido: T("2026-12-03", "16:40"),
    motivoCola: "Autenticidad del documento 41 %", documento: "52814377", nacimiento: "1985-09-02", ciudad: "Bogotá",
    cuentaCreada: "2026-11-28", compras: { boletos: 0, rifas: 0 }, reportes: 0, intento: 1,
    puntajes: { rostro: 88, vida: 91, documento: 41 }, datos: [3, 3],
    sugerencia: {
      accion: "Rechazar",
      motivo: "La autenticidad del documento da 41 %: la fuente del número y la foto de la cédula no coinciden con el formato oficial.",
      confianza: 77,
    },
  },
  {
    id: "US-377190", nombre: "Juan Pablo Rincón", nombreCompleto: "Juan Pablo Rincón Silva", alias: "jprincon",
    tipo: "rifador", pideSer: "Rifador · persona natural", riesgo: "alto", recibido: T("2026-12-03", "18:05"),
    motivoCola: "El rostro coincide con otra cuenta (US-290034)", documento: "91284110", nacimiento: "1979-02-11",
    ciudad: "Bucaramanga", cuentaCreada: "2026-12-03", compras: { boletos: 0, rifas: 0 }, reportes: 0, intento: 1,
    puntajes: { rostro: 96, vida: 93, documento: 90 }, datos: [3, 3],
    sugerencia: {
      accion: "Rechazar",
      motivo: "El rostro coincide con el de la cuenta US-290034, que tuvo la RF-00140 rechazada el 27/11/2026 por ofrecer una moto usada.",
      confianza: 84,
    },
    senales: [
      { rotulo: "Celular y ciudad", valor: "Cuenta nueva: sin compras" },
      { rotulo: "Otras cuentas con este rostro o documento", valor: "US-290034 · Juan Pablo Rincón · advertido" },
    ],
  },
  {
    id: "US-410037", nombre: "Mauricio Henao", nombreCompleto: "Mauricio Henao Restrepo", alias: "mhenao",
    tipo: "rifador", empresa: "Climas del Caribe S.A.S.", pideSer: "Rifador · representante legal de Climas del Caribe S.A.S.",
    riesgo: "medio", recibido: T("2026-12-04", "07:15"),
    motivoCola: "El nombre del certificado de la empresa no trae su segundo apellido", documento: "72190554",
    nacimiento: "1976-04-23", ciudad: "Barranquilla", cuentaCreada: "2026-11-30", compras: { boletos: 0, rifas: 0 },
    reportes: 0, intento: 1, puntajes: { rostro: 91, vida: 92, documento: 94 }, datos: [2, 3],
    sugerencia: {
      accion: "Aprobar",
      motivo: "El certificado de existencia trae «Mauricio Henao» sin el segundo apellido; el número de cédula sí coincide.",
      confianza: 72,
    },
  },
  {
    id: "US-398744", nombre: "Natalia Quintero", nombreCompleto: "Natalia Quintero Gaviria", alias: "nata.q",
    tipo: "rifador", pideSer: "Rifador · persona natural", riesgo: "medio", recibido: T("2026-12-04", "08:02"),
    motivoCola: "Prueba de vida 81 %", documento: "1036671203", nacimiento: "1994-12-01", ciudad: "Medellín",
    cuentaCreada: "2026-08-19", compras: { boletos: 6, rifas: 3 }, reportes: 0, intento: 1,
    puntajes: { rostro: 90, vida: 81, documento: 92 }, datos: [3, 3],
    sugerencia: { accion: "Aprobar", motivo: "La selfie tiene poca luz, pero el rostro se ve completo y en movimiento.", confianza: 70 },
  },
  {
    id: "US-355901", nombre: "Felipe Arango", nombreCompleto: "Felipe Arango Toro", alias: "farango",
    tipo: "comprador", pideSer: "Comprador", riesgo: "medio", recibido: T("2026-12-04", "09:26"),
    motivoCola: "Documento borroso (lectura 62 %)", documento: "1088302945", nacimiento: "1999-05-30", ciudad: "Pereira",
    cuentaCreada: "2026-12-04", compras: { boletos: 0, rifas: 0 }, reportes: 0, intento: 1,
    puntajes: { rostro: 86, vida: 89, documento: 62 }, datos: [3, 3],
    sugerencia: {
      accion: "Rechazar y permitir un nuevo intento",
      motivo: "La foto de la cédula está desenfocada: el proveedor solo leyó el 62 %. Una nueva foto lo resuelve.",
      confianza: 75,
    },
  },
  {
    id: "US-416203", nombre: "Óscar Beltrán", nombreCompleto: "Óscar Iván Beltrán Pardo", alias: "oscarb",
    tipo: "comprador", pideSer: "Comprador", riesgo: "bajo", recibido: T("2026-12-03", "10:55"),
    motivoCola: "Fecha de nacimiento digitada 07/03/1988 y leída 03/07/1988", documento: "93412876",
    nacimiento: "1988-07-03", ciudad: "Ibagué", cuentaCreada: "2026-12-03", compras: { boletos: 0, rifas: 0 },
    reportes: 0, intento: 1, puntajes: { rostro: 93, vida: 95, documento: 96 }, datos: [2, 3],
    sugerencia: { accion: "Aprobar", motivo: "Parece un error al digitar: el día y el mes están invertidos.", confianza: 83 },
  },
  {
    id: "US-417730", nombre: "Paula Andrea Mesa", nombreCompleto: "Paula Andrea Mesa Cardona", alias: "pauamesa",
    tipo: "comprador", pideSer: "Comprador", riesgo: "bajo", recibido: T("2026-12-04", "10:21"),
    motivoCola: "Coincidencia del rostro 79 %", documento: "1053822610", nacimiento: "2001-10-14", ciudad: "Manizales",
    cuentaCreada: "2026-12-04", compras: { boletos: 0, rifas: 0 }, reportes: 0, intento: 1,
    puntajes: { rostro: 79, vida: 90, documento: 95 }, datos: [3, 3],
    sugerencia: { accion: "Aprobar", motivo: "La cédula es de hace 9 años; el rostro coincide en rasgos y proporciones.", confianza: 80 },
  },
];

/** Relleno determinista: [id, nombre, alias, tipo, motivo de la cola, hora de hoy, rostro, vida, documento, nacimiento, ciudad]. */
const RELLENO: [IdUsuario, string, string, "rifador" | "comprador", string, string, number, number, number, string, string][] = [
  ["US-418021", "Laura Camila Ospina", "lauraco", "comprador", "Coincidencia del rostro 78 %", "06:12", 78, 92, 94, "1997-03-08", "Armenia"],
  ["US-418057", "Jhon Edwar Rojas", "jhonrojas", "comprador", "Prueba de vida 83 %", "06:40", 88, 83, 91, "1990-11-21", "Cúcuta"],
  ["US-418102", "Valeria Montoya", "valemontoya", "comprador", "Documento con reflejo (autenticidad 71 %)", "07:05", 90, 93, 71, "2003-01-17", "Medellín"],
  ["US-418133", "Sebastián Gil", "sebasgil", "rifador", "Coincidencia del rostro 79 %", "07:22", 79, 90, 92, "1987-06-05", "Bogotá"],
  ["US-418190", "Daniela Ochoa", "daniochoa", "comprador", "Año de nacimiento digitado 1999 y leído 1990", "07:48", 92, 94, 93, "1990-05-12", "Cali"],
  ["US-418236", "Carlos Andrés Vélez", "carlosvelez", "comprador", "Prueba de vida 84 %", "08:10", 87, 84, 90, "1983-08-29", "Pereira"],
  ["US-418271", "Luisa Fernanda Duque", "luisaduque", "rifador", "Autenticidad del documento 82 %", "08:31", 91, 92, 82, "1991-02-14", "Manizales"],
  ["US-418305", "Kevin Alexis Guerrero", "kevinag", "comprador", "Coincidencia del rostro 77 %", "08:55", 77, 89, 93, "2000-12-03", "Neiva"],
  ["US-418342", "María José Castaño", "majocastano", "comprador", "Documento borroso (lectura 68 %)", "09:14", 89, 91, 68, "1998-04-26", "Pasto"],
  ["US-418388", "Héctor Fabio Lozano", "hflozano", "rifador", "Prueba de vida 82 %", "09:37", 90, 82, 95, "1972-09-09", "Tuluá"],
  ["US-418410", "Yuliana Agudelo", "yuliagudelo", "comprador", "Coincidencia del rostro 76 %", "09:58", 76, 91, 92, "1996-07-19", "Rionegro"],
  ["US-418455", "Cristian David Zapata", "cristianz", "comprador", "Prueba de vida 80 %", "10:04", 89, 80, 94, "2002-02-28", "Envigado"],
  ["US-418491", "Angie Paola Londoño", "angiepl", "comprador", "Autenticidad del documento 84 %", "10:11", 92, 90, 84, "1999-10-07", "Palmira"],
  ["US-418526", "Wilmar Andrés Arias", "wilmararias", "rifador", "Coincidencia del rostro 78 %", "10:26", 78, 93, 91, "1984-03-15", "Sogamoso"],
  ["US-418560", "Sara Lucía Bedoya", "sarabedoya", "comprador", "Prueba de vida 83 %", "10:35", 91, 83, 92, "2001-06-22", "Villavicencio"],
];

function semillas(): Perfil[] {
  const relleno: SemillaPerfil[] = RELLENO.map(([id, nom, alias, tipo, motivo, hora, rostro, vida, documento, nac, ciudad], i) => ({
    id, nombre: nom, nombreCompleto: nom, alias, tipo,
    pideSer: tipo === "rifador" ? "Rifador · persona natural" : "Comprador",
    riesgo: "bajo", recibido: T("2026-12-04", hora), motivoCola: motivo,
    documento: String(1_000_000_000 + Number(id.slice(3)) * 1_731).slice(0, 10), nacimiento: nac, ciudad,
    cuentaCreada: i % 3 === 0 ? "2026-12-04" : `2026-${String(5 + (i % 6)).padStart(2, "0")}-${String(3 + i).padStart(2, "0")}`,
    compras: i % 3 === 0 ? { boletos: 0, rifas: 0 } : { boletos: 2 + (i % 5), rifas: 1 + (i % 3) },
    reportes: 0, intento: 1, puntajes: { rostro, vida, documento },
    datos: motivo.startsWith("Año") ? [2, 3] : [3, 3],
  }));
  return [...DISENO, ...relleno].map((s, orden) => {
    const consulta = s.consulta ?? { id: `IDV-2026-${118_400 + orden}`, cuando: sumarHoras(s.recibido, -1 / 60) };
    const sinCompras = s.compras.boletos === 0;
    return {
      ...s,
      estado: "por_revisar",
      orden,
      consulta,
      selfie: s.selfie ?? sumarHoras(consulta.cuando, -1 / 60),
      verificadoContacto: true,
      senales: s.senales ?? [
        {
          rotulo: "Celular y ciudad",
          valor: sinCompras ? "Cuenta nueva: sin compras" : `Los mismos de sus compras desde ${s.cuentaCreada.split("-").reverse().join("/")}`,
        },
        { rotulo: "Otras cuentas con este rostro o documento", valor: "Ninguna" },
      ],
    };
  });
}

export const PERFILES_SEMILLA: Perfil[] = semillas();

/** Usuarios nuevos de A3 (Andrés Muñoz ya está en el registro común) y los del resto del grupo. */
export const USUARIOS_PERFILES: Usuario[] = [
  ...PERFILES_SEMILLA.filter((p) => p.id !== "US-100745").map<Usuario>((p) => ({
    id: p.id, alias: p.alias, nombre: p.nombreCompleto, tipo: p.tipo, estado: "en_verificacion", ciudad: p.ciudad,
    desde: p.cuentaCreada, verificado: false,
  })),
  { id: "US-290034", alias: "juanpa.rincon", nombre: "Juan Pablo Rincón", tipo: "rifador", estado: "advertido", ciudad: "Bucaramanga", desde: "2026-09-02", verificado: true },
  { id: "US-402517", alias: "sergio.patino", nombre: "Sergio Patiño", tipo: "rifador", estado: "activo", ciudad: "Pereira", desde: "2026-11-12", verificado: true },
];

export const BITACORA_PERFILES: Semilla[] = [
  ev(T("2026-12-04", "09:05"), P("agomez"), "Se asignó el perfil", { pantalla: "A3", usuario: "US-100745" }),
  ev(T("2026-12-03", "14:12"), SISTEMA, "Entró a la cola: dos puntajes bajo el umbral", { pantalla: "A3", usuario: "US-100745" }),
  ev(T("2026-12-03", "14:11"), "Proveedor de identidad", "Devolvió revisión manual", { pantalla: "A3", usuario: "US-100745" }),
  ev(T("2026-12-03", "14:10"), U("US-100745"), "Envió cédula y selfie (intento 2)", { pantalla: "A3", usuario: "US-100745" }),
  ev(T("2026-12-02", "19:40"), "Proveedor de identidad", "Rechazó el intento 1: documento borroso", { pantalla: "A3", usuario: "US-100745" }),
  ...PERFILES_SEMILLA.filter((p) => p.id !== "US-100745").flatMap((p) => [
    ev(p.selfie, U(p.id), `Envió cédula y selfie (intento ${p.intento})`, { pantalla: "A3", usuario: p.id }),
    ev(p.recibido, SISTEMA, `Entró a la cola: ${p.motivoCola.charAt(0).toLowerCase()}${p.motivoCola.slice(1)}`, { pantalla: "A3", usuario: p.id }),
  ]),
];

// ───────────────────────────── Lógica ─────────────────────────────

const VENCE_HORAS = 24;

export function filaPerfil(p: Perfil): FilaPerfil {
  return {
    id: p.id, nombre: p.nombre, tipo: p.tipo, ...(p.empresa ? { empresa: p.empresa } : {}), riesgo: p.riesgo,
    recibido: p.recibido, vence: sumarHoras(p.recibido, VENCE_HORAS), estado: p.estado, motivoCola: p.motivoCola,
    ...(p.responsable ? { responsable: p.responsable } : {}),
    ...(p.decision ? { decidido: p.decision.cuando } : {}),
  };
}

function bajoUmbral(p: Perfil): boolean {
  const u = UMBRALES_IDENTIDAD;
  return p.puntajes.rostro < u.rostro || p.puntajes.vida < u.vida || p.puntajes.documento < u.documento;
}

function pruebas(p: Perfil, ahora: string): PruebaIdentidad[] {
  const u = UMBRALES_IDENTIDAD;
  const puntaje = (codigo: "rostro" | "vida" | "documento"): PruebaIdentidad => ({
    codigo, valor: p.puntajes[codigo], umbral: u[codigo],
    estado: p.puntajes[codigo] >= u[codigo] ? "supera_umbral" : "bajo_umbral",
  });
  const edad = Math.floor(diasEntre(`${p.nacimiento}T12:00:00-05:00`, ahora) / 365.25);
  const [leidos, total] = p.datos;
  return [
    puntaje("rostro"),
    puntaje("vida"),
    puntaje("documento"),
    { codigo: "datos", valor: null, umbral: null, resultadoTexto: `${leidos} de ${total}`, umbralTexto: `${total} de ${total}`, estado: leidos === total ? "coinciden" : "no_coinciden" },
    { codigo: "edad", valor: null, umbral: null, resultadoTexto: `${edad} años`, umbralTexto: "18 años", estado: edad >= 18 ? "cumple" : "no_cumple" },
    { codigo: "listas", valor: null, umbral: null, resultadoTexto: "Sin coincidencias", umbralTexto: "—", estado: "cumple" },
  ];
}

export function pendientesPerfiles(est: EstadoOperacion): Perfil[] {
  return [...est.perfiles.values()].filter((p) => p.estado === "por_revisar");
}

const PESTANAS: Record<PestanaPerfiles, (p: Perfil) => boolean> = {
  por_revisar: (p) => p.estado === "por_revisar",
  aprobados: (p) => p.estado === "aprobado",
  rechazados: (p) => p.estado === "rechazado",
  todos: () => true,
};

type MetodosPerfiles = Pick<
  RepositorioOperacion,
  "colaPerfiles" | "detallePerfil" | "aprobarPerfil" | "rechazarPerfil" | "verDocumento"
>;

export function crearPerfiles(ctx: Contexto, est: EstadoOperacion): MetodosPerfiles {
  const leer = (token: string) => {
    const s = ctx.exigir(token, "perfiles.ver", false);
    return s.ok ? s.sesion : null;
  };

  return {
    async colaPerfiles(token, filtro) {
      const pestana = filtro.pestana ?? "por_revisar";
      const vacio = { por_revisar: 0, aprobados: 0, rechazados: 0, todos: 0 };
      const sesion = leer(token);
      const todos = [...est.perfiles.values()].sort(
        (a, b) => RANGO_RIESGO[a.riesgo] - RANGO_RIESGO[b.riesgo] || a.orden - b.orden,
      );
      const pendientes = todos.filter(PESTANAS.por_revisar);
      const ahora = ctx.ahora();
      const resumen = {
        porRevisar: pendientes.length,
        riesgoAlto: pendientes.filter((p) => p.riesgo === "alto").length,
        vencenHoy: pendientes.filter((p) => mismoDia(sumarHoras(p.recibido, VENCE_HORAS), ahora)).length,
        plazoHoras: 24 as const,
      };
      if (!sesion) return { elementos: [], total: 0, pagina: 1, porPagina: 8, pestana, pestanas: vacio, resumen };
      const lista = todos
        .filter(PESTANAS[pestana])
        .filter((p) => !filtro.tipo || p.tipo === filtro.tipo)
        .filter((p) => !filtro.riesgo || p.riesgo === filtro.riesgo)
        .filter((p) => !filtro.responsable || p.responsable === filtro.responsable)
        .filter((p) => coincide(filtro.busqueda, p.nombre, p.nombreCompleto, p.alias, p.id, p.documento.slice(-4)))
        .map(filaPerfil);
      const pestanas = {
        por_revisar: pendientes.length,
        aprobados: todos.filter(PESTANAS.aprobados).length,
        rechazados: todos.filter(PESTANAS.rechazados).length,
        todos: todos.length,
      };
      return { ...paginar(lista, filtro, 8), pestana, pestanas, resumen };
    },

    async detallePerfil(token, id) {
      const sesion = leer(token);
      const p = est.perfiles.get(id);
      if (!sesion || !p) return null;
      const quien = sesion.persona.clave;
      const puedeDecidir = sesion.permisos.includes("perfiles.decidir");
      const decidido = p.estado !== "por_revisar";
      const otro = p.revisandoAhora && p.revisandoAhora.quien !== quien ? p.revisandoAhora : undefined;
      const bloqueo = otro
        ? { razon: "lo_decide_otra_persona" as const, texto: `Lo está decidiendo ${nombre(otro.quien)}. Pídele que te lo pase si lo necesitas.` }
        : undefined;
      const fila = filaPerfil(p);
      const detalle: DetallePerfil = {
        ...fila,
        alias: p.alias,
        ...(p.sugerencia && !decidido ? { sugerencia: p.sugerencia } : {}),
        imagenes: [
          { codigo: "cedula_frente", disponible: true },
          { codigo: "cedula_reverso", disponible: true },
          { codigo: "selfie", tomada: p.selfie, pruebaDeVida: p.puntajes.vida, disponible: true },
        ],
        consulta: { ...p.consulta, proveedor: "Proveedor de identidad" },
        pruebas: pruebas(p, ctx.ahora()),
        bajoUmbral: bajoUmbral(p),
        datos: {
          nombreCompleto: p.nombreCompleto, alias: p.alias, documentoTipo: "C.C.", documentoFinal: p.documento.slice(-4),
          nacimiento: p.nacimiento, ciudad: p.ciudad,
          ...(p.verificadoContacto ? { celularVerificado: p.cuentaCreada, correoVerificado: p.cuentaCreada } : {}),
          cuentaCreada: p.cuentaCreada, pideSer: p.pideSer, compras: p.compras, reportes: p.reportes,
        },
        intento: { numero: p.intento, maximo: 3 },
        senales: p.senales,
        ...(otro ? { revisandoAhora: otro } : {}),
        ...(p.decision ? { decision: p.decision } : {}),
        historial: historial(ctx, { usuario: id }),
        acciones: [],
      };
      if (puedeDecidir && !decidido) {
        detalle.acciones.push(
          { accion: "rechazar", ...(bloqueo ? { bloqueo } : {}) },
          { accion: "aprobar", ...(bloqueo ? { bloqueo } : {}) },
          { accion: "asignar" },
        );
      }
      detalle.acciones.push({ accion: "ver_documento" });
      return detalle;
    },

    async aprobarPerfil(token, id, opciones = {}) {
      const s = ctx.exigir(token, "perfiles.decidir");
      if (!s.ok) return s;
      const p = est.perfiles.get(id);
      if (!p) return falla("no_encontrado", "No encontramos ese perfil.");
      if (p.estado !== "por_revisar") return falla("estado_invalido", "Este perfil ya se decidió.");
      const quien = s.sesion.persona.clave;
      if (p.revisandoAhora && p.revisandoAhora.quien !== quien) {
        return falla("estado_invalido", `Lo está decidiendo ${nombre(p.revisandoAhora.quien)}. Pídele que te lo pase si lo necesitas.`);
      }
      const nota = opciones.nota?.trim();
      if (bajoUmbral(p)) {
        if (!opciones.revisionConfirmada) {
          return falla("motivo_requerido", "Marca la casilla: revisaste la cédula y la selfie y son de la misma persona, tomada en vivo.");
        }
        if (!nota || nota.length < MINIMO_NOTA_PERFIL) {
          return falla("motivo_requerido", `Escribe por qué apruebas aunque haya puntajes bajo el umbral (mínimo ${MINIMO_NOTA_PERFIL} caracteres).`);
        }
      }
      p.estado = "aprobado";
      p.decision = { quien, cuando: ctx.ahora(), ...(nota ? { nota } : {}) };
      const u = ctx.usuarios.get(id);
      if (u) {
        u.verificado = true;
        u.estado = "activo";
        if (p.tipo === "rifador" && u.tipo === "comprador") u.tipo = "comprador_y_rifador";
      }
      ctx.registrar({
        actor: { tipo: "persona", clave: quien }, accion: "Aprobó el perfil", pantalla: "A3", usuario: id,
        detalle: nota ? `Aprobó con puntajes bajo el umbral: ${nota}` : `Verificado como ${p.tipo}`,
      });
      return exito(filaPerfil(p), "Perfil aprobado. Queda en la bitácora.");
    },

    async rechazarPerfil(token, id, motivo, opciones) {
      const s = ctx.exigir(token, "perfiles.decidir");
      if (!s.ok) return s;
      const p = est.perfiles.get(id);
      if (!p) return falla("no_encontrado", "No encontramos ese perfil.");
      if (p.estado !== "por_revisar") return falla("estado_invalido", "Este perfil ya se decidió.");
      const quien = s.sesion.persona.clave;
      if (p.revisandoAhora && p.revisandoAhora.quien !== quien) {
        return falla("estado_invalido", `Lo está decidiendo ${nombre(p.revisandoAhora.quien)}. Pídele que te lo pase si lo necesitas.`);
      }
      const error = revisarMotivo(motivo, MOTIVOS_RECHAZO_PERFIL);
      if (error) return error;
      if (motivo.detalle.trim().length < MINIMO_NOTA_PERFIL) {
        return falla("motivo_requerido", `Cuéntanos qué viste con al menos ${MINIMO_NOTA_PERFIL} caracteres.`);
      }
      const sinIntento = MOTIVOS_SIN_NUEVO_INTENTO.includes(motivo.codigo) || p.intento >= 3;
      const permitir = opciones.permitirNuevoIntento && !sinIntento;
      p.estado = "rechazado";
      p.decision = { quien, cuando: ctx.ahora(), motivo, permitirNuevoIntento: permitir };
      const u = ctx.usuarios.get(id);
      if (u && u.estado === "en_verificacion") u.estado = "activo";
      ctx.registrar({
        actor: { tipo: "persona", clave: quien }, accion: "Rechazó el perfil", pantalla: "A3", usuario: id,
        detalle: `${textoOpcion(MOTIVOS_RECHAZO_PERFIL, motivo.codigo)}. ${motivo.detalle}${permitir ? ` · Puede intentar de nuevo (le quedan ${3 - p.intento} de 3)` : " · Sin nuevo intento"}`,
      });
      return exito(filaPerfil(p), "Perfil rechazado. Queda en la bitácora.");
    },

    async verDocumento(token, id, para) {
      const s = ctx.exigir(token, "perfiles.ver");
      if (!s.ok) return s;
      const p = est.perfiles.get(id);
      if (!p) return falla("no_encontrado", "No encontramos ese perfil.");
      ctx.registrar({
        actor: { tipo: "persona", clave: s.sesion.persona.clave }, accion: para ? `Vio el documento completo · ${para}` : "Vio el documento completo", pantalla: "A3", usuario: id,
      });
      const conPuntos = p.documento.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return exito({ documento: `C.C. ${conPuntos}` }, "Queda en la bitácora que viste el documento.");
    },
  };
}

/** Asignar un perfil a otra persona («Pasar a otra persona»). */
export function asignarPerfil(est: EstadoOperacion, id: IdUsuario, a: ClavePersona): boolean {
  const p = est.perfiles.get(id);
  if (!p || p.estado !== "por_revisar") return false;
  p.responsable = a;
  return true;
}

/** Fecha más antigua y vencen hoy, para el tablero. */
export function resumenPerfilesTablero(est: EstadoOperacion, ahora: string) {
  const pend = pendientesPerfiles(est);
  const vences = pend.map((p) => sumarHoras(p.recibido, VENCE_HORAS));
  return {
    pendientes: pend.length,
    vencenHoy: vences.filter((v) => fechaDe(v) === fechaDe(ahora)).length,
    vences,
    masAntiguo: pend.map((p) => p.recibido).sort((a, b) => ms(a) - ms(b))[0],
    riesgoAlto: pend.filter((p) => p.riesgo === "alto").length,
  };
}
