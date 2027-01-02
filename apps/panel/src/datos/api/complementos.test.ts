/** Lo que completa el panel con el servidor (segunda ronda): videos, bloqueos, premios, libros de finanzas, pedidos y advertencias. */
import { beforeEach, describe, expect, it } from "vitest";
import { bloqueoDe, codigoCategoria, nombreLugar, premioReportadoDe, premiosVideoDe, riesgoAsistenteDe } from "./complementos";
import { crearRepositorioApi, type RepositorioApi } from "./index";
import { hiloDe } from "./moderacion";
import { responsableDe } from "./mapeo";
import { porFueraDe } from "./regalos";
import { cambioDePais, pedido, pedidoDe } from "./respaldos";

interface Llamada {
  metodo: string;
  ruta: string;
  consulta: Record<string, string>;
  cuerpo: unknown;
}

const T = "token-de-prueba";
const AHORA = "2026-12-25T10:00:00-05:00";
let llamadas: Llamada[];
let rutas: Map<string, () => { estado?: number; cuerpo: unknown }>;
let repo: RepositorioApi;

const con = (permisos: string[]) =>
  rutas.set("GET /usuarios/yo", () => ({
    cuerpo: { id: "u-1", codigo: "US-200001", nombres: "Camila", apellidos: "Ríos", nombre_publico: "Camila R.", roles: ["finanzas"], permisos, solo_lectura: false, usuario_panel: "crios" },
  }));
const ultima = () => llamadas.at(-1);

