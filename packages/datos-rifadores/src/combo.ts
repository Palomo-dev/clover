/** Combos: cómo se nombra, se colorea y se cuenta cada premio. Las reglas y los topes salen de las reglas o del plan. */
import { formatearFecha, formatearPesos } from './formato';
import { enumerar as unirNombres } from './lugar';
import type { BorradorRifa, DatosPapel, DatosPremio, PlanPremios, PremioCombo, PruebaPremio, ReglasRifa, TipoPruebaPremio } from './tipos';

/** «apartamento, carro y moto», sin recortar. */
export const unir = (t: readonly string[]) => unirNombres(t, 9);


type Nombrable = Pick<PremioCombo, 'nombre' | 'categoria' | 'tipo'>;

export const TOPES_COMBO = { minimo: 2, maximo: 5 } as const;
export const topesCombo = (reglas: Pick<ReglasRifa, 'combo'> | null | undefined, plan?: PlanPremios) => (plan ? { minimo: plan.minimo, maximo: plan.maximo } : (reglas?.combo ?? TOPES_COMBO));

const VIVIENDAS = ['apartamento', 'apartaestudio', 'casa', 'finca', 'lote', 'cabaña'];
const COSAS = ['nevera', 'televisor', 'lavadora', 'secadora', 'estufa', 'horno', 'computador', 'portátil', 'tableta', 'consola', 'bicicleta', 'patineta', 'cámara', 'guitarra', 'sofá', 'sala', 'cama', 'viaje', 'celular'];
const FEMENINAS = ['moto', 'casa', 'finca', 'cabaña', 'vivienda', 'nevera', 'lavadora', 'secadora', 'estufa', 'tableta', 'consola', 'bicicleta', 'patineta', 'cámara', 'guitarra', 'sala', 'cama'];

/** «apartamento», «carro», «moto», «nevera»: cómo se nombra el premio dentro de una frase. */
export function nombreCorto(p: Nombrable): string {
  const primera = p.nombre.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (p.tipo === 'vivienda') return VIVIENDAS.includes(primera) ? primera : 'vivienda';
  if (/moto/i.test(p.categoria)) return 'moto';
  if (/carro|veh/i.test(p.categoria)) return 'carro';
  if (COSAS.includes(primera)) return primera;
  if (/celular/i.test(p.categoria)) return 'celular';
  if (/viaje/i.test(p.categoria)) return 'viaje';
  return 'premio';
}
export const enMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const esFemenino = (p: Nombrable) => FEMENINAS.includes(nombreCorto(p));
/** «el carro», «la moto». */
export const conArticulo = (p: Nombrable) => `${esFemenino(p) ? 'la' : 'el'} ${nombreCorto(p)}`;
/** «del carro», «de la moto». */
export const deEse = (p: Nombrable) => (esFemenino(p) ? `de la ${nombreCorto(p)}` : `del ${nombreCorto(p)}`);

/** El color de cada premio es el mismo en todas partes: pino, trébol, menta o negro. */
export function tonoPremio(p: Nombrable): 'menta' | 'pino' | 'tinta' | 'trebol' {
  if (p.tipo === 'vivienda') return 'pino';
  const corto = nombreCorto(p);
  if (corto === 'carro') return 'trebol';
  if (corto === 'televisor' || corto === 'viaje') return 'pino';
  if (corto === 'celular' || corto === 'consola') return 'tinta';
  return 'menta';
}

/** Días para entregarlo desde que Clover verifica a quien ganó. */
export const plazoDe = (p: Pick<PremioCombo, 'tipo' | 'plazoDias'>) => p.plazoDias ?? (p.tipo === 'vivienda' ? 90 : 30);
/** «30 y 90 días». */
export const plazosDe = (premios: readonly PremioCombo[]) => `${unir([...new Set(premios.map(plazoDe))].sort((a, b) => a - b).map(String))} días`;

/** «Nuevo, blanco», o lo que diga el servidor. */
export function detalleDe(p: PremioCombo): string {
  const d = p.datos;
  if (p.tipo === 'vivienda') return p.detalle ?? '';
  const nuevo = d?.nuevo === false ? (esFemenino(p) ? 'Usada' : 'Usado') : esFemenino(p) ? 'Nueva' : 'Nuevo';
  return d?.color ? `${nuevo}, ${d.color.toLowerCase()}` : (p.detalle ?? nuevo);
}
/** «Con matrícula y SOAT del primer año». */
export function incluyeDe(d: DatosPremio | undefined): string {
  const i = d?.incluye ?? [];
  const partes = [i.includes('matricula') ? 'matrícula' : '', i.includes('soat') ? 'SOAT del primer año' : '', i.includes('impuesto_rodamiento') ? 'impuesto de rodamiento' : ''].filter(Boolean);
  return partes.length ? `Con ${unir(partes)}` : '';
}

