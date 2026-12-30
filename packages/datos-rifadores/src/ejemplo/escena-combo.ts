/**
 * Rifas de combo del ejemplo: «Combo: apartamento, carro y moto». Se abren por su id, no salen en la lista.
 * Borradores (`BR-COMBO…`) para armarla, la rifa en venta, la devuelta y la ya sorteada en cada momento de la entrega.
 * Todo es inventado.
 */
import { ErrorRepositorio } from '../repositorio';
import type { DatosPasoVivienda, Entrega, EntregaPremio, Liquidacion, PasoVivienda, PlanPremios, PremioCombo, ResultadoSorteo, Rifa, TramiteVivienda } from '../tipos';
import { cierreEjemplo } from './datos';

const VIN = '9FBHSR0000M000001';

const base = (p: Partial<PremioCombo> & Pick<PremioCombo, 'id' | 'nombre' | 'categoria' | 'valor' | 'tipo' | 'pruebas'>): PremioCombo => ({
  orden: 1,
  fotosRef: ['ARC-FOTO1', 'ARC-FOTO2', 'ARC-FOTO3', 'ARC-FOTO4'],
  pruebasTexto: '',
  listo: false,
  estado: 'por revisar',
  puedeEditar: true,
  ...p,
});

export const PREMIO_APTO = base({
  id: 'PR-APTO',
  nombre: 'Apartamento en Bello',
  categoria: 'Vivienda',
  valor: 148_000_000,
  tipo: 'vivienda',
  datos: { area_m2: 48, habitaciones: 2, barrio: 'Niquía', ciudad: 'Bello', matricula_inmobiliaria: '000-0000000', sin_deudas: true },
  pruebas: [
    { tipo: 'tradicion', nombre: 'Certificado de tradición y libertad', lista: true, archivo: 'certificado-tradicion.pdf', datos: { fecha: '2026-11-20' } },
    { tipo: 'avaluo', nombre: 'Avalúo', lista: true, archivo: 'avaluo-comercial.pdf', datos: { fecha: '2026-11-18', valor: 148_000_000 } },
    { tipo: 'paz_y_salvo', nombre: 'Paz y salvo', lista: false },
  ],
});
export const PREMIO_CARRO = base({
  id: 'PR-CARRO',
  nombre: 'Renault Kwid 2027',
  categoria: 'Carros',
  valor: 62_000_000,
  tipo: 'vehiculo',
  datos: { color: 'Blanco', nuevo: true, incluye: ['matricula', 'soat'] },
  pruebas: [
    { tipo: 'factura', nombre: 'Factura', lista: true, archivo: 'factura-kwid.pdf', datos: { a_nombre_de: 'Motos del Valle S.A.S.', valor: 62_000_000 } },
    { tipo: 'serial', nombre: 'Número de chasis', lista: true, archivo: 'chasis-kwid.jpg', datos: { vin: VIN } },
  ],
});
export const PREMIO_MOTO = base({
  id: 'PR-MOTO',
  nombre: 'Moto Honda CB 125F',
  categoria: 'Motos',
  valor: 10_000_000,
  tipo: 'vehiculo',
  datos: { color: 'Roja', nuevo: true, incluye: ['matricula', 'soat'] },
  pruebas: [
    { tipo: 'factura', nombre: 'Factura', lista: true, archivo: 'factura-cb125f.pdf', datos: { a_nombre_de: 'Motos del Valle S.A.S.', valor: 10_000_000 } },
    { tipo: 'serial', nombre: 'Número de chasis', lista: true, archivo: 'chasis-cb125f.jpg', datos: { vin: '9FMJC0000M0000002' } },
  ],
});
const articulo = (id: string, nombre: string, categoria: string, valor: number): PremioCombo =>
  base({
    id,
    nombre,
    categoria,
    valor,
    tipo: 'articulo',
    datos: { nuevo: true },
    pruebas: [
      { tipo: 'factura', nombre: 'Factura', lista: true, archivo: 'factura.pdf' },
      { tipo: 'serial', nombre: 'Serial', lista: true, archivo: 'serial.jpg' },
    ],
  });

