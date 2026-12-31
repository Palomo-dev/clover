/** Combos de ejemplo: los premios se guardan en memoria, con las mismas reglas y los mismos textos del servidor. */
import { formatearCantidad, formatearPesos } from '../formato';
import { enumerar } from '../lugar';
import { ErrorRepositorio } from '../repositorio';
import type { DatosPapel, DatosPremio, NuevoPremioCombo, PlanPremios, PremioCombo, PruebaPremio, TipoPruebaPremio } from '../tipos';

const MINIMO = 2;
const MAXIMO = 5;

const PRUEBAS: Record<PremioCombo['tipo'], [TipoPruebaPremio, string][]> = {
  vivienda: [['tradicion', 'Certificado de tradición y libertad'], ['avaluo', 'Avalúo'], ['paz_y_salvo', 'Paz y salvo']],
  vehiculo: [['factura', 'Factura'], ['serial', 'Número de chasis']],
  articulo: [['factura', 'Factura'], ['serial', 'Serial']],
};

const tipoDe = (categoria: string): PremioCombo['tipo'] =>
  /casa|apart|vivienda|inmueble|lote/i.test(categoria) ? 'vivienda' : /moto|carro|veh/i.test(categoria) ? 'vehiculo' : 'articulo';

const pruebasDe = (tipo: PremioCombo['tipo'], ya: PruebaPremio[] = []): PruebaPremio[] =>
  PRUEBAS[tipo].map(([t, nombre]) => ya.find((p) => p.tipo === t) ?? { tipo: t, nombre, lista: false });

const error = (codigoApi: string, mensaje: string) => new ErrorRepositorio('invalido', mensaje, codigoApi);

/** «48 m² · 2 habitaciones» o «Nuevo, blanco», como el servidor. */
export function detallePremio(tipo: PremioCombo['tipo'], categoria: string, d: DatosPremio | undefined): string | undefined {
  if (!d) return undefined;
  if (tipo === 'vivienda') {
    const partes = [d.area_m2 ? `${d.area_m2} m²` : '', d.habitaciones ? `${d.habitaciones} ${d.habitaciones === 1 ? 'habitación' : 'habitaciones'}` : ''].filter(Boolean);
    return partes.join(' · ') || undefined;
  }
  const nuevo = /moto/i.test(categoria) ? 'Nueva' : 'Nuevo';
  const con = [d.incluye?.includes('matricula') ? 'matrícula' : '', d.incluye?.includes('soat') ? 'SOAT' : ''].filter(Boolean);
  return con.length ? `${nuevo}, con ${enumerar(con)}` : d.color ? `${nuevo}, ${d.color.toLowerCase()}` : nuevo;
}

/** «apartamento», «carro», «moto»: cómo se nombra un premio dentro de una frase. */
export function nombreCortoPremio(p: Pick<PremioCombo, 'nombre' | 'categoria' | 'tipo'>): string {
  const primera = p.nombre.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (p.tipo === 'vivienda') return ['apartamento', 'casa', 'lote', 'apartaestudio'].includes(primera) ? primera : 'vivienda';
  if (/moto/i.test(p.categoria)) return 'moto';
  if (/carro/i.test(p.categoria)) return 'carro';
  if (/celular/i.test(p.categoria)) return 'celular';
  return p.nombre.trim().toLowerCase();
}

const nombreCombo = (premios: PremioCombo[]): string => {
  const largo = `Combo: ${enumerar(premios.map(nombreCortoPremio), MAXIMO)}`;
  return largo.length > 60 ? `Combo de ${premios.length} premios` : largo;
};

/** Con qué números se arma la rifa: de ahí salen los arreglos cuando los premios no llegan al mínimo. */
export interface NumerosCombo {
  boletos?: number | undefined;
  precio?: number | undefined;
}