/** Lo que falta por escribir de un premio, sin contar sus papeles. */
export function faltaEnPremio(p: PremioCombo): string | null {
  if (!p.nombre.trim()) return 'Falta el nombre';
  if (!p.valor) return 'Falta el valor';
  if (p.fotosRef.length < 3) return 'Faltan fotos';
  if (p.datos?.nuevo === false) return 'Debe ser nuevo';
  if (p.tipo === 'vivienda') {
    const d = p.datos ?? {};
    if (!d.area_m2 || !d.barrio || !d.ciudad || !d.matricula_inmobiliaria) return 'Faltan datos de la vivienda';
    if (!d.sin_deudas) return 'Confirma que no tiene deudas';
  }
  return null;
}

/** «Barrio Niquía, Bello» ↔ barrio y ciudad por aparte. */
export const textoSitio = (d: DatosPremio | undefined) => (d?.barrio ? `Barrio ${d.barrio}${d.ciudad ? `, ${d.ciudad}` : ''}` : (d?.ciudad ?? ''));
export function leerSitio(t: string): Pick<DatosPremio, 'barrio' | 'ciudad'> {
  const [barrio = '', ...resto] = t.split(',').map((x) => x.trim());
  const ciudad = resto.join(', ');
  const limpio = barrio.replace(/^barrio\s+/i, '');
  return { ...(limpio ? { barrio: limpio } : {}), ...(ciudad ? { ciudad } : {}) };
}

export interface ArregloCombo {
  clave: 'precio' | 'premio' | 'boletos';
  titulo: string;
  detalle: string;
  valor: number;
}

/** Cómo se arregla un combo que no llega al mínimo: con el precio y la cantidad que se están escribiendo. */
export function arreglosCombo({ suma, premios, maximo, boletos, precio, minimoPct, tamanos }: { suma: number; premios: number; maximo: number; boletos: number; precio: number; minimoPct: number; tamanos: readonly { boletos: number; texto: string }[] }): ArregloCombo[] {
  const exige = Math.ceil((boletos * precio * minimoPct) / 100);
  if (!suma || suma >= exige) return [];
  const tope = Math.floor((suma * 100) / minimoPct / boletos / 100) * 100;
  const menos = [...tamanos].sort((a, b) => b.boletos - a.boletos).find((t) => t.boletos < boletos && suma * 100 >= t.boletos * precio * minimoPct);
  return [
    ...(tope > 0 ? [{ clave: 'precio' as const, titulo: `Bajar el boleto a ${formatearPesos(tope)}`, detalle: 'Es el máximo para este combo', valor: tope }] : []),
    ...(premios < maximo ? [{ clave: 'premio' as const, titulo: 'Agregar otro premio', detalle: `Que valga ${formatearPesos(exige - suma)} o más`, valor: exige - suma }] : []),
    ...(menos ? [{ clave: 'boletos' as const, titulo: 'Menos boletos', detalle: `Con ${menos.texto} cumples de sobra`, valor: menos.boletos }] : []),
  ];
}

/** «Del carro y la moto». */
export function deLos(premios: readonly PremioCombo[]): string {
  const t = premios.map((p, i) => (i === 0 ? deEse(p) : deEse(p).replace(/^del /, 'el ').replace(/^de la /, 'la ')));
  const frase = unir(t);
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}


// ---- Un premio del combo

const FOTOS_MINIMAS = 3;
const leerPesos = (t: string): number => Number(t.replace(/\D/g, '')) || 0;

export type ClasePremio = PremioCombo['tipo'];
export const claseDe = (categoria: string): ClasePremio => (/casa|apart|vivienda|inmueble|lote/i.test(categoria) ? 'vivienda' : /moto|carro|veh/i.test(categoria) ? 'vehiculo' : 'articulo');

