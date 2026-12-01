'use client';

/**
 * R6 · Inicio (diseno/rweb/src/R6-1440*.html y R6-390.html).
 * Lee `obtenerInicio`, `listarRifas`, `listarPreguntas`, `listarVideos`, `obtenerRifador`, `obtenerReglas`
 * y `obtenerVentas` de cada rifa en venta. `?estado=nuevo|sin-cupo` pinta esas variantes; el cupo sale
 * siempre de `calcularCupo`.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  calcularCupo,
  diasEntre,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  mesEnPalabras,
  type Cupo,
  type Rifa,
} from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { fechaConDia } from './comun';
import { rutaDeRifa } from './rutas';

/** «Rifador nuevo»: el alta de Motos del Valle fue el lunes 03/03/2025 (rifa/f4.md §0.4). */
const HOY_ALTA = '2025-03-03';
/** Segunda rifa de noviembre de la variante sin cupo (rifa/f4.md §R6, supuesto). */
const RIFA_EN_REVISION = { titulo: 'Moto Honda XR190L 2027', enviada: '2026-11-27' };

const ESTADOS_EN_CURSO = new Set(['En revisión', 'Con observaciones', 'Radicada', 'Autorizada']);

interface Tarea {
  icono: string;
  texto: ReactNode;
  nota?: string;
  ruta: string;
}

interface Tarjeta {
  rifa: Rifa;
  hoy: { boletos: number; recaudo: number };
}

interface Compacta {
  titulo: string;
  estado: string;
  enviada: string;
  ruta: string;
}

interface Vista {
  hoy: string;
  nombre: string;
  ventasHoy: { boletos: number; recaudo: number } | null;
  enVenta: Tarjeta[];
  enCurso: Compacta[];
  cupo: Cupo;
  mes: string;
  tareas: Tarea[];
  reglas: boolean;
}

const N = ({ children }: { children: ReactNode }) => <span className="w4-n">{children}</span>;

/** «Motos del Valle S.A.S.» → «Motos del Valle». */
export function nombreCorto(nombre: string): string {
  return nombre.replace(/\s+S\.?\s?A\.?\s?S\.?$/i, '').trim();
}

function useInicio(variante: string) {
  return useDatos(
    async (r): Promise<Vista> => {
      const [inicio, rifas, preguntas, videos, rifador, reglas] = await Promise.all([
        r.obtenerInicio(),
        r.listarRifas(),
        r.listarPreguntas(),
        r.listarVideos(),
        r.obtenerRifador(),
        r.obtenerReglas(),
      ]);
      const nombre = nombreCorto(rifador.nombre);
      if (variante === 'nuevo') {
        return {
          hoy: HOY_ALTA,
          nombre,
          ventasHoy: null,
          enVenta: [],
          enCurso: [],
          cupo: calcularCupo([], HOY_ALTA, reglas.rifasPorMes),
          mes: mesEnPalabras(HOY_ALTA),
          tareas: [
            { icono: 'perfil', texto: 'Completa tu perfil público', ruta: '/perfil' },
            { icono: 'banco', texto: 'Registra tu cuenta bancaria', ruta: '/cuenta/banco' },
          ],
          reglas: true,
        };
      }
      const enVenta = await Promise.all(
        inicio.rifasActivas.map(async (rifa) => {
          const v = await r.obtenerVentas(rifa.id).catch(() => null);
          return { rifa, hoy: v?.hoy ?? { boletos: 0, recaudo: 0 } };
        }),
      );
      const enCurso: Compacta[] = rifas
        .filter((x) => ESTADOS_EN_CURSO.has(x.estado))
        .map((x) => ({ titulo: x.titulo, estado: x.estado, enviada: x.enviada ?? x.creada, ruta: rutaDeRifa(x) }));
      const enviadas = rifas.map((x) => x.enviada).filter((f): f is string => !!f);
      if (variante === 'sin-cupo') {
        enviadas.push(RIFA_EN_REVISION.enviada);
        enCurso.push({ titulo: RIFA_EN_REVISION.titulo, estado: 'En revisión', enviada: RIFA_EN_REVISION.enviada, ruta: '/rifas' });
      }
      // Con la API los contadores llegan en `null` mientras no existan esos módulos: no hay tarea que mostrar.
      const sinResponder = inicio.preguntasSinResponder !== undefined ? (inicio.preguntasSinResponder ?? 0) : preguntas.filter((p) => !p.respuesta).length;
      const enRevision = videos.filter((v) => v.estado === 'En revisión');
      const tareas: Tarea[] = [];
      if (sinResponder > 0)
        tareas.push({
          icono: 'preguntar',
          texto: (
            <>
              Responde <N>{sinResponder}</N> preguntas sobre la moto
            </>
          ),
          ruta: '/preguntas',
        });
      if ((inicio.mensajesSinLeer ?? 0) > 0)
        tareas.push({
          icono: 'mensajes',
          texto: (
            <>
              Tienes <N>{inicio.mensajesSinLeer}</N> mensajes sin leer
            </>
          ),
          ruta: '/mensajes',
        });
      for (const v of enRevision.slice(0, 1)) tareas.push({ icono: 'video', texto: `Tu video «${v.titulo}» está en revisión`, nota: `Enviado ${formatearFecha(v.enviado)}`, ruta: '/videos' });
      if (!rifador.cuentaBancaria) tareas.push({ icono: 'banco', texto: 'Registra tu cuenta bancaria', ruta: '/cuenta/banco' });
      return {
        hoy: inicio.hoy,
        nombre,
        ventasHoy: inicio.ventasHoy,
        enVenta,
        enCurso,
        cupo: calcularCupo(enviadas, inicio.hoy, reglas.rifasPorMes),
        mes: inicio.cupo.mes,
        tareas,
        reglas: false,
      };
    },
    [variante],
  );
}

