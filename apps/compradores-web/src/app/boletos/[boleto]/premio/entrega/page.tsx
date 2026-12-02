'use client';

/**
 * C14 · Entrega del premio (`/boletos/[boleto]/premio/entrega`). Propuesta del rifador, entrega acordada,
 * declaración jurada (archivo real que no sale del navegador) y confirmación doble de que lo recibiste.
 * Revisión: `?reclamo=propuesta|declaracion|subida|completo`, `?dialogo=recibiste|fecha`.
 */
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';
import { ErrorDatos, fecha, fechaHora, partesColombia, type BoletoConRifa, type Reclamo } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useParametros } from '@/datos/parametros';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import {
  Aviso,
  BoletoCompacto,
  ColumnaProceso,
  ErrorZona,
  EsqueletoProceso,
  SinPremio,
  esSinPremio,
  Modal,
  Verificado,
  ZonaCarga,
  errorDeArchivo,
  minuscula,
  premioCorto,
  reclamoDemo,
  tamano,
  useAhora,
  useAvisoBreve,
  useRequiereSesion,
} from '@/locales/f2';

const ERRORES_ARCHIVO = {
  peso: 'El archivo pesa más de 10 MB. Sube uno más liviano.',
  formato: 'Ese formato no sirve. Sube un PDF, JPG o PNG.',
  envio: 'No pudimos subir el archivo. Intenta de nuevo.',
} as const;

