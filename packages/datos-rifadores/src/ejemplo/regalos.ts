/**
 * Regalos de ejemplo. RF-00142 tiene uno programado y uno cumplido; los códigos `RG-00142-3` en adelante no salen en
 * la lista: se abren por su dirección para recorrer cada estado. Todo funciona en memoria.
 */
import { agruparMiles, formatearPesos, sumarDias } from '../formato';
import { ErrorRepositorio } from '../repositorio';
import type { ChequeoPrueba, DetalleRegalo, EstadoGanadorRegalo, GanadorRegalo, NuevoRegalo, RegalosDeRifa, RondaRegalo, ServiciosRegalos, TipoRegalo } from '../servicios/regalos';
import { validarRegalo } from '../servicios/regalos';
import type { ContextoEjemplo } from './contexto';

const RIFA = 'RF-00142';
const HOY = '2026-11-30';
const en = (fecha: string, hora: string) => `${fecha}T${hora}:00-05:00`;
const CIERRE = en('2027-01-14', '23:00');
const NOTA_DATOS = 'Úsalos solo para este regalo. Los borramos 30 días después.';

const DATOS: Record<string, Record<string, string>> = {
  'laura.r': { numero: '300 000 0000', correo: 'laura.ejemplo@correo.co', direccion: 'Calle 00 # 00-00', ciudad: 'Cali', talla: 'M' },
  juanca88: { numero: '300 000 0001', correo: 'juanca.ejemplo@correo.co', direccion: 'Carrera 00 # 00-00', ciudad: 'Palmira', talla: 'L' },
};
const PERSONAS = ['laura.r', 'juanca88', 'diana.s', 'pao.v', 'carlos.q', 'mafe_23', 'jdavid', 'sofi.r'];
/** Puestos de la lista que salieron. Con más ganadores, siguen saltando por la lista de 412. */
const puesto = (i: number) => (i === 0 ? 87 : i === 1 ? 301 : ((i * 149) % 412) + 1);

export const nombreRegalo = (tipo: TipoRegalo, cantidad: number, valor: number, descripcion = ''): string =>
  tipo === 'producto' ? `${cantidad} × ${descripcion}` : `${cantidad} ${tipo === 'dinero' ? 'regalo' : 'bono'}${cantidad === 1 ? '' : 's'} de ${formatearPesos(valor)}`;

const TEXTO_GANADOR: Record<EstadoGanadorRegalo, string> = {
  por_datos: 'Sin datos',
  por_entregar: 'Por entregar',
  enviado: 'Por confirmar',
  cumplido: 'Recibido',
  vencido: 'No dejó sus datos',
  atrasado: 'Atrasado',
  en_revision: 'Por aclarar',
};

function chequeos(valor: number, leido: number): ChequeoPrueba[] {
  return [
    { codigo: 'legible', texto: 'Se puede leer', cumplido: true },
    { codigo: 'valor', texto: leido === valor ? `Dice ${formatearPesos(valor)}` : `Leímos ${formatearPesos(leido)} y el regalo es de ${formatearPesos(valor)}`, cumplido: leido === valor },
    { codigo: 'fecha', texto: 'Es de después de la elección', cumplido: true },
    { codigo: 'no_repetida', texto: 'No se usó en otro regalo', cumplido: true },
  ];
}

function ganador(i: number, estado: EstadoGanadorRegalo, elegido: string, extra: Partial<GanadorRegalo> = {}): GanadorRegalo {
  const porEntregar = estado === 'por_entregar' || estado === 'atrasado' || estado === 'en_revision';
  return {
    id: `G-${i + 1}`,
    alias: PERSONAS[i] ?? `persona${i + 1}`,
    puesto: puesto(i),
    suplente: false,
    estado,
    elegido,
    avisos: 1,
    pruebas: [],
    ...extra,
    puede: { verDatos: porEntregar, subirPrueba: porEntregar, responder: estado === 'en_revision' },
  };
}

const prueba = (subida: string, valor: number) => ({ archivoRef: 'ARC-EJEMPLO-PRUEBA', subida, coincide: true, chequeos: chequeos(valor, valor) });

