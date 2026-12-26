/**
 * Lógica pura del flujo 6 (R14 a R18): rutas por estado, cuentas regresivas, niveles del mapa
 * de números, cifras del resultado, desglose de la liquidación y validación de la entrega.
 * Todo formateo pasa por las funciones del paquete (`formatearPesos`, `formatearFecha`, …).
 */
import {
  aplicarPorcentaje,
  cargosSobreDerechos,
  cifrasEnPalabras,
  cifrasGanadoras,
  diasEntre,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  formatearPorcentaje,
  horaCierreVentas,
  LIMITES_ARCHIVO,
  numeroBoleto,
  totalEmitido,
  type EstadoRifa,
  type FechaISO,
  type InstanteISO,
  type Liquidacion,
  type OrigenParametro,
  type Porcentajes,
  type PropositoArchivo,
  type ReglasRifa,
  type Rifa,
  type TamanoRifa,
} from "@clover/datos-rifadores";

// ---------------------------------------------------------------- Rutas

/** A dónde abre una fila de Mis rifas según el estado de la rifa (COMUN.md, «Navegación»). */
export function rutaDeRifa(id: string, estado: EstadoRifa): string {
  switch (estado) {
    case "Borrador":
      return "/crear-rifa/premio";
    case "En revisión":
    case "Con observaciones":
    case "Radicada":
    case "Autorizada":
    case "Aprobada":
    case "Rechazada":
    case "Cancelada":
      return `/rifa/${id}/revision`;
    case "En venta":
      return `/rifa/${id}/panel`;
    case "Ventas cerradas":
      return `/rifa/${id}/sorteo?variante=cerradas`;
    case "Sorteada":
    case "Ganador no vendido":
      return `/rifa/${id}/sorteo`;
    case "Premio entregado":
      return `/rifa/${id}/entrega`;
    case "Liquidada":
      return `/rifa/${id}/liquidacion`;
  }
}

// ---------------------------------------------------------------- Tiempo

/** Segundos entre dos instantes ISO con zona (b − a). */
export function segundosEntre(a: InstanteISO, b: InstanteISO): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 1000);
}

const dos = (n: number) => String(n).padStart(2, "0");

/** `46 días 10:19:00`; sin días, `02:48:00`. Nunca negativo. */
export function formatearCuenta(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const dias = Math.floor(s / 86_400);
  const resto = s % 86_400;
  const hms = `${dos(Math.floor(resto / 3600))}:${dos(Math.floor((resto % 3600) / 60))}:${dos(resto % 60)}`;
  if (dias === 0) return hms;
  return `${dias} ${dias === 1 ? "día" : "días"} ${hms}`;
}

/** Instante ISO de una fecha y hora locales de Colombia. */
export function instante(fecha: FechaISO, hora: string): InstanteISO {
  return `${fecha}T${hora}:00-05:00`;
}

/** Suma minutos a una hora `HH:MM`. */
export function sumarMinutos(hora: string, minutos: number): string {
  const [h, m] = hora.split(":").map(Number) as [number, number];
  const total = (((h * 60 + m + minutos) % 1440) + 1440) % 1440;
  return `${dos(Math.floor(total / 60))}:${dos(total % 60)}`;
}

/** Fecha `DD/MM/AAAA` a ISO, o `null` si no es una fecha válida. */
export function leerFecha(texto: string): FechaISO | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const [, d, mes, a] = m;
  const iso = `${a}-${mes}-${d}`;
  const t = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

// ---------------------------------------------------------------- Cierre de ventas (Coljuegos 2025, A-01)

export type ReglaCierre = "dia_habil_anterior" | "horas_antes";

export interface CierreVentas {
  instante: InstanteISO;
  fecha: FechaISO;
  hora: string;
  regla?: ReglaCierre;
  /** Solo con la regla vieja (`horas_antes`, API anterior): horas antes del sorteo. */
  horas?: number;
}

/**
 * Cierre de ventas de una rifa. La fecha la da la API (`rifa.cierreVentas` o, si no, la del resultado): la app no
 * la calcula. Solo con la regla vieja `horas_antes` y sin fecha de la API se calcula con las horas de las reglas.
 * `null` si la API no da la fecha y la regla no es la vieja.
 */
