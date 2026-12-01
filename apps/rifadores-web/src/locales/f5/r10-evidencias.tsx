'use client';

/**
 * R10 · Evidencias. Mesas: R10-1440, R10-1440-error-tamano, R10-1440-correccion.
 * Cada archivo (arrastrar y soltar o `<input type="file">`) se revisa con `validarArchivo` (los
 * mensajes de la API) y se sube con `subirArchivo('evidencia')`; la evidencia del borrador guarda la
 * referencia `ARC-…`. Con la fuente de ejemplo la subida es simulada y así se dice en pantalla.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { formatearFecha, formatearPesos, LIMITES_ARCHIVO, type Evidencia, type Rifa } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { PanelAsistente } from '@/locales/panel-asistente';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, Aviso, useAvisoBreve } from './asistente-pasos';
import { AvisoSimulado, formatearMB, M, megas, mensajeSubida, monoNumeros, revisarArchivo } from './comun';
import { useAsistente } from './contexto';
import { archivoListo, EVIDENCIAS_BASE, nuevaClave, type ArchivoLocal } from './ejemplo';
import { SimuladorConCalculo } from './simulador';

type IdEv = Evidencia['id'];

/** Tamaño máximo de una evidencia, el mismo de `POST /archivos`. */
const MAXIMO_EVIDENCIA_MB = LIMITES_ARCHIVO.evidencia.mb;

const ICONO: Record<IdEv, string> = { factura: 'factura', serial: 'documento', propiedad: 'documento' };
const ayuda = (titular?: string): Record<IdEv, string> => ({
  factura: `${titular ? `A nombre de ${titular}` : 'A tu nombre'}, con NIT, fecha y valor a la vista.`,
  serial: 'Están en la factura y grabados en la moto.',
  propiedad: 'Un documento que muestre que la moto es nueva y está en tu poder: certificado del distribuidor o certificado de inventario firmado por tu contador.',
});
const FALTA: Record<IdEv, string> = { factura: 'Sube la factura de compra.', serial: 'Sube la foto del número de chasis.', propiedad: 'Sube la prueba de propiedad.' };
const NOMBRE: Record<IdEv, string> = Object.fromEntries(EVIDENCIAS_BASE.map((e) => [e.id, e.nombre])) as Record<IdEv, string>;

/** Mesa «Error de tamaño»: la prueba de propiedad de 14,2 MB. */
const MESA_GRANDE = { name: 'certificado-inventario.pdf', type: 'application/pdf', size: megas(14.2) };

export interface ArchivoEvidencia extends ArchivoLocal {
  error?: string;
}

/** Revisión previa de una evidencia en el navegador, con el mensaje de la API (o null si se puede subir). */
export function revisarEvidencia(archivo: { name: string; type: string; size: number }): string | null {
  return revisarArchivo('evidencia', archivo);
}

function Soltar({ error, otro, alElegir }: { error?: string | undefined; otro?: boolean; alElegir: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    const f = e.dataTransfer.files[0];
    if (f) alElegir(f);
  };
  return (
    <>
      <div
        className={`w5-soltar-grande${error ? ' is-error' : ''}${encima ? ' r5-encima' : ''}`}
        {...(error ? { 'aria-describedby': 'r10-error' } : {})}
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={soltar}
      >
        <span className="w5-soltar__ico">
          <Icono nombre="subir" />
        </span>
        <p className="w5-h4" style={{ color: 'var(--cl-texto)' }}>
          Arrastra el archivo aquí
        </p>
        <button className="cl-btn cl-btn--secundario" type="button" onClick={() => ref.current?.click()}>
          {otro ? 'Elegir otro archivo' : 'Elegir archivo'}
        </button>
        <p className="w5-pie">
          PDF, JPG o PNG hasta <M>{MAXIMO_EVIDENCIA_MB}</M>&nbsp;MB
        </p>
        <input
          ref={ref}
          className="cl-oculto"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          aria-label="Elegir archivo"
          {...(error ? { 'aria-invalid': true, 'aria-describedby': 'r10-error' } : {})}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) alElegir(f);
            e.target.value = '';
          }}
        />
      </div>
      {error ? (
        <p className="w5-error" id="r10-error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          <span>{monoNumeros(error)}</span>
        </p>
      ) : null}
    </>
  );
}