type Base = { n: number; nombre: string; elegirEn: string; programado: string; estado: DetalleRegalo['estado']; tipo?: TipoRegalo; valor?: number; cantidad?: number; descripcion?: string; ganadores?: GanadorRegalo[] };

function ronda({ n, nombre, elegirEn, programado, estado, tipo = 'bono', valor = 100_000, cantidad = 2, descripcion = 'Bono de la tienda Motos del Valle', ganadores = [] }: Base): DetalleRegalo {
  const antes = estado === 'programado';
  const minuto = new Date(Date.parse(elegirEn) - 60_000 - 5 * 3_600_000).toISOString().slice(0, 16);
  return {
    codigo: `RG-00142-${n}`,
    nombre,
    tipo,
    que: nombreRegalo(tipo, cantidad, valor, descripcion),
    descripcion,
    valor,
    cantidad,
    total: valor * cantidad,
    estado,
    estadoTexto: antes ? 'Programado' : estado === 'cumplido' ? 'Cumplido' : estado === 'entregando' ? TEXTO_GANADOR[ganadores[0]?.estado ?? 'por_datos'] : 'Eligiendo',
    programado,
    elegirEn,
    ...(antes ? {} : { listaCerrada: `${minuto}:58-05:00` }),
    participan: 412,
    ...(ganadores.length ? { elegidos: elegirEn } : {}),
    ...(estado === 'cumplido' ? { cerrado: ganadores.map((g) => g.cerrado ?? '').sort().pop() ?? elegirEn } : {}),
    conPrueba: !antes,
    puede: { cambiarFecha: antes, elegirAhora: antes, cancelar: antes },
    ganadores,
  };
}