export function cierreDeVentas(
  rifa: Pick<Rifa, "fechaSorteo" | "horaSorteo" | "cierreVentas">,
  reglas: Pick<ReglasRifa, "cierreVentas" | "horasCierreAntesDelSorteo">,
  resultado?: { cierreVentas?: InstanteISO } | null,
): CierreVentas | null {
  const regla = reglas.cierreVentas?.regla;
  const horas = regla === "horas_antes" ? { horas: reglas.horasCierreAntesDelSorteo } : {};
  const dado = rifa.cierreVentas ?? resultado?.cierreVentas;
  if (dado) return { instante: dado, fecha: dado.slice(0, 10), hora: formatearHora(dado), regla, ...horas };
  if (regla !== "horas_antes") return null;
  const hora = horaCierreVentas(rifa.horaSorteo, reglas.horasCierreAntesDelSorteo);
  return { instante: instante(rifa.fechaSorteo, hora), fecha: rifa.fechaSorteo, hora, regla, ...horas };
}

/** Frase del cierre partida alrededor de la fecha y la hora (que van en mono): «… el 14/01/2027 a las 23:00. …». */
export function fraseCierre(c: CierreVentas): { antes: string; despues: string } {
  const despues = ". Después ya no se puede comprar.";
  if (c.regla === "dia_habil_anterior") return { antes: "Las ventas cierran el día hábil anterior al sorteo: el ", despues };
  if (c.regla === "horas_antes" && c.horas) return { antes: "Las ventas cierran el ", despues: `, ${cifrasEnPalabras(c.horas)} horas antes del sorteo${despues}` };
  return { antes: "Las ventas cierran el ", despues };
}

/** La frase del cierre completa, en texto plano (etiquetas accesibles y pruebas). */
export function textoCierre(c: CierreVentas): string {
  const f = fraseCierre(c);
  return `${f.antes}${formatearFecha(c.fecha)} a las ${c.hora}${f.despues}`;
}

/** El cierre en una fila: «14/01/2027 · 23:00, el día hábil anterior al sorteo. Después ya no se puede comprar.» */
export function detalleCierre(c: CierreVentas): string {
  const regla =
    c.regla === "dia_habil_anterior" ? ", el día hábil anterior al sorteo" : c.regla === "horas_antes" && c.horas ? `, ${cifrasEnPalabras(c.horas)} horas antes del sorteo` : "";
  return `${formatearFecha(c.fecha)} · ${c.hora}${regla}. Después ya no se puede comprar.`;
}

// ---------------------------------------------------------------- Plazos (A-02, A-19)

/** Plazo del ganador para reclamar el premio (A-02): «12 meses» o «365 días»; `null` si la API no lo da. */
export function textoPlazoReclamo(p: ReglasRifa["plazoReclamoPremio"]): { texto: string; origen: OrigenParametro } | null {
  if (!p) return null;
  if (p.meses) return { texto: `${formatearCantidad(p.meses)} ${p.meses === 1 ? "mes" : "meses"}`, origen: p.origen };
  if (p.dias) return { texto: `${formatearCantidad(p.dias)} ${p.dias === 1 ? "día" : "días"}`, origen: p.origen };
  return null;
}

/** «5 días hábiles» (A-19); `null` si la API no lo da. */
export function textoDiasHabiles(n: number | undefined): string | null {
  if (!n) return null;
  return `${formatearCantidad(n)} ${n === 1 ? "día hábil" : "días hábiles"}`;
}

// ---------------------------------------------------------------- Archivos (A-13)

const MIME: Record<string, string> = {
  PDF: "application/pdf",
  JPG: "image/jpeg",
  PNG: "image/png",
  WEBP: "image/webp",
  MP4: "video/mp4",
  MOV: "video/quicktime",
};

/** Tipos MIME que pide el selector de archivos para un propósito, según `LIMITES_ARCHIVO` del paquete. */
export function mimeDe(proposito: PropositoArchivo): string[] {
  return LIMITES_ARCHIVO[proposito].tipos.map((t) => MIME[t]).filter((m): m is string => Boolean(m));
}

// ---------------------------------------------------------------- Vocabulario de la norma (preparado, sin datos aún)

/**
 * A-10 · Estados de los números con el vocabulario de la norma (`estado_coljuegos`: A, D, R, V, N, G). El paquete
 * aún no trae el campo: esto solo deja listo el texto para cuando llegue. No se dibuja con datos inventados.
 */