export interface CombosEjemplo {
  /** `actual` es el premio ya escrito en el borrador: pasa a ser la portada, como en el servidor. */
  cambiarModo: (rifaId: string, esCombo: boolean, actual?: NuevoPremioCombo) => PlanPremios;
  agregar: (rifaId: string, premio: NuevoPremioCombo) => PlanPremios;
  guardar: (rifaId: string, premioId: string, cambios: NuevoPremioCombo) => PlanPremios;
  quitar: (rifaId: string, premioId: string) => PlanPremios;
  ordenar: (rifaId: string, ids: string[]) => PlanPremios;
  prueba: (rifaId: string, premioId: string, prueba: { tipo: TipoPruebaPremio; archivo: string; datos?: DatosPapel }) => PlanPremios;
  gastos: (rifaId: string, quienPaga: 'rifador' | 'ganador') => PlanPremios;
  /** El nombre que escribió el rifador; vacío = vuelve al automático. */
  nombrar: (rifaId: string, nombre: string | undefined) => void;
  /** El plan guardado de una rifa, solo si es combo. */
  de: (rifaId: string, numeros?: NumerosCombo) => PlanPremios | undefined;
}

export interface OpcionesCombos {
  /** Porcentaje mínimo en premios. */
  minimo?: number;
  tamanos?: readonly number[];
  /** Planes ya armados, por id de rifa. */
  semillas?: Readonly<Record<string, PlanPremios>>;
}

