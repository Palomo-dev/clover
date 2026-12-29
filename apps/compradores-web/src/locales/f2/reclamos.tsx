'use client';

/**
 * C16 · Reclamos a soporte: abrir uno (`/perfil/cuenta/reclamo`), la lista (`/perfil/cuenta/reclamos`) y el detalle
 * (`/perfil/cuenta/reclamos/[id]`). Tableros «Reclamo», «ReclamoEnviado», «Reclamos» y «ReclamoDetalle».
 *
 * El formulario llega con el tema y el boleto puestos: `?tipo=pago|boleto|venta|sorteo|entrega|rifador|cuenta|otro`
 * y `?boleto=b-0058`.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { fecha, fechaHora, hora, type ReclamoCuenta, type ReclamoCuentaDetalle } from '@clover/datos-compradores';
import { AreaTexto, Campo, Selector } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Cargando, Esqueleto, Icono, Migas, Pagina } from '@/locales';
import { Dialogo, Encabezado, EstadoCentrado, EstadoErrorCarga, Tarjeta } from '@/locales/kit';
import { errorDeArchivo } from './carga';
import { Franja, Historia } from './comunes';
import { ConCuenta, EtiquetaReclamo, MarcoCuenta, useDatosCuenta, type DatosDeCuenta } from './cuenta-marco';

/* ------------------------------------------------------------------------- */
/* Abrir un reclamo                                                          */
/* ------------------------------------------------------------------------- */

/** Lo que se lee en la opción y el tema con que queda guardado el reclamo. */
const TIPOS = [
  { clave: 'pago', texto: 'Un pago', tema: 'Pago o cobro' },
  { clave: 'boleto', texto: 'Un boleto', tema: 'Mi boleto' },
  { clave: 'sorteo', texto: 'Un sorteo', tema: 'Sorteo o resultado' },
  { clave: 'entrega', texto: 'Un premio', tema: 'Entrega del premio' },
  { clave: 'rifador', texto: 'Un rifador', tema: 'Un rifador' },
  { clave: 'cuenta', texto: 'Mi cuenta', tema: 'Mi cuenta' },
  { clave: 'otro', texto: 'Otro', tema: 'Otro' },
] as const;
type Tipo = (typeof TIPOS)[number]['clave'];
const tipoDe = (clave: string | null): Tipo | null => (clave === 'venta' ? 'boleto' : (TIPOS.find((t) => t.clave === clave)?.clave ?? null));

const MINIMO = 20;
const MAXIMO = 1000;
const MAXIMO_ARCHIVOS = 3;

export function PaginaReclamo() {
  const consulta = useDatosCuenta();
  const [enviado, setEnviado] = useState<{ id: string; antes?: string; correo: string } | null>(null);

  if (enviado)
    return (
      <MarcoCuenta activa="reclamos" titulo="Abrir un reclamo" sinSubmenu>
        <Pagina className="cw-llena">
          <EstadoCentrado
            tono="exito"
            titulo="Recibimos tu reclamo"
            texto={`Es el ${enviado.id}. Te respondemos ${enviado.antes ? `antes del ${fecha(enviado.antes)}` : 'en máximo 15 días hábiles'} y te avisamos a ${enviado.correo}.`}
            acciones={
              <>
                <Link className="cl-btn" href={`/perfil/cuenta/reclamos/${encodeURIComponent(enviado.id)}`}>
                  Ver el reclamo
                </Link>
                <Link className="cl-btn cl-btn--secundario" href="/perfil/cuenta">
                  Volver
                </Link>
              </>
            }
          />
        </Pagina>
      </MarcoCuenta>
    );

  return (
    <MarcoCuenta activa="reclamos" titulo="Abrir un reclamo">
      <Encabezado titulo="¿Qué pasó?" apoyo="Te respondemos en máximo 15 días hábiles." />
      <ConCuenta consulta={consulta}>{(datos) => <Formulario datos={datos} alEnviado={setEnviado} />}</ConCuenta>
    </MarcoCuenta>
  );
}