beforeEach(() => {
  llamadas = [];
  rutas = new Map();
  rutas.set("GET /entorno", () => ({ cuerpo: { entorno: "ensayo", es_ensayo: true, hora_servidor: AHORA } }));
  repo = crearRepositorioApi("ensayo", {
    base: "http://api.prueba",
    tokenDeLaPeticion: async () => T,
    fetch: async (entrada, init) => {
      const url = new URL(String(entrada));
      const l: Llamada = { metodo: init?.method ?? "GET", ruta: url.pathname, consulta: Object.fromEntries(url.searchParams), cuerpo: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      llamadas.push(l);
      const x = rutas.get(`${l.metodo} ${l.ruta}`)?.() ?? { estado: 404, cuerpo: { error: { codigo: "NO_ENCONTRADO", mensaje: "No encontramos lo que buscas.", detalles: {} } } };
      return new Response(JSON.stringify(x.cuerpo), { status: x.estado ?? 200, headers: { "Content-Type": "application/json" } });
    },
  });
});

describe("cuentas registradas", () => {
  it("trae a quien compra y a quien no terminó su registro, y busca", async () => {
    con(["perfiles.ver"]);
    rutas.set("GET /admin/cuentas", () => ({
      cuerpo: {
        total: 2,
        items: [
          { usuario_codigo: "US-200053", nombre: "Ana Prueba", tipo: "rifador", estado: "sin_enviar", estado_visible: "No ha terminado el registro", con_documentos: false, correo: "a•••@ejemplo.com", correo_confirmado: true, creada_en: AHORA, boletos: 0, rifas: 1, rifas_en_borrador: 1 },
          { usuario_codigo: "US-200051", nombre: null, tipo: "comprador", estado: "comprador", estado_visible: "Comprador", correo: null, creada_en: AHORA, boletos: 3, rifas: 0, bloqueada: true },
        ],
      },
    }));
    const x = await repo.cuentasRegistradas(T, { tipo: "todos", busqueda: "ana", pagina: 1 });
    expect(ultima()?.consulta).toEqual({ tipo: "todos", q: "ana", pagina: "1", por_pagina: "8" });
    if (!x.ok) throw new Error(x.mensaje);
    expect(x.valor).toMatchObject({ total: 2, porPagina: 8 });
    expect(x.valor.elementos[0]).toMatchObject({ id: "US-200053", estado: "sin_enviar", conDocumentos: false, correo: { confirmado: true }, borradores: 1, bloqueada: false });
    expect(x.valor.elementos[1]).toMatchObject({ tipo: "comprador", boletos: 3, bloqueada: true });
    expect(x.valor.elementos[1]).not.toHaveProperty("nombre");
  });

  it("las rifas sin enviar tienen su pestaña, la más nueva primero, y no cuentan por revisar", async () => {
    con(["rifas.ver"]);
    const fila = (codigo: string, creada: string) => ({ codigo, nombre: null, estado: "borrador", rifador: "Ana Prueba", valor_premio: null, total_emitido: null, porcentaje_premio: null, loteria: null, fecha_sorteo: null, creada_en: creada, enviada_en: null, reglas: "", nivel_garantias: "verificada" });
    rutas.set("GET /admin/rifas", () => ({ cuerpo: { total: 2, pagina: 1, paginas: 1, por_pagina: 100, items: [fila("RF-00201", "2026-12-20T08:00:00-05:00"), fila("RF-00202", AHORA)] } }));
    const x = await repo.colaRevision(T, { pestana: "borradores" });
    expect(x.elementos.map((f) => [f.id, f.estado, f.recibido])).toEqual([["RF-00202", "borrador", AHORA], ["RF-00201", "borrador", "2026-12-20T08:00:00-05:00"]]);
    expect(x.pestanas).toMatchObject({ borradores: 2, por_revisar: 0, aprobadas: 0 });
  });

  it("sin permiso no pregunta nada", async () => {
    con(["videos.ver"]);
    expect((await repo.cuentasRegistradas(T, { tipo: "todos" })).ok).toBe(false);
    expect(llamadas.some((l) => l.ruta === "/admin/cuentas")).toBe(false);
  });
});

describe("lecturas", () => {
  it("premios de un video: un estado que no conocemos queda sin analizar", () => {
    const x = premiosVideoDe({ duracion_segundos: 30, faltan: 1, texto: "Falta uno.", premios: [{ premio_id: "p-1", nombre: "Moto", desde: 0, hasta: 12, estado: "reconocido" }, { premio_id: "p-2", nombre: "Casco", estado: "raro" }] }, true);
    expect(x).toMatchObject({ duracion: 30, faltan: 1, puede: true, premios: [{ id: "p-1", desde: 0, hasta: 12, estado: "reconocido" }, { estado: "sin_analizar" }] });
    expect(x.premios[1]).not.toHaveProperty("desde");
  });

  it("qué es cada premio y qué tipo de video es, con lo que falta confirmar", () => {
    const x = premiosVideoDe({
      duracion_segundos: 30, faltan: 1, texto: "Falta confirmar 1 de 1",
      premios: [{
        premio_id: "p-1", nombre: "Moto", estado: "reconocido", producto: "moto-scooter", producto_nombre: "Scooter", producto_origen: "declarado", producto_pb: null,
        marca: null, marca_nombre: null, marca_origen: "persona", marca_pb: null,
        sugerido: { producto: "moto-deportiva", producto_nombre: "Moto deportiva", seguridad_pb: 8800, contradice: true },
        productos: [{ codigo: "moto-scooter", nombre: "Scooter" }], marcas: [{ codigo: "yamaha", nombre: "Yamaha" }],
      }],
      contenido: {
        estado: "listo", formato: null, formato_nombre: null, formato_origen: null, formato_parece: "persona_explica", formato_pb: 6400,
        tambien_se_ve: [{ codigo: "nevera", nombre: "Nevera", seguridad_pb: 8000, segundos: [6, 12] }], formatos: [{ codigo: "persona_explica", nombre: "Una persona explica" }],
      },
    }, true);
    expect(x.premios[0]).toMatchObject({
      producto: { codigo: "moto-scooter", nombre: "Scooter", origen: "declarado" }, marca: { origen: "persona" },
      sugerido: { codigo: "moto-deportiva", nombre: "Moto deportiva", seguridadPb: 8800, contradice: true },
      productos: [{ codigo: "moto-scooter", nombre: "Scooter" }], marcas: [{ codigo: "yamaha", nombre: "Yamaha" }],
    });
    expect(x.premios[0]?.producto).not.toHaveProperty("seguridadPb");
    expect(x.contenido).toEqual({
      estado: "listo", formato: {}, parece: { codigo: "persona_explica", nombre: "Una persona explica", seguridadPb: 6400 },
      tambien: [{ codigo: "nevera", nombre: "Nevera", segundos: [6, 12] }], formatos: [{ codigo: "persona_explica", nombre: "Una persona explica" }],
    });
    expect(premiosVideoDe({ premios: [], contenido: { estado: "listo", formato: "otro", formato_nombre: "Otro", formato_origen: "reconocido", formato_pb: 9100 } }, true).contenido).toMatchObject({ formato: { nombre: "Otro", origen: "reconocido", seguridadPb: 9100 } });
  });

  it("riesgo del asistente y bloqueo de una cuenta", () => {
    expect(riesgoAsistenteDe({ nivel: "otro", puntaje: 12, senales: [{ texto: "Es su primera rifa", peso: 5 }] })).toMatchObject({ nivel: "bajo", puntaje: 12, senales: [{ peso: 5 }] });
    const b = { id: "b-1", usuario: { codigo: "US-1", nombre: "Laura R." }, estado: "vigente", motivo_codigo: "otro", motivo_detalle: "x", bloqueado_por: { clave: "agomez" }, bloqueado_en: AHORA };
    expect(bloqueoDe(b)).toMatchObject({ vigente: true, usuario: { id: "US-1", nombre: "Laura R." }, bloqueo: { quien: "agomez" } });
    expect(bloqueoDe(b)).not.toHaveProperty("levantamiento");
    expect(bloqueoDe({ ...b, estado: "levantado", levantado_en: AHORA, levantado_por: { clave: "vortiz" } })).toMatchObject({ vigente: false, levantamiento: { quien: "vortiz" } });
  });

  it("quiénes no participan en un regalo: un motivo que no conocemos cuenta en otros", () => {
    expect(porFueraDe({ rifador_y_equipo: 2, misma_persona: 1, misma_cuenta: 0, misma_direccion: 3 })).toEqual({ rifadorYEquipo: 2, mismaPersona: 1, mismaCuenta: 0, mismaDireccion: 3, otros: 0 });
    expect(porFueraDe({ motivo_nuevo: 4, otro_mas: 1 })).toMatchObject({ mismaDireccion: 0, otros: 5 });
  });

  it("premio reportado: sin pago no hay fecha", () => {
    const p = premioReportadoDe({ rifa_codigo: "RF-00194", loteria: "medellin", numero_sorteo: 4712, combinacion_ganadora: "0027", premio: "Lavadora", valor_premio: 1_800_000, estado_premio: "pendiente" });
    expect(p).toMatchObject({ rifa: "RF-00194", numeroSorteo: "4712", valor: 1_800_000 });
    expect(p).not.toHaveProperty("pagado");
  });

  it("los lugares del DANE se leen con mayúsculas normales y las categorías pasan a código", () => {
    expect(nombreLugar("ANTIOQUIA")).toBe("Antioquia");
    expect(nombreLugar("BOGOTÁ, D.C.")).toBe("Bogotá, D. C.");
    expect(nombreLugar("SAN ANDRÉS DE LAS PALMAS")).toBe("San Andrés de las Palmas");
    expect(codigoCategoria(" Tecnología y Hogar ")).toBe("tecnologia-y-hogar");
  });

  it("responsable: clave, nombre conocido o nadie", () => {
    expect(responsableDe({ responsable: { clave: "vortiz", nombre: "Valentina Ortiz" } })).toEqual({ responsable: "vortiz" });
    expect(responsableDe({ responsable: null })).toEqual({});
  });

  it("la conversación reportada pone a la izquierda a quien reportaron y marca lo oculto", () => {
    const h = hiloDe({
      conversacion: { tipo: "uno_a_uno", participantes: ["laura.r", "@juanca88"] },
      mensajes: [{ id: "1", autor: "laura.r", autor_id: "a", texto: "Hola", enviado_en: AHORA }, { id: "2", autor: "juanca88", autor_id: "b", texto: "Paga por fuera", enviado_en: AHORA, reportado: true, estado: "oculto" }],
    }, undefined);
    expect(h?.participantes).toEqual(["@laura.r", "@juanca88"]);
    expect(h?.mensajes.map((m) => m.lado)).toEqual(["derecha", "izquierda"]);
    expect(h?.mensajes[1]).toMatchObject({ oculto: true, resaltado: "reportado" });
    expect(hiloDe({ mensajes: [] }, "b")).toBeUndefined();
  });
});

describe("pedidos de dos personas", () => {
  const base = { codigo: "DA-1", motivo: { texto: "Otro.", detalle: "Lo pidió la entidad" }, primera: { quien: { clave: "dcardenas" }, cuando: AHORA }, puedes_aprobar: false, razon: "Lo pediste tú." };

  it("el correo de la autoridad y el país dicen cómo quedan", () => {
    expect(pedidoDe({ ...base, accion: "configuracion.parametro", objeto_id: "correo_autoridad", datos: { valor: "avisos@entidad.example" } })).toMatchObject({ titulo: "Cambiar el correo de la autoridad", cambio: "avisos@entidad.example", motivo: "Otro. Lo pidió la entidad", puedeAprobar: false, razon: "Lo pediste tú." });
    expect(pedidoDe({ ...base, accion: "configuracion.parametro", objeto_id: "correo_autoridad", datos: { valor: "" } }).cambio).toBe("Queda vacío");
    expect(pedidoDe({ ...base, accion: "configuracion.pais", datos: { cambio: { autoridad: "Servicio de Rentas", idioma_legal: "es" } } }).cambio).toBe("Autoridad: Servicio de Rentas · Textos legales en español");
    expect(cambioDePais({ autoridad: null, activo: false })).toBe("Autoridad: sin definir · Queda cerrado");
  });

  it("al pedir, avisa si nadie más puede aprobar", () => {
    expect(pedido({ aviso: "Nadie más lo puede aprobar." })).toBe("Pediste el cambio. Nadie más lo puede aprobar.");
    expect(pedido({})).toBe("Pediste el cambio. Falta que otra persona lo apruebe.");
  });
});

describe("Descubrir", () => {
  const pesos = { gusto: 35, cierra_pronto: 15, interesa: 15, nueva: 15, siguiendo: 10, variedad: 10 };

  it("los seis pesos con su nombre y los pasados rápido", async () => {
    con(["descubrir.ver"]);
    rutas.set("GET /admin/descubrir", () => ({
      cuerpo: { pesos: Object.entries(pesos).map(([clave, valor]) => ({ clave, nombre: "x", valor })), ultimos_7_dias: { vistas: 90, pasados_rapido: 12, guardados: 1, compartidos: 2, no_me_interesa: 3 }, no_quieren_que_aprenda: 0, reglas: [] },
    }));
    const d = await repo.descubrir(T);
    if (!d.ok) throw new Error(d.mensaje);
    expect(d.valor.pesos.map((p) => [p.nombre, p.valor])).toEqual([["Le gusta", 35], ["Cierra pronto", 15], ["Interesa a mucha gente", 15], ["Nueva", 15], ["De quien sigue", 10], ["Variedad", 10]]);
    expect(d.valor.semana).toMatchObject({ vistas: 90, pasadosRapido: 12 });
  });

  it("la prueba con una parte de las personas", async () => {
    con(["descubrir.ver", "descubrir.proponer"]);
    const cuerpo = { pesos: [], para_probar: { parte_pb: 500, dias: 14 }, reglas: [] };
    rutas.set("GET /admin/descubrir", () => ({ cuerpo: { ...cuerpo, prueba: null } }));
    const sin = await repo.descubrir(T);
    if (!sin.ok) throw new Error(sin.mensaje);
    expect(sin.valor).not.toHaveProperty("prueba");
    expect(sin.valor.paraProbar).toEqual({ partePb: 500, dias: 14 });
    rutas.set("GET /admin/descubrir", () => ({
      cuerpo: { ...cuerpo, prueba: { estado: "activa", pesos: { ...pesos, gusto: 30, nueva: 20 }, pesos_de_hoy: pesos, parte_pb: 500, termina_en: "2027-01-12T10:00:00-05:00", termino_en: null, motivo_fin: null, personas: { hoy: 900, prueba: 47 }, minimo_personas: 100, medidas: [{ clave: "guardaron", nombre: "Guardaron", hoy_pb: 1240, prueba_pb: null, lectura: "faltan_datos" }] } },
    }));
    const d = await repo.descubrir(T);
    if (!d.ok) throw new Error(d.mensaje);
    expect(d.valor.prueba).toMatchObject({ activa: true, partePb: 500, personas: { hoy: 900, prueba: 47 }, minimo: 100, medidas: [{ nombre: "Guardaron", hoyPb: 1240, lectura: "faltan_datos" }] });
    expect(d.valor.prueba?.pesos.gusto).toBe(30);
    rutas.set("POST /admin/descubrir/prueba/fin", () => ({ cuerpo: {} }));
    expect(await repo.terminarPruebaPesos(T)).toMatchObject({ ok: true });
  });

  it("lo aprendido de todos", async () => {
    con(["descubrir.ver", "descubrir.proponer"]);
    const empezo = new Date(Date.now() - 8.5 * 86_400_000).toISOString();
    rutas.set("GET /admin/descubrir", () => ({
      cuerpo: {
        pesos: [], reglas: [],
        aprendido: { estado: "listo", personas_ayer: 1240, minimo_personas: 100, noches: [{ fecha: "2026-12-31T03:10:00-05:00", hoy_pb: 6812, aprendido_pb: 7290, personas: 1240, gana: true }] },
        prueba: { estado: "activa", con_lo_aprendido: true, pesos, pesos_de_hoy: pesos, parte_pb: 500, empezo_en: empezo, termina_en: "2027-01-15T10:00:00-05:00", personas: { hoy: 9, prueba: 1 }, medidas: [] },
      },
    }));
    const d = await repo.descubrir(T);
    if (!d.ok) throw new Error(d.mensaje);
    expect(d.valor.aprendido).toEqual({ estado: "listo", personasAyer: 1240, minimo: 100, noches: [{ fecha: "2026-12-31T03:10:00-05:00", hoyPb: 6812, aprendidoPb: 7290, personas: 1240, gana: true }] });
    expect(d.valor.prueba).toMatchObject({ conLoAprendido: true, dia: 9 });
    rutas.set("POST /admin/descubrir/aprendido", () => ({ cuerpo: {} }));
    expect(await repo.probarAprendido(T, { codigo: "otro", detalle: "x" })).toMatchObject({ ok: true });
  });

  it("el pedido dice cómo quedarían; uno viejo no inventa el sexto", () => {
    const x = { codigo: "DA-1", accion: "descubrir.cambiar_pesos", objeto_id: "descubrir" };
    expect(pedidoDe({ ...x, datos: { pesos } }).cambio).toBe("Le gusta 35 · Cierra pronto 15 · Interesa a mucha gente 15 · Nueva 15 · De quien sigue 10 · Variedad 10");
    expect(pedidoDe({ ...x, datos: { pesos: { gusto: 100, variedad: 0 } } }).cambio).toBe("Le gusta 100 · Variedad 0");
  });
});

describe("rutas", () => {
  it("corregir un premio manda solo lo que se cambió; el tipo de video va solo, sin premios", async () => {
    con(["videos.ver", "videos.decidir"]);
    rutas.set("PUT /admin/videos/VD-1/premios", () => ({ cuerpo: {} }));
    const parte = { aparece: true, desde: 6, hasta: 12 };
    expect(await repo.corregirPremioVideo(T, "VD-1" as never, "p-1", parte)).toMatchObject({ ok: true });
    expect(ultima()?.cuerpo).toEqual({ premios: [{ premio_id: "p-1", ...parte }] });
    await repo.corregirPremioVideo(T, "VD-1" as never, "p-1", { ...parte, producto: "nevera", marca: null });
    expect(ultima()?.cuerpo).toEqual({ premios: [{ premio_id: "p-1", ...parte, producto: "nevera", marca: null }] });
    await repo.corregirPremioVideo(T, "VD-1" as never, "p-1", { aparece: false });
    expect(ultima()?.cuerpo).toEqual({ premios: [{ premio_id: "p-1", aparece: false }] });
    expect(await repo.corregirTipoVideo(T, "VD-1" as never, "otro")).toMatchObject({ ok: true, mensaje: "Guardaste el tipo de video." });
    expect(ultima()?.cuerpo).toEqual({ premios: [], formato: "otro" });
  });

  it("bloquear, ocultar una pregunta y reintentar una devolución", async () => {
    con(["reclamos.bloquear"]);
    const m = { codigo: "otro", detalle: "Prueba de identidad que no coincide" };
    rutas.set("POST /admin/usuarios/US-1/bloqueo", () => ({ cuerpo: {} }));
    rutas.set("POST /admin/preguntas/PG-1/ocultamiento", () => ({ cuerpo: {} }));
    rutas.set("DELETE /admin/preguntas/PG-1/ocultamiento", () => ({ cuerpo: {} }));
    rutas.set("POST /admin/finanzas/devoluciones/MV-1/reintento", () => ({ estado: 409, cuerpo: { error: { codigo: "ESTADO_INVALIDO", mensaje: "Esa devolución ya se pagó.", detalles: {} } } }));
    expect(await repo.bloquearCuenta(T, "US-1" as never, m)).toMatchObject({ ok: true });
    expect(ultima()?.cuerpo).toEqual({ motivo_codigo: "otro", motivo_detalle: m.detalle });
    expect(await repo.ocultarPregunta(T, "PG-1", m)).toMatchObject({ ok: true });
    expect(await repo.mostrarPregunta(T, "PG-1")).toMatchObject({ ok: true });
    expect(ultima()?.metodo).toBe("DELETE");
    expect(await repo.reintentarDevolucion(T, "MV-1" as never)).toMatchObject({ ok: false, mensaje: "Esa devolución ya se pagó." });
  });

  it("derechos y comisiones mandan los filtros; lo que no se ha liquidado no sale en cero", async () => {
    con(["finanzas.ver"]);
    rutas.set("GET /admin/finanzas/derechos", () => ({ cuerpo: { items: [{ rifa: { codigo: "RF-1", nombre: "Moto", rifador: "Motos" }, estado: "por_liquidar", total_emitido: 100, pagado: 14, por_girar: 14, causado: null, por_devolver: null }], total: 1 } }));
    const d = await repo.derechosFinanzas(T, { segmento: "por_liquidar", busqueda: "moto", loteria: "bogota" } as never);
    if (!d.ok) throw new Error(d.mensaje);
    expect(llamadas.find((l) => l.ruta === "/admin/finanzas/derechos")?.consulta).toMatchObject({ segmento: "por_liquidar", q: "moto", loteria: "bogota" });
    expect(JSON.stringify(d.valor)).toContain('"porGirar":14');
    expect(JSON.stringify(d.valor)).not.toContain("porDevolver");
  });
});

describe("advertencia propuesta (A9 a A15)", () => {
  const usuario = { id: "u-6", codigo: "US-200006", nombre: "Celulares del Eje S.A.S." };
  const sancion = { codigo: "SN-00004", tipo: "advertencia", estado: "por_aprobar", desde: AHORA, motivo: { codigo: "estafa" }, detalle_usuario: "Enviaste un enlace de pago." };

  it("la cola y el detalle la leen como advertencia, no como levantar una expulsión", async () => {
    con(["sanciones.ver", "sanciones.expulsar", "reportes.ver", "sanciones.decidir"]);
    rutas.set("GET /admin/sanciones", () => ({ cuerpo: { items: [{ codigo: "SN-00004", usuario, que: "Advertencia", tipo: "advertencia", motivo: { codigo: "estafa" }, estado: "aprobacion_1_de_2", vence_en: AHORA }], total: 1, pagina: 1, por_pagina: 20, paginas: 1 } }));
    const doble = (accion: string) => ({ codigo: "DA-1", accion, aprobacion_1: { quien: { clave: "agomez" }, cuando: AHORA }, motivo: { codigo: "estafa", detalle: "x" }, puedes_aprobar: true });
    let accion = "sancion.advertir";
    rutas.set("GET /admin/sanciones/SN-00004", () => ({ cuerpo: { usuario, sancion, doble_aprobacion: doble(accion), antecedentes: [], historial: [] } }));
    const c = await repo.colaSanciones(T, { pestana: "pendientes" });
    expect(c.elementos[0]).toMatchObject({ id: "SN-00004", pedido: { clase: "advertencia" } });
    expect(await repo.detalleSancion(T, "SN-00004" as never)).toMatchObject({ clase: "doble_aprobacion", aprobacion: { accion: "advertir_usuario", primera: { quien: "agomez" } } });
    accion = "sancion.levantar_expulsion";
    expect(await repo.detalleSancion(T, "SN-00004" as never)).toMatchObject({ aprobacion: { accion: "levantar_expulsion" } });
    accion = "sancion.expulsar";
    expect(await repo.detalleSancion(T, "SN-00004" as never)).toMatchObject({ aprobacion: { accion: "expulsar_usuario" } });
  });
});

describe("invitados", () => {
  const fila = (contacto: string, mas: object = {}) => ({ contacto, nota: null, invitado_en: AHORA, retirado_en: null, tiene_cuenta: false, consentimiento_vigente: false, ...mas });

  it("separa a quien puede entrar de los retirados, y el correo no va en el código de la URL", async () => {
    con(["piloto.ver", "piloto.invitar"]);
    rutas.set("GET /admin/piloto/invitados", () => ({ cuerpo: [fila("ana@ejemplo.com", { nota: "Familia", tiene_cuenta: true }), fila("+573001234567"), fila("luis@ejemplo.com", { retirado_en: AHORA })] }));
    const x = await repo.invitados(T, "vigente");
    if (!x.ok) throw new Error(x.mensaje);
    expect(x.valor).toMatchObject({ total: 2, puede: true, elementos: [{ contacto: "ana@ejemplo.com", medio: "correo", nota: "Familia", tieneCuenta: true, aceptoDatos: false }, { contacto: "300 123 4567", medio: "celular" }] });
    expect(x.valor.elementos[0]?.id).toMatch(/^[0-9a-f]{12}$/);
    const y = await repo.invitados(T, "retirado");
    expect(ultima()?.consulta).toEqual({ retirados: "true" });
    expect(y.ok && y.valor.elementos.map((q) => q.contacto)).toEqual(["luis@ejemplo.com"]);
  });

  it("parte la lista en páginas de ocho y quien solo mira no puede invitar", async () => {
    con(["piloto.ver"]);
    rutas.set("GET /admin/piloto/invitados", () => ({ cuerpo: Array.from({ length: 10 }, (_, k) => fila(`p${k}@ejemplo.com`)) }));
    const x = await repo.invitados(T, "vigente", 2);
    expect(x.ok && x.valor).toMatchObject({ total: 10, porPagina: 8, puede: false });
    expect(x.ok && x.valor.elementos).toHaveLength(2);
  });

  it("sin el permiso no muestra la lista", async () => {
    con(["perfiles.ver"]);
    expect(await repo.invitados(T, "vigente")).toMatchObject({ ok: false, error: "sin_permiso" });
  });

  it("invita y retira con el correo en el cuerpo, nunca en la dirección", async () => {
    con(["piloto.ver", "piloto.invitar"]);
    rutas.set("POST /admin/piloto/invitados", () => ({ estado: 201, cuerpo: fila("ana@ejemplo.com") }));
    rutas.set("POST /admin/piloto/invitados/retiro", () => ({ cuerpo: fila("ana@ejemplo.com", { retirado_en: AHORA }) }));
    expect((await repo.invitar(T, { contacto: "ana@ejemplo.com" })).ok).toBe(true);
    expect(llamadas.find((l) => l.metodo === "POST")).toMatchObject({ ruta: "/admin/piloto/invitados", consulta: {}, cuerpo: { contacto: "ana@ejemplo.com" } });
    expect((await repo.retirarInvitado(T, "ana@ejemplo.com")).ok).toBe(true);
    expect(llamadas.filter((l) => l.metodo === "POST").at(-1)).toMatchObject({ ruta: "/admin/piloto/invitados/retiro", consulta: {}, cuerpo: { contacto: "ana@ejemplo.com" } });
  });
});