export const TEXTO_ESTADO_NUMERO = { A: "Autorizado", D: "Disponible", R: "Reservado", V: "Vendido", N: "No vendido", G: "Ganador" } as const;

/** A-17 · Estados del premio (pendiente por reclamar, prescrito, entregado). El paquete aún no los trae. */
export const TEXTO_ESTADO_PREMIO = { pendiente_por_reclamar: "Pendiente por reclamar", prescrito: "Prescrito", entregado: "Entregado" } as const;

// ---------------------------------------------------------------- Ventas y mapa

/** Porcentaje vendido redondeado al entero (64 %). */
export function porcentajeVendido(vendidos: number, boletos: number): number {
  return boletos > 0 ? Math.round((vendidos * 100) / boletos) : 0;
}

/**
 * Tamaño de bloque de cada nivel del mapa. Se parte el total en 10 hasta llegar a bloques de
 * a lo sumo 100 números, que se pintan número a número. 1.000 boletos → [100];
 * 100.000 → [10.000, 1.000, 100].
 */
export function nivelesMapa(boletos: number): number[] {
  const niveles: number[] = [];
  let tamano = Math.max(1, Math.ceil(boletos / 10));
  niveles.push(tamano);
  while (tamano > 100) {
    tamano = Math.max(1, Math.ceil(tamano / 10));
    niveles.push(tamano);
  }
  return niveles;
}

/** Rango de un bloque: `0400–0499` (con guion largo) o `0400 a 0499` (en texto). */
export function rangoBloque(desde: number, hasta: number, cifras: number, separador: "–" | " a " = "–"): string {
  return `${numeroBoleto(desde, cifras)}${separador}${numeroBoleto(hasta, cifras)}`;
}

/** Conteos de la fila de bloque: «82 · 1 · 17». */
export function conteosBloque(b: { vendidos: number; reservados: number; disponibles: number }): string {
  return `${formatearCantidad(b.vendidos)} · ${formatearCantidad(b.reservados)} · ${formatearCantidad(b.disponibles)}`;
}

/** Etiqueta accesible de la fila de bloque. */
export function etiquetaBloque(b: { desde: number; hasta: number; vendidos: number; reservados: number; disponibles: number }, cifras: number): string {
  return `Números ${rangoBloque(b.desde, b.hasta, cifras, " a ")}: ${formatearCantidad(b.vendidos)} vendidos, ${formatearCantidad(b.reservados)} reservados, ${formatearCantidad(b.disponibles)} disponibles`;
}

/** Junta los números seguidos: [401, 402, 404] → «0401 a 0402, 0404» (la vista de lista). */
export function tramosDe(numeros: number[], cifras: number): string {
  const partes: string[] = [];
  for (let i = 0; i < numeros.length; i++) {
    const desde = numeros[i] as number;
    let hasta = desde;
    while (numeros[i + 1] === hasta + 1) hasta = numeros[++i] as number;
    partes.push(desde === hasta ? numeroBoleto(desde, cifras) : rangoBloque(desde, hasta, cifras, " a "));
  }
  return partes.join(", ");
}

/** Valida lo escrito en el buscador del mapa. Devuelve el número o el error del diseño. */
export function leerNumeroBuscado(texto: string, boletos: number, cifras: number): { numero: number } | { error: string } {
  const limpio = texto.trim();
  const error = `Escribe un número entre ${numeroBoleto(0, cifras)} y ${numeroBoleto(boletos - 1, cifras)}.`;
  if (!/^\d+$/.test(limpio) || limpio.length > cifras) return { error };
  const n = Number(limpio);
  if (n < 0 || n >= boletos) return { error };
  return { numero: n };
}

/** Bloque de un nivel que contiene un número. */
export function bloqueDe(numero: number, tamano: number): { desde: number; hasta: number } {
  const desde = Math.floor(numero / tamano) * tamano;
  return { desde, hasta: desde + tamano - 1 };
}

/**
 * Hora a la que se libera un número reservado (diez minutos de reserva). El repositorio no trae
 * la hora de la reserva: se reparte entre uno y nueve minutos después de la hora de la escena.
 */
export function horaLiberacion(numero: number, horaEscena: string): string {
  return sumarMinutos(horaEscena, 1 + (((numero % 10) * 2) % 10));
}

// ---------------------------------------------------------------- Resultado

