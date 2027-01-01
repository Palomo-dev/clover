'use client';

/** Reclamos en celular (C16 de la app): la lista, abrir uno y el detalle con la conversación. */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { ErrorDatos, fecha, hora, miles, numeroBoleto, type ReclamoCuenta, type ReclamoCuentaDetalle } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { AreaTexto, Campo, CargaArchivo, Chip, Etiqueta, Redactar } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '@/locales';
import { errorDeArchivo, tamano } from '../f2/carga';
import { useDatosCuenta, type DatosDeCuenta } from '../f2/cuenta-marco';
import { MAXIMO, MAXIMO_ARCHIVOS, MINIMO, TIPOS, tipoDe, type Tipo } from '../f2/reclamo-tipos';
import { avisar } from '../f3/comunes';
import { AvisoLinea, Boton, BotonCabecera, Centrado, Confirma, Enlace, Esperando, Fallo, Fila, Grupo, Hoja, MarcoApp, NoCargo, Seccion, Tarjeta, TituloGrande } from './piezas';

const CUENTA = '/perfil/cuenta';
const LISTA = '/perfil/cuenta/reclamos';
const rutaDe = (id: string) => `${LISTA}/${encodeURIComponent(id)}`;

/* ---------- La lista ---------- */

export const estadoReclamo = (r: Pick<ReclamoCuenta, 'estado'>) => (r.estado === 'cerrado' ? 'Resuelto' : r.estado === 'respondido' ? 'Te respondimos' : 'En revisión');
const cuandoLista = (r: ReclamoCuenta) => (r.estado === 'cerrado' && r.cerradoEn ? fecha(r.cerradoEn) : fecha(r.fecha));

const ICONOS: [RegExp, NombreIcono][] = [
  [/pago|cobro/i, 'tarjeta'],
  [/entrega|premio/i, 'regalo'],
  [/boleto/i, 'boleto'],
  [/sorteo|resultado/i, 'premio'],
  [/cuenta/i, 'perfil'],
];
const iconoDe = (tema: string): NombreIcono => ICONOS.find(([q]) => q.test(tema))?.[1] ?? 'reportar';

export function ReclamosCelular() {
  const c = useDatosCuenta();
  const lista = c.estado === 'listo' ? c.datos.cuenta.reclamos : null;
  return (
    <MarcoApp
      titulo="Mis reclamos"
      atras={CUENTA}
      centrada={c.estado === 'error' || lista?.length === 0}
      acciones={lista?.length ? <BotonCabecera icono="mas" etiqueta="Abrir un reclamo" href="/perfil/cuenta/reclamo" /> : null}
    >
      {c.estado === 'cargando' ? (
        <Esperando etiqueta="Cargando tus reclamos" altos={[160]} />
      ) : c.estado === 'error' ? (
        <NoCargo titulo="No pudimos cargar tus reclamos" alReintentar={c.recargar} />
      ) : lista?.length ? (
        <Grupo>
          {lista.map((r) => (
            <Fila
              key={r.id}
              icono={iconoDe(r.tema)}
              titulo={r.tema}
              detalle={`${r.id} · ${cuandoLista(r)}`}
              derecha={<Etiqueta tono={r.estado === 'cerrado' ? 'activa' : 'exito'}>{estadoReclamo(r)}</Etiqueta>}
              href={rutaDe(r.id)}
              etiqueta={`${r.tema}, ${r.id}, ${cuandoLista(r)}, ${estadoReclamo(r)}`}
            />
          ))}
        </Grupo>
      ) : (
        <Centrado nivel={2} icono="reportar" titulo="No tienes reclamos" texto="Si algo sale mal con un pago, un boleto o un premio, cuéntanos." acciones={[{ texto: 'Abrir un reclamo', href: '/perfil/cuenta/reclamo' }]} />
      )}
    </MarcoApp>
  );
}

/* ---------- Abrir uno ---------- */