function Segmentos({ cupo }: { cupo: Cupo }) {
  return (
    <div className="w4-segmentos" role="img" aria-label={`${cupo.usadas} de ${cupo.maximo} rifas usadas`}>
      {Array.from({ length: cupo.maximo }, (_, i) => (
        <i key={i} className={i < cupo.usadas ? undefined : 'is-libre'} />
      ))}
      <span className="cl-dato" style={{ fontSize: 12, lineHeight: '17px' }}>
        {cupo.usadas} de {cupo.maximo}
      </span>
    </div>
  );
}

function TextoCupo({ cupo, mes }: { cupo: Cupo; mes: string }) {
  if (cupo.restantes === 0) {
    return (
      <p className="cl-cuerpo-fuerte">
        Ya creaste <N>{cupo.usadas}</N> rifas en {mes}. Podrás crear otra desde el <N>{cupo.proximaFecha ? formatearFecha(cupo.proximaFecha) : ''}</N>.
      </p>
    );
  }
  return (
    <p className="cl-cuerpo-fuerte">
      {cupo.restantes === 1 ? 'Te queda' : 'Te quedan'} <N>{cupo.restantes}</N> {cupo.restantes === 1 ? 'rifa' : 'rifas'} en {mes}
    </p>
  );
}

function TarjetaCupo({ cupo, mes, movil }: { cupo: Cupo; mes: string; movil?: boolean }) {
  const sin = cupo.restantes === 0;
  return (
    <section className={movil ? 'w4-cupo-m' : 'w4-cupo'} aria-label="Cupo del mes">
      <Segmentos cupo={cupo} />
      <TextoCupo cupo={cupo} mes={mes} />
      {sin ? null : <p className="w4-pie cl-texto-2">Cuentan por el mes en que envías la rifa a revisión.</p>}
      <Link className={`cl-btn${movil && !sin ? '' : ' cl-btn--secundario'}`} href="/crear/premio">
        {sin ? 'Preparar un borrador' : 'Crear rifa'}
      </Link>
    </section>
  );
}

function datosRifa(rifa: Rifa, hoy: string) {
  const pct = Math.round((rifa.vendidos * 100) / rifa.boletos);
  return {
    pct,
    sorteo: `Sorteo ${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`,
    loteria: loteria(rifa.loteria).nombre,
    faltan: diasEntre(hoy, rifa.fechaSorteo),
    avance: `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)} boletos · ${pct} %`,
    recaudo: formatearPesos(rifa.vendidos * rifa.precio),
    disponibles: formatearCantidad(rifa.boletos - rifa.vendidos - rifa.reservados),
  };
}