export interface CifrasResultado {
  /** Cifras del número que no cuentan (en gris). */
  gris: string;
  /** Cifras que cuentan (subrayadas). */
  cuentan: string;
  /** Si la regla usa serie: cifras de la serie que no cuentan y las que cuentan. */
  serie?: { gris: string; cuentan: string };
  /** Número ganador escrito con las cifras del boleto. */
  ganador: string;
}

/** Parte el premio mayor en las cifras que cuentan y las que no, según la regla del tamaño. */
export function partirPremioMayor(numero: string, serie: string | undefined, tamano: TamanoRifa): CifrasResultado {
  const r = tamano.regla;
  if (r.tipo === "ultimas-cifras") {
    const corte = Math.max(0, numero.length - r.cifras);
    return { gris: numero.slice(0, corte), cuentan: numero.slice(corte), ganador: numero.slice(corte) };
  }
  const s = serie ?? "";
  const corteSerie = Math.max(0, s.length - r.cifrasSerie);
  const corteNumero = Math.max(0, numero.length - r.cifrasNumero);
  return {
    gris: numero.slice(0, corteNumero),
    cuentan: numero.slice(corteNumero),
    serie: { gris: s.slice(0, corteSerie), cuentan: s.slice(corteSerie) },
    ganador: s.slice(corteSerie) + numero.slice(corteNumero),
  };
}

/** «Cuentan las últimas tres cifras: 427». */
export function textoCuentan(tamano: TamanoRifa, cuentan: string): string {
  const n = cifrasGanadoras(tamano);
  return `Cuentan las últimas ${cifrasEnPalabras(n)} cifras: ${cuentan}`;
}

/** «Laura Restrepo» → «Laura R.». */
export function nombreParcial(nombre: string): string {
  const [primero, segundo] = nombre.trim().split(/\s+/);
  if (!primero) return "";
  return segundo ? `${primero} ${segundo.charAt(0).toUpperCase()}.` : primero;
}

export const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? nombre;

// ---------------------------------------------------------------- Liquidación

export interface FilaLiquidacion {
  concepto: string;
  formula?: string;
  valor: string;
  /** Fila de total o de neto (Geist 600). */
  fuerte?: boolean;
}

export interface GrupoLiquidacion {
  titulo: string;
  origen?: "ley" | "supuesto";
  /** Lo que el grupo suma al desembolso: se ve con el grupo cerrado. */
  neto: string;
  filas: FilaLiquidacion[];
}

export interface DesgloseLiquidacion {
  grupos: GrupoLiquidacion[];
  /** Origen de la pasarela, que va en su propia fila. */
  origenPasarela: "ley" | "supuesto";
  total: FilaLiquidacion;
  resultado: FilaLiquidacion[];
  poliza: { valor: number; porcentaje: string; origen: "ley" | "supuesto" };
  /** Comprobación: lo que calcula el simulador del paquete con los mismos datos. */
  cuadra: boolean;
}

/**
 * Desglose de R17 a partir de la liquidación del repositorio, la rifa y los porcentajes.
 * Las fórmulas se escriben con los porcentajes que llegan del repositorio.
 */
