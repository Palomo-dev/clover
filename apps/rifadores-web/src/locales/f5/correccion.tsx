'use client';

/** Corrección (desde R13 «Corregir»): solo la evidencia observada, sin pagar de nuevo. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { ErrorRepositorio, type Evidencia, type Rifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { BarraAccion, horaAhora, useCelular } from '@/locales/kit';
import { formatearMB, mensajeSubida, revisarArchivo } from './comun';
import { CorreccionCombo } from './combo-revision';
import { CargaPdf, TarjetaDocumento, type ArchivoConError } from './documento';
import { EVIDENCIAS_BASE, nuevaClave } from './ejemplo';
import { Trazo } from './iconos-tanda2';
import { CampoSerial, ICONO_EVIDENCIA, LARGO_CHASIS, NOMBRE_EVIDENCIA, revisarEvidencia } from './r10-evidencias';
import { MarcoRevision, RevisionCargando, RevisionError, textoObservacion } from './revision-marco';

async function primeraRifa(r: { listarRifas: () => Promise<Rifa[]> }): Promise<Rifa> {
  const [rifa] = await r.listarRifas();
  if (!rifa) throw new Error('No encontramos la rifa.');
  return rifa;
}

export function ModoCorreccion() {
  const repo = useRepositorio();
  const router = useRouter();
  const celular = useCelular();
  const parametros = useSearchParams();
  const pedida = parametros.get('rifa');
  const datos = useDatos(async (r) => {
    const [rifa, rifador] = await Promise.all([pedida ? r.obtenerRifa(pedida) : primeraRifa(r), r.obtenerRifador()]);
    return { rifa, titular: rifador.nombre, hoy: (await r.obtenerSesion().catch(() => null))?.hoy ?? '' };
  }, [pedida]);
  const [archivo, setArchivo] = useState<ArchivoConError | null>(null);
  const subida = useRef('');
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  /** Lo que se cambió de los datos de la prueba: se puede corregir solo el chasis o el motor, sin otro archivo. */
  const [datosNuevos, setDatosNuevos] = useState<Record<string, string>>({});

  if (datos.estado === 'error') return <RevisionError reintentar={datos.recargar} titulo="Corregir" />;
  if (datos.estado === 'cargando') return <RevisionCargando titulo="Corregir" />;

  const { rifa, titular, hoy } = datos.datos;
  if (rifa.combo) return <CorreccionCombo rifa={rifa} plan={rifa.combo} titular={titular} hoy={hoy} />;
  /** Solo con el ejemplo: la observación sobre la foto del chasis. */
  const muestraSerial = parametros.get('estado') === 'correccion-serial' && repo.origen === 'ejemplo';
  const observada: Evidencia['id'] = muestraSerial ? 'serial' : rifa.evidencias.find((e) => e.estado === 'Por corregir')?.id ?? 'factura';
  const vieja = rifa.evidencias.find((e) => e.id === observada);
  const obs = textoObservacion(rifa);
  const guardados = vieja?.datos ?? {};
  const claveNumero = 'vin' in guardados ? 'vin' : 'imei' in guardados ? 'imei' : 'serial' in guardados || rifa.premio.categoria !== 'Motos' ? 'serial' : 'vin';
  const dato = (k: string) => datosNuevos[k] ?? String(guardados[k] ?? '');
  const campos = observada !== 'serial' ? [] : claveNumero === 'vin' ? ['vin', 'numero_motor'] : [claveNumero];
  const cambiados = Object.fromEntries(campos.filter((k) => dato(k).trim() !== String(guardados[k] ?? '')).map((k) => [k, dato(k).trim()]));
  const errorDato = (k: string) => (!(k in cambiados) ? undefined : !cambiados[k] ? 'Escribe este dato.' : k === 'vin' && cambiados[k]?.length !== LARGO_CHASIS ? `El chasis tiene ${LARGO_CHASIS} caracteres. Van ${cambiados[k]?.length ?? 0}.` : undefined);
  const hayDatos = Object.keys(cambiados).length > 0;
  const puedeEnviar = !archivo?.subiendo && !archivo?.error && (!!archivo?.referencia || hayDatos) && !campos.some(errorDato);
  const base = EVIDENCIAS_BASE.find((e) => e.id === observada) ?? EVIDENCIAS_BASE[0];
  const volver = `/rifas/${encodeURIComponent(rifa.id)}/revision`;

  const elegir = (f: File) => {
    setFallo(null);
    const error = observada === 'serial' ? revisarArchivo('evidencia_foto', f) : revisarEvidencia(f);
    const clave = nuevaClave();
    subida.current = clave;
    if (error) return setArchivo({ nombre: f.name, bytes: f.size, error });
    setArchivo({ nombre: f.name, bytes: f.size, subiendo: true, url: URL.createObjectURL(f) });
    repo.subirArchivo(observada === 'serial' ? 'evidencia_foto' : 'evidencia', f, f.name).then(
      (s) => {
        if (subida.current === clave) setArchivo((x) => ({ ...(x ?? { nombre: f.name, bytes: f.size }), subiendo: false, referencia: s.referencia, subida: horaAhora() }));
      },
      (err: unknown) => {
        if (subida.current === clave) setArchivo({ nombre: f.name, bytes: f.size, error: mensajeSubida(err) });
      },
    );
  };

  const reenviar = async () => {
    if (!puedeEnviar) return;
    setEnviando(true);
    setFallo(null);
    try {
      await repo.corregirRifa(rifa.id, observada, archivo?.referencia, hayDatos ? cambiados : undefined);
      router.push(celular ? `${volver}?aviso=correccion` : volver);
    } catch (e) {
      setFallo(e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos enviar la corrección. Lo que cambiaste sigue aquí.');
      setEnviando(false);
    }
  };

  const sinPago = rifa.nivelGarantias === 'verificada' ? 'La revisamos otra vez y te avisamos.' : 'No tienes que pagar de nuevo.';
  const boton = (
    <Boton variante="compra" deshabilitado={!puedeEnviar} cargando={enviando} aria-describedby="rw-r-sin-pago" onClick={() => void reenviar()}>
      {fallo ? 'Intentar de nuevo' : 'Reenviar a revisión'}
    </Boton>
  );

  return (
    <MarcoRevision rifa={rifa} estado={{ tono: 'alerta', texto: 'Con observaciones' }} atras={volver} titulo="Corregir" corrige>
      <div className="rw-r-cols">
        <div className="rw-c-form">
          {fallo ? (
            <div className="rw-c-tarjeta rw-c-sin-guardar" role="alert">
              <Icono nombre="sin-red" />
              <p>{fallo}</p>
            </div>
          ) : (
            <section className="rw-c-tarjeta rw-r-corregir">
              <h2>
                <Icono nombre="alerta" />
                Qué corregir
              </h2>
              <p>{muestraSerial ? 'En la foto no se lee el número del chasis. Tómala más de cerca.' : obs.texto}</p>
              <small>Equipo de Clover{obs.fecha ? ` · ${obs.fecha}` : ''}</small>
            </section>
          )}
          <TarjetaDocumento icono={ICONO_EVIDENCIA[observada]} {...(celular && observada === 'serial' ? { dibujo: <Trazo nombre="en-vivo" /> } : {})} titulo={base.nombre} detalle={observada === 'factura' ? `PDF a nombre de ${titular}` : celular ? (observada === 'serial' ? 'Como está grabado en el premio' : 'En PDF') : observada === 'serial' ? 'JPG, PNG o PDF, que se lea el número' : 'Solo PDF, completo y legible'} alSoltar={elegir}>
            {campos.map((k) => (
              <CampoSerial
                key={k}
                id={`r10-correccion-${k}`}
                etiqueta={k === 'vin' ? 'Número de chasis' : k === 'numero_motor' ? 'Número de motor' : k === 'imei' ? 'IMEI' : 'Número de serie'}
                valor={dato(k)}
                {...(k === 'vin' ? { largo: LARGO_CHASIS } : {})}
                marcador="Como sale en la factura"
                error={errorDato(k)}
                alCambiar={(v) => {
                  setFallo(null);
                  setDatosNuevos((d) => ({ ...d, [k]: k === 'vin' ? v.replace(/[^0-9A-Z]/g, '') : v }));
                }}
              />
            ))}
            <CargaPdf
              id="r10-correccion"
              nombre={NOMBRE_EVIDENCIA[observada]}
              archivo={archivo ?? (vieja?.archivo ? { nombre: /^ARC-/.test(vieja.archivo) ? base.nombre : vieja.archivo, bytes: 0, ...(observada === 'serial' ? {} : { error: 'Es la que te pedimos cambiar.' }) } : null)}
              textoAgregar={observada === 'serial' ? (celular ? 'Cambiar la foto' : 'Agregar la foto') : 'Subir PDF'}
              {...(observada === 'serial' ? { foto: campos[0] === 'vin' ? 'Foto del chasis' : 'Foto del serial' } : {})}
              {...(archivo?.referencia ? { detalle: `Factura nueva${archivo.bytes ? ` · ${formatearMB(archivo.bytes)}` : ''}`.replace('Factura nueva', observada === 'factura' ? 'Factura nueva' : 'Archivo nuevo') } : {})}
              alElegir={elegir}
              alCancelar={() => {
                subida.current = '';
                setArchivo(null);
              }}
            />
          </TarjetaDocumento>
          {celular ? null : <p className="rw-c-pequeno" id="rw-r-sin-pago">{sinPago}</p>}
          <div className="rw-r-acciones rw-solo-escritorio">{boton}</div>
        </div>
        <div className="rw-r-lado">
          <section>
            <h2>Sin cambios</h2>
            <ul className="rw-c-tarjeta rw-r-lista">
              {EVIDENCIAS_BASE.filter((e) => e.id !== observada).map((e) => (
                <li key={e.id}>
                  <span className="cl-icono-caja">{celular && e.id === 'serial' ? <Trazo nombre="en-vivo" /> : <Icono nombre={ICONO_EVIDENCIA[e.id]} />}</span>
                  <span className="rw-c-fila__texto">
                    <b>{e.nombre}</b>
                    <small>{!celular ? 'Está bien, no la cambies' : e.id === 'serial' ? 'Aprobado' : 'Aprobada'}</small>
                  </span>
                  <Icono nombre="check" tamano={20} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <div className="rw-p-solo-barra">
        <BarraAccion accion={boton} etiqueta="Enviar la corrección">
          {celular ? <p className="rw-r-nota-barra" id="rw-r-sin-pago">{sinPago}</p> : null}
        </BarraAccion>
      </div>
    </MarcoRevision>
  );
}