export function ReclamoCelular() {
  const c = useDatosCuenta();
  const [enviado, setEnviado] = useState<{ id: string; antes?: string; correo: string } | null>(null);
  if (enviado)
    return (
      <MarcoApp atras={CUENTA} cerrar>
        <Centrado
          icono="check"
          titulo="Recibimos tu reclamo"
          texto={`Es el ${enviado.id}. Te respondemos${enviado.antes ? ` antes del ${fecha(enviado.antes)}` : ' en máximo 15 días hábiles'}${enviado.correo ? ` y te avisamos a ${enviado.correo}` : ''}.`}
          acciones={[
            { texto: 'Ver mi reclamo', href: rutaDe(enviado.id) },
            { texto: 'Volver', href: CUENTA },
          ]}
        />
      </MarcoApp>
    );
  if (c.estado !== 'listo')
    return (
      <MarcoApp titulo="Abrir un reclamo" atras={CUENTA} cerrar centrada={c.estado === 'error'}>
        {c.estado === 'error' ? <NoCargo titulo="No pudimos cargar tu cuenta" texto="Intenta de nuevo en un momento." alReintentar={c.recargar} /> : <Esperando etiqueta="Cargando el formulario" altos={[88, 60, 160]} />}
      </MarcoApp>
    );
  return <Formulario datos={c.datos} alEnviado={setEnviado} />;
}

type Origen = 'camara' | 'galeria' | 'archivo';
const FOTOS = 'image/jpeg,image/png';
const TODO = `.pdf,.jpg,.jpeg,.png,application/pdf,${FOTOS}`;