function Formulario({ datos, alEnviado }: { datos: DatosDeCuenta; alEnviado: (r: { id: string; antes?: string; correo: string }) => void }) {
  const repo = useRepositorio();
  const params = useSearchParams();
  const id = useId();
  const archivo = useRef<HTMLInputElement>(null);
  const { boletos, cuenta } = datos;
  const correo = cuenta.comprador.correo;
  const boletoInicial = params.get('boleto');
  const [tipo, setTipo] = useState<Tipo | null>(tipoDe(params.get('tipo')));
  const [boleto, setBoleto] = useState(boletos.some((b) => b.boleto.id === boletoInicial) ? (boletoInicial ?? '') : '');
  // Desde un regalo que ya revisa Clover, el reclamo empieza diciendo cuál es.
  const regalo = params.get('regalo');
  const [texto, setTexto] = useState(regalo ? `Regalo ${regalo}: ` : (params.get('texto') ?? '').slice(0, 500));
  const [archivos, setArchivos] = useState<File[]>([]);
  const [errores, setErrores] = useState<{ tipo?: boolean; texto?: boolean; archivo?: string; envio?: boolean }>({});
  const [enviando, setEnviando] = useState(false);

  const largo = texto.trim().length;
  const valido = Boolean(tipo) && largo >= MINIMO;
  const conCambios = largo > 0 || archivos.length > 0;

  const enviar = async () => {
    const elegido = TIPOS.find((t) => t.clave === tipo);
    if (!valido || !elegido) {
      setErrores({ tipo: !tipo, texto: largo < MINIMO });
      return;
    }
    setEnviando(true);
    setErrores({});
    try {
      const r = await repo.abrirReclamo(elegido.tema, texto.trim(), boletos.find((b) => b.boleto.id === boleto)?.rifa.id, archivos);
      const nuevo = (await repo.cuenta().catch(() => null))?.reclamos.find((x) => x.id === r.id);
      alEnviado({ id: r.id, correo, ...(nuevo?.respuestaAntesDe ? { antes: nuevo.respuestaAntesDe } : {}) });
    } catch {
      setErrores({ envio: true });
      setEnviando(false);
    }
  };

  const agregar = (lista: File[]) => {
    const buenos = lista.filter((f) => !errorDeArchivo(f));
    const malo = lista.map(errorDeArchivo).find(Boolean);
    const sobran = archivos.length + buenos.length > MAXIMO_ARCHIVOS;
    const mensaje =
      malo === 'peso' ? 'El archivo pesa más de 10 MB.' : malo === 'formato' ? 'Solo recibimos JPG, PNG o PDF.' : sobran ? 'Son máximo 3 archivos.' : undefined;
    setErrores(({ archivo: _antes, ...x }) => ({ ...x, ...(mensaje ? { archivo: mensaje } : {}) }));
    setArchivos((a) => [...a, ...buenos].slice(0, MAXIMO_ARCHIVOS));
  };

  return (
    <div className="cw-reclamo">
      <form
        className="cw-reclamo__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <div>
          <div className="cl-chips" role="radiogroup" aria-label="Tipo de reclamo" {...(errores.tipo ? { 'aria-describedby': `${id}-tipo` } : {})}>
            {TIPOS.map((t) => (
              <button
                key={t.clave}
                className={`cl-chip${tipo === t.clave ? ' is-activo' : ''}`}
                type="button"
                role="radio"
                aria-checked={tipo === t.clave}
                onClick={() => {
                  setTipo(t.clave);
                  setErrores((e) => ({ ...e, tipo: false }));
                }}
              >
                {t.texto}
              </button>
            ))}
          </div>
          {errores.tipo && (
            <p className="cl-campo__error" id={`${id}-tipo`} role="alert">
              <Icono nombre="alerta" tam={16} />
              Elige el tipo de reclamo.
            </p>
          )}
        </div>

        <Campo etiqueta="Rifa o boleto" opcional>
          <Selector
            valor={boleto}
            alCambiar={setBoleto}
            opciones={[...boletos.map((b) => ({ valor: b.boleto.id, etiqueta: `${b.rifa.nombre} · ${b.boleto.numero}` })), { valor: '', etiqueta: 'Ninguno' }]}
          />
        </Campo>

        <div>
          <Campo
            etiqueta="Cuéntanos"
            ayuda="No escribas claves ni números de tarjeta."
            {...(errores.texto ? { error: `Cuéntanos un poco más: escribe al menos ${MINIMO} caracteres.` } : {})}
          >
            <AreaTexto
              filas={5}
              maxLength={MAXIMO}
              placeholder="Con fechas y valores, si los tienes."
              valor={texto}
              alCambiar={(v) => {
                setTexto(v);
                if (errores.texto && v.trim().length >= MINIMO) setErrores((x) => ({ ...x, texto: false }));
              }}
              onBlur={() => {
                if (largo > 0 && largo < MINIMO) setErrores((x) => ({ ...x, texto: true, tipo: !tipo }));
              }}
            />
          </Campo>
          <p className="cw-reclamo__cuenta">{texto.length.toLocaleString('es-CO')} de 1.000</p>
        </div>

        <div role="group" aria-labelledby={`${id}-soportes`}>
          <p className="cw-reclamo__rotulo" id={`${id}-soportes`}>
            Soportes (opcional)
          </p>
          <div
            className="cw-reclamo__archivos"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              agregar(Array.from(e.dataTransfer.files));
            }}
          >
            {archivos.length < MAXIMO_ARCHIVOS && (
              <button className="cl-btn cl-btn--secundario" type="button" aria-describedby={`${id}-limite`} onClick={() => archivo.current?.click()}>
                <Icono nombre="subir" />
                Agregar archivo
              </button>
            )}
            <input
              ref={archivo}
              className="cl-oculto"
              type="file"
              tabIndex={-1}
              aria-label="Agregar archivo"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => {
                agregar(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
            {archivos.map((f, i) => (
              <button
                key={`${f.name}-${i}`}
                className="cw-reclamo__archivo"
                type="button"
                aria-label={`Quitar ${f.name}`}
                onClick={() => setArchivos((a) => a.filter((_, j) => j !== i))}
              >
                <Icono nombre="documento" tam={16} />
                <span>{f.name}</span>
                <Icono nombre="cerrar" tam={16} />
              </button>
            ))}
          </div>
          <p className="cw-apoyo" id={`${id}-limite`}>
            Hasta 3 archivos JPG, PNG o PDF de 10 MB.
          </p>
          {errores.archivo && (
            <p className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tam={16} />
              {errores.archivo}
            </p>
          )}
        </div>

        <p className="cw-apoyo">
          Te respondemos a <b>{correo}</b>
        </p>
        {errores.envio && (
          <Franja icono="alerta" tono="ambar">
            <p>No pudimos enviar tu reclamo. Tu texto sigue aquí; intenta de nuevo.</p>
          </Franja>
        )}
        <div className="cw-reclamo__enviar">
          <button className="cl-btn" type="submit" disabled={!valido || enviando}>
            Enviar reclamo
          </button>
        </div>
      </form>

      <aside className="cw-reclamo__lado" aria-label="Mis reclamos">
        <Tarjeta>
          <h2>Mis reclamos</h2>
          <p className="cw-apoyo">{cuenta.reclamos.length ? `${cuenta.reclamos.length} en total` : 'No tienes reclamos'}</p>
          {cuenta.reclamos.length > 0 && (
            <Link className="cl-btn cl-btn--secundario cl-btn--compacto cl-btn--bloque" href="/perfil/cuenta/reclamos">
              Verlos
            </Link>
          )}
        </Tarjeta>
        {(tipo === null || tipo === 'pago') && (
          <Franja icono="info" tono="blanco">
            <p>Un pago rechazado no se cobra. Si ves el cobro en tu cuenta, cuéntanos y lo revisamos con la pasarela.</p>
          </Franja>
        )}
      </aside>
      <SalirSinEnviar activo={conCambios && !enviando} />
    </div>
  );
}