function Hoja() {
  return (
    <div className="w5-pdf__hoja">
      {['50%', '80%', '100%', '65%', '90%', '100%', '40%', '75%', '55%'].map((w, i) => (
        <i key={i} style={{ width: w }} />
      ))}
    </div>
  );
}

function Estado({ a }: { a: ArchivoEvidencia | undefined }) {
  if (!a) return <p className="w5-doc__estado w5-gris">Falta</p>;
  if (a.error)
    return (
      <p className="w5-doc__estado w5-rojo">
        <Icono nombre="alerta" tamano={16} />
        <span>{monoNumeros(a.error)}</span>
      </p>
    );
  if (a.subiendo)
    return (
      <p className="w5-doc__estado" role="status" aria-live="polite">
        Subiendo…
      </p>
    );
  if (a.progreso !== undefined && a.progreso < 100)
    return (
      <>
        <p className="w5-doc__estado">
          <span>
            Subiendo… <M>{a.progreso}</M>&nbsp;%
          </span>
        </p>
        <div className="cl-progreso cl-progreso--fina">
          <div className="cl-progreso__barra" role="progressbar" aria-valuenow={a.progreso} aria-valuemin={0} aria-valuemax={100} aria-label={`Subiendo, ${a.progreso} %`}>
            <span style={{ ['--valor' as string]: `${a.progreso}%` }} />
          </div>
        </div>
      </>
    );
  return (
    <p className="w5-doc__estado w5-verde">
      <Icono nombre="verificado" tamano={16} />
      Lista
    </p>
  );
}

export function lista(a: ArchivoEvidencia | undefined): boolean {
  return archivoListo(a);
}

export function R10Evidencias() {
  const variante = useVariante();
  return variante === 'correccion' ? <ModoCorreccion /> : <R10Asistente variante={variante} />;
}