function Formulario({ datos, alEnviado }: { datos: DatosDeCuenta; alEnviado: (r: { id: string; antes?: string; correo: string }) => void }) {
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const { boletos, cuenta } = datos;
  // Desde un regalo que ya revisa Clover, el reclamo empieza diciendo cuál es.
  const regalo = params.get('regalo');
  const [inicial] = useState(() => (regalo ? `Regalo ${regalo}: ` : (params.get('texto') ?? '').slice(0, 500)));
  const [tipo, setTipo] = useState<Tipo | null>(() => tipoDe(params.get('tipo')));
  const [boletoId, setBoletoId] = useState<string | null>(() => params.get('boleto'));
  const [texto, setTexto] = useState(inicial);
  const [tocado, setTocado] = useState(false);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [hoja, setHoja] = useState<null | 'rifa' | 'archivo'>(null);
  const [saliendo, setSaliendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState(false);
  const selector = useRef<HTMLInputElement>(null);

  const elegido = boletos.find((b) => b.boleto.id === boletoId);
  const nombreDe = (b: (typeof boletos)[number]) => `${b.rifa.nombre} · ${numeroBoleto(b.boleto.numero, b.rifa.cifras)}`;
  const largo = texto.trim().length;
  const valido = tipo !== null && largo >= MINIMO && largo <= MAXIMO;
  const conCambios = (largo > 0 && texto !== inicial) || archivos.length > 0;

  const abrir = (origen: Origen) => {
    const campo = selector.current;
    if (!campo) return;
    campo.accept = origen === 'archivo' ? TODO : FOTOS;
    if (origen === 'camara') campo.setAttribute('capture', 'environment');
    else campo.removeAttribute('capture');
    setHoja(null);
    campo.click();
  };
  const agregar = (lista: File[]) => {
    const buenos = lista.filter((f) => !errorDeArchivo(f));
    const malo = lista.map(errorDeArchivo).find(Boolean);
    const sobran = archivos.length + buenos.length > MAXIMO_ARCHIVOS;
    setErrorArchivo(malo === 'peso' ? 'El archivo pesa más de 10 MB.' : malo === 'formato' ? 'Ese formato no sirve. Sube un PDF, JPG o PNG.' : sobran ? 'Son máximo 3 archivos.' : null);
    setArchivos((a) => [...a, ...buenos].slice(0, MAXIMO_ARCHIVOS));
  };
  const enviar = async () => {
    const tema = TIPOS.find((t) => t.clave === tipo)?.tema;
    if (!valido || !tema) return;
    setEnviando(true);
    setErrorEnvio(false);
    try {
      const { id } = await repo.abrirReclamo(tema, texto.trim(), elegido?.rifa.id, archivos);
      const antes = (await repo.cuenta().catch(() => null))?.reclamos.find((r) => r.id === id)?.respuestaAntesDe;
      alEnviado({ id, correo: cuenta.comprador.correo, ...(antes ? { antes } : {}) });
    } catch {
      setErrorEnvio(true);
      setEnviando(false);
    }
  };

  return (
    <MarcoApp
      titulo="Abrir un reclamo"
      atras={() => (conCambios && !enviando ? setSaliendo(true) : router.push(CUENTA))}
      cerrar
      className="cc-pagina--holgada"
      dock={
        <Boton deshabilitado={!valido} cargando={enviando} alTocar={() => void enviar()}>
          Enviar reclamo
        </Boton>
      }
    >
      <TituloGrande nivel={2} detalle="Te respondemos en máximo 15 días hábiles.">
        ¿Qué pasó?
      </TituloGrande>

      <div className="cc-chips">
        <div className="cl-chips" role="group" aria-label="Tipo de reclamo">
          {TIPOS.map((t) => (
            <Chip key={t.clave} seleccionado={tipo === t.clave} alPresionar={() => setTipo(t.clave)}>
              {t.tema}
            </Chip>
          ))}
        </div>
        <Fallo>{tocado && !tipo ? 'Elige de qué se trata.' : null}</Fallo>
      </div>

      <Grupo>
        <Fila icono="boleto" titulo="Rifa o boleto" detalle={elegido ? nombreDe(elegido) : 'Ninguno (opcional)'} etiqueta={`Rifa relacionada (opcional): ${elegido ? nombreDe(elegido) : 'Ninguna'}`} alTocar={() => setHoja('rifa')} hoja />
      </Grupo>

      <div className="cc-area">
        <Campo etiqueta="Cuéntanos" ayuda="No escribas claves ni números de tarjeta." {...(tocado && largo < MINIMO ? { error: `Cuéntanos un poco más: escribe al menos ${MINIMO} caracteres.` } : {})}>
          <AreaTexto maxLength={MAXIMO} placeholder="Con fechas y valores, si los tienes." valor={texto} alCambiar={setTexto} onBlur={() => setTocado(true)} />
        </Campo>
        <p className="cc-cuenta">{`${miles(texto.length)} de ${miles(MAXIMO)}`}</p>
      </div>

      <Seccion titulo="Soportes (opcional)">
        {archivos.map((f, i) => (
          <CargaArchivo
            key={`${f.name}-${i}`}
            titulo="Soporte"
            estado="listo"
            icono="documento"
            nombreArchivo={f.name}
            detalleArchivo={tamano(f.size)}
            alElegir={() => setHoja('archivo')}
            alEliminar={() => {
              setArchivos((a) => a.filter((_, j) => j !== i));
              setErrorArchivo(null);
            }}
          />
        ))}
        {archivos.length < MAXIMO_ARCHIVOS && (
          <CargaArchivo
            titulo="Agrega una foto o un PDF"
            ayuda="Hasta 3 archivos JPG, PNG o PDF de 10 MB."
            icono="adjuntar"
            textoAccion="Agregar archivo"
            iconoAccion="subir"
            estado={errorArchivo ? 'error' : 'vacio'}
            {...(errorArchivo ? { error: errorArchivo } : {})}
            alElegir={() => setHoja('archivo')}
          />
        )}
        <input
          ref={selector}
          className="cl-oculto"
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            agregar(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </Seccion>

      {errorEnvio && (
        <AvisoLinea tono="alerta" icono="alerta">
          No pudimos enviar tu reclamo. Tu texto sigue aquí; intenta de nuevo.
        </AvisoLinea>
      )}

      {hoja === 'rifa' && (
        <Hoja titulo="Rifa o boleto" alCerrar={() => setHoja(null)}>
          <Grupo>
            {[...boletos.map((b) => ({ id: b.boleto.id as string | null, texto: nombreDe(b) })), { id: null, texto: 'Ninguno' }].map((o) => (
              <Fila
                key={o.id ?? 'ninguno'}
                titulo={o.texto}
                derecha={(elegido?.boleto.id ?? null) === o.id ? <Icono nombre="check" tam={20} className="cc-check" /> : null}
                alTocar={() => {
                  setBoletoId(o.id);
                  setHoja(null);
                }}
              />
            ))}
          </Grupo>
        </Hoja>
      )}
      {hoja === 'archivo' && (
        <Hoja titulo="Agregar archivo" alCerrar={() => setHoja(null)}>
          <div className="cc-lisa">
            <Fila icono="camara" titulo="Tomar una foto" sinFlecha alTocar={() => abrir('camara')} />
            <Fila icono="imagen" titulo="Elegir de la galería" sinFlecha alTocar={() => abrir('galeria')} />
            <Fila icono="documento" titulo="Elegir un archivo" detalle="PDF, JPG o PNG · máximo 10 MB" sinFlecha alTocar={() => abrir('archivo')} />
          </div>
        </Hoja>
      )}
      {saliendo && (
        <Confirma titulo="¿Salir sin enviar?" texto="Lo que escribiste se borra." alCerrar={() => setSaliendo(false)} confirmar={{ texto: 'Seguir escribiendo', alTocar: () => setSaliendo(false) }} cancelar={{ texto: 'Salir', alTocar: () => router.push(CUENTA) }} />
      )}
    </MarcoApp>
  );
}

/* ---------- El detalle ---------- */

const cuando = (iso: string) => (fecha(iso) === fecha(new Date()) ? hora(iso) : `${fecha(iso)} · ${hora(iso)}`);

interface PasoApp {
  titulo: string;
  estado: 'hecho' | 'actual' | 'pendiente';
  fecha?: string;
}
const HABLADO = { hecho: 'hecho', actual: 'en curso', pendiente: 'pendiente' };

/** Línea de tiempo de la app: hecho en Trébol con chulo, actual en negro, pendiente con aro. */
export function Pasos({ pasos, etiqueta }: { pasos: PasoApp[]; etiqueta: string }) {
  return (
    <ol className="cc-pasos" aria-label={etiqueta}>
      {pasos.map((p) => (
        <li key={p.titulo} className={`is-${p.estado}`} {...(p.estado === 'actual' ? { 'aria-current': 'step' as const } : {})}>
          <span className="cc-pasos__marca" aria-hidden="true">
            {p.estado === 'hecho' && <Icono nombre="check" tam={16} />}
          </span>
          <span className="cc-pasos__texto">
            <b>{p.titulo}</b>
            <span className="cl-oculto">, {HABLADO[p.estado]}</span>
            {p.fecha && <small>{p.fecha}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ReclamoDetalleCelular() {
  const id = decodeURIComponent(useParams<{ reclamo: string }>().reclamo);
  const repo = useRepositorio();
  const c = useConsulta(
    async (r) => {
      const reclamo = await r.reclamoCuenta(id).catch((e: unknown) => {
        if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return null;
        throw e;
      });
      const boleto = reclamo?.rifaId ? (await r.boletos().catch(() => [])).find((b) => b.rifa.id === reclamo.rifaId) : undefined;
      return { reclamo, boleto };
    },
    [id],
  );
  /** Lo último que respondió el servidor después de escribir o cerrar. */
  const [alDia, setAlDia] = useState<ReclamoCuentaDetalle | null>(null);
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [cerrando, setCerrando] = useState(false);

  const reclamo = alDia ?? (c.estado === 'listo' ? c.datos.reclamo : null);
  if (c.estado !== 'listo' || !reclamo)
    return (
      <MarcoApp titulo={id} atras={LISTA} centrada={c.estado !== 'cargando'}>
        {c.estado === 'cargando' ? (
          <Esperando etiqueta="Cargando el reclamo" altos={[40, 160, 80]} />
        ) : c.estado === 'error' ? (
          <NoCargo titulo="No pudimos cargar el reclamo" alReintentar={c.recargar} />
        ) : (
          <Centrado nivel={2} icono="buscar" titulo="No encontramos este reclamo" texto={`Revisa el número ${id} o búscalo en tu lista.`} acciones={[{ texto: 'Ver mis reclamos', href: LISTA }]} />
        )}
      </MarcoApp>
    );

  const { boleto } = c.datos;
  const { estado } = reclamo;
  const abierto = estado !== 'cerrado';
  const hacer = async (accion: () => Promise<ReclamoCuentaDetalle>, falla: string) => {
    if (ocupado) return false;
    setOcupado(true);
    try {
      setAlDia(await accion());
      return true;
    } catch (e) {
      avisar(e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message && e.message !== e.codigo ? e.message : falla, 'error');
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const enviar = async (dicho: string) => {
    if (await hacer(() => repo.escribirEnReclamo(id, dicho), 'No pudimos enviar tu mensaje. Sigue aquí; intenta de nuevo.')) setTexto('');
  };

  return (
    <MarcoApp titulo={reclamo.id} atras={LISTA} className="cc-pagina--holgada cc-pagina--hilo">
      <div className="cc-titulo">
        <Etiqueta tono="activa" icono={abierto ? 'reloj' : 'check'}>
          {estadoReclamo(reclamo)}
        </Etiqueta>
        <h2 className="cc-h1">{reclamo.tema}</h2>
        {boleto && <p className="cc-suave">{`${boleto.rifa.nombre} · Boleto ${numeroBoleto(boleto.boleto.numero, boleto.rifa.cifras)}`}</p>}
      </div>
      <Tarjeta>
        <Pasos
          etiqueta="Pasos del reclamo"
          pasos={[
            { titulo: 'Lo recibimos', estado: 'hecho', fecha: `${fecha(reclamo.fecha)} · ${hora(reclamo.fecha)}` },
            { titulo: 'Lo estamos revisando', estado: estado === 'abierto' ? 'actual' : 'hecho' },
            abierto
              ? {
                  titulo: estado === 'respondido' ? 'Te respondimos' : 'Respuesta',
                  estado: estado === 'respondido' ? 'actual' : 'pendiente',
                  ...(estado === 'abierto' && reclamo.respuestaAntesDe ? { fecha: `A más tardar el ${fecha(reclamo.respuestaAntesDe)}` } : {}),
                }
              : { titulo: 'Resuelto', estado: 'hecho', ...(reclamo.cerradoEn ? { fecha: fecha(reclamo.cerradoEn) } : {}) },
          ]}
        />
      </Tarjeta>
      <Seccion titulo="Conversación">
        <div className="cc-hilo" aria-live="polite">
          {reclamo.mensajes.map((m) => (
            <div key={m.id} className={`cl-burbuja ${m.autor === 'yo' ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}`}>
              <span className="cl-oculto">{m.autor === 'yo' ? 'Tú: ' : 'Soporte de Clover: '}</span>
              {m.texto}
              {m.adjuntos ? (
                <>
                  <br />
                  {m.adjuntos === 1 ? '1 archivo' : `${m.adjuntos} archivos`}
                </>
              ) : null}
              <span className="cl-burbuja__hora">{cuando(m.fecha)}</span>
            </div>
          ))}
        </div>
        {abierto && <Enlace alTocar={() => setCerrando(true)}>Cerrar el reclamo</Enlace>}
      </Seccion>
      {abierto ? (
        <Redactar className="cc-redactar cl-vidrio cl-vidrio--claro" valor={texto} alCambiar={setTexto} alEnviar={(v) => void enviar(v)} marcador="Agregar información" />
      ) : (
        <p className="cc-dock cl-vidrio cl-vidrio--claro cc-centro" role="status">
          Este reclamo está resuelto.
        </p>
      )}
      {cerrando && (
        <Confirma
          titulo="¿Cerrar el reclamo?"
          texto="Dejamos de revisarlo. Si te falta algo después, abres uno nuevo."
          alCerrar={() => setCerrando(false)}
          confirmar={{
            texto: 'Cerrar el reclamo',
            alTocar: () => {
              setCerrando(false);
              void hacer(() => repo.cerrarReclamo(id), 'No pudimos cerrar el reclamo. Intenta de nuevo.');
            },
          }}
          cancelar={{ texto: 'Cancelar' }}
        />
      )}
    </MarcoApp>
  );
}