const plan = (premios: PremioCombo[], extra: Partial<PlanPremios> = {}): PlanPremios => ({ esCombo: true, minimo: 2, maximo: 5, suma: 0, premios, arreglos: [], ...extra });
const conPapeles = (p: PremioCombo): PremioCombo => ({ ...p, pruebas: p.pruebas.map((x) => ({ ...x, lista: true, archivo: x.archivo ?? 'paz-y-salvo.pdf' })) });
const TRES = [PREMIO_APTO, PREMIO_CARRO, PREMIO_MOTO];
const pagoYo = { gastos: { quienPaga: 'rifador' as const, impuesto: 0 } };
const aprobado = (p: PremioCombo): PremioCombo => ({ ...conPapeles(p), estado: 'aprobado', puedeEditar: false });

/** Los planes que ya vienen armados, por el id del borrador o de la rifa. */
export const PLANES_COMBO: Readonly<Record<string, PlanPremios>> = {
  'BR-COMBO': plan(TRES),
  'BR-COMBO-vacio': plan([]),
  'BR-COMBO-uno': plan([PREMIO_APTO]),
  'BR-COMBO-cinco': plan([...TRES, articulo('PR-CEL', 'Celular Samsung Galaxy S26', 'Celulares', 4_500_000), articulo('PR-TV', 'Televisor LG de 65 pulgadas', 'Electrodomésticos', 3_500_000)], pagoYo),
  'BR-COMBO-corto': plan(TRES, pagoYo),
  'BR-COMBO-listo': plan(TRES.map(conPapeles), pagoYo),
  /** Suma menos de lo que cubre el respaldo de Clover. */
  'BR-COMBO-chico': plan([conPapeles({ ...PREMIO_MOTO, id: 'PR-MT03', valor: 32_000_000, nombre: 'Moto Yamaha MT-03 2027' }), conPapeles(PREMIO_MOTO), articulo('PR-CEL', 'Celular Samsung Galaxy S26', 'Celulares', 4_500_000)], pagoYo),
  'RF-00187': plan(
    [
      {
        ...PREMIO_APTO,
        estado: 'devuelto',
        observacion: 'El avalúo es de hace más de un año. Sube uno reciente.',
        pruebas: PREMIO_APTO.pruebas.map((x) => ({ ...x, lista: true, archivo: x.archivo ?? 'paz-y-salvo.pdf' })),
      },
      aprobado(PREMIO_CARRO),
      aprobado(PREMIO_MOTO),
    ],
    pagoYo,
  ),
  ...Object.fromEntries(['RF-00188', 'RF-00189', 'RF-00190', 'RF-00191', 'RF-00192', 'RF-00193'].map((id) => [id, plan(TRES.map(aprobado), pagoYo)])),
};

const VENTA: Omit<Rifa, 'id' | 'estado' | 'linea'> = {
  titulo: 'Combo: apartamento, carro y moto',
  premio: { nombre: 'Combo: apartamento, carro y moto', categoria: 'Vivienda', descripcion: '', valor: 220_000_000, fotos: 12, tieneVideo: true },
  boletos: 10_000,
  precio: 50_000,
  loteria: 'medellin',
  fechaSorteo: '2027-02-26',
  horaSorteo: '23:00',
  cierreVentas: cierreEjemplo('2027-02-26', '23:00'),
  nivelGarantias: 'cinco_garantias',
  nivelNombre: 'Cinco garantías',
  autorizacion: 'Res. 0000 de 2026',
  poliza: { modo: 'aliada', numero: 'Póliza N.º 000000', valorAsegurado: 220_000_000, costo: 4_400_000, vigente: true },
  comprobanteDerechos: 'Comprobante N.º 000000',
  lugar: { tipo: 'departamento', codigos: ['05'], texto: 'Antioquia', lugares: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }] },
  evidencias: [],
  creada: '2026-11-30',
  enviada: '2026-11-30',
  vendidos: 3_200,
  reservados: 24,
  enlace: 'goclover.app/r/combo-bello',
};
const LINEA: Rifa['linea'] = [
  { estado: 'En revisión', fecha: '2026-11-30', nota: 'Enviada' },
  { estado: 'Autorizada', fecha: '2026-12-10', nota: 'Res. 0000 de 2026' },
  { estado: 'En venta', fecha: '2026-12-11' },
];
const sorteada = (id: string, linea: Rifa['linea'] = []): Rifa => ({
  ...VENTA,
  id,
  estado: 'Sorteada',
  vendidos: 8_600,
  reservados: 0,
  linea: [...LINEA, { estado: 'Ventas cerradas', fecha: '2027-02-25' }, { estado: 'Sorteada', fecha: '2027-02-26' }, ...linea],
});

