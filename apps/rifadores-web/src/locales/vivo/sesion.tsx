'use client';

/** La cámara prendida, de principio a fin: prueba, cuenta 3, en vivo, sin internet y terminar. Un solo árbol para celular y computador. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { enlaceVivo, ErrorRepositorio, formatearCantidad, type ComentarioVivo, type Rifa, type VivoDeRifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { copiarTexto } from '@/locales/f6/comunes';
import { AvisoFlotante, Dialogo, EstadoCentrado } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { Charla, HojaComentario, type AccionComentario } from './comentarios';
import { useAhora, useMientrasEnVivo, useNivel, usePulso, useTactil, useTransmision } from './ganchos';
import { BotonVivo, FilaAparato, FilaVivo, IconoCorazon, IconoMicro, VideoPropio } from './piezas';
import { Revision } from './prueba';
import { reloj } from './textos';
import type { EstadoCamara } from './transmision';

type Fase = 'prueba' | 'cuenta' | 'saliendo' | 'aire';
const CUENTA = 3;
/** Lo recién fijado se ve de una; el servidor lo cuenta en su próxima respuesta. */
const ECO = 5_000;
const POCO = 5 * 60;

const SIN_CAMARA: Record<Exclude<EstadoCamara, 'pidiendo' | 'lista'>, { titulo: string; texto: string; boton: string }> = {
  negada: {
    titulo: 'Necesitamos tu cámara y tu micrófono',
    texto: 'Están bloqueados para Clover. Toca el candado junto a la dirección de la página, permite la cámara y el micrófono, y vuelve aquí.',
    boton: 'Ya los activé',
  },
  'sin-aparato': { titulo: 'No encontramos una cámara', texto: 'Conecta una cámara y un micrófono a este equipo, o abre esta misma página en tu celular.', boton: 'Buscar otra vez' },
  ocupada: { titulo: 'Otra aplicación está usando tu cámara', texto: 'Cierra las videollamadas y las otras pestañas que la usen, e intenta de nuevo.', boton: 'Intentar de nuevo' },
};

