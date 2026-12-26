/** Las reglas de «Tu control»: cómo se llaman, en qué unidad se escriben y cómo se leen. */
import type { PedidoAprobacion, ReglaJuego } from "@/datos/tipos/servidor";
import { numero, pesos } from "@/locales/formato";

/** Los países con montos propios, en su moneda. Colombia es la base. */
export const PAISES_JUEGO = [
  { codigo: "CO", nombre: "Colombia", moneda: "COP" },
  { codigo: "BR", nombre: "Brasil", moneda: "BRL" },
  { codigo: "EC", nombre: "Ecuador", moneda: "USD" },
  { codigo: "MX", nombre: "México", moneda: "MXN" },
  { codigo: "PE", nombre: "Perú", moneda: "PEN" },
  { codigo: "US", nombre: "Estados Unidos", moneda: "USD" },
] as const;
export type PaisJuego = (typeof PAISES_JUEGO)[number];
export const paisJuego = (codigo: string | undefined): PaisJuego => PAISES_JUEGO.find((p) => p.codigo === codigo) ?? PAISES_JUEGO[0];

type Forma = "dias" | "meses" | "minutos" | "porcentaje" | "horas" | "dinero" | "telefono";
interface DefRegla {
  base: string;
  nombre: string;
  ayuda?: string;
  forma: Forma;
}

/** Iguales para todos los países. */
export const REGLAS_TIEMPOS: DefRegla[] = [
  { base: "juego_espera_subir_dias", nombre: "Subir o quitar un límite", ayuda: "Lo que espera antes de poder confirmarlo", forma: "dias" },
  { base: "juego_confirmar_dias", nombre: "Responder la confirmación", ayuda: "Sin respuesta, queda como estaba", forma: "dias" },
  { base: "juego_aviso_pb", nombre: "Aviso de límite", ayuda: "Desde qué parte del límite se avisa", forma: "porcentaje" },
  { base: "juego_pausas_horas", nombre: "Pausas", ayuda: "Las que se pueden elegir", forma: "horas" },
  { base: "juego_pausa_maxima_dias", nombre: "Pausa más larga", forma: "dias" },
  { base: "juego_exclusion_minimo_meses", nombre: "Autoexclusión más corta", forma: "meses" },
  { base: "juego_sin_fecha_minimo_meses", nombre: "Autoexclusión sin fecha", ayuda: "Lo mínimo antes de poder volver", forma: "meses" },
  { base: "juego_espera_volver_dias", nombre: "Espera para volver", forma: "dias" },
  { base: "juego_limite_volver_meses", nombre: "Límite obligatorio al volver", forma: "meses" },
  { base: "juego_pausa_pedido_dias", nombre: "Pausa mientras se comprueba un pedido", forma: "dias" },
  { base: "juego_revisar_dias", nombre: "Plazo para revisar una cuenta repetida", forma: "dias" },
  { base: "juego_ver_datos_minutos", nombre: "Ver los datos de una persona", ayuda: "Después de decir para qué", forma: "minutos" },
];

/** Cada país tiene los suyos, en su moneda. */
export const REGLAS_PAIS: DefRegla[] = [
  { base: "juego_botones_dia", nombre: "Botones por día", forma: "dinero" },
  { base: "juego_botones_semana", nombre: "Botones por semana", forma: "dinero" },
  { base: "juego_botones_mes", nombre: "Botones por mes", forma: "dinero" },
  { base: "juego_botones_volver", nombre: "Botones al volver, por mes", forma: "dinero" },
  { base: "juego_aviso_sin_limite", nombre: "Aviso a quien no tiene límite", ayuda: "Gasto en el mes. Se pregunta una vez, sin bloquear", forma: "dinero" },
  { base: "juego_linea_ayuda", nombre: "Línea de ayuda", ayuda: "La que ve la persona en la app", forma: "telefono" },
];
export const defRegla = (base: string) => [...REGLAS_TIEMPOS, ...REGLAS_PAIS].find((d) => d.base === base);

/** «$ 80.000» en pesos colombianos; «MXN 1.500» en las demás monedas. */
export const dinero = (valor: number, moneda = "COP") => (moneda === "COP" ? pesos(valor).replace(" ", "\u00a0") : `${moneda}\u00a0${numero(valor)}`);
const enLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : (xs[0] ?? ""));
const con = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;
const horas = (h: number) => (h === 24 ? "24 horas" : h % 24 === 0 ? con(h / 24, "día", "días") : con(h, "hora", "horas"));

function uno(n: number, forma: Forma, moneda: string): string {
  if (forma === "porcentaje") return `${numero(n / 100)} %`;
  if (forma === "horas") return horas(n);
  if (forma === "dinero") return dinero(n, moneda);
  if (forma === "meses") return con(n, "mes", "meses");
  if (forma === "minutos") return con(n, "minuto", "minutos");
  return con(n, "día", "días");
}

export function valorRegla(r: ReglaJuego, forma: Forma, moneda = "COP"): string {
  if (typeof r.valor === "string") return r.valor;
  if (typeof r.valor === "number") return uno(r.valor, forma, moneda);
  return enLista(r.valor.map((n) => uno(n, forma, moneda)));
}

export function rangoRegla(r: ReglaJuego, forma: Forma, moneda = "COP"): string {
  if (!r.rango) return forma === "telefono" ? "Un número por país" : "";
  const { cuantos, desde, hasta } = r.rango;
  if (desde === hasta) return "Fijo";
  const { [forma]: unidad } = UNIDAD;
  const corto = forma === "dias" || forma === "meses" || forma === "minutos";
  const entre = corto ? `${numero(desde)} a ${numero(hasta)} ${unidad}` : forma === "porcentaje" ? `${numero(desde / 100)} a ${numero(hasta / 100)} %` : `${uno(desde, forma, moneda)} a ${uno(hasta, forma, moneda)}`;
  return cuantos > 1 ? `${numero(cuantos)} valores, de ${entre}` : entre;
}

/** Un cambio propuesto, con sus palabras: «Botones por día · México», «De MXN 250 a MXN 300». */
export function pedidoEnPalabras(p: PedidoAprobacion): PedidoAprobacion {
  const m = /^(juego_.+?)(?:_(br|ec|mx|pe|us))?$/.exec(p.objeto ?? "");
  const d = m?.[1] ? defRegla(m[1]) : undefined;
  if (!d || !p.regla) return p;
  const pais = paisJuego(m?.[2]?.toUpperCase());
  const decir = (valor: ReglaJuego["valor"]) => valorRegla({ clave: "", base: d.base, valor, unidad: "", pendiente: true }, d.forma, pais.moneda);
  return { ...p, titulo: REGLAS_PAIS.includes(d) ? `${d.nombre} · ${pais.nombre}` : d.nombre, cambio: `Hoy: ${decir(p.regla.antes)}. Quedaría: ${decir(p.regla.despues)}.` };
}

export const sePuedeCambiar = (r: ReglaJuego) => !r.pendiente && !(r.rango && r.rango.desde === r.rango.hasta);

/** Cuántas unidades del servidor hay en una de las que se escriben: el aviso va en %, las pausas en días. */
export const FACTOR: Partial<Record<Forma, number>> = { porcentaje: 100, horas: 24 };
export const UNIDAD: Record<Forma, string> = { dias: "días", meses: "meses", minutos: "minutos", porcentaje: "%", horas: "días", dinero: "", telefono: "" };