export function crearCombosEjemplo(nuevoId: (prefijo: string) => string, { minimo = 30, tamanos = [], semillas = {} }: OpcionesCombos = {}): CombosEjemplo {
  const planes = new Map<string, PlanPremios>();
  const nombres = new Map<string, string>();

  const plan = (rifaId: string): PlanPremios => {
    let p = planes.get(rifaId);
    if (!p) {
      const semilla = semillas[rifaId];
      p = semilla ? (JSON.parse(JSON.stringify(semilla)) as PlanPremios) : { esCombo: false, minimo: MINIMO, maximo: MAXIMO, suma: 0, premios: [], arreglos: [] };
      planes.set(rifaId, p);
    }
    return p;
  };
  const uno = (p: PlanPremios, id: string): PremioCombo => {
    const premio = p.premios.find((x) => x.id === id);
    if (!premio) throw new ErrorRepositorio('no-encontrado', 'No encontramos ese premio.');
    return premio;
  };
  /** Lo mismo que calcula el servidor: bajar el precio, sumar un premio o vender menos boletos. */
  const arreglos = (p: PlanPremios, { boletos, precio }: NumerosCombo): PlanPremios['arreglos'] => {
    if (!boletos || !precio || !p.suma) return [];
    const exige = Math.round((boletos * precio * minimo) / 100);
    if (p.suma >= exige) return [];
    const precioMaximo = Math.floor((p.suma * 100) / minimo / boletos / 100) * 100;
    const menos = [...tamanos].sort((a, b) => b - a).find((n) => n < boletos && p.suma * 100 >= n * precio * minimo);
    return [
      ...(precioMaximo > 0 ? [{ clave: 'bajar_precio' as const, texto: `Baja el boleto a ${formatearPesos(precioMaximo)} o menos.`, valor: precioMaximo }] : []),
      ...(p.premios.length < MAXIMO ? [{ clave: 'agregar_premio' as const, texto: `Agrega un premio de ${formatearPesos(exige - p.suma)} o más.`, valor: exige - p.suma }] : []),
      ...(menos ? [{ clave: 'menos_boletos' as const, texto: `Vende ${formatearCantidad(menos)} boletos.`, valor: menos }] : []),
    ];
  };
  /** Vuelve a contar lo que depende de la lista y devuelve una copia. */
  const cerrar = (rifaId: string, p: PlanPremios, numeros: NumerosCombo = {}): PlanPremios => {
    p.premios.forEach((x, i) => {
      x.orden = i + 1;
      const listas = x.pruebas.filter((y) => y.lista).length;
      const falta = x.pruebas.find((y) => !y.lista);
      const detalle = detallePremio(x.tipo, x.categoria, x.datos);
      if (detalle) x.detalle = detalle;
      else delete x.detalle;
      x.listo = !falta && !!x.nombre && x.valor > 0;
      x.pruebasTexto = !falta ? 'Listo' : x.pruebas.length - listas === 1 ? `Falta ${falta.tipo === 'factura' ? 'la' : 'el'} ${falta.nombre.toLowerCase()}` : `${listas} de ${x.pruebas.length}`;
      x.plazoDias = x.tipo === 'vivienda' ? 90 : 30;
    });
    const n = p.premios.length;
    p.suma = p.premios.reduce((s, x) => s + x.valor, 0);
    p.sumaTexto = `${n} ${n === 1 ? 'premio' : 'premios'} por ${formatearPesos(p.suma)}`;
    p.listosTexto = `${p.premios.filter((x) => x.listo).length} de ${n} ${n === 1 ? 'premio' : 'premios'} con todo listo`;
    const nombre = nombres.get(rifaId) ?? (n ? nombreCombo(p.premios) : '');
    if (nombre) p.nombre = nombre;
    else delete p.nombre;
    const quien = p.gastos?.quienPaga;
    p.gastos = {
      ...(quien ? { quienPaga: quien, texto: `Los paga ${quien === 'rifador' ? 'el rifador' : 'quien gane'}: escritura, registro, traspasos e impuesto del premio.` } : {}),
      impuesto: Math.round(p.suma * 0.2),
      nota: 'El porcentaje es una referencia. Confírmalo con tu contador.',
    };
    p.arreglos = arreglos(p, numeros);
    return JSON.parse(JSON.stringify(p)) as PlanPremios;
  };
  const aplicar = (premio: PremioCombo, c: NuevoPremioCombo) => {
    if (c.valor !== undefined && c.valor < 0) throw error('VALOR_PREMIO_INVALIDO', 'El valor del premio debe ser mayor que $ 0.');
    if (/\b(efectivo|dinero|plata)\b/i.test(c.nombre ?? '')) throw error('PREMIO_EN_DINERO', 'El premio no puede ser dinero. Elige un bien.');
    if (c.nombre !== undefined) premio.nombre = c.nombre;
    if (c.descripcion !== undefined) premio.descripcion = c.descripcion;
    if (c.valor !== undefined) premio.valor = c.valor;
    if (c.fotosRef) premio.fotosRef = c.fotosRef;
    if (c.datos) premio.datos = { ...premio.datos, ...c.datos };
    if (c.categoria !== undefined) {
      premio.categoria = c.categoria;
      premio.tipo = tipoDe(c.categoria);
      premio.pruebas = pruebasDe(premio.tipo, premio.pruebas);
    }
  };
  const editable = (premio: PremioCombo) => {
    if (!premio.puedeEditar) throw error('PREMIO_YA_APROBADO', 'Este premio ya quedó aprobado: no se cambia.');
    return premio;
  };

  const sumar = (p: PlanPremios, datos: NuevoPremioCombo) => {
    const premio: PremioCombo = {
      id: nuevoId('PR'),
      orden: p.premios.length + 1,
      nombre: '',
      categoria: '',
      valor: 0,
      tipo: 'articulo',
      fotosRef: [],
      pruebas: pruebasDe('articulo'),
      pruebasTexto: '',
      listo: false,
      estado: 'por revisar',
      puedeEditar: true,
    };
    aplicar(premio, datos);
    p.premios.push(premio);
  };

  return {
    cambiarModo: (rifaId, esCombo, actual) => {
      const p = plan(rifaId);
      if (!esCombo && p.premios.length > 1) throw error('COMBO_CON_VARIOS_PREMIOS', `Este combo tiene ${p.premios.length} premios. Quita los demás y deja uno solo.`);
      p.esCombo = esCombo;
      if (esCombo && !p.premios.length && actual?.nombre) sumar(p, actual);
      return cerrar(rifaId, p);
    },
    agregar: (rifaId, datos) => {
      const p = plan(rifaId);
      if (!p.esCombo) throw error('RIFA_NO_ES_COMBO', 'Esta rifa es de un solo premio. Cámbiala a combo para agregar otros.');
      if (p.premios.length >= MAXIMO) throw error('COMBO_LLENO', `Llegaste a los ${MAXIMO} premios, el máximo.`);
      sumar(p, datos);
      return cerrar(rifaId, p);
    },
    guardar: (rifaId, premioId, cambios) => {
      const p = plan(rifaId);
      aplicar(editable(uno(p, premioId)), cambios);
      return cerrar(rifaId, p);
    },
    quitar: (rifaId, premioId) => {
      const p = plan(rifaId);
      editable(uno(p, premioId));
      p.premios = p.premios.filter((x) => x.id !== premioId);
      return cerrar(rifaId, p);
    },
    ordenar: (rifaId, ids) => {
      const p = plan(rifaId);
      if (ids.length !== p.premios.length || new Set(ids).size !== ids.length) throw error('ORDEN_INVALIDO', 'Manda todos los premios, cada uno una vez.');
      p.premios = ids.map((id) => uno(p, id));
      return cerrar(rifaId, p);
    },
    prueba: (rifaId, premioId, { tipo, archivo, datos }) => {
      const p = plan(rifaId);
      const premio = editable(uno(p, premioId));
      const prueba = premio.pruebas.find((x) => x.tipo === tipo);
      if (!prueba) throw error('PAPEL_NO_APLICA', 'Ese papel no va con este premio.');
      if (tipo === 'serial' && premio.tipo === 'vehiculo' && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(String(datos?.vin ?? ''))) {
        throw error('VIN_INVALIDO', 'El número de chasis tiene 17 letras y números, sin I, O ni Q.');
      }
      if ((tipo === 'tradicion' || tipo === 'avaluo') && !datos?.fecha) throw error('FALTA_FECHA_PAPEL', 'Escribe la fecha del documento, como aparece en él.');
      if (tipo === 'avaluo' && !datos?.valor) throw error('FALTA_VALOR_AVALUO', 'Escribe el valor que dice el avalúo, en pesos.');
      // Los paz y salvos de administración y del predial pueden venir en archivos distintos.
      const lista = (x: unknown) => (Array.isArray(x) ? (x as string[]) : []);
      const cubre = tipo === 'paz_y_salvo' ? [...new Set([...lista(prueba.datos?.cubre), ...(lista(datos?.cubre).length ? lista(datos?.cubre) : ['administracion', 'predial'])])] : [];
      const completo = tipo !== 'paz_y_salvo' || (premio.datos?.sin_administracion ? ['predial'] : ['administracion', 'predial']).every((c) => cubre.includes(c));
      Object.assign(prueba, { lista: completo, archivo, ...(datos || cubre.length ? { datos: { ...datos, ...(cubre.length ? { cubre } : {}) } } : {}) });
      // Lo corregido vuelve a la revisión.
      if (premio.estado === 'devuelto') {
        premio.estado = 'por revisar';
        delete premio.observacion;
      }
      return cerrar(rifaId, p);
    },
    gastos: (rifaId, quienPaga) => {
      const p = plan(rifaId);
      p.gastos = { quienPaga, impuesto: 0 };
      return cerrar(rifaId, p);
    },
    nombrar: (rifaId, nombre) => {
      if (!plan(rifaId).esCombo) return;
      const automatico = plan(rifaId).premios.length ? nombreCombo(plan(rifaId).premios) : '';
      if (nombre?.trim() && nombre.trim() !== automatico) nombres.set(rifaId, nombre.trim());
      else nombres.delete(rifaId);
    },
    de: (rifaId, numeros) => {
      const p = planes.get(rifaId) ?? (semillas[rifaId] ? plan(rifaId) : undefined);
      return p?.esCombo ? cerrar(rifaId, p, numeros) : undefined;
    },
  };
}
