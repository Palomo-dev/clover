'use client';

/**
 * C9 · Boletos (tableros Boletos, BoletosSorteados, BoletosVacio, BoletosCargando y los de tableta).
 * El premio por reclamar va primero, en Trébol; luego las rifas que faltan por jugar y las que ya se jugaron. Al lado,
 * el próximo sorteo. `/boletos?boleto=<id>` (desde C7) resalta la rifa de ese boleto.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { avancePremio, faltan, fecha, fechaHora, miles, premioRecibido, type BoletoConRifa, type Reclamo } from '@clover/datos-compradores';
import { Etiqueta } from '@clover/ui-web';
import { useConsulta, useDemo } from '@/datos/consulta';
import { Icono, Marco, Pagina } from '@/locales';
import { useControl } from '@/datos/control';
import { AvisoSinLimite, BannerExcluido } from '@/locales/control/en-compra';
import { RegaloAviso } from '@/locales/cuenta2026/regalo-entradas';
import { Cargando, Columnas, Encabezado, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion, FotoRifa, Tarjeta } from '@/locales/kit';
import { useSinRed } from '@/locales/f1/comun';
import { Ficha, textoCuenta, useAhora, useAviso, useCuenta, useRecordar, useRequiereSesion } from '@/locales/f2';
import { BoletosCelular } from '@/locales/f2/boletos-celular';
import { useCelular } from '@/locales/f2/celular';
import { InvitaCelular, useInvitar } from '@/locales/f2/sin-sesion';

type Filtro = 'todos' | 'por_sortear' | 'sorteados';
type Seccion = 'accion' | 'proximos' | 'realizados';

interface Grupo {
  rifaId: string;
  items: BoletoConRifa[];
  seccion: Seccion;
  reclamo?: Reclamo;
}

const SECCIONES: { id: Seccion; titulo: string }[] = [
  { id: 'accion', titulo: 'Por reclamar' },
  { id: 'proximos', titulo: 'Próximos sorteos' },
  { id: 'realizados', titulo: 'Ya se jugaron' },
];

function agrupar(lista: BoletoConRifa[], reclamos: Reclamo[]): Grupo[] {
  const mapa = new Map<string, BoletoConRifa[]>();
  for (const b of lista) mapa.set(b.rifa.id, [...(mapa.get(b.rifa.id) ?? []), b]);
  const grupos: Grupo[] = [];
  for (const [rifaId, items] of mapa) {
    // La ganadora primero dentro del grupo.
    items.sort((a, b) => Number(b.boleto.estado === 'ganador') - Number(a.boleto.estado === 'ganador') || a.boleto.numero.localeCompare(b.boleto.numero));
    const ganador = items.find((i) => i.boleto.estado === 'ganador');
    const reclamo = ganador ? reclamos.find((r) => r.boletoId === ganador.boleto.id) : undefined;
    const cerrado = premioRecibido(reclamo) || (!reclamo?.combo && reclamo?.pasos.declaracion === 'hecho');
    const estado = items[0]?.boleto.estado;
    const seccion: Seccion = ganador && !cerrado ? 'accion' : estado === 'en_venta' || estado === 'sorteo_pendiente' ? 'proximos' : 'realizados';
    grupos.push({ rifaId, items, seccion, reclamo });
  }
  const fechaDe = (g: Grupo) => Date.parse(g.items[0]?.rifa.fechaSorteo ?? '');
  return grupos.sort((a, b) =>
    a.seccion !== b.seccion
      ? SECCIONES.findIndex((s) => s.id === a.seccion) - SECCIONES.findIndex((s) => s.id === b.seccion)
      : a.seccion === 'realizados'
        ? fechaDe(b) - fechaDe(a)
        : fechaDe(a) - fechaDe(b),
  );
}

const FILTROS: readonly [Filtro, string][] = [
  ['todos', 'Todos'],
  ['por_sortear', 'Por sortear'],
  ['sorteados', 'Sorteados'],
];
/** Con más boletos que estos en una rifa, el resto se cuenta: «+4 más». */
const MAXIMO = 6;