export interface FichaPremio {
  nombre: string;
  valor: number;
  color: string;
  estado: '' | 'nuevo' | 'usado';
  descripcion: string;
  incluye: NonNullable<DatosPremio['incluye']>;
  area: string;
  habitaciones: string;
  sitio: string;
  matricula: string;
  sinDeudas: boolean;
  sinAdministracion: boolean;
}

export const fichaDe = (p: PremioCombo | null): FichaPremio => {
  const d = p?.datos;
  return {
    nombre: p?.nombre ?? '',
    valor: p?.valor ?? 0,
    color: d?.color ?? '',
    estado: d?.nuevo === false ? 'usado' : p ? 'nuevo' : '',
    descripcion: p?.descripcion ?? '',
    incluye: d?.incluye ?? [],
    area: d?.area_m2 ? String(d.area_m2) : '',
    habitaciones: d?.habitaciones === undefined ? '' : String(d.habitaciones),
    sitio: textoSitio(d),
    matricula: d?.matricula_inmobiliaria ?? '',
    sinDeudas: !!d?.sin_deudas,
    sinAdministracion: !!d?.sin_administracion,
  };
};

export type CampoFicha = 'nombre' | 'color' | 'estado' | 'area' | 'habitaciones' | 'sitio' | 'matricula' | 'descripcion' | 'valor' | 'deudas' | 'fotos';
export type ErroresPremio = Partial<Record<CampoFicha, string>>;

export function revisarPremio(f: FichaPremio, clase: ClasePremio, fotos: number, subiendo: boolean): ErroresPremio {
  const e: ErroresPremio = {};
  if (!f.nombre.trim()) e.nombre = 'Escribe el nombre del premio.';
  if (clase === 'vivienda') {
    const { barrio, ciudad } = leerSitio(f.sitio);
    if (!Number(f.area.replace(',', '.'))) e.area = 'Escribe el área.';
    if (!/lote/i.test(f.nombre) && !/^\d+$/.test(f.habitaciones.trim())) e.habitaciones = 'Escribe cuántas tiene.';
    if (!barrio || !ciudad) e.sitio = 'Escribe el barrio y la ciudad, separados por una coma.';
    if (!f.matricula.trim()) e.matricula = 'Escribe la matrícula inmobiliaria.';
    if (!f.sinDeudas) e.deudas = 'Solo se rifan viviendas sin deudas ni embargos.';
  } else {
    if (clase === 'vehiculo' && !f.color.trim()) e.color = 'Escribe el color.';
    if (!f.estado) e.estado = 'Elige el estado.';
    else if (f.estado === 'usado') e.estado = 'Debe ser nuevo.';
    if (clase === 'articulo' && !f.descripcion.trim()) e.descripcion = 'Cuenta qué incluye el premio.';
  }
  if (!f.valor) e.valor = clase === 'vivienda' ? 'Escribe el valor del avalúo.' : 'Escribe el valor de la factura.';
  if (subiendo) e.fotos = 'Espera a que terminen de subir las fotos.';
  else if (fotos < FOTOS_MINIMAS) e.fotos = `Agrega al menos ${FOTOS_MINIMAS} fotos.${fotos ? ` Llevas ${fotos}.` : ''}`;
  return e;
}

export function datosDeFicha(f: FichaPremio, clase: ClasePremio): DatosPremio {
  if (clase === 'vivienda') {
    const cuartos = f.habitaciones.trim();
    return { area_m2: Number(f.area.replace(',', '.')), ...(cuartos ? { habitaciones: Number(cuartos) } : {}), ...leerSitio(f.sitio), matricula_inmobiliaria: f.matricula.trim(), sin_deudas: f.sinDeudas, sin_administracion: f.sinAdministracion };
  }
  return { nuevo: f.estado === 'nuevo', ...(f.color.trim() ? { color: f.color.trim() } : {}), ...(clase === 'vehiculo' ? { incluye: f.incluye } : {}) };
}

/** Lo que puede traer un vehículo. */
export const INCLUYE_VEHICULO: [NonNullable<DatosPremio['incluye']>[number], string][] = [
  ['matricula', 'Matrícula a nombre de quien gane.'],
  ['soat', 'SOAT del primer año.'],
  ['impuesto_rodamiento', 'Impuesto de rodamiento del primer año.'],
];