/** Sorteadas, en cada momento de la entrega: nada, una lista, el carro vencido, todo entregado y el apartamento en registro. */
export const COMBO_INICIO = 'RF-00189';
export const COMBO_UNO = 'RF-00190';
export const COMBO_ATRASO = 'RF-00191';
export const COMBO_LISTA = 'RF-00192';
export const COMBO_REGISTRO = 'RF-00193';

export const RIFAS_COMBO: readonly Rifa[] = [
  {
    ...VENTA,
    id: 'RF-00187',
    estado: 'Con observaciones',
    vendidos: 0,
    reservados: 0,
    linea: [
      { estado: 'En revisión', fecha: '2026-11-30', nota: 'Enviada' },
      { estado: 'Con observaciones', fecha: '2026-12-02', nota: 'El avalúo es de hace más de un año. Sube uno reciente.' },
    ],
  },
  { ...VENTA, id: 'RF-00188', estado: 'En venta', linea: LINEA },
  sorteada(COMBO_INICIO),
  sorteada(COMBO_UNO),
  sorteada(COMBO_ATRASO),
  { ...sorteada(COMBO_LISTA, [{ estado: 'Premio entregado', fecha: '2027-04-26' }]), estado: 'Premio entregado' },
  sorteada(COMBO_REGISTRO),
];

export const VENTAS_COMBO = {
  hoy: { boletos: 96, recaudo: 4_800_000 },
  compradoresDistintos: 1_940,
  dias: [61, 74, 102, 68, 57, 83, 96],
  porPremio: [
    { premioId: 'PR-APTO', porcentaje: 52 },
    { premioId: 'PR-CARRO', porcentaje: 31 },
    { premioId: 'PR-MOTO', porcentaje: 17 },
  ],
};

export const esComboSorteado = (id: string): boolean => RIFAS_COMBO.some((r) => r.id === id && ['Sorteada', 'Premio entregado'].includes(r.estado));

export const resultadoCombo = (rifaId: string): ResultadoSorteo => ({
  rifaId,
  loteria: 'medellin',
  fecha: '2027-02-26',
  numeroPremioMayor: '4427',
  cifras: 4,
  boletoGanador: 4427,
  vendido: true,
  ganador: { alias: 'laura.r', nombre: 'Laura Restrepo', ciudad: 'Medellín', verificado: '2027-03-01' },
  cierreVentas: cierreEjemplo('2027-02-26', '23:00'),
  vendidosAlCierre: 8_600,
});

const TEXTO: Record<EntregaPremio['estado'], string> = {
  espera_identidad: 'Espera su identidad',
  por_coordinar: 'Por coordinar',
  cita_acordada: 'Cita acordada',
  en_escritura: 'En escritura',
  en_registro: 'En registro',
  acta_en_revision: 'Acta en revisión',
  por_corregir: 'Corrige el acta',
  validada: 'Acta validada',
  atrasado: 'Atrasado',
  prescrito: 'Prescrito',
};
const PASOS: readonly [PasoVivienda, string][] = [
  ['tradicion', 'Certificado de tradición al día'],
  ['cita', 'Cita en la notaría'],
  ['escritura', 'Firma de la escritura'],
  ['registro', 'Registro de la escritura'],
  ['certificado', 'Certificado a nombre de quien ganó'],
];
const DOCUMENTOS: readonly [PasoVivienda, string][] = [
  ['tradicion', 'Certificado de tradición al día'],
  ['escritura', 'Escritura pública firmada'],
  ['registro', 'Recibo de registro'],
  ['certificado', 'Certificado a nombre de quien ganó'],
];

type Guardado = { estado: EntregaPremio['estado']; cita?: EntregaPremio['cita']; notaria?: EntregaPremio['citaNotaria']; validada?: string; acta?: string; quienEntrega?: string; pasos?: Partial<Record<PasoVivienda, DatosPasoVivienda>> };

