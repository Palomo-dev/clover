/**
 * A13 · Qué es cada premio, qué tipo de video es y el orden de Descubrir, como los responde el servidor. El producto y
 * la marca son del premio (los comparten los videos de su rifa); los segundos y el tipo, de cada video. Un caso de cada uno:
 * VD-00283 lo escribió el rifador · VD-00305 se vio en el video · VD-00297 (y VD-00314) por confirmar · VD-00290 se
 * contradicen · VD-00301 lo dijo el equipo · VD-00299 no abrió.
 */
import type { IdRifa, IdVideo, Motivo, Resultado } from "../../tipos/comun";
import {
  AVISO_TIPO_VIDEO, avisoCorreccion, CLAVES_PESO, NOMBRE_PESO, type ClavePeso, type ContenidoVideo, type DatoContenido, type OpcionContenido, type PedidoAprobacion, type PremioVideo,
  type RepositorioServidor, type SugeridoPremio,
} from "../../tipos/servidor";
import type { Contexto } from "../contexto";
import { anotar, type EstadoModeracion } from "./estado";
import { exito, exitoVacio, falla, limpiarMotivo, revisarMotivo } from "./util";

const opciones = (...pares: [string, string][]): OpcionContenido[] => pares.map(([codigo, nombre]) => ({ codigo, nombre }));

const CATEGORIAS: Record<string, { nombre: string; productos: OpcionContenido[]; marcas: OpcionContenido[] }> = {
  motos: {
    nombre: "Motos",
    productos: opciones(["moto-deportiva", "Moto deportiva"], ["moto-urbana", "Moto urbana"], ["moto-scooter", "Scooter"], ["moto-todoterreno", "Moto todoterreno"], ["moto-electrica", "Moto eléctrica"]),
    marcas: opciones(["akt", "AKT"], ["bajaj", "Bajaj"], ["honda", "Honda"], ["suzuki", "Suzuki"], ["yamaha", "Yamaha"]),
  },
  electrodomesticos: {
    nombre: "Electrodomésticos",
    productos: opciones(["televisor", "Televisor"], ["nevera", "Nevera"], ["lavadora", "Lavadora"], ["cocina", "Estufa u horno"], ["aire-acondicionado", "Aire acondicionado"]),
    marcas: opciones(["haceb", "Haceb"], ["lg", "LG"], ["samsung", "Samsung"], ["sony", "Sony"]),
  },
  "bicicletas-y-deporte": {
    nombre: "Bicicletas y deporte",
    productos: opciones(["bicicleta", "Bicicleta"], ["movilidad-electrica", "Bicicleta o patineta eléctrica"], ["gimnasio", "Equipo de gimnasio"]),
    marcas: opciones(["specialized", "Specialized"], ["trek", "Trek"]),
  },
  videojuegos: {
    nombre: "Videojuegos",
    productos: opciones(["consola", "Consola"], ["accesorios-de-videojuegos", "Accesorios de videojuegos"]),
    marcas: opciones(["microsoft", "Microsoft"], ["nintendo", "Nintendo"], ["sony", "Sony"]),
  },
  "computadores-y-tecnologia": {
    nombre: "Computadores y tecnología",
    productos: opciones(["computador-portatil", "Computador portátil"], ["tableta", "Tableta"], ["reloj-inteligente", "Reloj inteligente"], ["audifonos-y-parlantes", "Audífonos y parlantes"]),
    marcas: opciones(["apple", "Apple"], ["garmin", "Garmin"], ["samsung", "Samsung"]),
  },
  herramientas: {
    nombre: "Herramientas",
    productos: opciones(["herramienta-electrica", "Herramienta eléctrica"], ["herramienta-manual", "Herramienta manual"]),
    marcas: opciones(["bosch", "Bosch"], ["dewalt", "DeWalt"]),
  },
  celulares: {
    nombre: "Celulares",
    productos: opciones(["celular-iphone", "iPhone"], ["celular-android", "Celular Android"]),
    marcas: opciones(["apple", "Apple"], ["motorola", "Motorola"], ["samsung", "Samsung"]),
  },
};

