'use client';

/**
 * Mis rifas: todas en una tabla, con lo que te toca primero; al final, las de tu historial.
 * Desde 768 se filtran con los chips; en celular van por grupos y la que está vendiendo se ve en grande.
 * Cada fila lleva a la pantalla de su estado (rutaDeRifa).
 *
 * Para verla: `?estado=` estados (una rifa en cada estado) · vacio · sin-red · cargando · error.
 */
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import {
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  tamanoDe,
  type BorradorRifa,
  type EstadoRifa,
  type Rifa,
  type RifaPasada,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { anchoAvance, Boton, Chip, Chips, ElementoLista, Etiqueta, Icono, Lista, SelloGarantias, textoPorcentaje, type TonoEtiqueta } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { AvisoSinRed, Cargando, Esqueleto, EstadoCentrado, EstadoErrorCarga, horaAhora, MiniaturaPremio, useCelular, useUltimos, type TonoMiniatura } from '@/locales/kit';
import { avanceDeBorrador } from '@/locales/f5/pasos';
import { rutaDeBorrador } from '@/locales/marco/crear';
import { MisRifasCelular } from '@/locales/f6/celular/mis-rifas';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { rutaDeRifa } from './rutas';
import { plural } from '@/locales/f7m/comun';
import type { PremioConFoto } from '@/datos/fotos';

type IdGrupo = 'tocan' | 'venta' | 'revision' | 'sorteo' | 'terminadas';

/** Primero lo que espera algo de ti. */
const GRUPOS: { id: IdGrupo; titulo: string; estados: EstadoRifa[] }[] = [
  { id: 'tocan', titulo: 'Te toca a ti', estados: ['Borrador', 'Con observaciones', 'Autorizada', 'Aprobada', 'Sorteada'] },
  { id: 'venta', titulo: 'En venta', estados: ['En venta'] },
  { id: 'revision', titulo: 'En revisión', estados: ['En revisión', 'Radicada'] },
  { id: 'sorteo', titulo: 'Sorteo y entrega', estados: ['Ganador no vendido', 'Ventas cerradas', 'Premio entregado'] },
  { id: 'terminadas', titulo: 'Terminadas', estados: ['Liquidada', 'Rechazada', 'Cancelada'] },
];

const ASPECTO: Record<EstadoRifa, { tono: TonoEtiqueta; mini: TonoMiniatura; boton?: string }> = {
  Borrador: { tono: 'pendiente', mini: 'menta', boton: 'Continuar' },
  'Con observaciones': { tono: 'alerta', mini: 'menta', boton: 'Corregir' },
  Autorizada: { tono: 'exito', mini: 'menta', boton: 'Publicar' },
  Aprobada: { tono: 'exito', mini: 'menta', boton: 'Publicar' },
  Sorteada: { tono: 'activa', mini: 'tinta', boton: 'Coordinar' },
  'En venta': { tono: 'exito', mini: 'menta' },
  'En revisión': { tono: 'pendiente', mini: 'pino' },
  Radicada: { tono: 'pendiente', mini: 'pino' },
  'Ventas cerradas': { tono: 'pendiente', mini: 'menta' },
  'Ganador no vendido': { tono: 'activa', mini: 'menta' },
  'Premio entregado': { tono: 'pendiente', mini: 'trebol' },
  Liquidada: { tono: 'pendiente', mini: 'trebol' },
  Rechazada: { tono: 'alerta', mini: 'pino' },
  Cancelada: { tono: 'pendiente', mini: 'pino' },
};

/** Con ventas ya hay plata que mostrar; antes, la columna dice «—». */
const CON_VENTAS = new Set<EstadoRifa>(['En venta', 'Ventas cerradas', 'Sorteada', 'Ganador no vendido', 'Premio entregado', 'Liquidada']);

interface FilaDatos {
  id: string;
  titulo: string;
  estado: EstadoRifa;
  detalle: string;
  premio: PremioConFoto;
  recaudo?: string;
  vendido?: string;
  /** Ancho de la barra de ventas. */
  avance?: number;
  boletos?: string;
  autorizacion?: string;
  ruta: string;
}

/** «Medellín», no «Lotería de Medellín»: en la fila no cabe. */
const comoSortea = (r: Rifa) => (r.tipoSorteo === 'aleatorio' ? 'Número al azar en vivo' : loteria(r.loteria).nombre.replace(/^Lotería del? /, ''));

function detalleDe(r: Rifa): string {
  switch (r.estado) {
    case 'Con observaciones':
      return 'Corrige lo que te pedimos';
    case 'Autorizada':
    case 'Aprobada':
      return 'Ya la puedes publicar';
    case 'Sorteada':
      return 'Coordina la entrega';
    case 'Ganador no vendido':
      return 'Nadie tenía ese boleto, se sortea de nuevo';
    case 'En revisión':
    case 'Radicada':
      return `Enviada a revisión el ${formatearFecha(r.enviada ?? r.creada)}`;
    case 'Premio entregado':
      return 'Sigue tu liquidación';
    case 'Liquidada':
      return 'Mira tu liquidación';
    case 'Borrador':
      return 'Termina de armarla';
    default:
      return `Sortea el ${formatearFecha(r.fechaSorteo)}, ${r.horaSorteo} · ${comoSortea(r)}`;
  }
}

function filaDeRifa(r: Rifa): FilaDatos {
  return {
    id: `${r.id}-${r.estado}`,
    titulo: r.titulo,
    estado: r.estado,
    detalle: detalleDe(r),
    premio: r.premio,
    ruta: rutaDeRifa(r),
    ...(r.autorizacion ? { autorizacion: r.autorizacion } : {}),
    ...(CON_VENTAS.has(r.estado)
      ? { recaudo: formatearPesos(r.vendidos * r.precio), vendido: textoPorcentaje(r.vendidos, r.boletos), avance: anchoAvance(r.vendidos, r.boletos), boletos: `${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)} vendidos` }
      : {}),
  };
}

const filaDeBorrador = (b: BorradorRifa): FilaDatos => ({
  id: b.id,
  titulo: b.premio.nombre || 'Tu rifa',
  estado: 'Borrador',
  detalle: `Sigue en el paso ${avanceDeBorrador(b).numero} de ${avanceDeBorrador(b).total}`,
  premio: b.premio,
  ruta: rutaDeBorrador(b),
});

function cifrasDe(r: RifaPasada, tamanos: readonly TamanoRifa[]): number {
  if (r.cifras) return r.cifras;
  try {
    return tamanoDe(r.boletos, tamanos).cifras;
  } catch {
    return 4;
  }
}

function filaPasada(r: RifaPasada, tamanos: readonly TamanoRifa[]): FilaDatos {
  const gano = r.boletoGanador < 0 ? 'Sin boleto ganador vendido' : `Ganó el ${formatearBoleto(r.boletoGanador, cifrasDe(r, tamanos))}`;
  return {
    id: r.id,
    titulo: r.titulo,
    estado: r.estado,
    // El sorteo y la lotería están en el historial, a un clic.
    detalle: `${gano}${r.entregado ? `\nPremio entregado el ${formatearFecha(r.entregado)}` : ''}`,
    // Las del historial no traen categoría: el dibujo sale del título.
    premio: { categoria: r.titulo, fotosRef: r.fotosRef },
    ruta: '/historial',
    recaudo: formatearPesos(r.vendidos * r.precio),
    vendido: textoPorcentaje(r.vendidos, r.boletos),
    boletos: `${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)} vendidos`,
  };
}

/** El nivel de la rifa manda en la palabra: sin autorización de operador no se dice «Autorizada». */
const nombreEstado = (f: FilaDatos) => (f.estado === 'Autorizada' && !f.autorizacion ? 'Aprobada' : f.estado);

function Fila({ f }: { f: FilaDatos }) {
  const a = ASPECTO[f.estado];
  const viva = f.estado === 'En venta';
  const estado = nombreEstado(f);
  return (
    <li>
      <Link
        className={`rw-fila${viva ? ' rw-fila--viva' : ''}`}
        href={f.ruta}
        aria-label={[`${f.titulo}, ${estado}`, f.detalle.replace('\n', '. '), f.recaudo ? `Recaudo ${f.recaudo}, ${f.boletos}, ${f.vendido}` : ''].filter(Boolean).join('. ')}
      >
        <MiniaturaPremio premio={f.premio} tono={a.mini} />
        <span className="rw-fila__que">
          <b>{f.titulo}</b>
          <strong className="rw-solo-celular">{viva ? <SelloGarantias nivel={f.autorizacion ? 'cinco' : 'verificada'} {...(f.autorizacion ? { resolucion: f.autorizacion } : {})} /> : estado}</strong>
          <small>{f.detalle}</small>
        </span>
        <span className="rw-fila__estado">
          <Etiqueta tono={a.tono}>{estado}</Etiqueta>
        </span>
        <span className="rw-fila__plata">
          {f.recaudo ?? '—'}
          {f.vendido !== undefined && <small>{f.vendido} vendido</small>}
        </span>
        <span className="rw-fila__pct">{f.vendido ?? '—'}</span>
        {viva && (
          <span className="rw-fila__avance rw-solo-celular">
            <span className="cl-progreso">
              <span className="cl-progreso__barra">
                <span style={{ '--valor': `${f.avance ?? 0}%` } as CSSProperties} />
              </span>
            </span>
            {f.boletos}
          </span>
        )}
        <span className={`rw-fila__boton cl-btn cl-btn--compacto${a.boton ? '' : ' cl-btn--secundario'}`}>{a.boton ?? 'Ver'}</span>
        <Icono nombre="adelante" tamano={20} className="rw-fila__flecha rw-solo-celular" />
      </Link>
    </li>
  );
}

function Tabla({ grupos }: { grupos: { titulo: string; filas: FilaDatos[] }[] }) {
  return (
    <div className="rw-tabla">
      <div className="rw-tabla__cabeza" aria-hidden>
        <span>Rifa</span>
        <span>Estado</span>
        <span>Recaudo</span>
        <span className="rw-fila__pct">Vendido</span>
        <span />
      </div>
      {grupos.map((g) => (
        <section key={g.titulo} aria-label={g.titulo}>
          <h2>
            {g.titulo} <span>{formatearCantidad(g.filas.length)}</span>
          </h2>
          <ul>
            {g.filas.map((f) => (
              <Fila key={f.id} f={f} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Esqueletos() {
  return (
    <Cargando etiqueta="Cargando tus rifas">
      <div className="rw-tarjeta rw-mis-esq">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i}>
            <span className="cl-esqueleto rw-mini" />
            <div className="rw-esq-pila">
              <Esqueleto forma="bloque" ancho="50%" alto={18} />
              <Esqueleto forma="bloque" ancho="30%" alto={13} />
            </div>
            <span className="cl-esqueleto rw-mis-esq__pastilla" />
            <span className="cl-esqueleto rw-mis-esq__boton" />
          </div>
        ))}
      </div>
    </Cargando>
  );
}

export function MisRifas() {
  const variante = useVariante();
  const celular = useCelular();
  const [filtro, setFiltro] = useState<IdGrupo | null>(null);
  const carga = useDatos(
    async (r) => {
      if (variante === 'error') throw new Error('Sin respuesta');
      const [rifas, historial, reglas, rifador, borrador] = await Promise.all([r.listarRifas(), r.listarHistorial(), r.obtenerReglas(), r.obtenerRifador(), r.obtenerBorrador().catch(() => null)]);
      return { rifas, historial, tamanos: reglas.tamanos, rifador, borrador, hora: variante === 'sin-red' ? '09:12' : horaAhora() };
    },
    [variante],
  );
  const { datos, viejo } = useUltimos(carga);
  const d = variante === 'cargando' ? null : datos;

  let rifas = d && variante !== 'vacio' ? d.rifas : [];
  const base = rifas[0];
  if (variante === 'estados' && base) rifas = (Object.keys(ASPECTO) as EstadoRifa[]).map((estado) => ({ ...base, estado, enviada: base.enviada ?? base.creada }));
  // El historial del servidor trae también las que sorteaste y no has entregado: esas ya salen arriba, donde te tocan.
  const pasadas = d && variante !== 'vacio' ? d.historial.filter((x) => !rifas.some((r) => r.id === x.id)) : [];
  // El borrador del asistente se guarda aparte: si la lista no lo trae, va de primero en «Te toca a ti».
  const suelto = d?.borrador && variante !== 'vacio' && !rifas.some((x) => x.id === d.borrador?.id || x.estado === 'Borrador') ? d.borrador : null;

  const todos = GRUPOS.map((g) => ({
    ...g,
    filas: [
      ...(g.id === 'tocan' && suelto ? [filaDeBorrador(suelto)] : []),
      ...g.estados.flatMap((e) => rifas.filter((x) => x.estado === e)).map(filaDeRifa),
      ...(g.id === 'terminadas' && d ? pasadas.map((x) => filaPasada(x, d.tamanos)) : []),
    ],
  })).filter((g) => g.filas.length > 0);
  const total = todos.reduce((s, g) => s + g.filas.length, 0);
  const elegido = todos.some((g) => g.id === filtro) ? filtro : null;

  if (celular)
    return (
      <Marco activo="rifas" titulo="Mis rifas" claseContenido="rwa rwa--28 rwa-mis">
        <MisRifasCelular
          datos={d ? { rifas, borrador: suelto, rifador: d.rifador, sinRed: viejo || variante === 'sin-red' ? d.hora : null } : null}
          error={!d && carga.estado === 'error'}
          alReintentar={carga.recargar}
        />
      </Marco>
    );

  return (
    <Marco
      activo="rifas"
      titulo="Mis rifas"
      claseContenido="rw-mis"
      {...(total > 0
        ? {
            acciones: (
              <span className="rw-solo-escritorio">
                <Boton variante="compra" icono="mas" href="/crear/premio" comoEnlace={Link}>
                  Crear rifa
                </Boton>
              </span>
            ),
          }
        : {})}
    >
      {!d ? (
        carga.estado === 'error' ? (
          <EstadoErrorCarga nivel={2} titulo="No pudimos cargar tus rifas" alReintentar={carga.recargar} />
        ) : (
          <Esqueletos />
        )
      ) : total === 0 ? (
        <EstadoCentrado
          nivel={2}
          icono="premio"
          titulo="Aún no tienes rifas"
          texto="Crea la primera. Te acompañamos paso a paso."
          acciones={
            <Boton variante="compra" href="/crear/premio" comoEnlace={Link}>
              Crear una rifa
            </Boton>
          }
        />
      ) : (
        <>
          {(viejo || variante === 'sin-red') && <AvisoSinRed hora={d.hora} alReintentar={carga.recargar} texto="Esto es de las" />}
          <Chips etiqueta="Filtrar tus rifas" className="rw-mis__filtros">
            <Chip seleccionado={elegido === null} alPresionar={() => setFiltro(null)}>
              Todas · {formatearCantidad(total)}
            </Chip>
            {todos.map((g) => (
              <Chip key={g.id} seleccionado={elegido === g.id} alPresionar={() => setFiltro(g.id)}>
                {g.titulo} · {formatearCantidad(g.filas.length)}
              </Chip>
            ))}
          </Chips>
          <Tabla grupos={elegido ? todos.filter((g) => g.id === elegido) : todos} />
          {d.rifador.rifasRealizadas > 0 && variante !== 'vacio' && (
            <Lista sinLineaFinal className="rw-ini-lista rw-mis__historial">
              <ElementoLista
                icono="historial"
                titulo="Historial y cuenta"
                detalle={`${plural(d.rifador.rifasRealizadas, 'rifa realizada', 'rifas realizadas')} · ${plural(d.rifador.premiosEntregados, 'premio entregado', 'premios entregados')}`}
                href="/historial"
                comoEnlace={Link}
              />
            </Lista>
          )}
        </>
      )}
    </Marco>
  );
}