export default function PaginaEntrega() {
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
    <Marco activa="boletos" celular={{ titulo: 'Entrega del premio', atras: `/boletos/${id}/premio` }}>
      <Pagina className="cw-f2-pagina--migas cw-f2-c14">
        {consulta.estado === 'listo' ? (
          <Entrega actual={consulta.datos.actual} reclamoInicial={consulta.datos.reclamo} />
        ) : (
          <>
            <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: 'Entrega del premio' }]} />
            {consulta.estado === 'error' && esSinPremio(consulta.error) ? (
              <div className="cw-f2-zona-error">
                <SinPremio boletoId={id} />
              </div>
            ) : consulta.estado === 'error' ? (
              <div className="cw-f2-zona-error">
                <ErrorZona titulo="No pudimos cargar la entrega" texto="Intenta de nuevo en un momento." alReintentar={consulta.recargar} />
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

interface ArchivoSubido {
  nombre: string;
  tamano?: number;
  fecha: Date;
}

function Entrega({ actual, reclamoInicial }: { actual: BoletoConRifa; reclamoInicial: Reclamo }) {
  const params = useSearchParams();
  const repo = useRepositorio();
  const { comprador } = useSesion();
  const ahora = useAhora();
  const idError = useId();
  const idCasilla = useId();
  const { boleto, rifa, rifador } = actual;
  const [reclamo, setReclamo] = useState(() => reclamoDemo(reclamoInicial, params.get('reclamo')));
  const e = reclamo.entrega;
  const [direccion, setDireccion] = useState(() => e?.lugar.split(': ')[1] ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [dialogo, setDialogo] = useState<'recibiste' | 'fecha' | null>(() => {
    const d = params.get('dialogo');
    return d === 'recibiste' || d === 'fecha' ? d : null;
  });
  const [recibi, setRecibi] = useState(false);
  const [subida, setSubida] = useState<{ pct: number; nombre: string } | null>(null);
  const [archivo, setArchivo] = useState<ArchivoSubido | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<keyof typeof ERRORES_ARCHIVO | null>(null);
  const [propuestaEnviada, setPropuestaEnviada] = useState(false);
  const [mostrarEnPerfil, setMostrarEnPerfil] = useState(false);
  const { mostrar, aviso } = useAvisoBreve();

  const reclamoHref = `/perfil/cuenta/reclamo?tipo=entrega&boleto=${boleto.id}`;
  const acordada = Boolean(e?.acordada) && reclamo.pasos.entrega === 'hecho';
  const cerrada = Boolean(e?.recibido) || reclamo.pasos.declaracion === 'hecho';
  const diaEntrega = e ? Date.parse(`${e.fecha.slice(0, 10)}T00:00:00-05:00`) : Infinity;
  const puedeConfirmar = Boolean(e?.declaracionSubida) && ahora !== null && ahora.getTime() >= diaEntrega;
  const forzado = params.get('dialogo') === 'recibiste';

  const subir = async (lista: File[]) => {
    const f = lista[0];
    if (!f) return;
    const malo = errorDeArchivo(f);
    if (malo) {
      setErrorArchivo(malo);
      return;
    }
    setErrorArchivo(null);
    for (const pct of [15, 45, 80]) {
      setSubida({ pct, nombre: f.name });
      await new Promise((r) => window.setTimeout(r, 200));
    }
    try {
      // El archivo real (File): la API lo sube con el propósito `declaracion_jurada`; el ejemplo toma nombre y tamaño.
      const nuevo = await repo.subirDeclaracion(boleto.id, { nombre: f.name, tamano: f.size, contenido: f });
      setReclamo(nuevo);
      setArchivo({ nombre: f.name, tamano: f.size, fecha: new Date() });
    } catch {
      setErrorArchivo('envio');
    } finally {
      setSubida(null);
    }
  };

  const aceptar = async () => {
    setOcupado(true);
    try {
      setReclamo(await repo.aceptarEntrega(boleto.id, direccion));
      mostrar('Guardamos el cambio.');
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = async () => {
    setOcupado(true);
    try {
      setReclamo(await repo.confirmarRecibido(boleto.id));
      setDialogo(null);
    } catch {
      if (forzado) {
        // Revisión de la mesa: el repositorio solo confirma desde el día de la entrega.
        setReclamo(reclamoDemo(reclamo, 'completo'));
        setDialogo(null);
      }
    } finally {
      setOcupado(false);
    }
  };

  const consejos = (
    <section className="cw-f2-seccion cw-f2-seccion--32" aria-label="El día de la entrega">
      <h2 className="cl-h3">El día de la entrega</h2>
      <ul className="cw-f2-consejos">
        <li>
          <Icono nombre="cedula" tam={20} />
          <span>Ten a mano tu cédula original.</span>
        </li>
        <li>
          <Icono nombre="boleto" tam={20} />
          <span>
            Muestra tu boleto <span className="cl-mono">{boleto.numero}</span> en Clover.
          </span>
        </li>
        <li>
          <Icono nombre="premio" tam={20} />
          <span>
            Revisa que {premioCorto(rifa)} sea {premioCorto(rifa).startsWith('la') ? 'nueva' : 'nuevo'} y esté en su empaque, con su factura y la garantía del
            fabricante.
          </span>
        </li>
        <li>
          <Icono nombre="editar" tam={20} />
          <span>Firma el acta solo después de revisarla.</span>
        </li>
      </ul>
    </section>
  );

  const nombreDeclaracion = archivo?.nombre ?? reclamo.declaracion?.nombre ?? `declaracion-${boleto.numero}.pdf`;
  const tamanoDeclaracion = archivo?.tamano ?? reclamo.declaracion?.tamano;

  return (
    <>
      <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: rifa.nombre, href: `/boletos/${boleto.id}` }, { texto: 'Entrega del premio' }]} />
      <div className="cw-reticula cw-f2-proceso-reticula">
        <ColumnaProceso
          rifa={rifa}
          rifador={rifador}
          reclamo={reclamo}
          pantalla="entrega"
          ayuda={
            <Link className="cl-btn cl-btn--texto" href={reclamoHref}>
              Tengo un problema con la entrega
            </Link>
          }
        />
        <section className="cw-f2-panel" aria-label="Entrega del premio">
          {cerrada && e && (
            <Aviso tipo="exito" className="cw-f2-aviso-690" style={{ marginBottom: 32 }}>
              <p>
                <b>
                  Entrega confirmada · <span className="cl-mono">{fechaHora(e.fecha)}</span>
                </b>
              </p>
              <p>Gracias, {comprador?.nombre ?? 'Laura'}. Guardamos el acta y tu declaración en tu cuenta.</p>
            </Aviso>
          )}
          <h1 className="cl-h1">Entrega del premio</h1>
          <div className="cw-f2-fila" style={{ marginTop: 16, gap: 12 }}>
            <BoletoCompacto numero={boleto.numero} ganador />
            <span className="cl-cuerpo-fuerte">{rifa.nombre}</span>
            <span className="cw-f2-ayuda cw-f2-ayuda--16">· {rifador.nombre}</span>
            {rifador.verificado && <Verificado />}
          </div>

          {propuestaEnviada && (
            <Aviso tipo="exito" className="cw-f2-aviso-690" style={{ marginTop: 32 }}>
              <p>Enviamos tu propuesta. Te avisamos cuando {rifador.nombre} responda.</p>
            </Aviso>
          )}

          {e && !acordada ? (
            <div className="cw-f2-tarjeta" style={{ marginTop: 32 }}>
              <h2 className="cl-h3">Propuesta de {rifador.nombre}</h2>
              <dl className="cl-datos cw-f2-datos-309">
                <div>
                  <dt>Fecha</dt>
                  <dd className="cl-dato">{fecha(e.fecha)}</dd>
                </div>
                <div>
                  <dt>Hora</dt>
                  <dd>
                    <FranjaMono texto={e.franja} />
                  </dd>
                </div>
                <div>
                  <dt>Lugar</dt>
                  <dd>{e.lugar.split(':')[0]}</dd>
                </div>
              </dl>
              <div className="cl-campo" style={{ maxWidth: 588 }}>
                <label className="cl-campo__etiqueta" htmlFor="direccion">
                  Dirección de entrega
                </label>
                <div className="cl-entrada">
                  <input id="direccion" type="text" value={direccion} autoComplete="street-address" onChange={(ev) => setDireccion(ev.target.value)} aria-describedby="direccion-ayuda" />
                </div>
                <p className="cl-campo__ayuda" id="direccion-ayuda">
                  Solo la ve {rifador.nombre} para esta entrega.
                </p>
              </div>
              <div className="cl-grupo-botones">
                <button className="cl-btn" type="button" disabled={ocupado || !direccion.trim()} onClick={() => void aceptar()}>
                  Aceptar la propuesta
                </button>
                <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setDialogo('fecha')}>
                  Proponer otra fecha
                </button>
              </div>
            </div>
          ) : e ? (
            <div className="cw-f2-tarjeta" style={{ marginTop: 32 }}>
              <h2 className="cl-h3">Lo que acordaron</h2>
              <dl className="cl-datos cw-f2-datos-309">
                <div>
                  <dt>Fecha</dt>
                  <dd className="cl-dato">{fecha(e.fecha)}</dd>
                </div>
                <div>
                  <dt>Hora</dt>
                  <dd>
                    <FranjaMono texto={e.franja} />
                  </dd>
                </div>
                <div>
                  <dt>Lugar</dt>
                  <dd>{e.lugar}</dd>
                </div>
                <div>
                  <dt>Quién entrega</dt>
                  <dd>{e.quienEntrega}</dd>
                </div>
                <div>
                  <dt>Envío e instalación</dt>
                  <dd>{e.envio}</dd>
                </div>
              </dl>
              {!cerrada && (
                <div className="cw-f2-fila" style={{ gap: 16 }}>
                  <Link className="cl-btn cl-btn--secundario" href={`/mensajes/c-${rifador.id}`}>
                    <Icono nombre="mensajes" />
                    Escribir al rifador
                  </Link>
                  <p className="cw-f2-ayuda">Si algo cambia, acuérdalo por el chat de Clover: así queda registro.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="cw-f2-tarjeta" style={{ marginTop: 32 }}>
              <h2 className="cl-h3">Coordina la entrega</h2>
              <p className="cl-cuerpo">Acuerda fecha, hora y lugar con {rifador.nombre}</p>
              <div>
                <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setDialogo('fecha')}>
                  Proponer otra fecha
                </button>
              </div>
            </div>
          )}

          {cerrada ? (
            <>
              <section className="cw-f2-seccion cw-f2-seccion--32" aria-label="Documentos">
                <h2 className="cl-h3">Documentos</h2>
                <dl className="cl-datos cw-f2-datos-2">
                  <div>
                    <dt>Acta</dt>
                    <dd className="cl-dato">{e?.acta}</dd>
                  </div>
                  <div>
                    <dt>Estado</dt>
                    <dd>
                      Firmada · <span className="cl-mono">{e ? fecha(e.fecha) : ''}</span>
                    </dd>
                  </div>
                </dl>
                <div className="cl-grupo-botones" style={{ marginLeft: -12 }}>
                  <a className="cl-btn cl-btn--texto" href="/ejemplo/acta-entrega.pdf" target="_blank" rel="noopener noreferrer">
                    Ver el acta (PDF)
                  </a>
                  <a className="cl-btn cl-btn--texto" href="#declaracion" onClick={(ev) => ev.preventDefault()}>
                    Ver la declaración
                  </a>
                </div>
              </section>
              <div className="cw-f2-seccion cw-f2-seccion--32">
                <label className="cl-lista__fila cw-f2-interruptor">
                  <span className="cl-lista__texto">
                    <b>Mostrar este premio en mi perfil</b>
                    <small>Si lo activas, se ve en tu perfil público. Puedes cambiarlo en Privacidad.</small>
                  </span>
                  <input className="cl-interruptor" type="checkbox" role="switch" checked={mostrarEnPerfil} onChange={(ev) => setMostrarEnPerfil(ev.target.checked)} />
                </label>
              </div>
              <div style={{ marginTop: 32 }}>
                <Link className="cl-btn" href="/boletos">
                  Volver a mis boletos
                </Link>
              </div>
            </>
          ) : (
            <>
              {consejos}
              <section className={`cw-f2-seccion cw-f2-seccion--32${acordada ? '' : ' cw-f2-gris'}`} aria-label="Acta de entrega" aria-disabled={!acordada || undefined}>
                <h2 className="cl-h3">Acta de entrega</h2>
                <dl className="cl-datos cw-f2-datos-2">
                  <div>
                    <dt>Acta</dt>
                    <dd className="cl-dato">{e?.acta || 'N.º 000000'}</dd>
                  </div>
                  {acordada && (
                    <div>
                      <dt>Estado</dt>
                      <dd>{e?.actaFirmada ? `Firmada · ${fecha(e.fecha)}` : 'Pendiente de firma'}</dd>
                    </div>
                  )}
                </dl>
                {acordada ? (
                  <>
                    <p className="cl-cuerpo" style={{ maxWidth: 588 }}>
                      La firman tú y {rifador.nombre} el día de la entrega. Te queda una copia aquí.
                    </p>
                    <div>
                      <a className="cl-btn cl-btn--texto" href="/ejemplo/acta-entrega.pdf" target="_blank" rel="noopener noreferrer" style={{ padding: 0 }}>
                        Ver el acta (PDF)
                      </a>
                    </div>
                  </>
                ) : (
                  <p className="cw-f2-ayuda">Disponible cuando acuerden la entrega</p>
                )}
              </section>
              <section className={`cw-f2-seccion cw-f2-seccion--32${acordada ? '' : ' cw-f2-gris'}`} aria-label="Declaración jurada" aria-disabled={!acordada || undefined}>
                <h2 className="cl-h3">Declaración jurada</h2>
                <p className="cl-cuerpo" style={{ maxWidth: 588 }}>
                  Declaras bajo juramento que recibiste el premio y que eres la titular del boleto <span className="cl-mono">{boleto.numero}</span>.
                </p>
                {acordada ? (
                  <>
                    <div>
                      <a className="cl-btn cl-btn--texto" href="/ejemplo/declaracion-jurada.pdf" target="_blank" rel="noopener noreferrer" style={{ padding: 0 }}>
                        Ver el formato (PDF)
                      </a>
                    </div>
                    {subida ? (
                      <div className="cl-archivo cw-f2-archivo" role="status">
                        <span className="cl-icono-caja">
                          <Icono nombre="documento" />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <p className="cl-archivo__nombre">{subida.nombre}</p>
                          <div className="cl-progreso">
                            <div className="cl-progreso__barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={subida.pct} aria-label="Subiendo la declaración">
                              <span style={{ ['--valor' as string]: `${subida.pct}%` }} />
                            </div>
                          </div>
                        </div>
                        <span className="cw-f2-ayuda">Subiendo… {subida.pct} %</span>
                      </div>
                    ) : e?.declaracionSubida ? (
                      <div className="cl-archivo cw-f2-archivo">
                        <span className="cl-icono-caja">
                          <Icono nombre="documento" />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <p className="cl-archivo__nombre">{nombreDeclaracion}</p>
                          <p className="cw-f2-ayuda">
                            {tamanoDeclaracion !== undefined && (
                              <>
                                <span className="cl-mono">{tamano(tamanoDeclaracion)}</span> ·{' '}
                              </>
                            )}
                            subida el <span className="cl-mono">{fecha(archivo?.fecha ?? reclamo.fechas?.declaracion ?? ahora ?? new Date())}</span>
                          </p>
                        </div>
                        <CambiarArchivo alElegir={(l) => void subir(l)} />
                      </div>
                    ) : (
                      <ZonaCarga
                        titulo="Subir la declaración firmada"
                        ayuda={
                          <>
                            PDF, JPG o PNG · máximo <span className="cl-mono">10 MB</span>
                          </>
                        }
                        alElegir={(l) => void subir(l)}
                        descrita={errorArchivo ? idError : undefined}
                        className="cw-f2-carga-fila"
                      />
                    )}
                    {errorArchivo && (
                      <Aviso tipo="error" className="cw-f2-aviso-690">
                        <p id={idError}>{ERRORES_ARCHIVO[errorArchivo]}</p>
                      </Aviso>
                    )}
                  </>
                ) : (
                  <p className="cw-f2-ayuda">Disponible cuando acuerden la entrega</p>
                )}
              </section>
              {acordada && (
                <div className="cw-f2-enviar">
                  <button className="cl-btn cw-f2-btn-260" type="button" disabled={!puedeConfirmar && !forzado} onClick={() => setDialogo('recibiste')}>
                    Confirmar que lo recibí
                  </button>
                  {!puedeConfirmar && e && (
                    <p className="cw-f2-ayuda">
                      Se activa el <span className="cl-mono">{fecha(e.fecha)}</span>, cuando subas la declaración jurada.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <Modal abierto={dialogo === 'recibiste'} alCerrar={() => setDialogo(null)} idTitulo="titulo-recibiste">
        <h2 className="cl-h2" id="titulo-recibiste">
          ¿Recibiste tu premio?
        </h2>
        <p className="cl-cuerpo">
          Confirma solo si ya tienes la {rifa.nombre} contigo. Al confirmar, la entrega queda cerrada y no se puede deshacer.
        </p>
        <label className="cl-casilla" style={{ paddingBlock: 0 }} htmlFor={idCasilla}>
          <input id={idCasilla} type="checkbox" checked={recibi} onChange={(ev) => setRecibi(ev.target.checked)} />
          <span className="cl-casilla__texto">Recibí el premio nuevo, en su empaque y en buen estado.</span>
        </label>
        <div className="cw-dialogo__pie">
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setDialogo(null)}>
            Todavía no
          </button>
          <button className="cl-btn" type="button" disabled={!recibi || ocupado} onClick={() => void confirmar()}>
            Sí, lo recibí
          </button>
        </div>
      </Modal>

      <ProponerFecha
        abierto={dialogo === 'fecha'}
        plazo={reclamo.plazo}
        alCerrar={() => setDialogo(null)}
        alEnviar={async (f, franja, comentario) => {
          setReclamo(await repo.proponerEntrega(boleto.id, f, franja, comentario || undefined));
          setPropuestaEnviada(true);
          setDialogo(null);
        }}
      />
      {aviso}
    </>
  );
}

/** «Entre 09:00 y 12:00» con las horas en Geist Mono. */
function FranjaMono({ texto }: { texto: string }) {
  const partes = texto.split(/(\d{2}:\d{2})/);
  return (
    <>
      {partes.map((p, i) =>
        /\d{2}:\d{2}/.test(p) ? (
          <span key={i} className="cl-mono">
            {p}
          </span>
        ) : (
          <span key={i}>{i === 0 ? p : minuscula(p)}</span>
        ),
      )}
    </>
  );
}

function CambiarArchivo({ alElegir }: { alElegir: (l: File[]) => void }) {
  const id = useId();
  return (
    <label className="cl-btn cl-btn--texto" htmlFor={id} style={{ cursor: 'pointer' }}>
      Cambiar archivo
      <input
        id={id}
        className="cl-oculto"
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={(ev) => {
          const l = Array.from(ev.currentTarget.files ?? []);
          ev.currentTarget.value = '';
          alElegir(l);
        }}
      />
    </label>
  );
}

function ProponerFecha({
  abierto,
  plazo,
  alCerrar,
  alEnviar,
}: {
  abierto: boolean;
  plazo: string;
  alCerrar: () => void;
  alEnviar: (fechaIso: string, franja: string, comentario: string) => Promise<void>;
}) {
  const ahora = useAhora();
  // Franjas de entrega de los parámetros (`entrega_franjas`), no escritas a mano.
  const franjas = useParametros()?.franjasEntrega ?? [];
  const [dia, setDia] = useState('');
  const [franja, setFranja] = useState('');
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Día de calendario en Colombia (aaaa-mm-dd) con la lógica del paquete, sin restar la zona a mano.
  const iso = (d: Date) => {
    const p = partesColombia(d);
    return `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
  };
  const manana = ahora ? iso(new Date(ahora.getTime() + 24 * 3600 * 1000)) : undefined;
  const maximo = plazo.slice(0, 10);
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      idTitulo="titulo-fecha"
      como="form"
      alEnviar={async () => {
        if (!dia || !franja) return;
        setEnviando(true);
        try {
          const hora = franja.match(/\d{2}:\d{2}/)?.[0] ?? '09:00';
          await alEnviar(`${dia}T${hora}:00-05:00`, franja, comentario.trim());
        } finally {
          setEnviando(false);
        }
      }}
    >
      <div className="cw-dialogo__cabeza">
        <h2 className="cl-h2" id="titulo-fecha">
          Propón otra fecha
        </h2>
        <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="fecha-propuesta">
          Fecha
        </label>
        <div className="cl-entrada">
          <input id="fecha-propuesta" type="date" min={manana} max={maximo} value={dia} onChange={(ev) => setDia(ev.target.value)} required />
        </div>
        <p className="cl-campo__ayuda">
          Desde mañana hasta el <span className="cl-mono">{fecha(plazo)}</span>
        </p>
      </div>
      <fieldset className="cl-campo cw-f2-sin-borde">
        <legend className="cl-campo__etiqueta">Franja</legend>
        <div className="cl-chips cw-f2-chips-envuelven" role="radiogroup" aria-label="Franja">
          {franjas.length === 0 && <span className="cl-esqueleto" style={{ width: 160, height: 32 }} aria-label="Cargando las franjas" />}
          {franjas.map((f) => (
            <button key={f} className={`cl-chip${franja === f ? ' is-activo' : ''}`} type="button" role="radio" aria-checked={franja === f} onClick={() => setFranja(f)}>
              {f}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="comentario-rifador">
          Comentario para el rifador (opcional)
        </label>
        <div className="cl-entrada">
          <textarea id="comentario-rifador" maxLength={200} placeholder="Máximo 200 caracteres" value={comentario} onChange={(ev) => setComentario(ev.target.value)} />
        </div>
      </div>
      <div className="cw-dialogo__pie">
        <button className="cl-btn" type="submit" disabled={!dia || !franja || enviando}>
          Enviar propuesta
        </button>
      </div>
    </Modal>
  );
}