function rondasIniciales(): DetalleRegalo[] {
  const ayer = en('2026-11-29', '18:00');
  const base = { nombre: 'Regalo del domingo', programado: en('2026-11-27', '09:52') };
  const datosHoy = { entregarHasta: en('2026-12-02', '23:59') };
  const recibio = (i: number, elegido: string, enviado: string, cerrado: string, valor: number, agradecimiento?: string) =>
    ganador(i, 'cumplido', elegido, { enviado, cerrado, aTiempo: true, pruebas: [prueba(enviado, valor)], ...(agradecimiento ? { agradecimiento } : {}) });
  const viernes = en('2026-11-20', '18:00');
  return [
    ronda({ n: 1, nombre: 'Regalo de lanzamiento', elegirEn: viernes, programado: en('2026-11-19', '15:20'), estado: 'cumplido', valor: 50_000, cantidad: 3, ganadores: [
      recibio(0, viernes, en('2026-11-20', '18:24'), en('2026-11-21', '08:10'), 50_000, 'Me llegó, mil gracias'),
      recibio(2, viernes, en('2026-11-20', '18:40'), en('2026-11-21', '10:32'), 50_000),
      recibio(3, viernes, en('2026-11-20', '19:05'), en('2026-11-22', '09:15'), 50_000),
    ] }),
    ronda({ n: 2, nombre: 'Regalo del viernes', elegirEn: en('2026-12-04', '18:00'), programado: en(HOY, '09:41'), estado: 'programado' }),
    ronda({ ...base, n: 3, elegirEn: ayer, estado: 'entregando', ganadores: [ganador(0, 'por_entregar', ayer, datosHoy), ganador(1, 'por_datos', ayer, { datosHasta: en('2026-12-06', '23:59') })] }),
    ronda({ ...base, n: 4, elegirEn: ayer, estado: 'entregando', ganadores: [ganador(0, 'enviado', ayer, { ...datosHoy, enviado: en(HOY, '08:24'), aTiempo: true, pruebas: [prueba(en(HOY, '08:24'), 100_000)] }), ganador(1, 'por_entregar', ayer, datosHoy)] }),
    ronda({ ...base, n: 5, nombre: 'Regalo del martes', elegirEn: en('2026-11-24', '18:00'), programado: en('2026-11-23', '09:52'), estado: 'entregando', ganadores: [
      recibio(0, en('2026-11-24', '18:00'), en('2026-11-24', '18:24'), en('2026-11-25', '08:10'), 100_000),
      ganador(1, 'atrasado', en('2026-11-24', '18:00'), { entregarHasta: en('2026-11-28', '23:59') }),
    ] }),
    ronda({ ...base, n: 6, elegirEn: en('2026-11-27', '18:00'), programado: en('2026-11-26', '09:52'), estado: 'entregando', ganadores: [
      ganador(0, 'en_revision', en('2026-11-27', '18:00'), { enviado: en('2026-11-27', '18:24'), aTiempo: true, arreglarHasta: en('2026-12-02', '23:59'), pruebas: [prueba(en('2026-11-27', '18:24'), 100_000)], reclamo: { motivo: 'No lo veo en mi correo', cuando: en(HOY, '09:12'), conArchivo: false } }),
      recibio(1, en('2026-11-27', '18:00'), en('2026-11-27', '18:40'), en('2026-11-28', '11:02'), 100_000),
    ] }),
    ronda({ ...base, n: 7, nombre: 'Regalo del miércoles', elegirEn: en('2026-11-25', '18:00'), programado: en('2026-11-24', '09:52'), estado: 'entregando', ganadores: [
      recibio(0, en('2026-11-25', '18:00'), en('2026-11-25', '18:24'), en('2026-11-26', '08:10'), 100_000),
      ganador(1, 'por_datos', en('2026-11-25', '18:00'), { avisos: 3, datosHasta: en('2026-12-02', '23:59') }),
    ] }),
    ronda({ ...base, n: 8, nombre: 'Regalo de hoy', elegirEn: en(HOY, '09:41'), programado: en(HOY, '09:41'), estado: 'cerrado' }),
    ronda({ ...base, n: 9, elegirEn: ayer, estado: 'entregando', tipo: 'producto', valor: 250_000, cantidad: 1, descripcion: 'Casco integral', ganadores: [ganador(0, 'por_entregar', ayer, datosHoy)] }),
    ronda({ ...base, n: 12, nombre: 'Regalo en dinero', elegirEn: ayer, estado: 'entregando', tipo: 'dinero', cantidad: 2, descripcion: '', ganadores: [ganador(0, 'por_entregar', ayer, datosHoy), ganador(1, 'por_datos', ayer, { datosHasta: en('2026-12-06', '23:59') })] }),
    ronda({ ...base, n: 10, nombre: 'Regalo del martes', elegirEn: en('2026-11-24', '18:00'), programado: en('2026-11-23', '09:52'), estado: 'cumplido', ganadores: [
      recibio(0, en('2026-11-24', '18:00'), en('2026-11-24', '18:24'), en('2026-11-25', '08:10'), 100_000, 'Me llegó, mil gracias'),
      recibio(1, en('2026-11-24', '18:00'), en('2026-11-24', '18:40'), en('2026-11-26', '11:02'), 100_000),
    ] }),
    ronda({ ...base, n: 11, elegirEn: ayer, estado: 'entregando', ganadores: [ganador(0, 'en_revision', ayer, { ...datosHoy, enviado: en(HOY, '08:24'), aTiempo: true, pruebas: [{ ...prueba(en(HOY, '08:24'), 100_000), coincide: false, chequeos: chequeos(100_000, 10_000) }] }), ganador(1, 'enviado', ayer, { ...datosHoy, enviado: en(HOY, '08:40'), aTiempo: true, pruebas: [prueba(en(HOY, '08:40'), 100_000)] })] }),
  ];
}

const resumir = ({ puede: _p, ganadores: _g, ...r }: DetalleRegalo): RondaRegalo => r;