export function desglosarLiquidacion(l: Liquidacion, rifa: Pick<Rifa, "boletos" | "precio" | "premio">, p: Porcentajes): DesgloseLiquidacion {
  const emitido = totalEmitido(rifa.boletos, rifa.precio);
  const vendidos = Math.round(l.ventas / rifa.precio);
  const derechosPagados = l.derechosAjustados + l.devolucionDerechos;
  const comisionPagada = l.comisionAjustada + l.devolucionComision;
  const menos = (v: number) => formatearPesos(-v);
  const mas = (v: number) => formatearPesos(v, { signo: true });
  const pct = formatearPorcentaje;

  // A-21 · gastos de administración y timbre sobre los derechos: solo si las reglas traen el parámetro.
  const cargosPagados = cargosSobreDerechos(derechosPagados, p);
  const cargosVendido = cargosSobreDerechos(l.derechosAjustados, p);
  const cargos: { titulo: string; origen: "ley" | "supuesto"; pct: number; umbral?: number; pagado: number; vendido: number }[] = [];
  if (p.gastosAdministracion && cargosPagados.gastosAdministracion !== undefined) {
    const { valor, origen } = p.gastosAdministracion;
    cargos.push({ titulo: "Gastos de administración", origen, pct: valor, pagado: cargosPagados.gastosAdministracion, vendido: cargosVendido.gastosAdministracion ?? 0 });
  }
  if (p.timbre && cargosPagados.timbre !== undefined) {
    const { valor, origen, umbral } = p.timbre;
    cargos.push({ titulo: "Impuesto de timbre", origen, pct: valor, umbral, pagado: cargosPagados.timbre, vendido: cargosVendido.timbre ?? 0 });
  }
  const cargosPagadosTotal = cargos.reduce((s, c) => s + c.pagado, 0);
  const devolucionCargos = cargos.reduce((s, c) => s + c.pagado - c.vendido, 0);

  if (l.comisionDescontada !== undefined) {
    // «Verificada por Clover»: no se pagó nada antes; la comisión sale de lo vendido y no hay devoluciones.
    const comision = l.comisionDescontada;
    const queda = l.desembolso - rifa.premio.valor;
    return {
      origenPasarela: p.pasarela.origen,
      grupos: [
        {
          titulo: "Ventas",
          neto: formatearPesos(l.ventas - l.pasarela),
          filas: [
            { concepto: "Boletos vendidos", formula: `${formatearCantidad(vendidos)} × ${formatearPesos(rifa.precio)}`, valor: formatearPesos(l.ventas) },
            { concepto: "Pasarela de pagos", formula: `${pct(p.pasarela.valor)} de lo vendido`, valor: menos(l.pasarela) },
          ],
        },
        {
          titulo: "Comisión de Clover",
          origen: p.comision.origen,
          neto: menos(comision),
          filas: [{ concepto: "Se descuenta de lo vendido", formula: `${pct(p.comision.valor)} de ${formatearPesos(l.ventas)}`, valor: menos(comision) }],
        },
      ],
      total: { concepto: "Desembolso", formula: `${formatearPesos(l.ventas)} ${menos(l.pasarela)} ${menos(comision)}`, valor: formatearPesos(l.desembolso), fuerte: true },
      resultado: [
        { concepto: "Desembolso", valor: formatearPesos(l.desembolso) },
        { concepto: "Valor del premio", formula: rifa.premio.nombre, valor: menos(rifa.premio.valor) },
        { concepto: "Neto después del premio", valor: formatearPesos(queda), fuerte: true },
      ],
      poliza: { valor: 0, porcentaje: pct(p.poliza.valor), origen: p.poliza.origen },
      cuadra: l.desembolso === l.ventas - l.pasarela - comision,
    };
  }

  const poliza = l.adelanto - derechosPagados - comisionPagada - cargosPagadosTotal;
  const neto = l.desembolso - l.adelanto;
  const final = neto - rifa.premio.valor;
  const cuadra =
    l.pasarela === aplicarPorcentaje(l.ventas, p.pasarela.valor) &&
    derechosPagados === aplicarPorcentaje(emitido, p.derechos.valor) &&
    l.derechosAjustados === aplicarPorcentaje(l.ventas, p.derechos.valor) &&
    comisionPagada === aplicarPorcentaje(emitido, p.comision.valor) &&
    l.comisionAjustada === aplicarPorcentaje(l.ventas, p.comision.valor) &&
    l.desembolso === l.ventas - l.pasarela + l.devolucionDerechos + l.devolucionComision + devolucionCargos;
  const sobre = (c: (typeof cargos)[number], derechos: number) =>
    c.umbral !== undefined && derechos <= c.umbral ? `No aplica: los derechos no pasan de ${formatearPesos(c.umbral)}` : `${pct(c.pct)} de ${formatearPesos(derechos)} de derechos`;
  const gruposCargos: GrupoLiquidacion[] = cargos.map((c) => ({
    titulo: c.titulo,
    origen: c.origen,
    neto: mas(c.pagado - c.vendido),
    filas: [
      { concepto: "Pagaste por adelantado", formula: sobre(c, derechosPagados), valor: formatearPesos(c.pagado) },
      { concepto: "Corresponde a lo vendido", formula: sobre(c, l.derechosAjustados), valor: formatearPesos(c.vendido) },
      { concepto: "Te devolvemos", valor: mas(c.pagado - c.vendido) },
    ],
  }));
  // En las fórmulas solo van los cargos que mueven plata (un timbre que no aplica no suma «$ 0»).
  const formulaCargos = cargos.filter((c) => c.pagado !== c.vendido).map((c) => ` ${mas(c.pagado - c.vendido)}`).join("");
  const adelantoCargos = cargos.filter((c) => c.pagado > 0).map((c) => ` + ${c.titulo.toLowerCase()} ${formatearPesos(c.pagado)}`).join("");
  return {
    origenPasarela: p.pasarela.origen,
    grupos: [
      {
        titulo: "Ventas",
        neto: formatearPesos(l.ventas - l.pasarela),
        filas: [
          { concepto: "Boletos vendidos", formula: `${formatearCantidad(vendidos)} × ${formatearPesos(rifa.precio)}`, valor: formatearPesos(l.ventas) },
          { concepto: "Pasarela de pagos", formula: `${pct(p.pasarela.valor)} de lo vendido`, valor: menos(l.pasarela) },
        ],
      },
      {
        titulo: "Derechos de explotación",
        origen: p.derechos.origen,
        neto: mas(l.devolucionDerechos),
        filas: [
          { concepto: "Pagaste por adelantado", formula: `${pct(p.derechos.valor)} de ${formatearPesos(emitido)} emitidos`, valor: formatearPesos(derechosPagados) },
          { concepto: "Corresponden a lo vendido", formula: `${pct(p.derechos.valor)} de ${formatearPesos(l.ventas)}`, valor: formatearPesos(l.derechosAjustados) },
          { concepto: "Te devolvemos", valor: mas(l.devolucionDerechos) },
        ],
      },
      {
        titulo: "Comisión de Clover",
        origen: p.comision.origen,
        neto: mas(l.devolucionComision),
        filas: [
          { concepto: "Pagaste por adelantado", formula: `${pct(p.comision.valor)} de ${formatearPesos(emitido)} emitidos`, valor: formatearPesos(comisionPagada) },
          { concepto: "Corresponde a lo vendido", formula: `${pct(p.comision.valor)} de ${formatearPesos(l.ventas)}`, valor: formatearPesos(l.comisionAjustada) },
          { concepto: "Te devolvemos", valor: mas(l.devolucionComision) },
        ],
      },
      ...gruposCargos,
    ],
    total: {
      concepto: "Desembolso",
      formula: `${formatearPesos(l.ventas)} ${menos(l.pasarela)} ${mas(l.devolucionDerechos)} ${mas(l.devolucionComision)}${formulaCargos}`,
      valor: formatearPesos(l.desembolso),
      fuerte: true,
    },
    resultado: [
      { concepto: "Desembolso", valor: formatearPesos(l.desembolso) },
      {
        concepto: "Pagaste por adelantado",
        formula: `Derechos ${formatearPesos(derechosPagados)} + comisión ${formatearPesos(comisionPagada)}${adelantoCargos} + póliza ${formatearPesos(poliza)}`,
        valor: menos(l.adelanto),
      },
      { concepto: "Neto después de costos", valor: formatearPesos(neto), fuerte: true },
      { concepto: "Valor del premio", formula: rifa.premio.nombre, valor: menos(rifa.premio.valor) },
      { concepto: "Neto después del premio", valor: formatearPesos(final), fuerte: true },
    ],
    poliza: { valor: poliza, porcentaje: pct(p.poliza.valor), origen: p.poliza.origen },
    cuadra,
  };
}

