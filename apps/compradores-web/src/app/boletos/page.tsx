'use client';

/**
 * C9 · Boletos (`/boletos?boleto=<id>`). Lista agrupada por rifa (8 col) y vista previa del boleto
 * seleccionado (4 col, fija), con «Requiere tu acción», «Próximos sorteos» y «Sorteos realizados».
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { fecha, fechaHora, miles, nombreLoteria, porcentaje, type BoletoConRifa, type Reclamo } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { Cargando, Esqueleto, Icono, Marco, Pagina, Responsable } from '@/locales';
import {
  BoletoCompacto,
  BoletoGrande,
  ErrorZona,
  EtiquetaBoleto,
  FotoPremio,
  SiluetaBoleto,
  TEXTO_ESTADO,
  textoCuenta,
  useCuenta,
  useRequiereSesion,
} from '@/locales/f2';

type Filtro = 'todos' | 'por_sortear' | 'sorteados';
type Seccion = 'accion' | 'proximos' | 'realizados';

interface Grupo {
  rifaId: string;
  items: BoletoConRifa[];
  seccion: Seccion;
  reclamo?: Reclamo;
}

const SECCIONES: { id: Seccion; titulo: string }[] = [
  { id: 'accion', titulo: 'Requiere tu acción' },
  { id: 'proximos', titulo: 'Próximos sorteos' },
  { id: 'realizados', titulo: 'Sorteos realizados' },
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
    const cerrado = reclamo?.pasos.declaracion === 'hecho';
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

export default function PaginaBoletos() {
  const conSesion = useRequiereSesion();
  const demo = useDemo();
  const router = useRouter();
  const params = useSearchParams();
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
  const [elegido, setElegido] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);

  const grupos = useMemo(() => {
    if (consulta.estado !== 'listo' || demo === 'vacio') return [];
    return agrupar(consulta.datos.lista, consulta.datos.reclamos);
  }, [consulta.estado, consulta.datos, demo]);

  const visibles = grupos.filter((g) =>
    filtro === 'todos' ? true : filtro === 'por_sortear' ? g.seccion === 'proximos' : g.seccion !== 'proximos',
  );
  // Al llegar desde C7 o desde un enlace a un boleto (?boleto=), queda seleccionado ese.
  const pedido = params.get('boleto');
  const seleccionado =
    visibles.find((g) => g.rifaId === elegido) ??
    visibles.find((g) => g.items.some((i) => i.boleto.id === pedido)) ??
    visibles[0];

  const vacio = consulta.estado === 'listo' && grupos.length === 0;
  const total = consulta.estado === 'listo' && demo !== 'vacio' ? consulta.datos.lista.length : 0;

  const abrir = (g: Grupo) => {
    const b = g.items.find((i) => i.boleto.id === pedido) ?? g.items[0];
    if (b) router.push(`/boletos/${b.boleto.id}`);
  };

  const elegir = (g: Grupo) => {
    // Entre 768 y 1279 no hay vista previa: el clic abre C10.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1279px)').matches) abrir(g);
    else setElegido(g.rifaId);
  };

  const teclas = (e: KeyboardEvent<HTMLElement>, g: Grupo) => {
    if (e.target !== e.currentTarget) return;
    const i = visibles.indexOf(g);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const otro = visibles[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (otro) {
        setElegido(otro.rifaId);
        lista.current?.querySelector<HTMLElement>(`[data-rifa="${otro.rifaId}"]`)?.focus();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (seleccionado?.rifaId === g.rifaId) abrir(g);
      else setElegido(g.rifaId);
    } else if (e.key === ' ') {
      e.preventDefault();
      setElegido(g.rifaId);
    }
  };

  const cabecera = (
    <div className="cw-f2-cabecera">
      <div>
        <h1 className="cl-h1">Boletos</h1>
        {consulta.estado === 'cargando' ? (
          <Esqueleto ancho={140} alto={12} className="cw-f2-esq-resumen" />
        ) : (
          !vacio &&
          consulta.estado === 'listo' && (
            <p className="cw-f2-resumen">
              <b>{grupos.length}</b> {grupos.length === 1 ? 'rifa' : 'rifas'} · <b>{total}</b> {total === 1 ? 'boleto' : 'boletos'}
            </p>
          )
        )}
      </div>
      <Link className="cl-btn cl-btn--secundario cw-f2-btn-verificar" href="/verificar" aria-label="Verificar un boleto">
        <Icono nombre="verificado" />
        <span>Verificar un boleto</span>
      </Link>
    </div>
  );

  const chips = (
    <div className="cl-chips" role="group" aria-label="Filtrar boletos" style={{ marginTop: 24 }}>
      {(
        [
          ['todos', 'Todos'],
          ['por_sortear', 'Por sortear'],
          ['sorteados', 'Sorteados'],
        ] as const
      ).map(([id, texto]) => (
        <button key={id} className="cl-chip" type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
          {texto}
        </button>
      ))}
    </div>
  );

  let contenido;
  if (consulta.estado === 'cargando') {
    contenido = (
      <div className="cw-reticula">
        <div className="cw-c8">
          {cabecera}
          {chips}
          <Cargando etiqueta="Cargando tus boletos">
            <div className="cw-f2-lista-sec" style={{ marginTop: 32 }}>
              <Esqueleto ancho={160} alto={12} />
              {[0, 1, 2].map((i) => (
                <div className="cw-f2-grupo" key={i} aria-hidden="true">
                  <div className="cw-f2-grupo__cabeza">
                    <Esqueleto ancho={64} alto={64} className="cw-f2-esq-foto" />
                    <div className="cw-f2-grupo__texto" style={{ gap: 10, paddingTop: 4 }}>
                      <Esqueleto ancho={240} alto={16} />
                      <Esqueleto ancho={360} alto={12} />
                    </div>
                    <Esqueleto ancho={96} alto={24} className="cw-f2-esq-etiqueta" />
                  </div>
                </div>
              ))}
            </div>
          </Cargando>
        </div>
        <aside className="cw-c4 cw-f2-previa cw-f2-solo-1280" aria-hidden="true">
          <SiluetaBoleto />
          <Esqueleto ancho={358} alto={48} className="cw-f2-esq-boton" />
        </aside>
      </div>
    );
  } else if (consulta.estado === 'error') {
    contenido = (
      <div className="cw-reticula">
        <div className="cw-c8">
          {cabecera}
          <div style={{ marginTop: 48 }}>
            <ErrorZona
              titulo="No pudimos cargar tus boletos"
              texto="Revisa tu conexión e intenta de nuevo. Tus boletos siguen registrados a tu nombre."
              alReintentar={consulta.recargar}
            />
          </div>
        </div>
      </div>
    );
  } else if (vacio) {
    contenido = (
      <div className="cw-reticula">
        <div className="cw-c12">{cabecera}</div>
        <div className="cl-estado cw-f2-vacio">
          <span className="cl-icono-caja cw-f2-vacio__caja">
            <Icono nombre="boleto" tam={48} />
          </span>
          <h2 className="cl-estado__titulo">Aún no tienes boletos</h2>
          <p className="cl-estado__texto" style={{ maxWidth: 486 }}>
            Cuando compres uno, aparece aquí con su QR, la fecha del sorteo y el resultado.
          </p>
          <div className="cl-grupo-botones">
            <Link className="cl-btn" href="/descubrir">
              Descubrir rifas
            </Link>
            <Link className="cl-btn cl-btn--secundario" href="/rifas">
              Ver el catálogo
            </Link>
          </div>
          <Responsable className="cw-f2-vacio__responsable" />
        </div>
      </div>
    );
  } else {
    const previa = seleccionado?.items.find((i) => i.boleto.id === pedido) ?? seleccionado?.items[0];
    contenido = (
      <div className="cw-reticula">
        <div className="cw-c8">
          {cabecera}
          {chips}
          <div ref={lista}>
            {visibles.length === 0 ? (
              <div className="cw-f2-sin-resultados" role="status">
                <p className="cl-cuerpo">
                  {filtro === 'por_sortear' ? 'No tienes boletos por sortear.' : 'Todavía no se ha sorteado ninguna de tus rifas.'}
                </p>
                <button className="cl-btn cl-btn--texto" type="button" onClick={() => setFiltro('todos')}>
                  Ver todos
                </button>
              </div>
            ) : (
              SECCIONES.map((s) => {
                const deSeccion = visibles.filter((g) => g.seccion === s.id);
                if (!deSeccion.length) return null;
                return (
                  <section key={s.id} className="cw-f2-lista-sec" style={{ marginTop: 32 }} aria-label={s.titulo}>
                    <h2 className="cw-f2-rotulo">{s.titulo}</h2>
                    {deSeccion.map((g) => (
                      <TarjetaGrupo
                        key={g.rifaId}
                        grupo={g}
                        seleccionado={g.rifaId === seleccionado?.rifaId}
                        alElegir={() => elegir(g)}
                        alTecla={(e) => teclas(e, g)}
                      />
                    ))}
                  </section>
                );
              })
            )}
          </div>
        </div>
        {previa && visibles.length > 0 && (
          <aside className="cw-c4 cw-fija cw-f2-previa cw-f2-solo-1280" aria-label="Vista previa del boleto">
            <BoletoGrande boleto={previa.boleto} rifa={previa.rifa} />
            <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={`/boletos/${previa.boleto.id}`}>
              Abrir el boleto
            </Link>
          </aside>
        )}
      </div>
    );
  }

  return (
    <Marco activa="boletos" pie>
      <Pagina className="cw-f2-c9">{contenido}</Pagina>
    </Marco>
  );
}

function TarjetaGrupo({
  grupo,
  seleccionado,
  alElegir,
  alTecla,
}: {
  grupo: Grupo;
  seleccionado: boolean;
  alElegir: () => void;
  alTecla: (e: KeyboardEvent<HTMLElement>) => void;
}) {
  const primero = grupo.items[0];
  const cuenta = useCuenta(primero?.rifa.fechaSorteo);
  if (!primero) return null;
  const { rifa, rifador, boleto } = primero;
  const estado = boleto.estado;
  const ganador = grupo.items.find((i) => i.boleto.estado === 'ganador');
  const visibles = grupo.items.slice(0, 6);
  const mas = grupo.items.length - visibles.length;
  const numeros = grupo.items.map((i) => i.boleto.numero).join(', ');

  const compactos = (
    <span className="cw-f2-bcs">
      {visibles.map((i) => (
        <BoletoCompacto
          key={i.boleto.id}
          numero={i.boleto.numero}
          ganador={i.boleto.estado === 'ganador'}
          gris={i.boleto.estado === 'no_ganador'}
          href={`/boletos/${i.boleto.id}`}
        />
      ))}
      {mas > 0 && <span className="cw-f2-ayuda">+{mas} más</span>}
    </span>
  );

  let pie;
  if (ganador) {
    pie = (
      <>
        {compactos}
        <p>
          Ganaste con el <span className="cl-mono">{ganador.boleto.numero}</span>.
          {grupo.reclamo && grupo.seccion === 'accion' && (
            <>
              {' '}
              Reclámalo antes del <span className="cl-mono">{fecha(grupo.reclamo.plazo)}</span>.
            </>
          )}
        </p>
        {grupo.seccion === 'accion' && (
          <Link className="cl-btn cw-f2-btn-reclamar" href={`/boletos/${ganador.boleto.id}/premio`}>
            Reclamar mi premio
          </Link>
        )}
      </>
    );
  } else if (estado === 'sorteo_pendiente') {
    pie = (
      <>
        {compactos}
        <p className="cw-f2-grupo__nota">
          Ventas cerradas · {miles(rifa.vendidos)} de {miles(rifa.cantidadBoletos)} vendidos
        </p>
      </>
    );
  } else if (estado === 'en_venta') {
    pie = (
      <>
        {compactos}
        <div className="cl-progreso">
          <div
            className="cl-progreso__barra"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcentaje(rifa.vendidos, rifa.cantidadBoletos)}
            aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
          >
            <span style={{ ['--valor' as string]: `${porcentaje(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
          </div>
          <div className="cl-progreso__texto">
            <span>
              <b>{miles(rifa.vendidos)}</b> de {miles(rifa.cantidadBoletos)} vendidos
            </span>
          </div>
        </div>
        <span style={{ flex: 1 }} />
      </>
    );
  } else {
    pie = (
      <>
        {compactos}
        <p>
          {rifa.resultado && (
            <>
              Ganó el <span className="cl-mono">{rifa.resultado.numeroGanador}</span>
            </>
          )}
        </p>
        <Link className="cl-btn cl-btn--texto" href={`/boletos/${boleto.id}/resultado`}>
          Ver resultado
        </Link>
      </>
    );
  }

  const estadoGrupo = ganador ? 'ganador' : estado;
  return (
    <article
      className={`cw-f2-grupo${seleccionado ? ' is-seleccionado' : ''}`}
      data-rifa={grupo.rifaId}
      tabIndex={0}
      aria-current={seleccionado || undefined}
      aria-label={`${rifa.nombre}, ${TEXTO_ESTADO[estadoGrupo].toLowerCase()}, ${grupo.items.length === 1 ? 'boleto' : 'boletos'} ${numeros}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button')) return;
        alElegir();
      }}
      onKeyDown={alTecla}
    >
      <div className="cw-f2-grupo__cabeza">
        <FotoPremio />
        <div className="cw-f2-grupo__texto">
          <p className="cw-f2-grupo__nombre">{rifa.nombre}</p>
          <p className="cw-f2-grupo__rifador">{rifador.nombre}</p>
          <p className="cw-f2-grupo__sorteo">
            <span>Sorteo {fechaHora(rifa.fechaSorteo)}</span>
            <span className="cw-f2-sep"> · </span>
            <span>{nombreLoteria(rifa.loteria)}</span>
          </p>
        </div>
        <div className="cw-f2-grupo__estado">
          <EtiquetaBoleto estado={estadoGrupo} />
          {(estado === 'en_venta' || estado === 'sorteo_pendiente') && cuenta && (
            <span className="cl-cuenta" aria-hidden={cuenta.tipo === 'horas' || undefined}>
              {textoCuenta(cuenta)}
            </span>
          )}
        </div>
      </div>
      <div className="cw-f2-grupo__pie">{pie}</div>
    </article>
  );
}