/** Cómo se ve la lista en otros momentos: sin rondas, sin compradores, en el tope, cerrada o con uno atrasado. */
export function escenaRegalos(escena: string, de: RegalosDeRifa): RegalosDeRifa {
  const cumplida = (nombre: string, que: string, fecha: string, valor: number, cantidad: number, n: number): RondaRegalo => ({
    ...(de.rondas.find((r) => r.estado === 'cumplido') as RondaRegalo),
    codigo: `RG-00142-${n}`,
    nombre,
    que,
    valor,
    cantidad,
    total: valor * cantidad,
    elegirEn: en(fecha, '18:00'),
  });
  const lanzamiento = de.rondas.filter((r) => r.estado === 'cumplido');
  if (escena === 'vacio') return { ...de, usadas: 0, rondas: [] };
  if (escena === 'sin-compradores')
    return { ...de, usadas: 0, rondas: [], participan: 0, puedeCrear: false, impedimento: { codigo: 'REGALO_SIN_COMPRADORES', mensaje: 'Cuando alguien compre, podrás hacerle un regalo.' } };
  if (escena === 'limite')
    return {
      ...de,
      usadas: 5,
      puedeCrear: false,
      impedimento: { codigo: 'REGALOS_LIMITE', mensaje: 'Ya hiciste las 5 rondas de esta rifa. En la próxima puedes hacer otras 5.' },
      rondas: [
        cumplida('Regalo de cierre', '1 × Casco integral', '2027-01-10', 250_000, 1, 1),
        cumplida('Regalo de Reyes', '5 bonos de $ 50.000', '2027-01-06', 50_000, 5, 1),
        cumplida('Año nuevo', '2 bonos de $ 100.000', '2026-12-31', 100_000, 2, 1),
        cumplida('Regalo del viernes', '2 bonos de $ 100.000', '2026-12-04', 100_000, 2, 10),
        ...lanzamiento,
      ],
    };
  if (escena === 'cerradas')
    return { ...de, puedeCrear: false, impedimento: { codigo: 'RIFA_NO_EN_VENTA', mensaje: 'Las ventas cerraron. Ya no se pueden crear más regalos.' }, rondas: [cumplida('Regalo del viernes', '2 bonos de $ 100.000', '2026-12-04', 100_000, 2, 10), ...lanzamiento] };
  if (escena === 'atrasado')
    return { ...de, puedeCrear: false, impedimento: { codigo: 'REGALO_ATRASADO', mensaje: 'Tienes un regalo sin entregar. Cuando subas la prueba, podrás crear otro.' } };
  return de;
}