/** Con algo escrito, cualquier enlace de la página (o «Atrás» de la cabecera) pregunta antes de salir. */
function SalirSinEnviar({ activo }: { activo: boolean }) {
  const router = useRouter();
  const [destino, setDestino] = useState<string | null>(null);
  const seguir = useCallback(() => setDestino(null), []);

  useEffect(() => {
    if (!activo) return;
    const alPulsar = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const origen = e.target instanceof Element ? e.target : null;
      if (origen?.closest('[role="dialog"]')) return;
      const enlace = origen?.closest<HTMLAnchorElement>('a[href]');
      const atras = origen?.closest('button[aria-label="Atrás"]');
      if (enlace && (enlace.target === '_blank' || enlace.origin !== window.location.origin)) return;
      if (!enlace && !atras) return;
      e.preventDefault();
      e.stopPropagation();
      setDestino(enlace ? `${enlace.pathname}${enlace.search}${enlace.hash}` : '/perfil/cuenta');
    };
    document.addEventListener('click', alPulsar, true);
    return () => document.removeEventListener('click', alPulsar, true);
  }, [activo]);

  return (
    <Dialogo
      abierto={destino !== null}
      alCerrar={seguir}
      titulo="¿Salir sin enviar?"
      className="cw-dialogo--480"
      pie={
        <>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => destino && router.push(destino)}>
            Salir
          </button>
          <button className="cl-btn" type="button" onClick={seguir}>
            Seguir escribiendo
          </button>
        </>
      }
    >
      <p>Lo que escribiste se borra.</p>
    </Dialogo>
  );
}

