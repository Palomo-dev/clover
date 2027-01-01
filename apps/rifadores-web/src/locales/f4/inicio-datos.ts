/**
 * Datos de Inicio: lo vendido hoy, el siguiente paso (uno solo), las rifas activas, los pendientes y el cupo.
 * Lee `obtenerInicio`, `listarRifas`, `obtenerRifador`, `obtenerVerificacion`, `obtenerReglas`, `obtenerBorrador`,
 * `listarPreguntas`, `listarVideos`, `listarConversaciones`, y de las rifas en venta `ventasDeTodas`.
 */
import {
  calcularCupo,
  capitalizar,
  formatearCantidad,
  formatearFecha,
  mesEnPalabras,
  nombreDia,
  type Cupo,
  type Entrega,
  type RepositorioRifadores,
  type Rifa,
  type Venta,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { horaAhora } from '@/locales/kit/ultimos';
import { avanceDeBorrador } from '@/locales/f5/pasos';
import { rutaDeBorrador } from '@/locales/marco/crear';
import { rutaDeRifa } from './rutas';

/** «Rifador nuevo»: el alta de Motos del Valle fue el lunes 03/03/2025 (rifa/f4.md §0.4). */
const HOY_ALTA = '2025-03-03';
/** Segunda rifa de noviembre de la variante sin cupo (rifa/f4.md §R6, supuesto). */
const RIFA_EN_REVISION = { id: 'RF-00151', titulo: 'Moto Honda XR190L 2027', enviada: '2026-11-27' };

export interface Tarea {
  icono: NombreIcono;
  titulo: string;
  detalle?: string;
  ruta: string;
  /** Qué es, para ordenarlo como la app en celular. Sin clave: lo demás. */
  clave?: 'verificacion' | 'rifa' | 'cuenta' | 'compartir' | 'preguntas' | 'mensajes' | 'proxima';
}

export interface Paso extends Tarea {
  boton: string;
  /** Lo que destraba la plata va en Trébol; lo del día a día, en negro. */
  avanza?: boolean;
}

export interface RifaEnVenta {
  rifa: Rifa;
  /** `null` si no cargaron sus ventas: se ve «—», no 0. */
  hoy: { boletos: number; recaudo: number } | null;
}

export type Verif = 'pendiente' | 'en-revision' | 'rechazada' | null;

export interface VistaInicio {
  hoy: string;
  hora: string;
  nombre: string;
  verif: Verif;
  /** `null`: no cargaron. */
  ventasHoy: { boletos: number; recaudo: number } | null;
  /** Boletos de los últimos siete días, sumando las rifas en venta. */
  dias: { dia: string; boletos: number }[];
  enVenta: RifaEnVenta[];
  enCurso: Rifa[];
  sinRifas: boolean;
  compras: { venta: Venta; rifa: Rifa; cuando: string }[];
  cupo: Cupo;
  mes: string;
  paso: Paso | null;
  pendientes: Tarea[];
  /** La cuenta bancaria está devuelta: sin corregirla no se le puede pagar. */
  cuentaDevuelta: boolean;
  /** Fecha límite de la revisión de identidad. */
  limite?: string;
}

/** Van debajo de las que venden: siguen en marcha y tienen su propia pantalla. */
const EN_CURSO = new Set(['Con observaciones', 'Autorizada', 'Aprobada', 'Ventas cerradas', 'Sorteada', 'Ganador no vendido', 'En revisión', 'Radicada', 'Premio entregado']);

const CUENTA: Tarea = { clave: 'cuenta', icono: 'banco', titulo: 'Registra tu cuenta bancaria', detalle: 'Ahí te desembolsamos', ruta: '/cuenta/banco' };
const PERFIL: Tarea = { icono: 'perfil', titulo: 'Completa tu perfil público', detalle: 'Es lo que ven quienes te compran', ruta: '/perfil' };
const PREPARAR: Tarea = { icono: 'premio', titulo: 'Prepara el borrador de tu rifa', ruta: '/crear/premio' };
const REGLAS: Tarea = { icono: 'documento', titulo: 'Repasa las reglas', detalle: '4 reglas para cada rifa', ruta: '/reglas' };
const VIDEO: Tarea = { icono: 'video', titulo: 'Así se hace un buen video', detalle: '15 a 60 segundos', ruta: '/videos/nuevo' };

/** «Motos del Valle S.A.S.» → «Motos del Valle». */
export function nombreCorto(nombre: string): string {
  return nombre.replace(/\s+S\.?\s?A\.?\s?S\.?$/i, '').trim();
}

const cuantas = (n: number, una: string, varias: string) => `${formatearCantidad(n)} ${n === 1 ? una : varias}`;

/** «Hoy, 09:38», «Ayer, 18:20» o «28/11/2026». */
function cuando(instante: string, hoy: string): string {
  const dia = instante.slice(0, 10);
  if (dia === hoy) return `Hoy, ${instante.slice(11, 16)}`;
  const ayer = new Date(`${hoy}T12:00:00Z`);
  ayer.setUTCDate(ayer.getUTCDate() - 1);
  return dia === ayer.toISOString().slice(0, 10) ? `Ayer, ${instante.slice(11, 16)}` : formatearFecha(dia);
}

const esPaso = (t: Tarea | Paso): t is Paso => 'boton' in t;

const ORDEN_APP: NonNullable<Tarea['clave']>[] = ['rifa', 'preguntas', 'cuenta', 'mensajes'];

/**
 * El siguiente paso y los pendientes como en la app, para celular: primero la verificación, luego lo que frena una
 * rifa, compartir si hoy no hay ventas y las preguntas. Si no hay nada de eso, no se inventa un paso.
 */
export function inicioEnCelular(d: VistaInicio): { paso: Paso | null; pendientes: Tarea[] } {
  const todas: (Tarea | Paso)[] = [...(d.paso ? [d.paso] : []), ...d.pendientes];
  if (d.sinRifas) {
    const sinDetalle = ({ detalle: _detalle, ...t }: Tarea): Tarea => t;
    const lista = d.pendientes.filter((t) => t.ruta !== VIDEO.ruta);
    const paso = d.paso && d.verif === 'en-revision' ? { ...d.paso, detalle: d.limite ? `Respuesta a más tardar el ${formatearFecha(d.limite)}` : 'Te avisamos apenas haya respuesta' } : d.paso;
    return { paso, pendientes: d.verif ? lista.map(sinDetalle) : lista.map((t) => (t.ruta === REGLAS.ruta ? { ...sinDetalle(t), titulo: 'Repasa las reglas de una rifa' } : t)) };
  }
  const primero = todas[0];
  const elegida =
    primero?.clave === 'verificacion' || primero?.clave === 'rifa'
      ? primero
      : (todas.find((t) => t.clave === 'compartir') ?? (d.ventasHoy ? todas.find((t) => t.clave === 'preguntas') : undefined));
  const puesto = (t: Tarea) => (t.clave && ORDEN_APP.includes(t.clave) ? ORDEN_APP.indexOf(t.clave) : ORDEN_APP.length);
  const pendientes = todas
    .filter((t) => t !== elegida && t.clave !== 'proxima')
    .map(({ icono, titulo, detalle, ruta, clave }): Tarea => ({ icono, titulo, ruta, ...(clave ? { clave } : {}), ...(detalle && clave !== 'mensajes' && clave !== 'cuenta' ? { detalle } : {}) }));
  if (d.cuentaDevuelta) pendientes.push({ clave: 'cuenta', icono: 'alerta', titulo: 'Corrige tu cuenta bancaria', detalle: 'Sin ella no podemos pagarte', ruta: CUENTA.ruta });
  pendientes.sort((a, b) => puesto(a) - puesto(b));
  // Todo lo que llega como siguiente paso trae su botón; «Compartir» va en negro.
  const paso = elegida && esPaso(elegida) ? (elegida.clave === 'compartir' ? { ...elegida, avanza: false } : elegida) : null;
  return { paso, pendientes };
}

type FaltaEntrega = 'corregir' | 'atrasada' | 'coordinar' | 'acta' | 'nada';

/** Lo que le toca a quien rifa en la entrega. En un combo manda el premio más atrasado. */
export function faltaEnEntrega(e: Entrega | null, hoy: string): FaltaEntrega {
  if (!e) return 'coordinar';
  const vencio = (vence?: string) => !!vence && vence.slice(0, 10) < hoy;
  if (e.combo) {
    const estados = e.combo.premios.map((p) => p.estado);
    if (estados.includes('por_corregir')) return 'corregir';
    if (e.combo.premios.some((p) => p.estado === 'atrasado' || (['por_coordinar', 'cita_acordada'].includes(p.estado) && vencio(p.vence)))) return 'atrasada';
    if (estados.some((x) => x === 'por_coordinar' || x === 'en_escritura' || x === 'en_registro')) return 'coordinar';
    return estados.includes('cita_acordada') ? 'acta' : 'nada';
  }
  if (e.correccion && e.puedeRegistrarActa) return 'corregir';
  if (e.estado === 'Validada' || e.estado === 'Pendiente de validación') return 'nada';
  if (vencio(e.vence)) return 'atrasada';
  return e.acordada ? 'acta' : 'coordinar';
}

export async function leerInicio(r: RepositorioRifadores, variante: string): Promise<VistaInicio> {
  const [inicio, rifas, preguntas, videos, conversaciones, rifador, verificacion, reglas, borrador, legales, deTodas] = await Promise.all([
    r.obtenerInicio(),
    r.listarRifas(),
    r.listarPreguntas(),
    r.listarVideos(),
    // Lo que sigue solo afina textos: si no carga, Inicio no se cae.
    r.listarConversaciones().catch(() => []),
    r.obtenerRifador(),
    r.obtenerVerificacion().catch(() => undefined),
    r.obtenerReglas(),
    r.obtenerBorrador().catch(() => null),
    r.misTextosLegales().catch(() => null),
    r.ventasDeTodas().catch(() => []),
  ]);
  const nombre = nombreCorto(rifador.nombre);
  const hora = variante === 'sin-red' ? '09:12' : horaAhora();

  const verif: Verif =
    variante === 'verificar'
      ? 'pendiente'
      : variante === 'verificacion-en-revision'
        ? 'en-revision'
        : variante === 'verificacion-rechazada'
          ? 'rechazada'
          : variante || rifador.verificado || verificacion === undefined
            ? null
            : verificacion === null
              ? 'pendiente'
              : verificacion.estado === 'En revisión manual'
                ? 'en-revision'
                : verificacion.estado === 'Rechazada'
                  ? 'rechazada'
                  : null;
  const nueva = variante === 'nuevo' || variante.startsWith('verif');

  /* Rifas: cada una sale una sola vez */
  const activas = nueva ? [] : [...inicio.rifasActivas.filter((x) => x.estado === 'En venta')].sort((a, b) => a.fechaSorteo.localeCompare(b.fechaSorteo));
  const base = activas[0];
  if (variante === 'varias' && base) activas.push({ ...base, id: 'RF-00231', titulo: 'Portátil Lenovo IdeaPad 5', premio: { ...base.premio, categoria: 'Computadores y tecnología' }, vendidos: 212, reservados: 4, precio: 20_000 });
  const detalles = activas.map((rifa) => {
    const suyas = deTodas.find((v) => v.rifaId === rifa.id);
    return { rifa, ventas: suyas?.ventas ?? null, compras: suyas?.recientes ?? [] };
  });
  const enVenta = detalles.map(({ rifa, ventas }) => ({ rifa, hoy: variante === 'sin-ventas' ? { boletos: 0, recaudo: 0 } : (ventas?.hoy ?? null) }));
  const enCurso = nueva ? [] : rifas.filter((x) => EN_CURSO.has(x.estado) && !activas.some((a) => a.id === x.id));
  if (variante === 'sin-cupo' && base) enCurso.push({ ...base, id: RIFA_EN_REVISION.id, titulo: RIFA_EN_REVISION.titulo, estado: 'En revisión', enviada: RIFA_EN_REVISION.enviada });
  const sinRifas = nueva || (enVenta.length + enCurso.length === 0 && rifador.rifasRealizadas === 0);

  /* Ventas */
  const hoy = nueva ? HOY_ALTA : inicio.hoy;
  const ventasHoy = nueva || variante === 'error' ? null : variante === 'sin-ventas' ? { boletos: 0, recaudo: 0 } : inicio.ventasHoy;
  const porDia = new Map<string, number>();
  for (const { ventas } of detalles) for (const d of ventas?.ultimosDias ?? []) porDia.set(d.fecha, (porDia.get(d.fecha) ?? 0) + d.boletos);
  const dias = [...porDia]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([fecha, boletos]) => (fecha === hoy ? { dia: 'Hoy', boletos: ventasHoy?.boletos ?? boletos } : { dia: capitalizar(nombreDia(fecha).slice(0, 3)), boletos }));
  const compras = detalles
    .flatMap(({ rifa, compras: lista }) => lista.map((venta) => ({ venta, rifa, cuando: cuando(venta.instante, hoy) })))
    .sort((a, b) => b.venta.instante.localeCompare(a.venta.instante))
    .slice(0, 3);

  /* Cupo del mes */
  const enviadas = nueva ? [] : rifas.map((x) => x.enviada).filter((f): f is string => !!f);
  if (variante === 'sin-cupo') enviadas.push(RIFA_EN_REVISION.enviada);
  const cupo = calcularCupo(enviadas, hoy, reglas.rifasPorMes);

  // Con el servidor, el paso de una rifa sorteada depende de su entrega: con el acta en revisión no hay nada que hacer.
  const entregas = new Map(
    r.origen === 'api'
      ? await Promise.all(enCurso.filter((x) => x.estado === 'Sorteada').map(async (x) => [x.id, faltaEnEntrega(await r.obtenerEntrega(x.id).catch(() => null), inicio.hoy)] as const))
      : [],
  );

  /* Lo que hay por hacer, de lo que frena la plata a lo que puede esperar */
  const pasos: Paso[] = [];
  if (verif === 'rechazada') {
    pasos.push({ clave: 'verificacion', icono: 'alerta', titulo: 'Corrige tu verificación', detalle: verificacion?.motivo ?? 'No se lee el frente de tu cédula', boton: 'Repetir la foto', avanza: true, ruta: variante ? '/identidad/estado?estado=rechazada' : '/identidad/estado' });
  } else if (verif === 'pendiente') {
    pasos.push({ clave: 'verificacion', icono: 'perfil', titulo: 'Termina tu verificación', detalle: 'Ten a mano tu cédula', boton: 'Seguir', avanza: true, ruta: '/identidad' });
  } else if (verif === 'en-revision') {
    pasos.push({ clave: 'verificacion', icono: 'reloj', titulo: 'Estamos revisando tu identidad', detalle: verificacion?.respuestaEstimada?.texto ?? 'Te avisamos apenas tengamos respuesta', boton: 'Ver estado', ruta: variante ? '/identidad/estado?estado=revision' : '/identidad/estado' });
  }
  for (const x of enCurso) {
    if (x.estado === 'Con observaciones') pasos.push({ clave: 'rifa', icono: 'alerta', titulo: 'Corrige tu rifa', detalle: x.titulo, boton: 'Corregir', avanza: true, ruta: rutaDeRifa(x) });
    if (x.estado === 'Autorizada' || x.estado === 'Aprobada') pasos.push({ clave: 'rifa', icono: 'check', titulo: 'Publica tu rifa', detalle: `Ya aprobamos ${x.titulo}`, boton: 'Publicar', avanza: true, ruta: rutaDeRifa(x) });
    if (x.estado === 'Sorteada') {
      const falta = entregas.get(x.id) ?? 'coordinar';
      if (falta === 'corregir') pasos.push({ clave: 'rifa', icono: 'alerta', titulo: 'Corrige el acta', detalle: x.titulo, boton: 'Corregir', avanza: true, ruta: rutaDeRifa(x) });
      else if (falta === 'atrasada') pasos.push({ clave: 'rifa', icono: 'alerta', titulo: 'Tu entrega está atrasada', detalle: x.titulo, boton: 'Entregar', avanza: true, ruta: rutaDeRifa(x) });
      else if (falta === 'acta') pasos.push({ clave: 'rifa', icono: 'premio', titulo: 'Haz el acta de entrega', detalle: x.titulo, boton: 'Ver la entrega', ruta: rutaDeRifa(x) });
      else if (falta === 'coordinar') pasos.push({ clave: 'rifa', icono: 'premio', titulo: 'Coordina la entrega', detalle: x.titulo, boton: 'Coordinar', ruta: rutaDeRifa(x) });
    }
  }
  const primera = enVenta[0]?.rifa;
  const compartir: Paso | null = primera ? { icono: 'compartir', titulo: 'Comparte tu rifa', detalle: 'Es lo que más ayuda a vender', boton: 'Compartir', avanza: true, ruta: `/rifas/${primera.id}?estado=compartir` } : null;
  if (!nueva) {
    if (!rifador.cuentaBancaria) pasos.push({ ...CUENTA, boton: 'Registrar cuenta', avanza: true });
    if (compartir && ventasHoy?.boletos === 0) pasos.push({ ...compartir, clave: 'compartir' });
    // Con la API los contadores llegan en `null` mientras no existan esos módulos: no hay tarea que mostrar.
    const sinResponder = inicio.preguntasSinResponder !== undefined ? (inicio.preguntasSinResponder ?? 0) : preguntas.filter((p) => !p.respuesta).length;
    if (sinResponder > 0)
      pasos.push({
        clave: 'preguntas',
        icono: 'preguntar',
        titulo: `Responde ${cuantas(sinResponder, 'pregunta', 'preguntas')}`,
        detalle: `${sinResponder === 1 ? 'La' : 'Las'} hicieron sobre ${primera?.premio.categoria === 'Motos' ? 'tu moto' : 'tu rifa'}`,
        boton: 'Responder',
        ruta: '/preguntas',
      });
    const sinLeer = inicio.mensajesSinLeer ?? 0;
    if (sinLeer > 0) {
      const chats = conversaciones.filter((c) => c.sinLeer > 0);
      const [uno, ...resto] = chats;
      pasos.push({
        clave: 'mensajes',
        icono: 'mensajes',
        titulo: cuantas(sinLeer, 'mensaje sin leer', 'mensajes sin leer'),
        ...(uno ? { detalle: resto.length > 0 ? `${uno.titulo} y ${resto.length} más` : uno.titulo } : {}),
        boton: 'Leer',
        ruta: '/mensajes',
      });
    }
    for (const v of videos.filter((x) => x.estado === 'Rechazado').slice(0, 1)) pasos.push({ icono: 'video', titulo: 'Corrige tu video', detalle: `«${v.titulo}»`, boton: 'Corregir', ruta: '/videos' });
    if (borrador && !rifas.some((x) => x.id === borrador.id && x.estado !== 'Borrador'))
      pasos.push({ icono: 'editar', titulo: 'Termina tu borrador', detalle: `${borrador.premio.nombre || 'Tu rifa'}, paso ${avanceDeBorrador(borrador).numero} de ${avanceDeBorrador(borrador).total}`, boton: 'Terminar', ruta: rutaDeBorrador(borrador) });
  }

  const paso = pasos.shift() ?? (sinRifas ? null : { clave: 'proxima' as const, ...(compartir ?? { ...PREPARAR, titulo: cupo.restantes > 0 ? 'Crea tu próxima rifa' : 'Prepara tu próxima rifa', boton: cupo.restantes > 0 ? 'Crear rifa' : 'Preparar un borrador', avanza: true }) });
  const pendientes: Tarea[] = [...pasos];
  const porAceptar = legales?.pendientes.length ?? 0;
  if (porAceptar > 0) pendientes.push({ icono: 'documento', titulo: porAceptar === 1 ? 'Tienes 1 texto por aceptar' : `Tienes ${porAceptar} textos por aceptar`, detalle: 'Los pedimos antes de publicar o de cobrar.', ruta: '/cuenta/idioma' });
  if (!nueva) {
    // En revisión no hay nada que hacer: solo se cuenta, de último.
    for (const v of videos.filter((x) => x.estado === 'En revisión').slice(0, 1)) pendientes.push({ icono: 'video', titulo: 'Tu video está en revisión', detalle: `«${v.titulo}», enviado el ${formatearFecha(v.enviado)}`, ruta: '/videos' });
  }
  if (sinRifas) {
    const cuenta = nueva || !rifador.cuentaBancaria ? [CUENTA] : [];
    if (verif) pendientes.push(...cuenta, PREPARAR, ...(verif === 'rechazada' ? [] : [PERFIL]));
    else pendientes.push(PERFIL, ...cuenta, REGLAS, VIDEO);
  }

  return { hoy, hora, nombre, verif, ventasHoy, dias, enVenta, enCurso, sinRifas, compras, cupo, mes: nueva ? mesEnPalabras(HOY_ALTA) : inicio.cupo.mes, paso, pendientes, cuentaDevuelta: !nueva && Boolean(rifador.cuentaBancaria?.devuelta), ...(!variante && verificacion?.respuestaEstimada ? { limite: verificacion.respuestaEstimada.en } : {}) };
}