export function crearRegalosEjemplo({ esperar, intentar }: ContextoEjemplo): ServiciosRegalos {
  const todas = rondasIniciales();
  /** Las que salen en la lista de la rifa; las demás solo se abren por su código. */
  const enLista = new Set(['RG-00142-1', 'RG-00142-2']);
  const claves = new Map<string, string>();
  const ahora = en(HOY, '09:41');
  let consecutivo = 20;

  const buscar = (codigo: string) => {
    const r = todas.find((x) => x.codigo === codigo);
    if (!r) throw new ErrorRepositorio('no-encontrado', 'No encontramos ese regalo.', 'REGALO_NO_ENCONTRADO');
    return r;
  };
  const buscarGanador = (codigo: string, id: string) => {
    const r = buscar(codigo);
    const g = r.ganadores.find((x) => x.id === id);
    if (!g) throw new ErrorRepositorio('no-encontrado', 'No encontramos a esa persona en este regalo.', 'GANADOR_NO_ENCONTRADO');
    return { r, g };
  };
  const exigirProgramado = (r: DetalleRegalo) => {
    if (r.estado !== 'programado') throw new ErrorRepositorio('invalido', 'Este regalo ya no se puede cambiar.', 'REGALO_YA_ELEGIDO');
  };
  /** La lista se cierra ya; quien consulta un momento después ve a quienes ganaron. */
  const elegir = (r: DetalleRegalo) => {
    Object.assign(r, { estado: 'cerrado', estadoTexto: 'Eligiendo', elegirEn: ahora, listaCerrada: ahora, conPrueba: true, puede: { cambiarFecha: false, elegirAhora: false, cancelar: false } });
    eligiendo.add(r.codigo);
  };
  const eligiendo = new Set<string>();
  const lista = (rifaId: string): RegalosDeRifa => {
    const rondas = rifaId === RIFA ? todas.filter((r) => enLista.has(r.codigo)).sort((a, b) => Date.parse(b.elegirEn) - Date.parse(a.elegirEn)) : [];
    const usadas = rondas.filter((r) => r.estado !== 'cancelado').length;
    const compradores = rifaId === RIFA ? 412 : 0;
    const impedimento =
      rifaId !== RIFA
        ? { codigo: 'RIFA_NO_EN_VENTA', mensaje: 'Las ventas cerraron. Ya no se pueden crear más regalos.' }
        : usadas >= 5
          ? { codigo: 'REGALOS_LIMITE', mensaje: 'Ya hiciste las 5 rondas de esta rifa. En la próxima puedes hacer otras 5.' }
          : null;
    return {
      rifaId,
      usadas,
      maximo: 5,
      ganadoresMaximo: 20,
      valorMinimo: 10_000,
      participan: compradores,
      antesDe: CIERRE,
      puedeCrear: !impedimento,
      ...(impedimento ? { impedimento } : {}),
      tipos: [
        { tipo: 'dinero', disponible: true },
        { tipo: 'bono', disponible: true },
        { tipo: 'producto', disponible: true },
      ],
      compromiso: 'Me comprometo a entregarlo en 3 días y a subir la prueba. Si no cumplo, no podré crear más regalos ni rifas.',
      rondas: rondas.map(resumir),
    };
  };

  return {
    obtenerRegalos: (rifaId) => intentar(() => lista(rifaId)),
    obtenerRegalo: (codigo) =>
      intentar(() => {
        const r = buscar(codigo);
        const antes = JSON.parse(JSON.stringify(r)) as DetalleRegalo;
        if (eligiendo.delete(codigo)) {
          // La próxima consulta ya trae a quienes ganaron.
          r.ganadores = Array.from({ length: r.cantidad }, (_, i) => ganador(i, i === 0 ? 'por_entregar' : 'por_datos', ahora, i === 0 ? { entregarHasta: en(sumarDias(HOY, 3), '23:59') } : { datosHasta: en(sumarDias(HOY, 7), '23:59') }));
          Object.assign(r, { estado: 'entregando', estadoTexto: 'Por entregar', elegidos: ahora });
        }
        return antes;
      }),
    crearRegalo: (rifaId, n: NuevoRegalo) =>
      intentar(() => {
        const ya = claves.get(n.clave);
        if (ya) return buscar(ya);
        const de = lista(rifaId);
        if (de.impedimento) throw new ErrorRepositorio('invalido', de.impedimento.mensaje, de.impedimento.codigo);
        const mal = Object.values(validarRegalo({ ...n, enFecha: Boolean(n.elegirEn) }, de, ahora, formatearPesos, (i) => i.slice(0, 10).split('-').reverse().join('/')))[0];
        if (mal) throw new ErrorRepositorio('invalido', mal, 'REGALO_INVALIDO');
        if (!n.acepta) throw new ErrorRepositorio('invalido', 'Marca que lo entregas en 3 días.', 'COMPROMISO_REQUERIDO');
        const r = ronda({ n: ++consecutivo, nombre: n.nombre?.trim() || nombreRegalo(n.tipo, n.cantidad, n.valor, n.descripcion), elegirEn: n.elegirEn ?? ahora, programado: ahora, estado: 'programado', tipo: n.tipo, valor: n.valor, cantidad: n.cantidad, descripcion: n.descripcion });
        if (!n.elegirEn) elegir(r);
        todas.push(r);
        enLista.add(r.codigo);
        claves.set(n.clave, r.codigo);
        return r;
      }),
    cambiarFechaRegalo: (codigo, elegirEn) =>
      intentar(() => {
        const r = buscar(codigo);
        exigirProgramado(r);
        r.elegirEn = elegirEn;
        return r;
      }),
    elegirRegaloAhora: (codigo) =>
      intentar(() => {
        const r = buscar(codigo);
        exigirProgramado(r);
        elegir(r);
        return r;
      }),
    cancelarRegalo: (codigo) =>
      intentar(() => {
        const r = buscar(codigo);
        exigirProgramado(r);
        Object.assign(r, { estado: 'cancelado', estadoTexto: 'Cancelado', puede: { cambiarFecha: false, elegirAhora: false, cancelar: false } });
        return r;
      }),
    datosGanadorRegalo: (codigo, id) =>
      intentar(() => {
        const { r, g } = buscarGanador(codigo, id);
        if (!g.puede.verDatos) throw new ErrorRepositorio('invalido', g.estado === 'por_datos' ? `${g.alias} no ha dejado sus datos.` : 'Estos datos ya no se muestran.', 'REGALO_SIN_DATOS');
        const d = DATOS[g.alias] ?? { correo: 'ejemplo@correo.co', direccion: 'Calle 00 # 00-00', ciudad: 'Cali' };
        const filas =
          r.tipo === 'producto'
            ? [{ etiqueta: 'Dirección', valor: d['direccion'] ?? '' }, { etiqueta: 'Ciudad', valor: d['ciudad'] ?? '' }, ...(d['talla'] ? [{ etiqueta: 'Talla', valor: d['talla'] }] : [])]
            : r.tipo === 'dinero'
              ? [{ etiqueta: 'Medio', valor: 'Nequi' }, { etiqueta: 'Número', valor: d['numero'] ?? '300 000 0000' }]
              : [{ etiqueta: 'Correo', valor: d['correo'] ?? '' }];
        return { alias: g.alias, que: nombreRegalo(r.tipo, 1, r.valor, r.descripcion), filas, copiar: r.tipo === 'producto' ? `${d['direccion']}, ${d['ciudad']}` : r.tipo === 'dinero' ? (d['numero'] ?? '300 000 0000').replace(/\D/g, '') : (d['correo'] ?? ''), nota: NOTA_DATOS };
      }),
    leerPruebaRegalo: (codigo, id, archivoRef) =>
      intentar(() => {
        const { r, g } = buscarGanador(codigo, id);
        const leido = archivoRef === 'ARC-NO-COINCIDE' ? r.valor / 10 : r.valor;
        if (r.tipo === 'producto') return { coincide: true, chequeos: chequeos(r.valor, r.valor).filter((c) => c.codigo !== 'valor') };
        const correo = DATOS[g.alias]?.[r.tipo === 'dinero' ? 'numero' : 'correo'];
        return { coincide: leido === r.valor, valor: leido, fecha: ahora, ...(correo ? { destino: correo } : {}), chequeos: chequeos(r.valor, leido) };
      }),
    guardarPruebaRegalo: (codigo, id, p) =>
      intentar(() => {
        const { r, g } = buscarGanador(codigo, id);
        if (!g.puede.subirPrueba) throw new ErrorRepositorio('invalido', g.estado === 'por_datos' ? 'Primero debe dejar sus datos.' : 'Este regalo ya tiene su prueba.', 'REGALO_PRUEBA_NO_TOCA');
        const coincide = p.archivoRef !== 'ARC-NO-COINCIDE';
        g.pruebas.unshift({ archivoRef: p.archivoRef, subida: ahora, coincide, chequeos: chequeos(r.valor, coincide ? r.valor : r.valor / 10) });
        g.aTiempo ??= g.estado !== 'atrasado';
        g.enviado = ahora;
        g.estado = coincide ? 'enviado' : 'en_revision';
        g.puede = { verDatos: !coincide, subirPrueba: !coincide, responder: !coincide };
        return r;
      }),
    responderReclamoRegalo: (codigo, id, texto) =>
      intentar(() => {
        const { r, g } = buscarGanador(codigo, id);
        if (g.estado !== 'en_revision') throw new ErrorRepositorio('invalido', 'Este regalo no está por aclarar.', 'REGALO_SIN_RECLAMO');
        if (texto.trim().length < 10) throw new ErrorRepositorio('invalido', 'Cuenta qué pasó con al menos 10 caracteres.', 'EXPLICACION_REQUERIDA');
        if (g.reclamo) g.reclamo.respuesta = texto.trim();
        return r;
      }),
    pruebaEleccionRegalo: (codigo) =>
      intentar(() => {
        const r = buscar(codigo);
        if (!r.conPrueba) throw new ErrorRepositorio('no-encontrado', 'La lista todavía no se cierra.', 'REGALO_SIN_LISTA');
        return {
          codigo: r.codigo,
          participaron: r.participan ?? 0,
          ...(r.listaCerrada ? { listaSellada: r.listaCerrada } : {}),
          ...(r.elegidos ? { numeroAlAzar: r.elegidos } : {}),
          puestos: r.ganadores.map((g) => g.puesto),
          huella: 'ejemplo sin sellar',
          daLoMismo: r.ganadores.length ? true : null,
        };
      }),
    listaSelladaRegalo: async (codigo) => {
      const r = buscar(codigo);
      return new Blob([JSON.stringify({ regalo: r.codigo, ejemplo: true, personas: agruparMiles(r.participan ?? 0) })]);
    },
    archivoRegalo: () => esperar(null),
  };
}