export default function PaginaBoletos() {
  const celular = useCelular();
  const conSesion = useRequiereSesion(celular);
  const invitar = useInvitar();
  const { control } = useControl();
  const excluida = control?.estado === 'autoexclusion';
  const demo = useDemo();
  const sinRed = useSinRed();
  const pedido = useSearchParams().get('boleto');
  const consulta = useConsulta(
    async (repo) => {
      const lista = await repo.boletos();
      const ganadores = lista.filter((b) => b.boleto.estado === 'ganador');
      const reclamos = await Promise.all(ganadores.map((g) => repo.reclamo(g.boleto.id).catch(() => null)));
      return { lista, reclamos: reclamos.filter((r): r is Reclamo => r !== null) };
    },
    [],
    // Una sola consulta, cuando ya hay sesión: cada boleto ya trae código, fecha, valor y titular.
    { activa: conSesion },
  );
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const caja = useRef<HTMLDivElement>(null);
  const ahora = useAhora();

  const grupos = useMemo(() => {
    if (consulta.estado !== 'listo' || demo === 'vacio') return [];
    return agrupar(consulta.datos.lista, consulta.datos.reclamos);
  }, [consulta.estado, consulta.datos, demo]);

  if (invitar) return <InvitaCelular raiz texto="Ingresa para ver tus boletos." />;
  if (celular) {
    const libre = consulta.estado !== 'error' && !(consulta.estado === 'listo' && grupos.length === 0);
    return (
      <Marco activa="boletos" pie>
        {libre && (control?.estado === 'libre' && control.preguntarLimite ? <AvisoSinLimite /> : <RegaloAviso />)}
        <BoletosCelular
          estado={consulta.estado}
          grupos={grupos}
          total={consulta.estado === 'listo' ? consulta.datos.lista.length : 0}
          filtro={filtro}
          alFiltrar={setFiltro}
          alReintentar={consulta.recargar}
          excluida={excluida}
          pedido={pedido}
        />
      </Marco>
    );
  }

  if (consulta.estado === 'error') {
    return (
      <Marco activa="boletos" pie>
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga titulo="No pudimos cargar tus boletos" alReintentar={consulta.recargar} />}
        </Pagina>
      </Marco>
    );
  }

  if (consulta.estado === 'listo' && grupos.length === 0) {
    return (
      <Marco activa="boletos" pie>
        <Pagina className="cw-llena">
          <BannerExcluido />
          <EstadoCentrado
            tono="exito"
            icono="boleto"
            titulo="Aún no tienes boletos"
            texto={excluida ? 'Los que tengas en juego aparecen aquí, con su resultado.' : 'Cuando compres uno, aparece aquí con su número, la fecha del sorteo y el resultado.'}
            acciones={
              excluida ? null : <>
                <Link className="cl-btn" href="/descubrir">
                  Descubrir rifas
                </Link>
                <Link className="cl-btn cl-btn--secundario" href="/rifas">
                  Ver el catálogo
                </Link>
              </>
            }
          />
        </Pagina>
      </Marco>
    );
  }

  const visibles = grupos.filter((g) => (filtro === 'todos' ? true : filtro === 'por_sortear' ? g.seccion === 'proximos' : g.seccion !== 'proximos'));
  const total = consulta.estado === 'listo' ? consulta.datos.lista.length : 0;
  const siguiente = grupos.find((g) => g.seccion === 'proximos' && ahora !== null && Date.parse(g.items[0]?.rifa.fechaSorteo ?? '') > ahora.getTime());

  // Las flechas pasan de una rifa a otra; Enter abre.
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const filas = [...(caja.current?.querySelectorAll<HTMLElement>('[data-fila]') ?? [])];
    const i = filas.indexOf(document.activeElement as HTMLElement);
    const otra = filas[i + (e.key === 'ArrowDown' ? 1 : -1)];
    if (i < 0 || !otra) return;
    e.preventDefault();
    otra.focus();
  };

  return (
    <Marco activa="boletos" pie>
      {/* Una sola pregunta a la vez. */}
      {control?.estado === 'libre' && control.preguntarLimite ? <AvisoSinLimite /> : <RegaloAviso />}
      <Pagina className="cw-boletos">
        <Encabezado
          titulo="Boletos"
          acciones={
            <Link className="cl-btn cl-btn--secundario" href="/verificar" aria-label="Verificar un boleto">
              <Icono nombre="verificado" />
              <span className="cw-solo-escritorio">Verificar un boleto</span>
              <span className="cw-solo-celular">Verificar</span>
            </Link>
          }
        />
        <BannerExcluido />
        <div className="cw-boletos__filtros">
          <div className="cl-chips" role="group" aria-label="Filtrar boletos">
            {FILTROS.map(([id, texto]) => (
              <button key={id} className="cl-chip" type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                {texto}
              </button>
            ))}
          </div>
          {total > 0 && (
            <p>
              {grupos.length} {grupos.length === 1 ? 'rifa' : 'rifas'} · {total} {total === 1 ? 'boleto' : 'boletos'}
            </p>
          )}
        </div>
        {consulta.estado === 'cargando' ? (
          <Cargando etiqueta="Cargando tus boletos">
            <div className="cw-boletos__esqueleto">
              <div>
                <Esqueleto alto={250} />
                <Esqueleto ancho={200} alto={24} />
                <Esqueleto alto={100} />
                <Esqueleto alto={100} />
                <Esqueleto alto={100} />
              </div>
              <Esqueleto alto={330} />
            </div>
          </Cargando>
        ) : (
          <Columnas className="cw-boletos__columnas" etiquetaLateral="Tu próximo sorteo" lateral={<Lateral {...(siguiente ? { grupo: siguiente } : {})} />}>
            <div ref={caja} onKeyDown={teclas}>
              {visibles.length === 0 && (
                <div className="cw-boletos__nada" role="status">
                  <p>{filtro === 'por_sortear' ? 'No tienes boletos por sortear.' : 'Todavía no se ha sorteado ninguna de tus rifas.'}</p>
                  <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setFiltro('todos')}>
                    Ver todos
                  </button>
                </div>
              )}
              {SECCIONES.map((s) => {
                const suyos = visibles.filter((g) => g.seccion === s.id);
                if (!suyos.length) return null;
                return (
                  <section key={s.id} className="cw-boletos__seccion" aria-label={s.titulo}>
                    {s.id === 'accion' ? (
                      suyos.map((g) => <PorReclamar key={g.rifaId} grupo={g} />)
                    ) : (
                      <>
                        <h2>{s.titulo}</h2>
                        {suyos.map((g) => (
                          <FilaRifa key={g.rifaId} grupo={g} resaltada={g.items.some((i) => i.boleto.id === pedido)} pedido={pedido} />
                        ))}
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </Columnas>
        )}
      </Pagina>
    </Marco>
  );
}

function Fichas({ grupo, sin, pedido }: { grupo: Grupo; sin?: string; pedido?: string | null }) {
  const items = grupo.items.filter((i) => i.boleto.id !== sin);
  if (!items.length) return null;
  const mas = items.length - MAXIMO;
  return (
    <span className="cw-boletos__fichas">
      {items.slice(0, MAXIMO).map(({ boleto }) => (
        <Ficha
          key={boleto.id}
          numero={boleto.numero}
          tono={boleto.estado === 'ganador' ? 'ganador' : boleto.estado === 'no_ganador' ? 'no' : 'tuyo'}
          href={`/boletos/${boleto.id}`}
          {...(boleto.id === pedido && grupo.items.length > 1 ? { className: 'is-pedido' } : {})}
        />
      ))}
      {mas > 0 && <span>+{mas} más</span>}
    </span>
  );
}

/** El premio por reclamar: lo único de la página que tiene plazo. */
function PorReclamar({ grupo }: { grupo: Grupo }) {
  const ganador = grupo.items.find((i) => i.boleto.estado === 'ganador');
  if (!ganador) return null;
  const { boleto, rifa } = ganador;
  const avance = avancePremio(grupo.reclamo);
  return (
    <article className="cw-ganado cl-bloque--trebol" aria-label={`${rifa.nombre}, ganaste con el boleto ${boleto.numero}`}>
      <div className="cw-ganado__texto">
        <p className="cw-ganado__plazo">
          <Etiqueta tono="activa" icono="ganador">
            Ganador
          </Etiqueta>
          {grupo.reclamo && (
            <span>
              {avance === 'por_reclamar'
                ? `Reclama antes del ${fecha(grupo.reclamo.plazo)}`
                : grupo.reclamo.combo
                  ? `Vas en ${grupo.reclamo.combo.entregados} de ${grupo.reclamo.combo.total}`
                  : 'Ya te lo entregaron'}
            </span>
          )}
        </p>
        <Link data-fila className="cw-ganado__numero" href={`/boletos/${boleto.id}`} aria-label={`Abrir el boleto ${boleto.numero}`}>
          {boleto.numero}
        </Link>
        <h2>{rifa.nombre}</h2>
        <Fichas grupo={grupo} sin={boleto.id} />
      </div>
      <div className="cw-ganado__lado">
        <div className="cw-foto">
          <FotoRifa rifa={rifa} />
        </div>
        <Link className="cl-btn" href={`/boletos/${boleto.id}/premio`}>
          {avance === 'por_reclamar' ? (grupo.reclamo?.combo ? 'Reclamar mis premios' : 'Reclamar mi premio') : grupo.reclamo?.combo ? 'Ver tus premios' : 'Ver tu premio'}
          <Icono nombre="adelante" />
        </Link>
      </div>
    </article>
  );
}

/** Una rifa con tus números. La fila abre el primer boleto (o el resultado si ya se jugó); cada número, el suyo. */
function FilaRifa({ grupo, resaltada, pedido }: { grupo: Grupo; resaltada: boolean; pedido: string | null }) {
  const primero = grupo.items.find((i) => i.boleto.id === pedido) ?? grupo.items[0];
  const cuenta = useCuenta(primero?.rifa.fechaSorteo);
  if (!primero) return null;
  const { rifa, boleto } = primero;
  const numeros = grupo.items.map((i) => i.boleto.numero).join(', ');
  const gano = grupo.items.find((i) => i.boleto.estado === 'ganador');
  const vendidos = `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`;
  const detalle =
    grupo.seccion === 'realizados'
      ? gano
        ? `Ganaste con el ${gano.boleto.numero}`
        : rifa.resultado
          ? `Ganó el ${rifa.resultado.numeroGanador}`
          : boleto.estado === 'no_ganador'
            ? 'Esta vez no ganaste'
            : `Se sorteó el ${fecha(rifa.fechaSorteo)}`
      : cuenta
        ? textoCuenta(cuenta)
        : `Sorteo ${fechaHora(rifa.fechaSorteo)}`;
  return (
    <article className={`cw-rifa-fila${resaltada ? ' is-pedida' : ''}`}>
      <div className="cw-foto">
        <FotoRifa rifa={rifa} />
      </div>
      <div className="cw-rifa-fila__texto">
        <h3>
          <Link
            data-fila
            href={grupo.seccion === 'realizados' ? `/boletos/${(gano ?? primero).boleto.id}/resultado` : `/boletos/${boleto.id}`}
            aria-label={`${rifa.nombre}, ${detalle.toLowerCase()}, ${grupo.items.length === 1 ? 'boleto' : 'boletos'} ${numeros}`}
            aria-current={resaltada || undefined}
          >
            {rifa.nombre}
          </Link>
        </h3>
        <p>
          {[detalle, rifa.loteria || 'Número aleatorio'].filter(Boolean).join(' · ')}
          {grupo.seccion === 'proximos' && <span className="cw-solo-escritorio"> · {boleto.estado === 'en_venta' ? vendidos : `ventas cerradas, ${vendidos}`}</span>}
        </p>
      </div>
      <Fichas grupo={grupo} pedido={pedido} />
      <Icono nombre="adelante" tam={20} />
    </article>
  );
}

/** «Tu próximo sorteo» y por qué confiar. */
function Lateral({ grupo }: { grupo?: Grupo }) {
  return (
    <>
      {grupo && <Proximo key={grupo.rifaId} grupo={grupo} />}
      <div className="cw-bloque cl-bloque--pino">
        <h2>Todo se sortea aquí mismo</h2>
        <p>Cada boleto tiene un código y un sello público que cualquiera puede comprobar.</p>
      </div>
    </>
  );
}

function Proximo({ grupo }: { grupo: Grupo }) {
  const primero = grupo.items[0];
  const rifaId = primero?.rifa.id ?? '';
  const cuenta = useCuenta(primero?.rifa.fechaSorteo);
  const sorteo = useConsulta((r) => r.sorteo(rifaId).catch(() => null), [rifaId]);
  const { mostrar, aviso } = useAviso();
  const recordar = useRecordar(rifaId, (sorteo.estado === 'listo' && sorteo.datos?.recordatorio?.activo) || false);
  if (!primero) return null;
  const { rifa } = primero;
  const cambiar = async () => {
    const r = await recordar.alternar();
    if (typeof r === 'string') mostrar(r, 'alerta');
    else mostrar(r ? 'Te recordamos el sorteo' : 'Quitamos el aviso', r ? 'notificaciones' : 'sin-notificaciones');
  };
  return (
    <Tarjeta className="cw-proximo">
      <p className="cw-proximo__rotulo">Tu próximo sorteo</p>
      <p className="cw-proximo__cuenta">{!cuenta ? ' ' : 'texto' in cuenta ? cuenta.texto : cuenta.tipo === 'dias' ? faltan(new Date(), rifa.fechaSorteo) : cuenta.cifra}</p>
      <p className="cw-proximo__fecha">
        {fechaHora(rifa.fechaSorteo)} · {rifa.loteria || 'Número aleatorio'}
      </p>
      <div className="cw-proximo__rifa">
        <div className="cw-foto">
          <FotoRifa rifa={rifa} />
        </div>
        <h2>{rifa.nombre}</h2>
      </div>
      <Fichas grupo={grupo} />
      <Link className="cl-btn cl-btn--bloque" href={`/rifas/${rifa.id}/sorteo`}>
        Ver el sorteo en vivo
      </Link>
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" aria-pressed={recordar.encendido} disabled={recordar.ocupado} onClick={() => void cambiar()}>
        <Icono nombre={recordar.encendido ? 'check' : 'notificaciones'} />
        {recordar.encendido ? 'Te lo recordamos' : 'Recordarme el sorteo'}
      </button>
      {aviso}
    </Tarjeta>
  );
}