function Progreso({ pct }: { pct: number }) {
  return (
    <div className="cl-progreso">
      <div className="cl-progreso__barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Boletos vendidos">
        <span style={{ ['--valor' as string]: `${pct}%` }} />
      </div>
    </div>
  );
}

function RifaGrande({ rifa, hoy, alto }: { rifa: Rifa; hoy: string; alto: number }) {
  const d = datosRifa(rifa, hoy);
  return (
    <Link className="w4-rifa-g" href={rutaDeRifa(rifa)}>
      <div className="cl-foto w4-rifa-g__foto" style={{ height: alto }}>
        <Icono nombre="premio" tamano={48} />
        <span className="cl-foto__nota">Foto del premio</span>
      </div>
      <div className="w4-rifa-g__cuerpo">
        <div className="w4-rifa-g__cabeza">
          <div className="w4-pila-6">
            <span className="cl-etiqueta cl-etiqueta--activa" style={{ alignSelf: 'flex-start' }}>
              {rifa.estado}
            </span>
            <h3 className="w4-rifa-h__nombre">{rifa.titulo}</h3>
            <p className="cl-dato cl-texto-2">{d.sorteo}</p>
            <p className="w4-pie cl-texto-2">
              {d.loteria} · Faltan <N>{d.faltan}</N> días
            </p>
          </div>
          {rifa.autorizacion ? <span className="cl-dato cl-texto-2 w4-res">{rifa.autorizacion}</span> : null}
        </div>
        <div className="w4-pila-8">
          <Progreso pct={d.pct} />
          <p className="cl-dato">{d.avance}</p>
        </div>
        <hr className="w4-sep" />
        <div className="w4-rifa-g__datos">
          <div>
            <p className="w4-pie cl-texto-2">Recaudo</p>
            <p className="w4-dato20">{d.recaudo}</p>
          </div>
          <div>
            <p className="w4-pie cl-texto-2">Disponibles</p>
            <p className="w4-dato20">{d.disponibles}</p>
          </div>
        </div>
      </div>
    </Link>
  );
}