// ---------------------------------------------------------------- Entrega

export interface CamposEntrega {
  fecha: string;
  hora: string;
  lugar: string;
  quien: string;
  telefono: string;
}

export type ErroresEntrega = Partial<Record<keyof CamposEntrega, string>>;

/** Valida la propuesta de entrega (R16, estado pendiente) con los textos del diseño. Sin `limite` (la API no da
 * `plazoEntregaDias`) no se revisa el plazo. */
export function validarPropuesta(c: CamposEntrega, hoy: FechaISO, limite?: FechaISO): ErroresEntrega {
  const e: ErroresEntrega = {};
  const f = leerFecha(c.fecha);
  if (!f || diasEntre(hoy, f) < 0) e.fecha = "Elige una fecha a partir de hoy.";
  else if (limite && diasEntre(f, limite) <= 0) e.fecha = `La fecha debe ser antes del ${formatearFecha(limite)}.`;
  if (!/^\d{2}:\d{2}$/.test(c.hora.trim())) e.hora = "Elige una hora.";
  const lugar = c.lugar.trim();
  if (lugar.length < 12 || !lugar.includes(",") || lugar.split(",").pop()?.trim() === "") e.lugar = "Escribe la dirección completa, con ciudad.";
  if (c.quien.trim().length < 3) e.quien = "Escribe quién va a entregar el premio.";
  if (c.telefono.replace(/\D/g, "").length !== 10) e.telefono = "Escribe un teléfono de 10 cifras.";
  return e;
}