const APTO_CITA: Guardado = {
  estado: 'en_escritura',
  notaria: { notaria: 'Notaría 2 de Bello', fecha: '2027-04-08', hora: '09:00' },
  pasos: { tradicion: { fecha: '2027-03-03' }, cita: { fecha: '2027-04-08', hora: '09:00', notaria: 'Notaría 2 de Bello' } },
};
const validada = (fecha: string): Guardado => ({ estado: 'validada', validada: `${fecha}T16:00:00-05:00`, acta: `${fecha}T10:30:00-05:00` });
const CARRO_CITA: Guardado = { estado: 'cita_acordada', cita: { fecha: '2027-03-12', franja: '10:00', lugar: 'Medellín' }, quienEntrega: 'Andrés Gómez' };

const MOMENTOS: Record<string, Record<string, Guardado>> = {
  [COMBO_INICIO]: { 'PR-MOTO': { estado: 'por_coordinar' }, 'PR-CARRO': { estado: 'por_coordinar' }, 'PR-APTO': { estado: 'por_coordinar', pasos: { tradicion: { fecha: '2027-03-01' } } } },
  [COMBO_UNO]: { 'PR-MOTO': validada('2027-03-09'), 'PR-CARRO': CARRO_CITA, 'PR-APTO': APTO_CITA },
  [COMBO_ATRASO]: { 'PR-MOTO': validada('2027-03-09'), 'PR-CARRO': { estado: 'atrasado' }, 'PR-APTO': APTO_CITA },
  [COMBO_LISTA]: { 'PR-MOTO': validada('2027-03-09'), 'PR-CARRO': validada('2027-03-12'), 'PR-APTO': validada('2027-04-26') },
  [COMBO_REGISTRO]: {
    'PR-MOTO': validada('2027-03-09'),
    'PR-CARRO': validada('2027-03-12'),
    'PR-APTO': { ...APTO_CITA, estado: 'en_registro', pasos: { ...APTO_CITA.pasos, escritura: { fecha: '2027-04-08', numero: '0000', archivoRef: 'escritura-0000.pdf' }, registro: { fecha: '2027-04-09' } } },
  },
};

const FRANJAS = ['08:00-10:00', '09:00-12:00', '14:00-17:00'];
/** De la que se entrega más fácil a la más larga, como la pinta el servidor. */
const ORDEN = [PREMIO_MOTO, PREMIO_CARRO, PREMIO_APTO];

export interface EntregasCombo {
  de: (rifaId: string, premioId?: string) => Entrega;
  proponer: (rifaId: string, premioId: string | undefined, p: { fecha: string; franja?: string; lugar: string; quienEntrega: string }) => Entrega;
  acta: (rifaId: string, premioId: string | undefined, cuando: string) => Entrega;
  paso: (rifaId: string, premioId: string | undefined, paso: PasoVivienda, datos: DatosPasoVivienda) => Entrega;
  liquidacion: (rifaId: string) => Liquidacion;
}