function RifaMovil({ rifa, hoy }: { rifa: Rifa; hoy: string }) {
  const d = datosRifa(rifa, hoy);
  return (
    <Link className="w4-rifa-v" href={rutaDeRifa(rifa)}>
      <div className="cl-foto">
        <Icono nombre="premio" tamano={32} />
      </div>
      <div className="w4-rifa-v__cuerpo">
        <span className="cl-etiqueta cl-etiqueta--activa" style={{ alignSelf: 'flex-start' }}>
          {rifa.estado}
        </span>
        <h3 className="cl-cuerpo-fuerte">{rifa.titulo}</h3>
        <p className="cl-dato cl-texto-2">{d.sorteo}</p>
        <p className="w4-pie cl-texto-2">
          {d.loteria} · Faltan <N>{d.faltan}</N> días
        </p>
      </div>
      <div className="w4-rifa-v__abajo">
        <Progreso pct={d.pct} />
        <p className="cl-dato">{d.avance}</p>
        <div className="w4-par">
          <span className="w4-pie cl-texto-2">Recaudo</span>
          <span className="cl-dato">{d.recaudo}</span>
        </div>
        <div className="w4-par">
          <span className="w4-pie cl-texto-2">Disponibles</span>
          <span className="cl-dato">{d.disponibles}</span>
        </div>
        {rifa.autorizacion ? (
          <p className="cl-dato cl-texto-2" style={{ fontSize: 12, lineHeight: '17px' }}>
            {rifa.autorizacion}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

function RifaEnCurso({ r }: { r: Compacta }) {
  return (
    <Link className="w4-rifa-r" href={r.ruta}>
      <div className="cl-foto">
        <Icono nombre="premio" tamano={32} />
      </div>
      <div className="w4-pila-4">
        <span className="cl-etiqueta cl-etiqueta--pendiente" style={{ alignSelf: 'flex-start' }}>
          {r.estado}
        </span>
        <h3 className="w4-rifa-h__nombre">{r.titulo}</h3>
        <p className="cl-dato cl-texto-2">Enviada a revisión el {formatearFecha(r.enviada)}</p>
      </div>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}

function Tareas({ tareas, reglas }: { tareas: Tarea[]; reglas: boolean }) {
  return (
    <section aria-label="Pendientes">
      <div className="w4-seccion-cab">
        <h2 className="cl-h3">Pendientes</h2>
        <span className="w4-n">{tareas.length}</span>
      </div>
      <div className="cl-lista w4-tareas">
        {tareas.map((t, i) => (
          <Link key={i} className="cl-lista__fila" href={t.ruta} style={i === tareas.length - 1 ? { borderBottom: 0 } : undefined}>
            <Icono nombre={t.icono} tamano={20} />
            <span className="cl-lista__texto">
              {t.texto}
              {t.nota ? <small className="w4-n">{t.nota}</small> : null}
            </span>
            <Icono nombre="adelante" tamano={20} />
          </Link>
        ))}
      </div>
      {reglas ? (
        <Link className="w4-enlace w4-mas-abajo" href="/bienvenida">
          Repasa las seis reglas
        </Link>
      ) : null}
    </section>
  );
}

function VentasHoy({ v, enVenta, movil }: { v: { boletos: number; recaudo: number }; enVenta: Tarjeta[]; movil?: boolean }) {
  const primera = enVenta[0];
  return (
    <section className={movil ? 'w4-tarjeta-m' : 'w4-ventas-v'} aria-label="Ventas de hoy">
      <p className="w4-rotulo">VENTAS DE HOY</p>
      <p className="w4-dato28" style={movil ? { marginTop: 4 } : undefined}>
        {formatearCantidad(v.boletos)} boletos
      </p>
      <p className="w4-dato16 cl-texto-2">{formatearPesos(v.recaudo)}</p>
      {v.boletos === 0 ? (
        <p className="w4-pie cl-texto-2" style={movil ? { marginTop: 4 } : undefined}>
          Hoy aún no hay ventas. Compartir tu rifa ayuda.{' '}
          {primera ? (
            <Link className="w4-enlace" href={`/rifas/${primera.rifa.id}?estado=compartir`}>
              Compartir
            </Link>
          ) : null}
        </p>
      ) : (
        <p className="w4-pie cl-texto-2" style={movil ? { marginTop: 4 } : undefined}>
          En todas tus rifas en venta.
        </p>
      )}
      {!movil && enVenta.length > 0 ? (
        <>
          <hr className="w4-sep" />
          {enVenta.map((t) => (
            <div key={t.rifa.id}>
              <p className="cl-cuerpo-fuerte">{t.rifa.titulo}</p>
              <p className="cl-dato">
                {formatearCantidad(t.hoy.boletos)} boletos · {formatearPesos(t.hoy.recaudo)}
              </p>
            </div>
          ))}
        </>
      ) : null}
    </section>
  );
}

function Escritorio({ d }: { d: Vista }) {
  const total = d.enVenta.length + d.enCurso.length;
  return (
    <div className="w4-inicio r4-escritorio">
      {total === 0 ? (
        <section className="w4-col-izq w4-vacio-rifas" aria-label="Rifas activas">
          <div className="cl-estado">
            <span className="cl-icono-caja cl-icono-caja--l">
              <Icono nombre="premio" tamano={32} />
            </span>
            <h2 className="cl-estado__titulo">Aún no tienes rifas</h2>
            <p className="cl-estado__texto">Te guiamos paso a paso: premio, boletos, sorteo, evidencias y póliza. La revisamos contigo antes de publicarla.</p>
          </div>
        </section>
      ) : (
        <section className="w4-col-izq" aria-label="Rifas activas">
          <div className="w4-seccion-cab">
            <h2 className="cl-h3">Rifas activas</h2>
            <span className="w4-n">{total}</span>
            <Link className="w4-enlace w4-seccion-cab__fin" href="/rifas">
              Ver todas mis rifas
            </Link>
          </div>
          <div className="w4-pila-16">
            {d.enVenta.map((t) => (
              <RifaGrande key={t.rifa.id} rifa={t.rifa} hoy={d.hoy} alto={total > 1 ? 196 : 352} />
            ))}
            {d.enCurso.map((r) => (
              <RifaEnCurso key={r.titulo} r={r} />
            ))}
          </div>
        </section>
      )}
      <div className="w4-col-der">
        {d.ventasHoy ? <VentasHoy v={d.ventasHoy} enVenta={d.enVenta} /> : null}
        <TarjetaCupo cupo={d.cupo} mes={d.mes} />
        <Tareas tareas={d.tareas} reglas={d.reglas} />
      </div>
    </div>
  );
}

function Movil({ d }: { d: Vista }) {
  const total = d.enVenta.length + d.enCurso.length;
  return (
    <div className="r4-movil r4-inicio-movil">
      <div className="w4-movil-saludo">
        <h1 className="cl-h2">Hola, {d.nombre}</h1>
        <p className="cl-dato cl-texto-2" style={{ fontSize: 12, lineHeight: '17px' }}>
          {fechaConDia(d.hoy)}
        </p>
      </div>
      {d.ventasHoy ? <VentasHoy v={d.ventasHoy} enVenta={d.enVenta} movil /> : null}
      <TarjetaCupo cupo={d.cupo} mes={d.mes} movil />
      <section aria-label="Rifas activas">
        <div className="w4-seccion-cab" style={{ marginBottom: 12 }}>
          <h2 className="cl-h3">Rifas activas</h2>
          <span className="w4-n">{total}</span>
        </div>
        {total === 0 ? (
          <div className="cl-estado">
            <span className="cl-icono-caja cl-icono-caja--l">
              <Icono nombre="premio" tamano={32} />
            </span>
            <h2 className="cl-estado__titulo">Aún no tienes rifas</h2>
            <p className="cl-estado__texto">Te guiamos paso a paso: premio, boletos, sorteo, evidencias y póliza. La revisamos contigo antes de publicarla.</p>
          </div>
        ) : (
          <div className="w4-pila-12">
            {d.enVenta.map((t) => (
              <RifaMovil key={t.rifa.id} rifa={t.rifa} hoy={d.hoy} />
            ))}
            {d.enCurso.map((r) => (
              <RifaEnCurso key={r.titulo} r={r} />
            ))}
          </div>
        )}
        {total > 0 ? (
          <Link className="w4-enlace w4-mas-abajo" href="/rifas">
            Ver todas mis rifas
          </Link>
        ) : null}
      </section>
      <Tareas tareas={d.tareas} reglas={d.reglas} />
    </div>
  );
}

export function Inicio() {
  const variante = useVariante();
  const datos = useInicio(variante);
  const d = datos.estado === 'listo' ? datos.datos : null;
  return (
    <MarcoEscritorio
      activo="inicio"
      migas={d ? <span className="w4-cab-fecha">{fechaConDia(d.hoy)}</span> : undefined}
      titulo={d ? `Hola, ${d.nombre}` : 'Inicio'}
      claseContenido="r4-inicio"
      sinCabeceraEnMovil
      avisos
      {...(d && (variante === 'nuevo' || variante === 'sin-cupo')
        ? {
            menu: {
              ...(variante === 'nuevo' ? { mensajes: 0, preguntas: 0 } : {}),
              cupo: { mes: d.mes, usadas: d.cupo.usadas, maximo: d.cupo.maximo, ...(d.cupo.proximaFecha ? { proximaFecha: d.cupo.proximaFecha } : {}) },
            },
          }
        : {})}
    >
      {datos.estado === 'cargando' ? (
        <Cargando texto="Cargando tu inicio…" />
      ) : datos.estado === 'error' ? (
        <ErrorCarga titulo="No pudimos cargar tu inicio." texto="Revisa tu conexión e inténtalo de nuevo." reintentar={datos.recargar} />
      ) : (
        <>
          <Escritorio d={datos.datos} />
          <Movil d={datos.datos} />
        </>
      )}
    </MarcoEscritorio>
  );
}