const FORMATOS = opciones(
  ["producto_de_cerca", "El producto de cerca"], ["persona_explica", "Una persona explica"], ["prueba_en_uso", "Prueba en uso"],
  ["recorrido_detalles", "Recorrido por los detalles"], ["texto_y_musica", "Letreros sobre imágenes"], ["otro", "Otro"],
);

interface PremioInterno {
  categoria: string;
  producto: DatoContenido;
  marca: DatoContenido;
  sugerido?: SugeridoPremio;
}
const escrito = (codigo: string, nombre: string): DatoContenido => ({ codigo, nombre, origen: "declarado" });
const delEquipo = (codigo: string, nombre: string): DatoContenido => ({ codigo, nombre, origen: "persona" });

const PREMIOS: [IdRifa, PremioInterno][] = [
  ["RF-00142", {
    categoria: "motos", producto: escrito("moto-urbana", "Moto urbana"), marca: escrito("yamaha", "Yamaha"),
    sugerido: { codigo: "moto-deportiva", nombre: "Moto deportiva", seguridadPb: 8800, contradice: true },
  }],
  ["RF-00178", { categoria: "electrodomesticos", producto: escrito("televisor", "Televisor"), marca: escrito("sony", "Sony") }],
  ["RF-00139", { categoria: "electrodomesticos", producto: escrito("nevera", "Nevera"), marca: escrito("samsung", "Samsung") }],
  ["RF-00179", { categoria: "bicicletas-y-deporte", producto: {}, marca: {}, sugerido: { codigo: "bicicleta", nombre: "Bicicleta", seguridadPb: 7000, contradice: false } }],
  ["RF-00180", { categoria: "videojuegos", producto: delEquipo("consola", "Consola"), marca: delEquipo("sony", "Sony") }],
  ["RF-00181", { categoria: "computadores-y-tecnologia", producto: escrito("reloj-inteligente", "Reloj inteligente"), marca: escrito("apple", "Apple") }],
  ["RF-00182", { categoria: "herramientas", producto: { codigo: "herramienta-electrica", nombre: "Herramienta eléctrica", origen: "reconocido", seguridadPb: 9200 }, marca: {} }],
  ["RF-00151", { categoria: "celulares", producto: escrito("celular-iphone", "iPhone"), marca: escrito("apple", "Apple") }],
];

type ParteVideo = Pick<PremioVideo, "desde" | "hasta" | "seguridadPb" | "estado">;
interface VideoVisto {
  parte: ParteVideo;
  contenido: Omit<ContenidoVideo, "formatos">;
}
const visto = (codigo: string, nombre: string, seguridadPb: number): DatoContenido => ({ codigo, nombre, origen: "reconocido", seguridadPb });

const VIDEOS: [IdVideo, VideoVisto][] = [
  ["VD-00283", {
    parte: { desde: 1, hasta: 14, seguridadPb: 9300, estado: "reconocido" },
    contenido: { estado: "listo", formato: visto("producto_de_cerca", "El producto de cerca", 9100), tambien: [{ codigo: "sala", nombre: "Sala", segundos: [6, 8, 12] }] },
  }],
  ["VD-00290", { parte: { desde: 0, hasta: 12, seguridadPb: 9000, estado: "reconocido" }, contenido: { estado: "listo", formato: visto("prueba_en_uso", "Prueba en uso", 8400), tambien: [] } }],
  ["VD-00297", {
    parte: { desde: 3, hasta: 12, seguridadPb: 6100, estado: "por_confirmar" },
    contenido: { estado: "listo", formato: {}, parece: { codigo: "persona_explica", nombre: "Una persona explica", seguridadPb: 6400 }, tambien: [] },
  }],
  ["VD-00299", { parte: { estado: "sin_analizar" }, contenido: { estado: "fallo", formato: {}, tambien: [] } }],
  ["VD-00301", { parte: { desde: 2, hasta: 18, estado: "confirmado" }, contenido: { estado: "listo", formato: delEquipo("persona_explica", "Una persona explica"), tambien: [] } }],
  ["VD-00305", {
    parte: { desde: 4, hasta: 16, seguridadPb: 9400, estado: "reconocido" },
    contenido: { estado: "listo", formato: visto("prueba_en_uso", "Prueba en uso", 9000), tambien: [{ codigo: "carro-automovil", nombre: "Automóvil", segundos: [6, 10, 12] }] },
  }],
  ["VD-00314", { parte: { desde: 3, hasta: 20, seguridadPb: 5800, estado: "por_confirmar" }, contenido: { estado: "sin_analizar", formato: {}, tambien: [] } }],
];