export interface ActaEntrega {
  fotoPremio: boolean;
  tarjeta: boolean;
  firmaEntrega: boolean;
  firmaRecibe: boolean;
  declaracion: boolean;
}

export type FaltaActa = keyof ActaEntrega;

export const TEXTO_FALTA: Record<FaltaActa, string> = {
  fotoPremio: "Agrega la foto del premio entregado.",
  tarjeta: "Agrega la tarjeta de propiedad o el trámite de matrícula.",
  firmaEntrega: "Falta la firma de quien entrega.",
  firmaRecibe: "Falta la firma de quien recibe.",
  declaracion: "Marca la casilla de la declaración jurada.",
};

/** Lo que le falta al acta para registrar la entrega. */
export function faltantesActa(a: ActaEntrega): FaltaActa[] {
  return (Object.keys(TEXTO_FALTA) as FaltaActa[]).filter((k) => !a[k]);
}

/** «Te faltan 2 datos para registrar la entrega.» */
export function resumenFaltantes(n: number): string {
  return n === 1 ? "Te falta 1 dato para registrar la entrega." : `Te faltan ${n} datos para registrar la entrega.`;
}

// ---------------------------------------------------------------- Compartir

/** Texto exacto del mensaje para compartir (R14, «Mensaje de texto»). */
export function mensajeCompartir(d: {
  rifador: string;
  premio: string;
  boletos: number;
  precio: number;
  fechaSorteo: FechaISO;
  horaSorteo: string;
  loteria: string;
  /** TR1: con número aleatorio el sorteo no es «con la lotería» sino en vivo. */
  tipoSorteo?: "loteria" | "aleatorio";
  autorizacion?: string;
  enlace: string;
}): string {
  const empresa = d.rifador.replace(/\s+S\.A\.S\.$/, "");
  const autorizada = d.autorizacion ? ` Rifa autorizada: ${d.autorizacion}.` : "";
  const como = d.tipoSorteo === "aleatorio" ? "con número aleatorio, en vivo" : `con la ${d.loteria}`;
  return `En ${empresa} rifamos una ${d.premio}. ${formatearCantidad(d.boletos)} boletos a ${formatearPesos(d.precio)}. Sorteo el ${formatearFecha(d.fechaSorteo)} a las ${d.horaSorteo} ${como}.${autorizada} Compra tu boleto aquí: ${d.enlace} · Juega con responsabilidad · +18 · Aplican condiciones`;
}

/** Fecha corta de alta: `2025-03` → `03/2025`. */
export function mesAnio(aaaamm: string): string {
  const [a, m] = aaaamm.split("-");
  return `${m}/${a}`;
}

/** Regla en una frase corta para las piezas: «Ganan las últimas tres cifras del premio mayor.» */
export function reglaCorta(tamano: TamanoRifa): string {
  const r = tamano.regla;
  if (r.tipo === "ultimas-cifras") {
    const todas = r.cifras >= tamano.cifras;
    return `Ganan las ${todas ? "" : "últimas "}${cifrasEnPalabras(r.cifras)} cifras del premio mayor.`;
  }
  const serie = r.cifrasSerie === 1 ? "la última cifra de la serie" : `las últimas ${cifrasEnPalabras(r.cifrasSerie)} cifras de la serie`;
  return `Gana el número que forman ${serie} y las ${cifrasEnPalabras(r.cifrasNumero)} cifras del premio mayor.`;
}

/** TR1: con número aleatorio ganan las últimas cifras del número al azar, tantas como las que deciden el ganador. */
export function reglaCortaAleatorio(tamano: TamanoRifa): string {
  return `Ganan las últimas ${cifrasEnPalabras(cifrasGanadoras(tamano))} cifras del número al azar.`;
}

/** Lee `?variante=` entre las permitidas; si no viene o no es válida, `porDefecto`. */
export function elegirVariante<T extends string>(valor: string | string[] | undefined, permitidas: readonly T[], porDefecto: T): T {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return (permitidas as readonly string[]).includes(v ?? "") ? (v as T) : porDefecto;
}
