'use client';

/**
 * C17 · Descubrir (diseno/cweb/f1/C17-1440.html). Escenario negro con el video vertical,
 * columna de acciones y Panel de rifa del video. ↑/↓ cambian de video, Espacio pausa y M silencia.
 * Con `primerIngreso`, encima va el diálogo de C18 (ruta /intereses).
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fecha, nombreLoteria, pesos, type Categoria } from '@clover/datos-compradores';
import type { ElementoDescubrir } from '@clover/datos-compradores';
import { Icono, Marco, Responsable } from '@/locales';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { AvisoFlotante, DatosClave, useMedia, EtiquetaRifa, NombreVerificado, ProgresoFino, SelloCompacto, SimboloGirando, selloHablado, textoSello } from './comun';
import { MenuContextual, useCompartir } from './capas';
import { AVISO_OMITIR, DialogoIntereses } from './intereses';
import { memoria } from './memoria';

type Pestana = 'para-ti' | 'siguiendo';

interface Ajustes {
  quitados: string[];
  siguiendo: Record<string, boolean>;
  guardada: Record<string, boolean>;
  primero: Categoria[] | null;
}

export function textoCompartirRifa(e: Pick<ElementoDescubrir, 'rifa'>): string {
  const r = e.rifa;
  return `Mira esta rifa en Clover: ${r.nombre}. Boleto: ${pesos(r.precioBoleto)}. Sorteo: ${fecha(r.fechaSorteo)}, ${nombreLoteria(r.loteria)}.`;
}

export function Descubrir({ primerIngreso }: { primerIngreso?: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const consulta = useConsulta((r) => r.descubrir(), []);
  const [ajustes, setAjustes] = useState<Ajustes>({ quitados: [], siguiendo: {}, guardada: {}, primero: null });
  const [pestana, setPestana] = useState<Pestana>('para-ti');
  // Video actual por id (no por índice): sale de ?v= al llegar y lo cambian las flechas.
  const pedido = params.get('v');
  const [posicion, setPosicion] = useState<{ id: string | null; fin: boolean }>(() => ({ id: pedido, fin: false }));
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  if (pedido !== pedidoVisto) {
    setPedidoVisto(pedido);
    if (pedido) setPosicion({ id: pedido, fin: false });
  }
  const reducirMovimiento = useMedia('(prefers-reduced-motion: reduce)');
  const [pausadoUsuario, setPausadoUsuario] = useState<boolean | null>(null);
  const pausado = pausadoUsuario ?? reducirMovimiento;
  const [silencio, setSilencio] = useState(true);
  const [avance, setAvance] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState(Boolean(primerIngreso));
  const ultimaRueda = useRef(0);

  const lista = useMemo(() => {
    if (consulta.estado !== 'listo') return null;
    const l = consulta.datos
      .filter((e) => !ajustes.quitados.includes(e.video.id))
      .map((e) => ({
        ...e,
        siguiendo: ajustes.siguiendo[e.rifador.id] ?? e.siguiendo,
        guardada: ajustes.guardada[e.rifa.id] ?? e.guardada,
      }));
    const primero = ajustes.primero;
    return primero ? [...l].sort((a, b) => Number(primero.includes(b.rifa.categoria)) - Number(primero.includes(a.rifa.categoria))) : l;
  }, [consulta.estado, consulta.datos, ajustes]);

  const visibles = useMemo(() => {
    const base = lista ?? [];
    if (demo === 'vacio') return [];
    return pestana === 'siguiendo' ? base.filter((e) => e.siguiendo) : base;
  }, [lista, pestana, demo]);

  const indice = posicion.fin ? visibles.length : Math.max(0, visibles.findIndex((e) => e.video.id === posicion.id));
  const actual = visibles[indice];
  const sinMas = lista !== null && indice >= visibles.length;

  const ir = useCallback(
    (paso: 1 | -1) => {
      const n = Math.max(0, Math.min(visibles.length, indice + paso));
      if (n === indice) return;
      const siguiente = visibles[n];
      setPosicion(siguiente ? { id: siguiente.video.id, fin: false } : { id: posicion.id, fin: true });
      setAvance(0);
      router.replace(siguiente ? `/descubrir?v=${siguiente.video.id}` : '/descubrir', { scroll: false });
    },
    [visibles, indice, posicion.id, router],
  );

  // Reproducción simulada: el indicador de avance recorre la duración del video.
  useEffect(() => {
    if (!actual || pausado) return;
    const t = window.setInterval(() => {
      setAvance((a) => (a >= 1 ? 0 : a + 0.25 / Math.max(1, actual.video.duracion)));
    }, 250);
    return () => window.clearInterval(t);
  }, [actual, pausado]);

  // Teclado del escenario (base §7): ↑/↓ cambian de video, Espacio pausa, M silencia.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (dialogo || el?.closest('input,textarea,select,[role="menu"],[role="dialog"]')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        ir(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        ir(-1);
      } else if (e.key === ' ' && !el?.closest('button,a')) {
        e.preventDefault();
        setPausadoUsuario(!pausado);
      } else if (e.key === 'm' || e.key === 'M') {
        setSilencio((s) => !s);
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [ir, dialogo, pausado]);

  const rueda = (e: React.WheelEvent) => {
    const ahora = Date.now();
    if (Math.abs(e.deltaY) < 20 || ahora - ultimaRueda.current < 700) return;
    ultimaRueda.current = ahora;
    ir(e.deltaY > 0 ? 1 : -1);
  };

  const pedirIngreso = () => {
    const volver = actual ? `/descubrir?v=${actual.video.id}` : '/descubrir';
    router.push(`/ingresar?volver=${encodeURIComponent(volver)}`);
  };

  const ponerSiguiendo = (rifadorId: string, valor: boolean) =>
    setAjustes((a) => ({ ...a, siguiendo: { ...a.siguiendo, [rifadorId]: valor } }));
  const ponerGuardada = (rifaId: string, valor: boolean) => setAjustes((a) => ({ ...a, guardada: { ...a.guardada, [rifaId]: valor } }));

  const seguir = async () => {
    if (!actual) return;
    if (!comprador) return pedirIngreso();
    const nuevo = !actual.siguiendo;
    ponerSiguiendo(actual.rifador.id, nuevo);
    try {
      await repo.seguir(actual.rifador.id, nuevo);
    } catch {
      ponerSiguiendo(actual.rifador.id, !nuevo);
    }
  };

  const guardar = async () => {
    if (!actual) return;
    if (!comprador) return pedirIngreso();
    const nuevo = !actual.guardada;
    const rifaId = actual.rifa.id;
    ponerGuardada(rifaId, nuevo);
    try {
      await repo.guardarRifa(rifaId, nuevo);
    } catch {
      ponerGuardada(rifaId, !nuevo);
    }
  };

  const { compartir, dialogo: dialogoCompartir } = useCompartir({
    titulo: 'Compartir esta rifa',
    texto: actual ? textoCompartirRifa(actual) : '',
    ruta: actual ? `/rifas/${actual.rifa.id}` : '/rifas',
  });

  const desde = actual ? encodeURIComponent(`/descubrir?v=${actual.video.id}`) : '';
  const cerradas = actual ? actual.rifa.estado !== 'en_venta' : false;
  const cargando = consulta.estado === 'cargando' || (lista === null && consulta.estado !== 'error');

  const cerrarIntereses = (texto: string | null) => {
    memoria.marcarInteresesVistos();
    setDialogo(false);
    setAviso(texto);
    const volver = params.get('volver');
    router.replace(volver && volver.startsWith('/') ? volver : '/descubrir', { scroll: false });
  };

  const guardadosIntereses = (cats: Categoria[]) => {
    // C17 reordena sus videos sin recargar: primero las rifas de las categorías elegidas.
    setAjustes((a) => ({ ...a, primero: cats }));
    setPosicion({ id: null, fin: false });
    cerrarIntereses(null);
  };

  return (
    <Marco activa="descubrir">
      <section className="cw-f1-escenario" aria-label="Videos de rifas" onWheel={rueda}>
        <div className="cw-f1-flechas">
          <button className="cl-btn-icono" type="button" aria-label="Rifa anterior" disabled={indice === 0 || cargando} onClick={() => ir(-1)}>
            <Icono nombre="arriba" />
          </button>
          <button className="cl-btn-icono" type="button" aria-label="Siguiente rifa" disabled={sinMas || cargando} onClick={() => ir(1)}>
            <Icono nombre="abajo" />
          </button>
          <p className="cw-f1-pista">Usa ↑ y ↓ para cambiar de video</p>
        </div>

        {consulta.estado === 'error' ? (
          <div className="cw-f1-estado-video" role="alert">
            <Icono nombre="alerta" tam={32} />
            <h2 className="cl-h3">Sin conexión</h2>
            <p className="cl-cuerpo cw-f1-sobre-tinta-2">Revisa tu conexión a internet y vuelve a intentarlo.</p>
            <button type="button" className="cl-btn cl-btn--secundario cw-f1-btn-negativo" onClick={consulta.recargar}>
              Reintentar
            </button>
          </div>
        ) : sinMas || (!cargando && !actual) ? (
          <div className="cw-f1-estado-video">
            {pestana === 'siguiendo' && visibles.length === 0 ? (
              <>
                <h2 className="cl-h3">Aún no sigues a ningún rifador</h2>
                <p className="cl-cuerpo cw-f1-sobre-tinta-2">Cuando sigas a uno, sus videos aparecen aquí.</p>
                <button
                  type="button"
                  className="cl-btn cl-btn--secundario cw-f1-btn-negativo"
                  onClick={() => {
                    setPestana('para-ti');
                    setPosicion({ id: null, fin: false });
                  }}
                >
                  Ver videos para ti
                </button>
              </>
            ) : (
              <>
                <Icono nombre="balota" tam={32} />
                <h2 className="cl-h3">Viste todos los videos por ahora</h2>
                <p className="cl-cuerpo cw-f1-sobre-tinta-2">Hay más rifas en el catálogo. También puedes ajustar tus intereses.</p>
                <div className="cw-f1-fila" style={{ gap: 12 }}>
                  <Link className="cl-btn cl-btn--secundario cw-f1-btn-negativo" href="/rifas">
                    Ver rifas
                  </Link>
                  <Link className="cl-btn cl-btn--texto cw-f1-btn-texto-negativo" href="/perfil/intereses">
                    Editar intereses
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="cw-f1-video-zona">
            <div
              className="cw-f1-video"
              role="region"
              aria-label={actual ? `Video de la rifa ${actual.rifa.nombre}, de ${actual.rifador.nombre}` : 'Cargando el video'}
              aria-busy={cargando}
            >
              <button
                type="button"
                className="cw-f1-video__medio"
                aria-label={pausado ? 'Reproducir' : 'Pausar'}
                onClick={() => setPausadoUsuario(!pausado)}
                disabled={cargando}
              >
                {cargando ? <SimboloGirando negativo /> : <Icono nombre="premio" tam={48} />}
                {pausado && !cargando && (
                  <span className="cw-f1-reproducir">
                    <Icono nombre="reproducir" tam={32} />
                  </span>
                )}
              </button>
              <div className="cw-f1-video__velo-arriba" />
              <div className="cw-f1-video__velo-abajo" />
              <nav className="cw-f1-video__pestanas" aria-label="Videos">
                {(['para-ti', 'siguiendo'] as const).map((p) => (
                  <a
                    key={p}
                    href={p === 'para-ti' ? '#para-ti' : '#siguiendo'}
                    aria-current={pestana === p ? 'page' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      setPestana(p);
                      setPosicion({ id: null, fin: false });
                      setAvance(0);
                    }}
                  >
                    {p === 'para-ti' ? 'Para ti' : 'Siguiendo'}
                  </a>
                ))}
              </nav>
              <div className="cw-f1-video__controles">
                <button className="cl-btn-icono" type="button" aria-label={silencio ? 'Activar sonido' : 'Silenciar'} onClick={() => setSilencio((s) => !s)}>
                  <Icono nombre={silencio ? 'silencio' : 'volumen'} />
                </button>
                {actual && (
                  <MenuContextual
                    etiqueta="Más"
                    claseBoton="cl-btn-icono"
                    boton={
                      <>
                        <Icono nombre="mas-opciones" />
                        <span className="cl-oculto">Más</span>
                      </>
                    }
                    derecha
                    opciones={[
                      { id: 'ver', texto: 'Ver la rifa' },
                      { id: 'no', texto: 'No me interesa' },
                      { id: 'reportar', texto: 'Reportar video' },
                    ]}
                    alElegir={(id) => {
                      if (id === 'ver') router.push(`/rifas/${actual.rifa.id}`);
                      if (id === 'no') {
                        const vid = actual.video.id;
                        const siguiente = visibles[indice + 1];
                        setPosicion(siguiente ? { id: siguiente.video.id, fin: false } : { id: null, fin: true });
                        setAjustes((a) => ({ ...a, quitados: [...a.quitados, vid] }));
                        setAvance(0);
                      }
                      if (id === 'reportar') router.push(`/descubrir?v=${actual.video.id}&reportar=video:${actual.video.id}`);
                    }}
                  />
                )}
              </div>
              {actual && (
                <div className="cw-f1-video__info">
                  <Link className="cw-f1-video__rifador" href={`/rifadores/${actual.rifador.id}?desde=descubrir`}>
                    <span className="cl-avatar" aria-hidden="true">
                      {actual.rifador.iniciales}
                    </span>
                    {actual.rifador.nombre}
                    {actual.rifador.verificado && <Icono nombre="verificado" etiqueta="Verificado" />}
                  </Link>
                  <p className="cl-h3 cw-f1-m8">{actual.rifa.nombre}</p>
                  <Link className="cw-f1-sello-video cw-f1-m12" href={`/rifas/${actual.rifa.id}/garantias`} aria-label={selloHablado(actual.rifa)}>
                    <Icono nombre="verificado" />
                    {textoSello(actual.rifa)}
                    <Icono nombre="adelante" />
                  </Link>
                </div>
              )}
              <div className="cw-f1-video__avance" aria-hidden="true">
                <span style={{ width: `${Math.round(avance * 100)}%` }} />
              </div>
            </div>

            {actual && (
              <div className="cw-f1-acciones">
                <button
                  className="cw-f1-accion cw-f1-accion--avatar"
                  type="button"
                  aria-pressed={actual.siguiendo}
                  aria-label={actual.siguiendo ? `Siguiendo a ${actual.rifador.nombre}` : `Seguir a ${actual.rifador.nombre}`}
                  onClick={seguir}
                >
                  <span className="cw-f1-accion__circulo">
                    <span className="cl-avatar cw-f1-avatar-mv">{actual.rifador.iniciales}</span>
                    <b>
                      <Icono nombre={actual.siguiendo ? 'check' : 'mas'} />
                    </b>
                  </span>
                  {actual.siguiendo ? 'Siguiendo' : 'Seguir'}
                </button>
                <button className={`cw-f1-accion${actual.guardada ? ' is-guardada' : ''}`} type="button" aria-pressed={actual.guardada} onClick={guardar}>
                  <span className="cw-f1-accion__circulo">
                    <Icono nombre="guardar" />
                  </span>
                  {actual.guardada ? 'Guardada' : 'Guardar'}
                </button>
                <button className="cw-f1-accion" type="button" onClick={compartir}>
                  <span className="cw-f1-accion__circulo">
                    <Icono nombre="compartir" />
                  </span>
                  Compartir
                </button>
                <Link
                  className="cw-f1-accion"
                  href={comprador || cargandoSesion ? `/rifas/${actual.rifa.id}/preguntas` : `/ingresar?volver=${encodeURIComponent(`/rifas/${actual.rifa.id}/preguntas`)}`}
                >
                  <span className="cw-f1-accion__circulo">
                    <Icono nombre="preguntar" />
                  </span>
                  Preguntar
                </Link>
              </div>
            )}
          </div>
        )}

        {consulta.estado !== 'error' && !sinMas && (actual || cargando) && (
          <aside className="cw-f1-panel" aria-label="Rifa del video" key={actual?.video.id ?? 'cargando'}>
            {actual ? (
              <>
                <Link className="cw-f1-rifador-fila" href={`/rifadores/${actual.rifador.id}?desde=descubrir`}>
                  <span className="cl-avatar cl-avatar--rifador" aria-hidden="true">
                    {actual.rifador.iniciales}
                  </span>
                  <span className="cw-f1-col">
                    <NombreVerificado rifador={actual.rifador} />
                    <span className="cl-pie cl-texto-2">
                      {actual.rifador.ciudad} · En Clover desde {actual.rifador.enCloverDesde}
                    </span>
                  </span>
                </Link>
                <hr className="cw-f1-divisor" style={{ margin: '16px 0' }} />
                <EtiquetaRifa rifa={actual.rifa} />
                <h2 className="cl-h2 cw-f1-m8">
                  <Link href={`/rifas/${actual.rifa.id}`} className="cw-f1-enlace-plano">
                    {actual.rifa.nombre}
                  </Link>
                </h2>
                <p className="cl-dato cw-f1-m4">Premio de {pesos(actual.rifa.valorPremio)}</p>
                <DatosClave rifa={actual.rifa} className="cw-f1-m16" />
                <div className="cw-f1-m16">
                  <ProgresoFino rifa={actual.rifa} />
                </div>
                <div className="cw-f1-m16">
                  <SelloCompacto rifa={actual.rifa} href={`/rifas/${actual.rifa.id}/garantias`} />
                </div>
                {cerradas ? (
                  <button className="cl-btn cl-btn--secundario cl-btn--bloque cw-f1-m24" type="button" disabled>
                    Ventas cerradas
                  </button>
                ) : (
                  <Link className="cl-btn cl-btn--compra cl-btn--bloque cw-f1-m24" href={`/rifas/${actual.rifa.id}/numeros?desde=${desde}`}>
                    Elegir números
                  </Link>
                )}
                <div className="cw-f1-m12">
                  <Responsable />
                </div>
                <Link className="cl-btn cl-btn--texto cw-f1-m12 cw-f1-btn-corto" href={`/rifas/${actual.rifa.id}`} style={{ alignSelf: 'center' }}>
                  Ver la rifa
                </Link>
              </>
            ) : (
              <div className="cw-f1-col" aria-hidden="true" style={{ gap: 16 }}>
                <span className="cl-esqueleto" style={{ width: 336, height: 20 }} />
                <span className="cl-esqueleto" style={{ width: 240, height: 20 }} />
                <span className="cl-esqueleto" style={{ width: 160, height: 20 }} />
                <button className="cl-btn cl-btn--bloque cw-f1-m24" type="button" disabled>
                  Elegir números
                </button>
              </div>
            )}
          </aside>
        )}
      </section>

      {dialogoCompartir}
      <AvisoFlotante texto={aviso} alCerrar={() => setAviso(null)} />
      {primerIngreso && !cargandoSesion && (
        <DialogoIntereses
          key={comprador?.id ?? 'visitante'}
          abierto={dialogo}
          inicial={comprador?.intereses ?? []}
          alOmitir={() => cerrarIntereses(AVISO_OMITIR)}
          alGuardar={guardadosIntereses}
        />
      )}
    </Marco>
  );
}