function R10Asistente({ variante }: { variante: string }) {
  const a = useAsistente();
  const AYUDA = ayuda(a.titular.nombre);
  const { borrador: b, locales: l, reglas } = a;
  const [elegido, setElegido] = useState<IdEv>(variante === 'error-tamano' ? 'propiedad' : 'factura');
  const repo = useRepositorio();
  // Mesa «Error de tamaño»: la prueba de propiedad de 14,2 MB de la mesa.
  const [errores, setErrores] = useState<Partial<Record<IdEv, string>>>(() => {
    const r = variante === 'error-tamano' ? revisarEvidencia(MESA_GRANDE) : null;
    return r ? { propiedad: r } : {};
  });
  const [confirmada, setConfirmada] = useState(false);
  const [vin, setVin] = useState('00000000000000000');
  const [motor, setMotor] = useState('0000000000');
  const aplicada = useRef(false);
  /** El serial viaja con su evidencia (la API pide `vin` y `numero_motor`). */
  const ponerSerial = (v: string, m: string) =>
    a.cambiar((x) => ({ ...x, evidencias: x.evidencias.map((e) => (e.id === 'serial' ? { ...e, datos: { vin: v, numero_motor: m } } : e)) }));

  useEffect(() => {
    if (variante !== 'error-tamano' || aplicada.current || a.estado !== 'listo') return;
    aplicada.current = true;
    const r = revisarEvidencia(MESA_GRANDE);
    a.cambiarLocales((x) => ({ ...x, evidencias: { ...x.evidencias, propiedad: { nombre: MESA_GRANDE.name, bytes: MESA_GRANDE.size, ...(r ? { error: r } : {}) } } }));
  }, [variante, a]);

  const archivos = l.evidencias as Partial<Record<IdEv, ArchivoEvidencia>>;
  const listas = EVIDENCIAS_BASE.filter((e) => lista(archivos[e.id])).length;

  /** La evidencia del borrador: con la referencia del archivo subido, o pendiente. */
  const ponerEnBorrador = (id: IdEv, referencia: string | undefined) =>
    a.cambiar((x) => ({
      ...x,
      evidencias: x.evidencias.map((e) =>
        e.id !== id
          ? e
          : referencia
            ? { ...e, archivo: referencia, estado: 'Cargada' as const, ...(id === 'serial' ? { datos: { vin, numero_motor: motor } } : {}) }
            : { ...e, archivo: undefined, estado: 'Pendiente' as const },
      ),
    }));

  /** Revisa y sube el archivo; si la API lo rechaza, se muestra su mensaje y no se guarda la referencia. */
  const poner = (id: IdEv, f: File) => {
    const r = revisarEvidencia(f);
    if (r) {
      a.cambiarLocales((x) => ({ ...x, evidencias: { ...x.evidencias, [id]: { nombre: f.name, bytes: f.size, error: r } } }));
      setErrores((e) => ({ ...e, [id]: r }));
      return;
    }
    setErrores((e) => ({ ...e, [id]: undefined }));
    const clave = nuevaClave();
    const url = URL.createObjectURL(f);
    a.cambiarLocales((x) => ({ ...x, evidencias: { ...x.evidencias, [id]: { nombre: f.name, bytes: f.size, url, subiendo: true, clave } } }));
    repo.subirArchivo('evidencia', f, f.name).then(
      (s) => {
        const l2 = a.cambiarLocales((x) => {
          const ev = x.evidencias[id];
          if (ev?.clave !== clave) return x;
          return { ...x, evidencias: { ...x.evidencias, [id]: { ...ev, subiendo: false, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) } } };
        });
        if (l2.evidencias[id]?.clave === clave) ponerEnBorrador(id, s.referencia);
      },
      (err: unknown) => {
        const mensaje = mensajeSubida(err);
        // Si mientras tanto eligió otro archivo o canceló, esta respuesta ya no cuenta.
        let vigente = false;
        a.cambiarLocales((x) => {
          if (x.evidencias[id]?.clave !== clave) return x;
          vigente = true;
          return { ...x, evidencias: { ...x.evidencias, [id]: { nombre: f.name, bytes: f.size, error: mensaje } } };
        });
        if (!vigente) return;
        ponerEnBorrador(id, undefined);
        setErrores((e) => ({ ...e, [id]: mensaje }));
      },
    );
  };

  const cancelar = (id: IdEv) => {
    a.cambiarLocales((x) => ({ ...x, evidencias: Object.fromEntries(Object.entries(x.evidencias).filter(([k]) => k !== id)) }));
    ponerEnBorrador(id, undefined);
  };

  const validar = () => {
    const e: Partial<Record<IdEv, string>> = {};
    for (const ev of EVIDENCIAS_BASE) {
      const x = archivos[ev.id];
      if (!x || x.error) e[ev.id] = errores[ev.id] ?? FALTA[ev.id];
      else if (x.subiendo) e[ev.id] = 'Espera a que termine de subir el archivo.';
    }
    setErrores(e);
    const primero = EVIDENCIAS_BASE.find((ev) => e[ev.id]);
    if (primero) {
      setElegido(primero.id);
      return false;
    }
    // Los marcadores de las mesas que siguen «subiendo» terminan en segundo plano.
    a.cambiarLocales((x) => ({
      ...x,
      evidencias: Object.fromEntries(Object.entries(x.evidencias).map(([k, v]) => [k, v ? { ...v, progreso: 100 } : v])),
    }));
    return true;
  };

  const x = archivos[elegido];
  const err = errores[elegido];

  return (
    <AsistentePasos paso={4} claseForm="w5-form-ancho" validar={validar} simulador={reglas ? <SimuladorConCalculo borrador={b} reglas={reglas} /> : null}>
      <div className="w5-form w5-form--696">
        <div className="w5-encabezado">
          <h2>Pruebas del premio</h2>
          <div className="w5-fila-sep">
            <p>Con estos documentos verificamos que el premio es nuevo y es tuyo.</p>
            <span className="w5-pie w5-gris" style={{ whiteSpace: 'nowrap' }} aria-live="polite">
              <M>{listas}</M> de <M>{EVIDENCIAS_BASE.length}</M> listas
            </span>
          </div>
        </div>
        <div className="w5-docs">
          <div className="w5-pila-3" role="list" aria-label="Lo que se pide">
            {EVIDENCIAS_BASE.map((ev) => {
              const es = ev.id === elegido;
              return (
                <button
                  key={ev.id}
                  type="button"
                  role="listitem"
                  className={`w5-doc r5-doc-boton${es ? ' is-elegido' : ''}`}
                  {...(es ? { 'aria-current': true } : {})}
                  onClick={() => setElegido(ev.id)}
                >
                  <span className="cl-icono-caja" {...(es ? { style: { background: '#fff' } } : {})}>
                    <Icono nombre={ICONO[ev.id]} />
                  </span>
                  <div className={lista(archivos[ev.id]) || !archivos[ev.id] || archivos[ev.id]?.error ? undefined : 'w5-pila-1'}>
                    <p className="w5-h4">{ev.nombre}</p>
                    <Estado a={archivos[ev.id]} />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="w5-pila-3">
            <p className="w5-pie w5-gris">
              {AYUDA[elegido]}
              {elegido === 'factura' ? (
                <>
                  {' '}
                  PDF, JPG o PNG de hasta <M>{MAXIMO_EVIDENCIA_MB}</M> MB.
                </>
              ) : null}
            </p>
            {elegido === 'serial' ? (
              <div className="w5-fila-campos" style={{ gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div className="cl-campo">
                  <span className="w5-campo-cab">
                    <label className="cl-campo__etiqueta" htmlFor="r10-vin">
                      Número de chasis (VIN)
                    </label>
                    <span className="w5-contador">{vin.length}/17</span>
                  </span>
                  <span className="cl-entrada cl-entrada--mono">
                    <input id="r10-vin" value={vin} maxLength={17} onChange={(e) => {
                        const v = e.target.value.toUpperCase();
                        setVin(v);
                        ponerSerial(v, motor);
                      }} aria-describedby="r10-vin-ayuda" />
                  </span>
                  <span className="cl-campo__ayuda" id="r10-vin-ayuda">
                    17 letras y números.
                  </span>
                </div>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="r10-motor">
                    Número de motor
                  </label>
                  <span className="cl-entrada cl-entrada--mono">
                    <input id="r10-motor" value={motor} onChange={(e) => {
                        const m = e.target.value.toUpperCase();
                        setMotor(m);
                        ponerSerial(vin, m);
                      }} />
                  </span>
                </div>
              </div>
            ) : null}
            {x && !x.error ? (
              <>
                <div className="w5-archivo">
                  <span className="cl-icono-caja">
                    <Icono nombre={ICONO[elegido]} />
                  </span>
                  <div className={lista(x) ? undefined : 'w5-pila-1'} style={{ minWidth: 0 }}>
                    <p className="w5-archivo__nombre">{x.nombre}</p>
                    {lista(x) ? (
                      <p className="w5-fila" style={{ gap: 8 }}>
                        {x.bytes > 0 ? <span className="w5-pie w5-gris w5-mono">{formatearMB(x.bytes)}</span> : null}
                        <span className="w5-coincide">
                          <Icono nombre="verificado" tamano={16} />
                          Lista
                        </span>
                      </p>
                    ) : (
                      <Estado a={x} />
                    )}
                  </div>
                  <div className="w5-fila" style={{ gap: 0 }}>
                    {lista(x) ? (
                      <>
                        {x.url ? (
                          <a className="cl-btn cl-btn--texto" href={x.url} target="_blank" rel="noreferrer">
                            Ver
                          </a>
                        ) : (
                          <button className="cl-btn cl-btn--texto" type="button">
                            Ver
                          </button>
                        )}
                        <CambiarArchivo alElegir={(f) => poner(elegido, f)} />
                      </>
                    ) : (
                      <button className="cl-btn cl-btn--texto" type="button" onClick={() => cancelar(elegido)}>
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
                <AvisoSimulado simulado={x.simulado} />
                {elegido === 'factura' && lista(x) ? (
                  <>
                    <div className="w5-pdf w5-pdf--160" role="img" aria-label={`Vista previa de ${x.nombre}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {x.url && /\.(jpe?g|png)$/i.test(x.nombre) ? <img src={x.url} alt="" style={{ maxHeight: 150 }} /> : <Hoja />}
                    </div>
                    <section className="w5-lectura" aria-label="Lectura del asistente">
                      <div className="w5-fila" style={{ flexWrap: 'wrap' }}>
                        <Icono nombre="asistente" tamano={20} />
                        <span className="w5-h4">Asistente de Clover</span>
                        <span className="w5-chip w5-chip--ia">Inteligencia artificial</span>
                      </div>
                      <p>Leímos tu factura. Revisa que estos datos estén bien:</p>
                      <dl className="w5-dl">
                        <div>
                          <dt>Vendedor</dt>
                          <dd>
                            Distribuidora de motos (marcador) · NIT <M>800.000.000-0</M>
                          </dd>
                        </div>
                        <div>
                          <dt>Comprador</dt>
                          <dd>
                            {a.titular.nombre}
                            {a.titular.nit ? (
                              <>
                                {' '}· NIT <M>{a.titular.nit}</M>
                              </>
                            ) : null}
                            <br />
                            <span className="w5-coincide">
                              <Icono nombre="verificado" tamano={16} />
                              Coincide con tu cuenta
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt>Factura N.º</dt>
                          <dd>
                            <M>FE-0000</M>
                          </dd>
                        </div>
                        <div>
                          <dt>Fecha</dt>
                          <dd>
                            <M>03/11/2026</M>
                          </dd>
                        </div>
                        <div>
                          <dt>Producto</dt>
                          <dd>Motocicleta Yamaha MT-03 modelo 2027</dd>
                        </div>
                        <div>
                          <dt>Valor total</dt>
                          <dd>
                            <M>{formatearPesos(b.premio.valor ?? 0)}</M>
                            <br />
                            <span className="w5-coincide">
                              <Icono nombre="verificado" tamano={16} />
                              Coincide con el valor del premio
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt>Número de chasis (VIN)</dt>
                          <dd>
                            <M>{vin}</M>
                          </dd>
                        </div>
                      </dl>
                      <p className="w5-pie w5-gris">El asistente puede equivocarse. Revisa cada dato antes de confirmar.</p>
                      {confirmada ? (
                        <p className="w5-coincide" role="status">
                          <Icono nombre="verificado" tamano={16} />
                          Lista
                        </p>
                      ) : (
                        <div className="w5-fila" style={{ gap: 8 }}>
                          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setConfirmada(true)}>
                            Sí, usar estos datos
                          </button>
                          <button className="cl-btn cl-btn--texto" type="button" onClick={() => document.getElementById('r10-vin')?.focus()}>
                            Corregir un dato
                          </button>
                        </div>
                      )}
                    </section>
                  </>
                ) : null}
              </>
            ) : (
              <Soltar error={err} otro={!!x?.error} alElegir={(f) => poner(elegido, f)} />
            )}
            {!x?.error && err ? (
              <p className="w5-error" role="alert">
                <Icono nombre="alerta" tamano={16} />
                <span>{err}</span>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </AsistentePasos>
  );
}

function CambiarArchivo({ alElegir }: { alElegir: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="cl-btn cl-btn--texto" type="button" onClick={() => ref.current?.click()}>
        Cambiar
      </button>
      <input
        ref={ref}
        className="cl-oculto"
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        aria-label="Cambiar archivo"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) alElegir(f);
          e.target.value = '';
        }}
      />
    </>
  );
}

async function primeraRifa(r: { listarRifas: () => Promise<Rifa[]> }): Promise<Rifa> {
  const [rifa] = await r.listarRifas();
  if (!rifa) throw new Error('No encontramos la rifa.');
  return rifa;
}

/** Modo corrección (desde R13 «Corregir»): solo la evidencia observada, sin pago nuevo. */
function ModoCorreccion() {
  const repo = useRepositorio();
  const quien = useDatos((r) => r.obtenerRifador(), []);
  const AYUDA = ayuda(quien.estado === 'listo' ? quien.datos.nombre : undefined);
  const router = useRouter();
  const params = useSearchParams();
  const idPedido = params.get('rifa');
  const datos = useDatos(async (r): Promise<Rifa> => (idPedido ? r.obtenerRifa(idPedido) : await primeraRifa(r)), [idPedido]);
  const [archivo, setArchivo] = useState<ArchivoLocal | null>(null);
  const [error, setError] = useState<string | undefined>();
  const subida = useRef('');
  const [enviando, setEnviando] = useState(false);
  const [ia, setIa] = useState(false);
  const [aviso, setAviso] = useAvisoBreve();

  const rifa = datos.estado === 'listo' ? datos.datos : null;
  const observada: IdEv = rifa?.evidencias.find((e) => e.estado === 'Por corregir')?.id ?? 'factura';
  const obs = rifa?.linea.find((h) => h.estado === 'Con observaciones');

  const reenviar = async () => {
    if (!rifa || !archivo?.referencia) return;
    setEnviando(true);
    await repo.corregirRifa(rifa.id, observada, archivo.referencia);
    setAviso('Enviamos tu corrección.');
    setTimeout(() => router.push(`/rifas/${rifa.id}/revision`), 1200);
  };

  return (
    <div className="r5-enfoque r5-con-ia">
      <MarcoEscritorio
        activo="rifas"
        enfoque
        sinContenido
        migas={`Mis rifas / ${rifa?.titulo ?? ''}`}
        titulo="Corregir rifa"
        acciones={
          <button className="w5-btn-ia" type="button" aria-expanded={ia} onClick={() => setIa((v) => !v)}>
            <Icono nombre="asistente" tamano={20} />
            Asistente de Clover<small>Inteligencia artificial</small>
          </button>
        }
        capas={<Aviso texto={aviso} />}
      >
        {datos.estado === 'cargando' ? (
          <main className="w5-corr">
            <Cargando />
          </main>
        ) : datos.estado === 'error' || !rifa ? (
          <main className="w5-corr">
            <ErrorCarga reintentar={datos.recargar} />
          </main>
        ) : (
          <>
            <main className="w5-corr">
              <div className="w5-corr__contenido">
                <div className="cl-aviso cl-aviso--alerta" role="status">
                  <Icono nombre="alerta" />
                  <div className="w5-pila-1">
                    <p className="w5-h4">
                      Observación del <M>{obs ? formatearFecha(obs.fecha) : ''}</M>
                    </p>
                    <p>La foto de la factura no se lee: no se distinguen el número ni la fecha. Sube el PDF original o una foto nítida, con las cuatro esquinas a la vista.</p>
                  </div>
                </div>
                <div className="w5-docs w5-docs--452">
                  <div className="w5-pila-3" role="list" aria-label="Evidencias de la rifa">
                    {EVIDENCIAS_BASE.map((ev) =>
                      ev.id === observada ? (
                        <div key={ev.id} className="w5-doc w5-doc--corregir" role="listitem" aria-current="true">
                          <span className="cl-icono-caja" style={{ background: '#fff' }}>
                            <Icono nombre={ICONO[ev.id]} />
                          </span>
                          <div>
                            <p className="w5-h4">{NOMBRE[ev.id]}</p>
                            {archivo?.referencia ? (
                              <p className="w5-doc__estado w5-verde">
                                <Icono nombre="verificado" tamano={16} />
                                Lista
                              </p>
                            ) : (
                              <p className="w5-doc__estado">
                                <Icono nombre="alerta" tamano={16} />
                                Por corregir
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div key={ev.id} className="w5-doc" role="listitem">
                          <span className="cl-icono-caja">
                            <Icono nombre={ICONO[ev.id]} />
                          </span>
                          <div>
                            <p className="w5-h4">{NOMBRE[ev.id]}</p>
                            <p className="w5-doc__estado">
                              <span className="w5-verde w5-fila" style={{ gap: 4 }}>
                                <Icono nombre="verificado" tamano={16} />
                                Lista
                              </span>
                              <span className="w5-gris">·</span>
                              <span className="w5-gris w5-fila" style={{ gap: 4 }}>
                                <Icono nombre="candado" tamano={16} />
                                Sin cambios
                              </span>
                            </p>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                  <div className="w5-pila-3">
                    <div className="w5-pila-1">
                      <h2 className="w5-h3">{NOMBRE[observada]}</h2>
                      <p className="w5-pie w5-gris">
                        {AYUDA[observada]} PDF, JPG o PNG de hasta <M>{MAXIMO_EVIDENCIA_MB}</M>&nbsp;MB.
                      </p>
                    </div>
                    {archivo ? (
                      <div className="w5-archivo">
                        <span className="cl-icono-caja">
                          <Icono nombre={ICONO[observada]} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <p className="w5-archivo__nombre">{archivo.nombre}</p>
                          {archivo.subiendo ? (
                            <p className="w5-pie w5-gris" role="status" aria-live="polite">
                              Subiendo…
                            </p>
                          ) : (
                            <p className="w5-pie w5-gris w5-mono">{formatearMB(archivo.bytes)}</p>
                          )}
                        </div>
                        <button
                          className="cl-btn cl-btn--texto"
                          type="button"
                          onClick={() => {
                            subida.current = '';
                            setArchivo(null);
                          }}
                        >
                          {archivo.subiendo ? 'Cancelar' : 'Cambiar'}
                        </button>
                      </div>
                    ) : (
                      <Soltar
                        error={error}
                        otro={!!error}
                        alElegir={(f) => {
                          const r = revisarEvidencia(f);
                          setError(r ?? undefined);
                          if (r) return;
                          const clave = nuevaClave();
                          subida.current = clave;
                          setArchivo({ nombre: f.name, bytes: f.size, subiendo: true });
                          repo.subirArchivo('evidencia', f, f.name).then(
                            (s) => {
                              if (subida.current !== clave) return;
                              setArchivo({ nombre: f.name, bytes: f.size, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) });
                            },
                            (err: unknown) => {
                              if (subida.current !== clave) return;
                              setArchivo(null);
                              setError(mensajeSubida(err));
                            },
                          );
                        }}
                      />
                    )}
                    <AvisoSimulado simulado={archivo?.simulado} />
                  </div>
                </div>
              </div>
            </main>
            <div className="w5-corr__barra">
              <div className="w5-corr__barra-in">
                <p className="w5-barra-ayuda" id="r10-ayuda-corr">
                  No tienes que pagar de nuevo.
                </p>
                <button className="cl-btn" type="button" disabled={!archivo?.referencia || enviando} aria-describedby="r10-ayuda-corr" onClick={() => void reenviar()}>
                  Reenviar a revisión
                </button>
              </div>
            </div>
          </>
        )}
        {ia ? <PanelAsistente alCerrar={() => setIa(false)} /> : null}
      </MarcoEscritorio>
    </div>
  );
}