export function Sesion({ id, vivo, rifa, alTerminar }: { id: string; vivo: VivoDeRifa; rifa: Rifa; alTerminar: (v: VivoDeRifa) => void }) {
  const repo = useRepositorio();
  const router = useRouter();
  const yaEstaba = vivo.estado === 'en_vivo' || vivo.estado === 'reconectando';
  const [t, foto] = useTransmision(id, yaEstaba, vivo.segundosVolver);
  const tactil = useTactil();
  const [fase, setFase] = useState<Fase>(yaEstaba ? 'aire' : 'prueba');
  const [n, setN] = useState(CUENTA);
  const [inicio, setInicio] = useState(vivo.inicio);
  const [avisar, setAvisar] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);
  const [capa, setCapa] = useState<'terminar' | 'mas' | null>(null);
  const [terminando, setTerminando] = useState(false);
  const [tiempoVisto, setTiempoVisto] = useState(false);
  const [elegido, setElegido] = useState<ComentarioVivo | null>(null);
  const [respondeA, setRespondeA] = useState<ComentarioVivo | null>(null);
  const [eco, setEco] = useState<{ fijado: number | null; hasta: number } | null>(null);
  const [quitados, setQuitados] = useState<ReadonlySet<number>>(new Set());
  const campo = useRef<HTMLInputElement>(null);

  const aire = fase === 'aire';
  const caida = aire && foto.sala === 'caida';
  const ruta = `/rifas/${encodeURIComponent(id)}`;
  const ahora = useAhora(aire);
  const voz = useNivel(foto.flujo, foto.micro);
  const { pulso, refrescar } = usePulso(id, aire && !foto.cierre);
  const [pedirTerminar] = useState(() => () => setCapa('terminar'));
  useMientrasEnVivo(aire && !foto.cierre && foto.sala !== 'otro-equipo', pedirTerminar);

  const decir = (texto: string, mal = false) => setAviso({ texto, mal });
  const falla = (e: unknown) => decir(e instanceof Error && e.message ? e.message : 'No pudimos hacerlo. Intenta de nuevo.', true);

  // ---- 3, 2, 1

  const salir = async () => {
    setFase('saliendo');
    try {
      const v = await repo.salirEnVivo(id, avisar && vivo.seguidores > 0);
      t.alAire();
      setInicio(v.inicio);
      setFase('aire');
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos salir en vivo. Intenta de nuevo.');
      setFase('prueba');
    }
  };
  const siguiente = useEffectEvent(() => {
    // Se cayó la sala mientras contaba: no sale nadie a oscuras.
    if (t.leer().sala !== 'abierta') return setFase('prueba');
    if (n > 1) setN(n - 1);
    else void salir();
  });
  useEffect(() => {
    if (fase !== 'cuenta') return;
    const r = setTimeout(() => siguiente(), 1000);
    return () => clearTimeout(r);
  }, [fase, n]);
  const contar = () => {
    setError('');
    setN(CUENTA);
    setFase('cuenta');
  };

  // ---- se cerró (tiempo, corte, la rifa o la señal): se busca cómo le fue

  const cerroSolo = aire && foto.cierre !== null;
  const mostrar = useEffectEvent(alTerminar);
  useEffect(() => {
    if (!cerroSolo) return;
    let sigue = true;
    const buscar = () => repo.obtenerVivo(id).then((v) => sigue && mostrar(v), () => undefined);
    void buscar();
    const r = setInterval(() => void buscar(), 4_000);
    return () => {
      sigue = false;
      clearInterval(r);
    };
  }, [cerroSolo, repo, id]);

  const terminar = async () => {
    setTerminando(true);
    try {
      alTerminar(await repo.terminarVivo(id));
    } catch (e) {
      // Ya se había cerrado: se muestra cómo le fue. Si es el internet, sigue abierto.
      if (e instanceof ErrorRepositorio && e.codigo !== 'red') {
        const v = await repo.obtenerVivo(id).catch(() => null);
        if (v && v.estado !== 'en_vivo' && v.estado !== 'reconectando') return alTerminar(v);
      }
      falla(e);
      setTerminando(false);
      setCapa(null);
    }
  };

  // ---- comentarios

  const comentarios = (pulso?.comentarios ?? []).filter((c) => !quitados.has(c.id));
  const idFijado = eco && ahora < eco.hasta ? eco.fijado : (pulso?.fijado ?? null);
  const fijado = idFijado === null ? undefined : comentarios.find((c) => c.id === idFijado);
  const fijar = async (cual: number | null) => {
    await repo.fijarComentarioVivo(id, cual);
    setEco({ fijado: cual, hasta: Date.now() + ECO });
  };
  const hacer = async (accion: AccionComentario, c: ComentarioVivo) => {
    setElegido(null);
    try {
      if (accion === 'fijar') await fijar(c.id);
      else if (accion === 'soltar') await fijar(null);
      else if (accion === 'quitar') {
        await repo.quitarComentarioVivo(id, c.id);
        setQuitados((q) => new Set(q).add(c.id));
      } else if (accion === 'callar') {
        await repo.callarEnVivo(id, c.id);
        decir('Ya no puede escribir en este en vivo');
      } else {
        setRespondeA(c);
        // Al cerrarse, la hoja le devuelve el foco al comentario; después va el campo.
        setTimeout(() => campo.current?.focus(), 0);
      }
    } catch (e) {
      falla(e);
    }
  };
  const enviar = async (texto: string) => {
    try {
      await repo.comentarVivo(id, texto, respondeA?.id);
      setRespondeA(null);
      refrescar();
      return true;
    } catch (e) {
      falla(e);
      return false;
    }
  };
  const compartir = async () => {
    setCapa(null);
    const url = enlaceVivo(rifa.enlace, id);
    if (tactil && typeof navigator.share === 'function') return void navigator.share({ title: rifa.titulo, url }).catch(() => undefined);
    const bien = await copiarTexto(url);
    decir(bien ? 'Enlace copiado' : 'No pudimos copiar el enlace', !bien);
  };

  // ---- lo que ocupa toda la pantalla

  const flotante = aviso ? <AvisoFlotante texto={aviso.texto} icono={aviso.mal ? 'alerta' : 'check'} alCerrar={() => setAviso(null)} /> : null;
  const confirmar = (
    <Dialogo
      abierto={capa === 'terminar'}
      alCerrar={() => setCapa(null)}
      titulo="¿Terminar el en vivo?"
      ancho={440}
      pie={
        <>
          <Boton variante="secundario" onClick={() => setCapa(null)}>
            Seguir en vivo
          </Boton>
          <Boton onClick={() => void terminar()} cargando={terminando}>
            Terminar
          </Boton>
        </>
      }
    >
      <p>Tus compradores dejan de verte y no puedes volver a abrir este mismo.</p>
    </Dialogo>
  );
  const volver = (
    <Boton variante="secundario" href={ruta} comoEnlace={Link}>
      Volver a la rifa
    </Boton>
  );
  const solo = (contenido: React.ReactNode) => (
    <Marco activo="rifas" sinBarra="celular" celular={{ titulo: 'Salir en vivo', atras: ruta }} capas={<>{confirmar}{flotante}</>}>
      <div className="rwa-estados" style={{ display: 'contents' }}>{contenido}</div>
    </Marco>
  );

  if (foto.sala === 'otro-equipo') {
    return solo(
      <EstadoCentrado
        icono="celular"
        titulo="Sigues desde otro equipo"
        texto="Entraste con tu cuenta en otra parte y la cámara de aquí ya se apagó."
        acciones={
          <>
            <Boton onClick={() => void t.empezar({ enAire: aire, segundosVolver: vivo.segundosVolver })}>Usar este equipo</Boton>
            {volver}
          </>
        }
      />,
    );
  }
  if (cerroSolo) return solo(<EstadoCentrado icono="video" titulo="Tu en vivo se cerró" texto="Estamos buscando cómo te fue." acciones={volver} />);
  if (foto.cierre) {
    return solo(
      <EstadoCentrado
        icono="reloj"
        titulo="Se apagó tu cámara"
        texto="Pasó mucho rato sin salir en vivo. Puedes empezar otra vez."
        acciones={
          <>
            <Boton
              onClick={() => {
                setFase('prueba');
                void t.empezar({ enAire: false, segundosVolver: vivo.segundosVolver });
              }}
            >
              Volver a prepararme
            </Boton>
            {volver}
          </>
        }
      />,
    );
  }
  if (!foto.flujo && foto.camara !== 'pidiendo' && foto.camara !== 'lista') {
    const s = SIN_CAMARA[foto.camara];
    return solo(
      <EstadoCentrado
        icono="camara-no"
        titulo={s.titulo}
        texto={s.texto}
        acciones={
          <>
            <Boton onClick={() => void t.reintentarCamara()}>{s.boton}</Boton>
            {aire ? (
              <Boton variante="secundario" onClick={() => setCapa('terminar')}>
                Terminar el en vivo
              </Boton>
            ) : (
              volver
            )}
          </>
        }
      />,
    );
  }

  // ---- las láminas

  const restantes = foto.maximoEn === null ? null : (foto.maximoEn - ahora) / 1000;
  const llevas = restantes === null ? (inicio ? (ahora - Date.parse(inicio)) / 1000 : 0) : vivo.minutosMaximo * 60 - restantes;
  const faltaPoco = aire && restantes !== null && restantes <= POCO && !tiempoVisto;
  const lista = foto.camara === 'lista' && foto.sala === 'abierta';
  const perdida = foto.flujo !== null && foto.camara !== 'lista' && foto.camara !== 'pidiendo';

  const mandos = (
    <div className="rv-mandos">
      <BotonVivo etiqueta={foto.micro ? 'Apagar el micrófono' : 'Prender el micrófono'} apagado={!foto.micro} nivel={voz?.nivel ?? 0} onClick={() => t.alternar('audio')}>
        <IconoMicro apagado={!foto.micro} />
      </BotonVivo>
      {tactil ? (
        <BotonVivo etiqueta="Voltear la cámara" onClick={t.voltear}>
          <Icono nombre="voltear" />
        </BotonVivo>
      ) : (
        <BotonVivo etiqueta={foto.video ? 'Apagar la cámara' : 'Prender la cámara'} apagado={!foto.video} onClick={() => t.alternar('video')}>
          <Icono nombre={foto.video ? 'camara' : 'camara-no'} />
        </BotonVivo>
      )}
      {aire ? (
        <BotonVivo etiqueta="Más opciones" onClick={() => setCapa('mas')}>
          <Icono nombre="mas-opciones" />
        </BotonVivo>
      ) : null}
    </div>
  );

  return (
    <Marco
      activo="rifas"
      sinBarra="celular"
      pie={false}
      celular={{ titulo: 'Salir en vivo', atras: ruta }}
      capas={
        <>
          {confirmar}
          {flotante}
          {faltaPoco && !aviso ? <AvisoFlotante texto={`Te quedan 5 minutos. El en vivo dura máximo ${vivo.minutosMaximo}.`} icono="reloj" duracion={12_000} alCerrar={() => setTiempoVisto(true)} /> : null}
          {elegido ? <HojaComentario rifa={id} c={elegido} fijado={elegido.id === idFijado} alCerrar={() => setElegido(null)} alHacer={(a) => void hacer(a, elegido)} alAvisar={decir} /> : null}
          <Dialogo abierto={capa === 'mas'} alCerrar={() => setCapa(null)} titulo="Más opciones" ancho={440} className="rv-mas">
            <ul className="rv-hoja__filas">
              <FilaVivo icono="compartir" titulo="Compartir tu en vivo" apoyo="Cualquiera lo ve con el enlace" alElegir={() => void compartir()} />
              {fijado ? (
                <FilaVivo
                  icono="fijar"
                  titulo="Dejar de fijar la pregunta"
                  apoyo="Sale de la pantalla de todos"
                  alElegir={() => {
                    setCapa(null);
                    fijar(null).catch(falla);
                  }}
                />
              ) : null}
              {tactil ? null : (
                <>
                  <FilaAparato tipo="video" aparatos={foto.aparatos.video} usando={foto.usando.video} alElegir={(x) => t.elegir('video', x)} />
                  <FilaAparato tipo="audio" aparatos={foto.aparatos.audio} usando={foto.usando.audio} alElegir={(x) => t.elegir('audio', x)} />
                </>
              )}
            </ul>
          </Dialogo>
        </>
      }
    >
      <div className={`rv-sala es-${fase}${caida ? ' es-caida' : ''}`}>
        <div className="rv-cabeza">
          {aire ? (
            <h1>Estás en vivo</h1>
          ) : (
            <h1>
              <span className="rv-solo-computador">Salir en vivo</span>
              <span className="rv-solo-celular">Todo listo para salir</span>
            </h1>
          )}
          <p className="rv-solo-computador">
            <span translate="no">{rifa.titulo}</span> · {id}
          </p>
        </div>

        <section className="rv-video" aria-label="Tu cámara">
          <VideoPropio foto={foto} />
          {foto.camara === 'pidiendo' && !foto.flujo ? <p className="rv-permiso">Permite la cámara y el micrófono en tu navegador. Solo tú te ves hasta que salgas en vivo.</p> : null}
          {!foto.video && !caida ? <p className="rv-permiso">Tu cámara está apagada</p> : null}
          {perdida && !caida ? (
            <div className="rv-permiso" role="alert">
              <p>No vemos tu cámara</p>
              <Boton variante="secundario" onClick={() => void t.reintentarCamara()}>
                Prenderla otra vez
              </Boton>
            </div>
          ) : null}
          <div className="rv-video__arriba">
            {aire ? (
              <>
                <span className="rv-chip es-vivo">En vivo</span>
                <span className="rv-chip">
                  <Icono nombre="ojo" tamano={16} />
                  <span className="cl-solo-lector">Te están viendo</span>
                  <span>{formatearCantidad(pulso?.conectados ?? 0)}</span>
                </span>
                <span className="rv-chip">
                  <IconoCorazon />
                  <span className="cl-solo-lector">Me gusta</span>
                  <span>{formatearCantidad(pulso?.meGusta ?? 0)}</span>
                </span>
                <span className="rv-chip" role="timer" aria-label="Tiempo en vivo">
                  {reloj(llevas)}
                </span>
              </>
            ) : fase === 'prueba' ? (
              <>
                <button type="button" className="rv-boton rv-boton--salir" aria-label="Salir" onClick={() => router.push(ruta)}>
                  <Icono nombre="cerrar" />
                </button>
                <span className="rv-chip">Solo tú te ves</span>
              </>
            ) : null}
          </div>
          {fase === 'cuenta' || fase === 'saliendo' ? null : caida ? null : mandos}
          {fase === 'cuenta' || fase === 'saliendo' ? (
            <div className="rv-velo es-cuenta">
              <b aria-hidden="true">{fase === 'cuenta' ? n : ''}</b>
              <h2 role="status">{fase === 'saliendo' ? 'Saliendo en vivo' : `Sales en vivo en ${CUENTA} segundos`}</h2>
              {fase === 'cuenta' ? (
                <Boton variante="secundario" bloque onClick={() => setFase('prueba')}>
                  Cancelar
                </Boton>
              ) : null}
            </div>
          ) : null}
          {caida ? (
            <div className="rv-velo es-sin-red" role="alert">
              <span className="rv-velo__icono" aria-hidden="true">
                <Icono nombre="sin-red" tamano={32} />
              </span>
              <h2>Se fue tu internet</h2>
              <p>Tu en vivo sigue abierto. Vuelve solo cuando regrese la señal.</p>
              <b role="timer" aria-live="off">
                {reloj(((foto.venceEn ?? ahora) - ahora) / 1000)}
              </b>
              <p>Si no vuelve en ese tiempo, lo cerramos y guardamos la grabación.</p>
              <div className="rv-velo__acciones">
                <Boton variante="secundario" bloque onClick={() => void t.volver(true)}>
                  Volver a intentar
                </Boton>
                <button type="button" className="cl-btn cl-btn--bloque rv-boton-oscuro" onClick={() => setCapa('terminar')}>
                  Terminar el en vivo
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <div className="rv-lado">
          {aire ? (
            <Charla comentarios={comentarios} fijado={fijado} alElegir={setElegido} respondeA={respondeA} alDejarDeResponder={() => setRespondeA(null)} alEnviar={enviar} campo={campo} />
          ) : (
            <Revision foto={foto} t={t} oido={voz ? voz.oido : null} tactil={tactil} seguidores={vivo.seguidores} avisar={avisar} alAvisar={setAvisar} ruta={`${ruta}/en-vivo`} />
          )}
        </div>

        <div className="rv-accion">
          {aire ? (
            caida ? null : (
              <Boton variante="secundario" onClick={() => setCapa('terminar')}>
                Terminar
              </Boton>
            )
          ) : fase === 'prueba' ? (
            <>
              {error || foto.error ? (
                <p className="rv-error" role="alert">
                  <Icono nombre="alerta" tamano={20} />
                  <span>{error || foto.error}</span>
                </p>
              ) : null}
              {foto.sala === 'fallo' ? (
                <Boton onClick={() => void t.entrar()}>Intentar de nuevo</Boton>
              ) : (
                <Boton variante="compra" icono="camara" onClick={contar} deshabilitado={!lista}>
                  Salir en vivo
                </Boton>
              )}
            </>
          ) : null}
        </div>
      </div>
    </Marco>
  );
}