export function crearEntregasCombo(): EntregasCombo {
  const estados = new Map<string, Record<string, Guardado>>();
  const momento = (rifaId: string): Record<string, Guardado> => {
    let m = estados.get(rifaId);
    if (!m) {
      m = JSON.parse(JSON.stringify(MOMENTOS[rifaId] ?? MOMENTOS[COMBO_INICIO])) as Record<string, Guardado>;
      estados.set(rifaId, m);
    }
    return m;
  };
  const guardado = (rifaId: string, premioId: string): Guardado => {
    const g = momento(rifaId)[premioId];
    if (!g) throw new ErrorRepositorio('no-encontrado', 'No encontramos ese premio en la rifa.', 'PREMIO_NO_ENCONTRADO');
    return g;
  };
  const pendiente = (rifaId: string) => ORDEN.find((p) => !['validada', 'acta_en_revision'].includes(guardado(rifaId, p.id).estado)) ?? ORDEN[0] ?? PREMIO_MOTO;

  const combo = (rifaId: string): NonNullable<Entrega['combo']> => {
    const entregados = ORDEN.filter((p) => guardado(rifaId, p.id).estado === 'validada').length;
    return {
      total: ORDEN.length,
      entregados,
      texto: entregados === ORDEN.length ? 'Entregaste los 3' : entregados ? `Ya entregaste ${entregados} de ${ORDEN.length}` : `${ORDEN.length} premios por entregar`,
      ayuda: entregados === ORDEN.length ? 'Clover validó las 3 actas. Tu pago ya va en camino.' : entregados ? 'Cuando estén los 3, te enviamos la plata.' : 'Coordina cada uno por aparte. Empieza por el que tengas listo.',
      premios: ORDEN.map((p) => {
        const g = guardado(rifaId, p.id);
        return {
          id: p.id,
          orden: p.orden,
          nombre: p.nombre,
          tipo: p.tipo,
          categoria: p.categoria.toLowerCase(),
          valor: p.valor,
          estado: g.estado,
          estadoTexto: TEXTO[g.estado],
          vence: `${p.tipo === 'vivienda' ? '2027-05-27' : '2027-03-28'}T23:59:00-05:00`,
          ...(g.cita ? { cita: g.cita } : {}),
          ...(g.notaria ? { citaNotaria: g.notaria } : {}),
          ...(g.validada ? { validada: g.validada } : {}),
          ...(g.acta ? { acta: g.acta } : {}),
        };
      }),
    };
  };
  const vivienda = (g: Guardado): TramiteVivienda => {
    const hechos = g.pasos ?? {};
    // Como en el servidor, la cita no es un paso: es el detalle de la firma.
    const pasos = PASOS.filter(([p]) => p !== 'cita');
    const actual = pasos.find(([p]) => !hechos[p])?.[0];
    return {
      pasos: [
        { codigo: 'identidad', texto: 'Identidad de Laura verificada', estado: 'hecho', fecha: '2027-02-28' },
        ...pasos.map(([codigo, texto]) => {
          const h = hechos[codigo];
          const estado: TramiteVivienda['pasos'][number]['estado'] = h ? 'hecho' : codigo === actual ? 'actual' : 'pendiente';
          return { codigo, texto, estado, ...(h ? { fecha: h.fecha } : {}), ...(h?.notaria ? { detalle: h.notaria } : h?.numero ? { detalle: `N.º ${h.numero}` } : {}) };
        }),
        { codigo: 'llaves', texto: 'Llaves y acta', estado: g.estado === 'validada' ? 'hecho' : actual ? 'pendiente' : 'actual' },
      ],
      ...(g.notaria ? { cita: g.notaria } : {}),
      documentos: DOCUMENTOS.map(([tipo, texto]) => {
        const h = hechos[tipo];
        return { tipo, texto, falta: !h, ...(h?.archivoRef ? { referencia: h.archivoRef } : {}), ...(h ? { subido: `${h.fecha}T11:20:00-05:00` } : {}) };
      }),
      queLlevar: [
        { titulo: 'Cédula del representante', detalle: 'Y certificado de Cámara de Comercio' },
        { titulo: 'Paz y salvos', detalle: 'Administración y predial' },
      ],
      gastos: 'Los pagas tú, así lo declaraste.',
      puedeEditar: g.estado !== 'validada',
    };
  };

  const de = (rifaId: string, premioId?: string): Entrega => {
    const premio = premioId ? ORDEN.find((p) => p.id === premioId) : pendiente(rifaId);
    if (!premio) throw new ErrorRepositorio('no-encontrado', 'No encontramos ese premio en la rifa.', 'PREMIO_NO_ENCONTRADO');
    const g = guardado(rifaId, premio.id);
    const esVivienda = premio.tipo === 'vivienda';
    const papelesListos = !esVivienda || PASOS.every(([p]) => p === 'cita' || g.pasos?.[p]);
    const fecha = g.acta?.slice(0, 10) ?? g.cita?.fecha;
    return {
      rifaId,
      estado: g.estado === 'validada' ? 'Validada' : g.estado === 'acta_en_revision' ? 'Pendiente de validación' : 'Por coordinar',
      ...(fecha ? { fecha } : {}),
      ...(g.cita?.lugar ? { lugar: g.cita.lugar } : {}),
      ...(g.cita?.franja ? { franja: g.cita.franja, acordada: true, propuestaPor: 'rifador' as const } : {}),
      ...(g.quienEntrega ? { quienEntrega: g.quienEntrega } : {}),
      ...(g.acta ? { acta: `AE-${rifaId.slice(-3)}-${premio.orden}` } : {}),
      puedeProponer: papelesListos && ['por_coordinar', 'atrasado', 'en_registro'].includes(g.estado),
      puedeRegistrarActa: papelesListos && ['cita_acordada', 'atrasado'].includes(g.estado),
      franjas: FRANJAS,
      exigeTarjetaPropiedad: premio.tipo === 'vehiculo',
      vence: `${esVivienda ? '2027-05-27' : '2027-03-28'}T23:59:00-05:00`,
      ganador: { nombre: 'Laura R.', numero: '4427' },
      premio: { id: premio.id, orden: premio.orden, nombre: premio.nombre, valor: premio.valor },
      combo: combo(rifaId),
      ...(esVivienda ? { vivienda: vivienda(g) } : {}),
    };
  };
  const cambiar = (rifaId: string, premioId: string | undefined, hacer: (g: Guardado) => Guardado): Entrega => {
    const id = premioId ?? pendiente(rifaId).id;
    momento(rifaId)[id] = hacer(guardado(rifaId, id));
    return de(rifaId, id);
  };

  return {
    de,
    proponer: (rifaId, premioId, p) =>
      cambiar(rifaId, premioId, (g) => ({ ...g, estado: 'cita_acordada', quienEntrega: p.quienEntrega, cita: { fecha: p.fecha, lugar: p.lugar, ...(p.franja ? { franja: p.franja } : {}) } })),
    acta: (rifaId, premioId, cuando) => cambiar(rifaId, premioId, (g) => ({ ...g, estado: 'acta_en_revision', acta: cuando })),
    paso: (rifaId, premioId, paso, datos) =>
      cambiar(rifaId, premioId ?? PREMIO_APTO.id, (g) => {
        const orden = PASOS.map(([p]) => p);
        const antes = orden.slice(0, orden.indexOf(paso)).find((p) => p !== 'cita' && !g.pasos?.[p]);
        if (antes) throw new ErrorRepositorio('invalido', `Primero falta: ${PASOS.find(([p]) => p === antes)?.[1].toLowerCase() ?? ''}.`, 'TRAMITE_FUERA_DE_ORDEN');
        if (paso !== 'cita' && !datos.archivoRef) throw new ErrorRepositorio('invalido', 'Sube el documento para seguir.', 'ARCHIVO_REQUERIDO');
        const pasos = { ...g.pasos, [paso]: datos };
        return {
          ...g,
          pasos,
          estado: paso === 'certificado' ? 'por_coordinar' : paso === 'escritura' || paso === 'registro' ? 'en_registro' : paso === 'cita' ? 'en_escritura' : g.estado,
          ...(paso === 'cita' && datos.notaria && datos.hora ? { notaria: { notaria: datos.notaria, fecha: datos.fecha, hora: datos.hora } } : {}),
        };
      }),
    liquidacion: (rifaId) => {
      const c = combo(rifaId);
      const todo = c.entregados === c.total;
      return {
        rifaId,
        ventas: 430_000_000,
        pasarela: 12_470_000,
        derechosAjustados: 60_200_000,
        devolucionDerechos: 9_800_000,
        comisionAjustada: 34_400_000,
        devolucionComision: 5_600_000,
        desembolso: 432_930_000,
        adelanto: 114_400_000,
        linea: todo
          ? [
              { estado: 'Entrega registrada', fecha: '2027-04-26' },
              { estado: 'En revisión', fecha: '2027-04-27', nota: 'Primera aprobación: 27/04/2027 · 09:20' },
              { estado: 'Aprobado', actual: true, nota: 'Pasa de $ 20.000.000: lo miran dos personas' },
            ]
          : [],
        dobleAprobacion: true,
        cuentaTerminaEn: '4321',
        cuentaDestino: { banco: 'Banco de ejemplo', tipo: 'Corriente', titular: 'Motos del Valle S.A.S.', terminaEn: '4321' },
        estadoTexto: todo ? 'En revisión' : 'Espera la entrega de los 3 premios',
        combo: { total: c.total, entregados: c.entregados, texto: c.texto, ayuda: c.ayuda },
      };
    },
  };
}