const PESOS: Record<ClavePeso, number> = { gusto: 35, cierra_pronto: 15, interesa: 15, nueva: 15, siguiendo: 10, variedad: 10 };
/** Qué parte de cada peso se gana cada video. La persona de ejemplo no sigue a nadie. */
const PARTES: [IdVideo, Omit<Record<ClavePeso, number>, "gusto" | "siguiendo">][] = [
  ["VD-00290", { cierra_pronto: 0.5, interesa: 1, nueva: 0.4, variedad: 0.6 }],
  ["VD-00301", { cierra_pronto: 0.6, interesa: 0.7, nueva: 0.8, variedad: 0.7 }],
  ["VD-00297", { cierra_pronto: 0.9, interesa: 0.5, nueva: 0.5, variedad: 0.5 }],
  ["VD-00299", { cierra_pronto: 0.7, interesa: 0.4, nueva: 0.6, variedad: 0.4 }],
  ["VD-00305", { cierra_pronto: 0.4, interesa: 0.2, nueva: 1, variedad: 0.8 }],
  ["VD-00283", { cierra_pronto: 0.2, interesa: 0.6, nueva: 0.3, variedad: 0.3 }],
];
const DEPARTAMENTOS = opciones(["05", "Antioquia"], ["11", "Bogotá, D. C."], ["15", "Boyacá"], ["66", "Risaralda"], ["76", "Valle del Cauca"]);
const MOTIVOS_CONFIGURACION = opciones(["ajuste", "Ajuste del servicio"], ["otro", "Otro motivo"]).map((o) => ({ codigo: o.codigo, texto: o.nombre }));

type MetodosContenido = Pick<
  RepositorioServidor,
  "premiosVideo" | "corregirPremioVideo" | "corregirTipoVideo" | "descubrir" | "ejemploDescubrir" | "categoriasPremio" | "departamentos" | "proponerPesos" | "probarPesos" | "probarAprendido" | "terminarPruebaPesos" | "pedidosAprobacion" | "motivos"
>;

const SIN_LISTA = falla("estado_invalido", "Con datos de ejemplo esta parte no está disponible.");