/** «La moto», «El carro», «El apartamento», o la categoría cuando no hay una palabra mejor. */
export function tituloPremio(p: Pick<PremioCombo, 'nombre' | 'categoria' | 'tipo'>): string {
  const corto = nombreCorto(p);
  if (corto === 'vivienda') return 'La vivienda';
  if (corto === 'premio') return p.categoria || 'El premio';
  return `${['moto', 'casa', 'finca', 'cabaña', 'nevera', 'lavadora', 'estufa'].includes(corto) ? 'La' : 'El'} ${corto}`;
}


// ---- Los papeles de un premio

const CORTO: Record<TipoPruebaPremio, string> = { factura: 'factura', serial: 'serial', propiedad: 'propiedad', tradicion: 'certificado de tradición', avaluo: 'avalúo', paz_y_salvo: 'paz y salvo' };
export const LARGO_CHASIS = 17;
export const papelCorto = (p: PremioCombo, t: TipoPruebaPremio) => (t === 'serial' && p.tipo === 'vehiculo' ? 'chasis' : CORTO[t]);

/** «Falta el paz y salvo», «Factura y chasis». */
export function resumenPapeles(p: PremioCombo): string {
  const faltan = p.pruebas.filter((x) => !x.lista);
  if (faltan.length) return `${faltan.length === 1 ? 'Falta' : 'Faltan'} ${unir(faltan.map((x) => `${x.tipo === 'factura' ? 'la' : 'el'} ${papelCorto(p, x.tipo)}`))}`;
  return enMayuscula(unir(p.pruebas.map((x) => papelCorto(p, x.tipo))));
}
export const papelesListos = (p: PremioCombo) => p.pruebas.every((x) => x.lista);

/** Un papel del premio mientras se llena. `A`: cómo guarda cada app el archivo elegido. */
export interface PapelPremio<A> {
  archivo: A | null;
  /** Lo escrito: fecha, valor, registro, chasis o serial. */
  texto: Record<string, string>;
  cubre: string[];
  limpio: boolean;
  cambio: boolean;
}

const aTexto = (d: DatosPapel | undefined, k: string) => (d?.[k] === undefined ? '' : String(d[k]));
const fechaTexto = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? formatearFecha(iso) : iso);
/** «DD/MM/AAAA» → «AAAA-MM-DD», o `null` si no existe. */
export const leerFechaEscrita = (t: string): string | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return Number.isNaN(Date.parse(iso)) || new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso ? null : iso;
};
/** Una fecha que se escribe: pone las barras sola. */
export const conBarras = (t: string) => {
  const n = t.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
};

/** Lo que ya se había guardado de un papel. `archivo` lo arma cada app. */
export const papelDe = <A>(x: PruebaPremio, p: PremioCombo, archivo: A | null): PapelPremio<A> => ({
  archivo,
  texto: {
    fecha: fechaTexto(aTexto(x.datos, 'fecha')),
    valor: aTexto(x.datos, 'valor') || (x.tipo === 'avaluo' ? '' : String(p.valor || '')),
    registro: aTexto(x.datos, 'registro_avaluador'),
    numero: aTexto(x.datos, 'vin') || aTexto(x.datos, 'serial') || aTexto(x.datos, 'imei'),
  },
  cubre: Array.isArray(x.datos?.cubre) ? x.datos.cubre : ['administracion', 'predial'],
  limpio: x.datos?.sin_limitaciones === true || (x.lista && x.tipo === 'tradicion'),
  cambio: false,
});

export type ErroresPapel = Partial<Record<TipoPruebaPremio | 'numero' | 'fecha-tradicion' | 'fecha-avaluo' | 'valor' | 'registro' | 'limpio' | 'cubre', string>>;

/** Lo que se manda con cada papel, con las claves del contrato. */
export function datosDelPapel(tipo: TipoPruebaPremio, papel: Pick<PapelPremio<unknown>, 'texto' | 'cubre' | 'limpio'>, p: Pick<PremioCombo, 'tipo' | 'categoria'>): DatosPapel | undefined {
  const { texto } = papel;
  if (tipo === 'serial') return p.tipo === 'vehiculo' ? { vin: texto.numero ?? '' } : /celular/i.test(p.categoria) ? { imei: texto.numero ?? '' } : { serial: texto.numero ?? '' };
  if (tipo === 'tradicion') return { fecha: leerFechaEscrita(texto.fecha ?? '') ?? '', sin_limitaciones: papel.limpio };
  if (tipo === 'avaluo') return { fecha: leerFechaEscrita(texto.fecha ?? '') ?? '', valor: leerPesos(texto.valor ?? '') ?? 0, ...(texto.registro?.trim() ? { registro_avaluador: texto.registro.trim() } : {}) };
  if (tipo === 'paz_y_salvo') return { cubre: papel.cubre };
  return undefined;
}