/* ------------------------------------------------------------------------- */
/* Mis reclamos                                                              */
/* ------------------------------------------------------------------------- */

function lineaReclamo(r: ReclamoCuenta): string {
  if (r.estado === 'cerrado') return `${r.id} · ${r.cerradoEn ? `Resuelto el ${fecha(r.cerradoEn)}` : fecha(r.fecha)}`;
  return `${r.id} · ${fecha(r.fecha)}${r.respuestaAntesDe ? ` · Respuesta antes del ${fecha(r.respuestaAntesDe)}` : ''}`;
}

export function PaginaReclamos() {
  const consulta = useDatosCuenta();
  const reclamos = consulta.estado === 'listo' ? consulta.datos.cuenta.reclamos : null;
  return (
    <MarcoCuenta activa="reclamos" titulo="Mis reclamos">
      {reclamos?.length === 0 ? (
        <EstadoCentrado
          icono="reportar"
          titulo="No tienes reclamos"
          texto="Si algo sale mal con un pago, un boleto o un premio, cuéntanos."
          acciones={
            <Link className="cl-btn" href="/perfil/cuenta/reclamo">
              Abrir un reclamo
            </Link>
          }
        />
      ) : (
        <>
          <Encabezado
            className="cw-reclamos-cabeza"
            titulo="Mis reclamos"
            apoyo={reclamos ? `${reclamos.length} en total` : undefined}
            acciones={
              <Link className="cl-btn" href="/perfil/cuenta/reclamo">
                Abrir un reclamo
              </Link>
            }
          />
          <ConCuenta consulta={consulta}>
            {({ cuenta }) => (
              <ul className="cw-reclamos">
                {cuenta.reclamos.map((r) => (
                  <li key={r.id}>
                    <Link href={`/perfil/cuenta/reclamos/${encodeURIComponent(r.id)}`}>
                      <span>
                        <b>{r.tema}</b>
                        <small>{lineaReclamo(r)}</small>
                      </span>
                      <EtiquetaReclamo estado={r.estado} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </ConCuenta>
        </>
      )}
    </MarcoCuenta>
  );
}

/* ------------------------------------------------------------------------- */
/* Detalle de un reclamo                                                     */
/* ------------------------------------------------------------------------- */

export function PaginaReclamoDetalle() {
  const { reclamo } = useParams<{ reclamo: string }>();
  const id = decodeURIComponent(reclamo);
  const consulta = useDatosCuenta();
  return (
    <MarcoCuenta activa="reclamos" titulo={id} atras="/perfil/cuenta/reclamos" sinSubmenu>
      <Pagina>
        <Migas pasos={[{ texto: 'Mis reclamos', href: '/perfil/cuenta/reclamos' }, { texto: id }]} />
        <ConCuenta consulta={consulta}>
          {(datos) => {
            const r = datos.cuenta.reclamos.find((x) => x.id === id);
            return r ? (
              <Detalle reclamo={r} datos={datos} />
            ) : (
              <EstadoCentrado
                icono="buscar"
                titulo="No encontramos este reclamo"
                texto={`Revisa el número ${id} o búscalo en tu lista.`}
                acciones={
                  <Link className="cl-btn" href="/perfil/cuenta/reclamos">
                    Ver mis reclamos
                  </Link>
                }
              />
            );
          }}
        </ConCuenta>
      </Pagina>
    </MarcoCuenta>
  );
}

function Detalle({ reclamo, datos }: { reclamo: ReclamoCuenta; datos: DatosDeCuenta }) {
  const consulta = useConsulta((repo) => repo.reclamoCuenta(reclamo.id), [reclamo.id]);
  const repo = useRepositorio();
  /** Lo último que respondió el servidor después de escribir o cerrar. */
  const [alDia, setAlDia] = useState<ReclamoCuentaDetalle | null>(null);
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cerrando, setCerrando] = useState(false);
  const d = alDia ?? (consulta.estado === 'listo' ? consulta.datos : null);
  const estado = (d ?? reclamo).estado;
  const cerradoEn = (d ?? reclamo).cerradoEn;
  const abierto = estado !== 'cerrado';
  const rifa = d?.rifaId ? datos.boletos.find((b) => b.rifa.id === d.rifaId) : undefined;

  const guardar = async (accion: () => Promise<ReclamoCuentaDetalle>, falla: string) => {
    setGuardando(true);
    setError(null);
    try {
      setAlDia(await accion());
      return true;
    } catch {
      setError(falla);
      return false;
    } finally {
      setGuardando(false);
    }
  };
  const escribir = async () => {
    if (!texto.trim() || guardando) return;
    if (await guardar(() => repo.escribirEnReclamo(reclamo.id, texto), 'No pudimos enviar tu mensaje. Sigue aquí; intenta de nuevo.')) setTexto('');
  };
  const cerrar = async () => {
    setCerrando(false);
    await guardar(() => repo.cerrarReclamo(reclamo.id), 'No pudimos cerrar el reclamo. Intenta de nuevo.');
  };

  const otroDia = (iso: string) => fecha(iso) !== fecha(new Date());

  return (
    <div className="cw-reclamo-detalle">
      <div>
        <EtiquetaReclamo estado={estado} />
        <h1>{reclamo.tema}</h1>
        {rifa && (
          <p className="cw-reclamo-detalle__rifa">
            <Link href={`/boletos/${rifa.boleto.id}`}>
              {rifa.rifa.nombre} · Boleto {rifa.boleto.numero}
            </Link>
          </p>
        )}
        <Tarjeta className="cw-reclamo-detalle__pasos">
          <Historia
            etiqueta="Pasos del reclamo"
            pasos={[
              { titulo: 'Lo recibimos', estado: 'hecho', texto: fechaHora(reclamo.fecha) },
              { titulo: 'Lo estamos revisando', estado: abierto && estado !== 'respondido' ? 'actual' : 'hecho' },
              abierto
                ? {
                    titulo: estado === 'respondido' ? 'Te respondimos' : 'Respuesta',
                    estado: estado === 'respondido' ? 'actual' : 'pendiente',
                    ...(reclamo.respuestaAntesDe && estado !== 'respondido' ? { texto: `A más tardar el ${fecha(reclamo.respuestaAntesDe)}` } : {}),
                  }
                : { titulo: 'Resuelto', estado: 'hecho', ...(cerradoEn ? { texto: fecha(cerradoEn) } : {}) },
            ]}
          />
        </Tarjeta>
        {abierto && (
          <button className="cw-enlace" type="button" disabled={guardando} onClick={() => setCerrando(true)}>
            Cerrar el reclamo
          </button>
        )}
        <Dialogo
          abierto={cerrando}
          alCerrar={() => setCerrando(false)}
          titulo="¿Cerrar el reclamo?"
          className="cw-dialogo--480"
          pie={
            <>
              <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setCerrando(false)}>
                Cancelar
              </button>
              <button className="cl-btn" type="button" onClick={() => void cerrar()}>
                Cerrar el reclamo
              </button>
            </>
          }
        >
          <p>Dejamos de revisarlo. Si te falta algo después, abres uno nuevo.</p>
        </Dialogo>
      </div>

      <Tarjeta className="cw-conversacion">
        <h2>Conversación</h2>
        {consulta.estado === 'cargando' && (
          <Cargando etiqueta="Cargando el reclamo">
            <Esqueleto ancho="70%" alto={64} />
          </Cargando>
        )}
        {consulta.estado === 'error' && <EstadoErrorCarga nivel={2} titulo="No pudimos cargar el reclamo" alReintentar={consulta.recargar} />}
        {d && (
          <div className="cw-conversacion__hilo" aria-live="polite">
            {d.mensajes.map((m) => (
              <div key={m.id} className={`cl-burbuja ${m.autor === 'yo' ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}`}>
                <span className="cl-oculto">{m.autor === 'yo' ? 'Tú: ' : 'Soporte de Clover: '}</span>
                {m.texto}
                {m.adjuntos ? <small> · {m.adjuntos === 1 ? '1 archivo' : `${m.adjuntos} archivos`}</small> : null}
                <span className="cl-burbuja__hora">{otroDia(m.fecha) ? `${fecha(m.fecha)} · ${hora(m.fecha)}` : hora(m.fecha)}</span>
              </div>
            ))}
          </div>
        )}
        {error && (
          <p className="cl-campo__error" role="alert">
            <Icono nombre="alerta" tam={16} />
            {error}
          </p>
        )}
        {abierto ? (
          <form
            className="cw-conversacion__escribir"
            onSubmit={(e) => {
              e.preventDefault();
              void escribir();
            }}
          >
            <input aria-label="Agregar información" placeholder="Agregar información" value={texto} onChange={(e) => setTexto(e.target.value)} />
            <button type="submit" aria-label="Enviar" disabled={!texto.trim() || guardando}>
              <Icono nombre="arriba" />
            </button>
          </form>
        ) : (
          <p className="cw-apoyo">Este reclamo está resuelto. Si te falta algo, abre uno nuevo.</p>
        )}
      </Tarjeta>
    </div>
  );
}