export function crearContenidoVideos(ctx: Contexto, est: EstadoModeracion): MetodosContenido {
  const premios = new Map(structuredClone(PREMIOS));
  const videos = new Map(structuredClone(VIDEOS));
  const pedidos: PedidoAprobacion[] = [];

  /** Lo que se sabe de un video; uno que todavía no se ha mirado empieza en blanco. */
  function de(id: IdVideo) {
    const v = est.videos.get(id);
    const premio = v && premios.get(v.rifaId);
    if (!v || !premio) return null;
    const x: VideoVisto = videos.get(id) ?? { parte: { estado: "sin_analizar" }, contenido: { estado: "sin_analizar", formato: {}, tambien: [] } };
    videos.set(id, x);
    return { v, premio, x };
  }

  async function pedirPesos(token: string, pesos: Record<ClavePeso, number> | null, m: Motivo, accion: string): Promise<Resultado> {
    const prueba = accion !== "descubrir.cambiar_pesos";
    const titulo = !pesos ? "Probar lo aprendido de todos en Descubrir" : prueba ? "Probar otro orden de Descubrir" : "Cambiar cómo ordena Descubrir";
    const s = ctx.exigir(token, "descubrir.proponer");
    if (!s.ok) return s;
    const mal = revisarMotivo(m, MOTIVOS_CONFIGURACION);
    if (mal) return mal;
    const r = ctx.registrar({ actor: { tipo: "persona", clave: s.sesion.persona.clave }, accion: prueba ? "Pidió probar otro orden de Descubrir" : "Pidió cambiar el orden de Descubrir", pantalla: "A13" });
    pedidos.push({
      codigo: `DA-${String(pedidos.length + 1).padStart(5, "0")}`,
      accion,
      titulo,
      cambio: !pesos ? "Lo aprendido de todos, con una parte de las personas" : CLAVES_PESO.map((k) => `${NOMBRE_PESO[k]} ${pesos[k]}`).join(" · "),
      motivo: limpiarMotivo(m).detalle,
      pidio: { quien: s.sesion.persona.clave, cuando: r.cuando },
      puedeAprobar: false,
      puedeRechazar: false,
    });
    return exitoVacio(prueba ? "Pediste la prueba. Empieza cuando otra persona la apruebe." : "Pediste el cambio. Falta que otra persona lo apruebe.");
  }

  return {
    async premiosVideo(token, id) {
      const s = ctx.exigir(token, "videos.ver", false);
      if (!s.ok) return s;
      const y = de(id);
      if (!y) return falla("no_encontrado", "No encontramos ese video.");
      const { v, premio, x } = y;
      const { categoria, ...detalle } = premio;
      const falta = x.parte.estado === "por_confirmar" || x.parte.estado === "sin_analizar" || premio.sugerido !== undefined;
      const lista = CATEGORIAS[categoria] ?? { productos: [], marcas: [] };
      return exito(
        structuredClone({
          duracion: v.duracion,
          faltan: falta ? 1 : 0,
          texto: falta ? "Falta confirmar 1 de 1" : "Todos los premios están reconocidos",
          puede: s.sesion.permisos.includes("videos.decidir"),
          premios: [{ id: `${v.rifaId}-1`, nombre: ctx.rifas.get(v.rifaId)?.nombre ?? v.rifaId, ...x.parte, ...detalle, productos: lista.productos, marcas: lista.marcas }],
          contenido: { ...x.contenido, formatos: FORMATOS },
        }),
        "",
      );
    },

    async corregirPremioVideo(token, id, idPremio, e) {
      const s = ctx.exigir(token, "videos.decidir");
      if (!s.ok) return s;
      const y = de(id);
      if (!y || idPremio !== `${y.v.rifaId}-1`) return falla("no_encontrado", "Ese premio no es de esta rifa.");
      const { v, premio, x } = y;
      if (v.estado !== "por_revisar" && v.estado !== "aprobado") return falla("estado_invalido", "Este video ya no está vigente.");
      const { desde, hasta } = e;
      if (e.aparece && (desde === undefined || hasta === undefined || desde >= hasta || hasta > v.duracion)) {
        return falla("estado_invalido", `Escribe desde y hasta qué segundo sale el premio. El video dura ${v.duracion} segundos.`);
      }
      const lista = CATEGORIAS[premio.categoria];
      const dicho = (codigo: string | null, entre: OpcionContenido[] = []): DatoContenido | null => {
        if (codigo === null) return { origen: "persona" };
        const o = entre.find((y) => y.codigo === codigo);
        return o ? { ...o, origen: "persona" } : null;
      };
      const producto = e.producto === undefined ? premio.producto : dicho(e.producto, lista?.productos);
      const marca = e.marca === undefined ? premio.marca : dicho(e.marca, lista?.marcas);
      if (!producto) return falla("estado_invalido", "Ese producto no es de la categoría del premio.");
      if (!marca) return falla("estado_invalido", "Esa marca no es de la categoría del premio.");
      Object.assign(premio, { producto, marca });
      if (e.producto !== undefined) delete premio.sugerido;
      x.parte = e.aparece && desde !== undefined && hasta !== undefined ? { desde, hasta, estado: "confirmado" } : { estado: "no_aparece" };
      anotar(ctx, v.historial, { actor: { tipo: "persona", clave: s.sesion.persona.clave }, accion: "Confirmó qué sale en el video", objeto: v.id, pantalla: "A13", rifa: v.rifaId });
      return exitoVacio(avisoCorreccion(e));
    },

    async corregirTipoVideo(token, id, formato) {
      const s = ctx.exigir(token, "videos.decidir");
      if (!s.ok) return s;
      const y = de(id);
      if (!y) return falla("no_encontrado", "No encontramos ese video.");
      const { v, x } = y;
      if (v.estado !== "por_revisar" && v.estado !== "aprobado") return falla("estado_invalido", "Este video ya no está vigente.");
      const elegido = FORMATOS.find((f) => f.codigo === formato);
      if (!elegido) return falla("estado_invalido", "Ese tipo de video no está en la lista.");
      x.contenido.formato = { ...elegido, origen: "persona" };
      delete x.contenido.parece;
      anotar(ctx, v.historial, { actor: { tipo: "persona", clave: s.sesion.persona.clave }, accion: "Confirmó el tipo de video", objeto: v.id, pantalla: "A13", rifa: v.rifaId });
      return exitoVacio(AVISO_TIPO_VIDEO);
    },

    // ───── Orden de Descubrir ─────
    async descubrir(token) {
      const s = ctx.exigir(token, "descubrir.ver", false);
      if (!s.ok) return s;
      return exito(
        {
          pesos: CLAVES_PESO.map((clave) => ({ clave, nombre: NOMBRE_PESO[clave], valor: PESOS[clave] })),
          semana: { vistas: 18_420, hastaElFinalPb: 4_300, pasadosRapido: 3_960, guardados: 1_214, compartidos: 386, noMeInteresa: 97 },
          sinAprender: 12,
          porConfirmar: [...videos.values()].filter((x) => x.parte.estado === "por_confirmar").length,
          reglas: [
            "Primero se quita lo que la persona no puede comprar donde está.", "No salen más de 2 videos seguidos del mismo rifador.",
            "Uno de cada 10 es de algo distinto a lo de siempre.", "Nadie paga por salir primero.",
          ],
          puede: s.sesion.permisos.includes("descubrir.proponer"),
          paraProbar: { partePb: 500, dias: 14 },
          aprendido: {
            estado: "listo",
            personasAyer: 1_240,
            minimo: 100,
            noches: [
              { fecha: "2026-12-31T03:10:00-05:00", hoyPb: 6_800, aprendidoPb: 7_300, personas: 1_240, gana: true },
              { fecha: "2026-12-30T03:10:00-05:00", hoyPb: 6_900, aprendidoPb: 7_200, personas: 1_118, gana: true },
              { fecha: "2026-12-29T03:10:00-05:00", hoyPb: 7_000, aprendidoPb: 7_100, personas: 964, gana: false },
            ],
          },
        },
        "",
      );
    },

    async ejemploDescubrir(token, e) {
      const s = ctx.exigir(token, "descubrir.ver", false);
      if (!s.ok) return s;
      const filas = PARTES.flatMap(([codigo, f]) => {
        const v = est.videos.get(codigo);
        const premio = v && premios.get(v.rifaId);
        if (!v || !premio || v.estado !== "aprobado") return [];
        const parte = { ...f, gusto: e.categorias.includes(premio.categoria) ? 1 : 0.2, siguiendo: 0 };
        const partes = Object.fromEntries(CLAVES_PESO.map((k) => [k, parte[k] * PESOS[k]])) as Record<ClavePeso, number>;
        return [{ codigo, rifa: v.rifaId, premio: ctx.rifas.get(v.rifaId)?.nombre ?? v.rifaId, partes, puntaje: CLAVES_PESO.reduce((a, k) => a + partes[k], 0), distinto: false }];
      });
      return exito(filas.sort((a, b) => b.puntaje - a.puntaje), "");
    },

    categoriasPremio: async () => exito(Object.entries(CATEGORIAS).map(([codigo, c]) => ({ codigo, nombre: c.nombre })), ""),
    departamentos: async () => exito(structuredClone(DEPARTAMENTOS), ""),

    async proponerPesos(token, pesos, m) {
      return pedirPesos(token, pesos, m, "descubrir.cambiar_pesos");
    },
    async probarPesos(token, pesos, m) {
      return pedirPesos(token, pesos, m, "descubrir.probar_pesos");
    },
    async probarAprendido(token, m) {
      return pedirPesos(token, null, m, "descubrir.probar_aprendido");
    },
    async terminarPruebaPesos(token) {
      const s = ctx.exigir(token, "descubrir.proponer");
      return s.ok ? falla("estado_invalido", "No hay una prueba en curso.") : s;
    },
    pedidosAprobacion: async (_token, accion) => (accion?.startsWith("descubrir.") ? exito(structuredClone(pedidos.filter((x) => x.accion === accion)), "") : SIN_LISTA),
    motivos: async (_token, lista) => (lista === "configuracion" ? exito(structuredClone(MOTIVOS_CONFIGURACION), "") : SIN_LISTA),
  };
}