/** Lo que está mal en los papeles: lo que no tiene archivo se puede dejar para después; lo que se subió va con sus datos. */
export function revisarPapeles(premio: PremioCombo, papeles: Partial<Record<TipoPruebaPremio, PapelPremio<{ subiendo?: boolean | undefined; error?: string | undefined }>>>, hoy: string | null): ErroresPapel {
  const vehiculo = premio.tipo === 'vehiculo';
  const e: ErroresPapel = {};
  for (const { tipo } of premio.pruebas) {
    const x = papeles[tipo];
    if (!x?.archivo) {
      if (tipo === 'serial' && x?.cambio && x.texto.numero) e.serial = vehiculo ? 'Agrega la foto del chasis.' : 'Agrega la foto del serial.';
      continue;
    }
    if (x.archivo.subiendo) e[tipo] = 'Espera a que termine de subir el archivo.';
    if (x.archivo.error) e[tipo] = x.archivo.error;
    const numero = x.texto.numero ?? '';
    if (tipo === 'serial' && !numero.trim()) e.numero = vehiculo ? 'Escribe el número de chasis.' : 'Escribe el serial.';
    else if (tipo === 'serial' && vehiculo && numero.length !== LARGO_CHASIS) e.numero = `El chasis tiene ${LARGO_CHASIS} caracteres. Van ${numero.length}.`;
    if ((tipo === 'tradicion' || tipo === 'avaluo') && x.cambio) {
      const iso = leerFechaEscrita(x.texto.fecha ?? '');
      const k = `fecha-${tipo}` as const;
      if (!iso) e[k] = 'Escribe la fecha del documento: DD/MM/AAAA.';
      else if (hoy && iso > hoy) e[k] = 'La fecha del documento no puede ser futura.';
    }
    if (tipo === 'tradicion' && x.cambio && !x.limpio) e.limpio = 'Un inmueble con hipoteca, embargo u otra limitación no se puede rifar.';
    if (tipo === 'avaluo' && x.cambio) {
      const valor = leerPesos(x.texto.valor ?? '') ?? 0;
      if (!valor) e.valor = 'Escribe el valor que dice el avalúo.';
      else if (valor !== premio.valor) e.valor = `El avalúo dice ${formatearPesos(valor)} y escribiste ${formatearPesos(premio.valor)}. Deben ser iguales.`;
      if (!x.texto.registro?.trim()) e.registro = 'Escribe el registro del avaluador.';
    }
    if (tipo === 'paz_y_salvo' && !x.cubre.length) e.cubre = 'Marca de qué es este paz y salvo.';
  }
  return e;
}

/** El borrador con el plan de premios que respondió el repositorio: la suma y la portada mandan en el premio. */
export function conPlan(b: BorradorRifa, plan: PlanPremios): BorradorRifa {
  const { combo: _antes, ...resto } = b;
  const primero = plan.premios[0];
  if (!plan.esCombo) {
    if (!_antes) return resto;
    // De combo a un solo premio: queda el que había.
    const fotos = primero?.fotosRef ?? [];
    return {
      ...resto,
      premio: {
        tieneVideo: resto.premio.tieneVideo ?? false,
        ...(resto.premio.videoRef ? { videoRef: resto.premio.videoRef } : {}),
        fotos: fotos.length,
        fotosRef: fotos,
        ...(primero ? { nombre: primero.nombre, categoria: primero.categoria, ...(primero.valor ? { valor: primero.valor } : {}), ...(primero.descripcion ? { descripcion: primero.descripcion } : {}) } : {}),
      },
    };
  }
  const { nombre: _n, valor: _v, categoria: _c, ...premio } = resto.premio;
  return {
    ...resto,
    combo: plan,
    premio: { ...premio, ...(plan.nombre ? { nombre: plan.nombre } : {}), ...(plan.suma ? { valor: plan.suma } : {}), ...(primero ? { categoria: primero.categoria } : {}) },
    ...(resto.poliza?.modo === 'aliada' ? { poliza: { ...resto.poliza, valorAsegurado: plan.suma } } : {}),
  };
}
