'use client';

/**
 * C13 · Verificación del ganador (`/boletos/[boleto]/premio/identidad`).
 * En escritorio, por defecto «Continuar en el celular» con un QR de un solo uso; la cámara del computador
 * es la segunda opción y usa el permiso del navegador (getUserMedia). Las fotos no salen del navegador:
 * solo se pasan al repositorio de datos de ejemplo.
 * Revisión: `?reclamo=inicial|revision|rechazado`, `?celular=frente|conectado|vencido`, `?dialogo=camara|persona`.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { ErrorDatos, fecha, hora, type BoletoConRifa, type Reclamo } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useParametros } from '@/datos/parametros';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import {
  Aviso,
  ColumnaProceso,
  ErrorZona,
  EsqueletoProceso,
  SinPremio,
  esSinPremio,
  Modal,
  Qr,
  VisorCamara,
  reclamoDemo,
  useAvisoBreve,
  useMedia,
  useRequiereSesion,
  type ModoCamara,
} from '@/locales/f2';

type Captura = 'frente' | 'respaldo' | 'selfie';
const CAPTURAS: { id: Captura; titulo: string; texto: string; icono: string; boton: string; falta: string }[] = [
  { id: 'frente', titulo: 'Cédula · frente', texto: 'Lado con tu foto', icono: 'cedula', boton: 'Tomar foto', falta: 'frente de la cédula' },
  { id: 'respaldo', titulo: 'Cédula · respaldo', texto: 'Lado con el código de barras', icono: 'cedula', boton: 'Tomar foto', falta: 'respaldo de la cédula' },
  { id: 'selfie', titulo: 'Selfie con prueba de vida', texto: 'Te pediremos girar la cabeza y parpadear', icono: 'prueba-vida', boton: 'Empezar', falta: 'selfie' },
];
const MOTIVO = 'La foto del respaldo de la cédula está borrosa y no se leen los datos.';
const MARCADOR = 'marcador';

export default function PaginaIdentidad() {
  const conSesion = useRequiereSesion();
  const { boleto: id } = useParams<{ boleto: string }>();
  const consulta = useConsulta<{ actual: BoletoConRifa; reclamo: Reclamo }>(
    async (repo) => {
      // Sin premio (el boleto no ganó) no se pregunta por él: la API respondería 404 (C12–C14 sin premio).
      const actual = await repo.boleto(id);
      if (actual.boleto.estado !== 'ganador') throw new ErrorDatos('no_encontrado', 'Este boleto no tiene premio.');
      return { actual, reclamo: await repo.reclamo(id) };
    },
    [id, conSesion],
  );
  return (
    <Marco activa="boletos" celular={{ titulo: 'Verifica tu identidad', atras: `/boletos/${id}/premio` }}>
      <Pagina className="cw-f2-pagina--migas cw-f2-c13">
        {consulta.estado === 'listo' ? (
          <Identidad actual={consulta.datos.actual} reclamoReal={consulta.datos.reclamo} alCambio={consulta.poner} />
        ) : (
          <>
            <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: 'Verifica tu identidad' }]} />
            {consulta.estado === 'error' && esSinPremio(consulta.error) ? (
              <div className="cw-f2-zona-error">
                <SinPremio boletoId={id} />
              </div>
            ) : consulta.estado === 'error' ? (
              <div className="cw-f2-zona-error">
                <ErrorZona titulo="No pudimos cargar tu premio" texto="Intenta de nuevo en un momento." alReintentar={consulta.recargar} />
              </div>
            ) : (
              <EsqueletoProceso />
            )}
          </>
        )}
      </Pagina>
    </Marco>
  );
}

function Identidad({
  actual,
  reclamoReal,
  alCambio,
}: {
  actual: BoletoConRifa;
  reclamoReal: Reclamo;
  alCambio: (d: { actual: BoletoConRifa; reclamo: Reclamo }) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const repo = useRepositorio();
  const { comprador } = useSesion();
  const idCasilla = useId();
  const reclamo = reclamoDemo(reclamoReal, params.get('reclamo'));
  const { boleto, rifa, rifador } = actual;
  const base = `/boletos/${boleto.id}/premio`;
  const reclamoHref = `/perfil/cuenta/reclamo?tipo=entrega&boleto=${boleto.id}`;
  const tableta = useMedia('(max-width: 1279px)');
  const celular = useMedia('(max-width: 767px)');
  const demoCel = params.get('celular');

  const [opcion, setOpcion] = useState<'celular' | 'computador' | null>(params.get('dialogo') === 'camara' ? 'computador' : null);
  const elegida = opcion ?? (tableta ? 'computador' : 'celular');
  const rechazada = reclamo.pasos.identidad === 'rechazado';
  const [fotos, setFotos] = useState<Partial<Record<Captura, string>>>(() =>
    rechazada ? { frente: MARCADOR, selfie: MARCADOR } : demoCel === 'frente' ? { frente: MARCADOR } : {},
  );
  const [autoriza, setAutoriza] = useState(false);
  const [visor, setVisor] = useState<ModoCamara | null>(params.get('dialogo') === 'camara' ? 'frente' : null);
  const [persona, setPersona] = useState(params.get('dialogo') === 'persona');
  const [envio, setEnvio] = useState<{ estado: 'nada' | 'enviando' | 'error'; pct: number; enviadas?: Date }>({ estado: 'nada', pct: 0 });
  const [enviadasEn, setEnviadasEn] = useState<Date | null>(null);
  const [vence, setVence] = useState(() => (demoCel === 'vencido' ? 0 : 600));
  const [smsEnviado, setSmsEnviado] = useState(false);
  const { mostrar, aviso } = useAvisoBreve();
  // Cuánto se guardan las fotos (`identidad_ganador_retencion_meses`), de los parámetros.
  const retencion = useParametros()?.textos.retencionIdentidad;

  // El QR de un solo uso vence en 10 minutos.
  useEffect(() => {
    if (elegida !== 'celular' || vence <= 0) return;
    const t = window.setTimeout(() => setVence((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [elegida, vence]);

  const faltan = [
    ...CAPTURAS.filter((c) => !fotos[c.id]).map((c) => c.falta),
    ...(autoriza ? [] : ['autorización']),
  ];
  const listo = faltan.length === 0;
  const textoFaltan = faltan.length > 1 ? `${faltan.slice(0, -1).join(', ')} y ${faltan[faltan.length - 1]}` : faltan[0];

  const enviar = async () => {
    setEnvio({ estado: 'enviando', pct: 0 });
    for (const pct of [20, 40, 60, 80]) {
      await new Promise((r) => window.setTimeout(r, 180));
      setEnvio({ estado: 'enviando', pct });
    }
    try {
      const nuevo = await repo.enviarVerificacion(boleto.id, {
        cedula: [fotos.frente ?? '', fotos.respaldo ?? ''],
        selfie: fotos.selfie ?? '',
      });
      setEnviadasEn(new Date());
      setEnvio({ estado: 'nada', pct: 100 });
      if (params.get('reclamo')) router.replace(`${base}/identidad`);
      alCambio({ actual, reclamo: nuevo });
    } catch {
      setEnvio({ estado: 'error', pct: 0 });
    }
  };

  const columna = (
    <ColumnaProceso
      rifa={rifa}
      rifador={rifador}
      reclamo={reclamo}
      pantalla="identidad"
      ayuda={
        <>
          <Link className="cl-btn cl-btn--texto" href={`/mensajes/asistente?pregunta=${encodeURIComponent('¿Cómo reclamo mi premio?')}`}>
            Preguntas sobre tu premio
          </Link>
          <Link className="cl-btn cl-btn--texto" href={reclamoHref}>
            Abrir un reclamo
          </Link>
        </>
      }
    />
  );
  const migas = (
    <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: rifa.nombre, href: `/boletos/${boleto.id}` }, { texto: 'Verifica tu identidad' }]} />
  );

  // En revisión o aprobada: resultado del paso, sin formulario.
  if (reclamo.pasos.identidad === 'en_revision' || reclamo.pasos.identidad === 'hecho') {
    const revision = reclamo.pasos.identidad === 'en_revision';
    const enviadas = enviadasEn ?? new Date();
    return (
      <>
        {migas}
        <div className="cw-reticula cw-f2-proceso-reticula">
          {columna}
          <section className="cw-f2-panel" aria-label="Verifica tu identidad">
            <div className="cw-f2-resultado-paso" role="status">
              <span className={`cl-icono-caja cw-f2-caja-48${revision ? '' : ' cl-icono-caja--verde'}`}>
                <Icono nombre="verificado" />
              </span>
              <h1 className="cl-h1">{revision ? 'Recibimos tus fotos' : 'Identidad verificada'}</h1>
              <p className="cl-cuerpo" style={{ maxWidth: 588 }}>
                {revision
                  ? `Las revisamos en menos de 24 horas. Te avisamos por notificación y a ${comprador?.correo ?? 'tu correo'}.`
                  : `Ya puedes coordinar la entrega con ${rifador.nombre}`}
                {!revision && !rifador.nombre.endsWith('.') ? '.' : ''}
              </p>
              {revision && (
                <dl className="cl-datos cl-datos--una">
                  <div>
                    <dt>Enviadas el</dt>
                    <dd className="cl-dato">
                      {fecha(enviadas)} · {hora(enviadas)}
                    </dd>
                  </div>
                </dl>
              )}
              <div style={{ marginTop: 8 }}>
                {revision ? (
                  <Link className="cl-btn cw-f2-btn-200" href={base}>
                    Volver a mi premio
                  </Link>
                ) : (
                  <Link className="cl-btn" href={`${base}/entrega`}>
                    Coordinar la entrega
                  </Link>
                )}
              </div>
            </div>
          </section>
        </div>
      </>
    );
  }

  const enviando = envio.estado === 'enviando';
  const conectado = demoCel === 'conectado';

  return (
    <>
      {migas}
      <div className="cw-reticula cw-f2-proceso-reticula">
        {columna}
        <section className="cw-f2-panel" aria-label="Verifica tu identidad" aria-busy={enviando || undefined}>
          {rechazada ? (
            <div className="cw-f2-rechazo" role="alert">
              <span className="cl-icono-caja cw-f2-caja-48">
                <Icono nombre="alerta" />
              </span>
              <h1 className="cl-h1">No pudimos verificar tu identidad</h1>
              <p className="cl-cuerpo-fuerte">Motivo</p>
              <p className="cl-cuerpo">{MOTIVO}</p>
              <p className="cl-cuerpo">Vuelve a tomar solo esa foto. Las demás quedan guardadas.</p>
            </div>
          ) : (
            <>
              <h1 className="cl-h1">Verifica tu identidad</h1>
              <p className="cl-cuerpo" style={{ marginTop: 16, maxWidth: 588 }}>
                Confirmamos que eres la titular del boleto <span className="cl-mono">{boleto.numero}</span> antes de entregarte el premio.
              </p>
            </>
          )}
          <dl className="cl-datos cl-datos--una" style={{ marginTop: 24 }}>
            <div>
              <dt>Titular del boleto</dt>
              <dd>
                {comprador ? `${comprador.nombre} ${comprador.apellido}` : boleto.titular} · C.C. terminada en{' '}
                <span className="cl-mono">{comprador?.documentoTerminaEn}</span>
              </dd>
            </div>
          </dl>
          <p className="cw-f2-ayuda" style={{ marginTop: 8, maxWidth: 588 }}>
            Tu cédula debe coincidir con estos datos. Si no coincide,{' '}
            <Link className="cl-btn cl-btn--texto cw-f2-enlace-ayuda" href={reclamoHref}>
              abre un reclamo
            </Link>{' '}
            antes de seguir.
          </p>

          <section className="cw-f2-seccion cw-f2-seccion--32" aria-label="Antes de empezar">
            <h2 className="cl-h3">Antes de empezar</h2>
            <ul className="cw-f2-consejos">
              <li>
                <Icono nombre="cedula" tam={20} />
                <span>Usa tu cédula original, no fotocopias ni fotos de otra pantalla.</span>
              </li>
              <li>
                <Icono nombre="ojo" tam={20} />
                <span>Busca buena luz y evita el flash y los reflejos.</span>
              </li>
              <li>
                <Icono nombre="imagen" tam={20} />
                <span>Que se vean las cuatro esquinas de la cédula.</span>
              </li>
              <li>
                <Icono nombre="prueba-vida" tam={20} />
                <span>Para la selfie: rostro descubierto, sin gafas oscuras ni gorra.</span>
              </li>
            </ul>
          </section>

          {!celular && (
            <section className="cw-f2-seccion cw-f2-seccion--32" aria-label="Con qué cámara">
              <h2 className="cl-h3" id="titulo-camara">
                ¿Con qué cámara quieres hacerlo?
              </h2>
              <div className="cw-f2-opciones" role="radiogroup" aria-labelledby="titulo-camara">
                {(
                  [
                    ['celular', 'Continuar en el celular', 'Recomendado: la cámara del celular enfoca mejor la cédula.'],
                    [
                      'computador',
                      `Usar la cámara de este ${tableta ? 'dispositivo' : 'computador'}`,
                      'Necesitas una cámara que funcione en este navegador.',
                    ],
                  ] as const
                ).map(([valor, titulo, texto]) => (
                  <label key={valor} className={`cw-f2-opcion${elegida === valor ? ' is-elegida' : ''}`}>
                    <input type="radio" name="camara" value={valor} checked={elegida === valor} onChange={() => setOpcion(valor)} disabled={enviando} />
                    <span>
                      <b>{titulo}</b>
                      <small>{texto}</small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {elegida === 'celular' && !celular && (
            <div className={`cw-f2-celular${conectado ? ' is-conectado' : ''}`} style={{ marginTop: 24 }}>
              <div className="cw-f2-celular__cuerpo">
                {vence > 0 ? (
                  <Qr etiqueta="Código QR para continuar en el celular" tam={184} className="cw-f2-qr-celular" />
                ) : (
                  <div className="cw-f2-qr-vencido">
                    <p className="cl-cuerpo">Este código venció.</p>
                    <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setVence(600)}>
                      Generar otro código
                    </button>
                  </div>
                )}
                <div className="cw-f2-celular__lado">
                  <ol>
                    <li>1. Apunta la cámara de tu celular a este código.</li>
                    <li>2. Toma las fotos en el celular. No necesitas la app ni iniciar sesión.</li>
                    <li>3. Vuelve aquí: esta página se actualiza sola.</li>
                  </ol>
                  {vence > 0 && (
                    <p className="cw-f2-ayuda">
                      El código vence en{' '}
                      <span className="cl-mono cw-f2-vence">
                        {String(Math.floor(vence / 60)).padStart(2, '0')}:{String(vence % 60).padStart(2, '0')}
                      </span>
                    </p>
                  )}
                  <button
                    className="cl-btn cl-btn--texto"
                    type="button"
                    onClick={() => {
                      setSmsEnviado(true);
                      mostrar(`Te enviamos el enlace al ${comprador?.celular ?? ''}.`);
                    }}
                  >
                    <span>
                      Enviar el enlace por SMS al <span className="cl-mono">{comprador?.celular}</span>
                    </span>
                  </button>
                </div>
              </div>
              <div className="cw-f2-celular__franja" role="status">
                {conectado ? (
                  <>
                    <Icono nombre="verificado" tam={20} />
                    Tu celular está conectado. Sigue en el celular.
                  </>
                ) : (
                  <>
                    <span className="cw-f2-puntos" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    Esperando tu celular…
                  </>
                )}
              </div>
              {smsEnviado && <span className="cl-oculto">SMS enviado</span>}
            </div>
          )}

          <section className="cw-f2-seccion cw-f2-seccion--32" aria-label="Tus fotos">
            <h2 className="cl-h3">Tus fotos</h2>
            <div className="cw-f2-capturas">
              {CAPTURAS.map((c) => {
                const foto = fotos[c.id];
                const malo = rechazada && c.id === 'respaldo' && !foto;
                const conBotones = elegida === 'computador' || celular;
                return (
                  <div key={c.id} className={`cw-f2-captura${malo ? ' is-error' : ''}`}>
                    {foto ? (
                      <div className="cl-foto">
                        {foto === MARCADOR ? (
                          <Icono nombre="imagen" tam={20} />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={foto} alt={`Foto: ${c.titulo}`} />
                        )}
                      </div>
                    ) : (
                      <span className="cl-icono-caja">
                        <Icono nombre={c.icono} />
                      </span>
                    )}
                    <div>
                      <b>{c.titulo}</b>
                      <small className={malo ? 'cl-texto-error' : undefined}>{malo ? 'Tómala de nuevo' : c.texto}</small>
                    </div>
                    <div className="cw-f2-captura__lado">
                      {foto ? (
                        <>
                          <span className="cw-f2-lista-ok">
                            <Icono nombre="check-circulo" />
                            Lista
                          </span>
                          <button
                            className="cl-btn cl-btn--texto"
                            type="button"
                            disabled={enviando}
                            onClick={() => {
                              setFotos((f) => ({ ...f, [c.id]: undefined }));
                              if (conBotones) setVisor(c.id);
                            }}
                          >
                            Volver a tomar
                          </button>
                        </>
                      ) : conBotones ? (
                        <button className="cl-btn cl-btn--secundario" type="button" disabled={enviando} onClick={() => setVisor(c.id)}>
                          {malo ? 'Tómala de nuevo' : c.boton}
                        </button>
                      ) : (
                        <span className="cw-f2-ayuda" aria-label="Esperando la foto del celular">
                          <Icono nombre="reloj" tam={20} />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="cw-f2-casilla" style={{ marginTop: 24 }}>
            <label className="cl-casilla" htmlFor={idCasilla}>
              <input id={idCasilla} type="checkbox" checked={autoriza} disabled={enviando} onChange={(e) => setAutoriza(e.target.checked)} />
              <span className="cl-casilla__texto">
                Autorizo a Clover a tratar mis datos biométricos (las fotos de mi rostro y de mi cédula) solo para verificar que soy la persona ganadora. Sé que son
                datos sensibles y que no estoy obligada a autorizarlo.
              </span>
            </label>
            <Link className="cl-btn cl-btn--texto cw-f2-politica" href="/perfil/cuenta#datos">
              Lee la política de tratamiento de datos
            </Link>
          </div>
          <div className="cw-f2-fila" style={{ marginTop: 16, gap: 4 }}>
            <p className="cw-f2-ayuda">
              Guardamos tus fotos cifradas y las borramos {retencion ? `${retencion} después de entregado el premio` : 'después de entregado el premio'}.
            </p>
            <button className="cl-btn cl-btn--texto cw-f2-boton-ayuda" type="button" onClick={() => setPersona(true)}>
              Prefiero verificarme en persona
            </button>
          </div>

          {envio.estado === 'error' && (
            <Aviso tipo="error" className="cw-f2-aviso-690" style={{ marginTop: 24 }}>
              <p>No pudimos enviar tus fotos. Revisa tu conexión e intenta de nuevo. Tus fotos siguen aquí.</p>
            </Aviso>
          )}

          <div className="cw-f2-enviar">
            {enviando ? (
              <div className="cw-f2-enviando" role="status">
                <div className="cl-progreso">
                  <div className="cl-progreso__barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={envio.pct} aria-label="Enviando tus fotos">
                    <span style={{ ['--valor' as string]: `${envio.pct}%` }} />
                  </div>
                  <div className="cl-progreso__texto">
                    <span>Enviando tus fotos… {envio.pct} %</span>
                  </div>
                </div>
                <p className="cw-f2-ayuda">No cierres esta página hasta que termine.</p>
              </div>
            ) : (
              <>
                {rechazada && !fotos.respaldo ? (
                  <button className="cl-btn" type="button" onClick={() => setVisor('respaldo')}>
                    Volver a tomar la foto
                  </button>
                ) : (
                  <button className="cl-btn cw-f2-btn-200" type="button" disabled={!listo} onClick={() => void enviar()} aria-describedby={listo ? undefined : 'faltan-c13'}>
                    Enviar
                  </button>
                )}
                {!listo && (
                  <p className="cw-f2-ayuda" id="faltan-c13">
                    Faltan: {textoFaltan}.
                  </p>
                )}
                {rechazada && <p className="cw-f2-ayuda">Si vuelve a fallar, una persona del equipo de Clover te escribe para ayudarte.</p>}
              </>
            )}
          </div>
        </section>
      </div>

      <VisorCamara
        abierto={visor !== null}
        modo={visor ?? 'frente'}
        alCerrar={() => setVisor(null)}
        textoSalida="Prefiero verificarme en persona"
        alSalida={() => {
          setVisor(null);
          setPersona(true);
        }}
        alCapturar={(foto) => {
          const actualModo = visor;
          if (!actualModo || actualModo === 'qr') return;
          setFotos((f) => ({ ...f, [actualModo]: foto }));
          // Del frente pasa al respaldo («2 de 2»).
          setVisor(actualModo === 'frente' && !fotos.respaldo ? 'respaldo' : null);
        }}
      />

      <Modal abierto={persona} alCerrar={() => setPersona(false)} idTitulo="titulo-persona">
        <h2 className="cl-h2" id="titulo-persona">
          Verificarte en persona
        </h2>
        <p className="cl-cuerpo">
          Si no quieres autorizar el uso de tus datos biométricos, puedes verificarte el día de la entrega mostrando tu cédula original a {rifador.nombre}
          {rifador.nombre.endsWith('.') ? '' : '.'} La entrega
          puede tardar más en coordinarse.
        </p>
        <div className="cw-dialogo__pie">
          <button className="cl-btn cl-btn--texto" type="button" onClick={() => setPersona(false)}>
            Volver
          </button>
          <button
            className="cl-btn"
            type="button"
            onClick={() => {
              setPersona(false);
              router.push(base);
            }}
          >
            Elegir verificación en persona
          </button>
        </div>
      </Modal>
      {aviso}
    </>
  );
}
