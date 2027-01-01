'use client';

/** Un documento de crear rifa: su tarjeta, el botón de subir y el archivo con su estado. Lo usan pruebas, corrección y póliza. */
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { textoArchivosPermitidos } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Icono } from '@clover/ui-web';
import { CamaraDocumento, permisoDeNumero } from './camara-documento';
import { formatearMB, sinCortar } from './comun';
import { Dialogo, useCelular } from '@/locales/kit';
import { archivoListo, type ArchivoLocal } from './ejemplo';
import { Enlace, ErrorTexto, useFija } from './piezas';

/** Solo PDF (A-13): lo mismo que acepta `POST /archivos` para evidencias y póliza. */
export const ACEPTA_PDF = 'application/pdf,.pdf';

/** Las fotos de un número grabado: JPG, PNG o PDF (propósito `evidencia_foto`). */
const ACEPTA_FOTO = 'image/jpeg,image/png,application/pdf,.pdf';

export interface ArchivoConError extends ArchivoLocal {
  error?: string;
}

/** Tarjeta con ícono, título y detalle. Si recibe `alSoltar`, acepta el archivo arrastrado. */
export function TarjetaDocumento({ id, icono, dibujo, titulo, detalle, alSoltar, children }: { id?: string; icono: NombreIcono; /** En lugar del ícono. */ dibujo?: ReactNode; titulo: string; detalle: string; alSoltar?: (f: File) => void; children?: ReactNode }) {
  const [encima, setEncima] = useState(false);
  return (
    <section
      className={`rw-c-tarjeta rw-c-doc${encima ? ' is-encima' : ''}`}
      aria-label={titulo}
      {...(id ? { id, tabIndex: -1 } : {})}
      {...(alSoltar
        ? {
            onDragOver: (e) => {
              e.preventDefault();
              setEncima(true);
            },
            onDragLeave: () => setEncima(false),
            onDrop: (e) => {
              e.preventDefault();
              setEncima(false);
              const f = e.dataTransfer.files[0];
              if (f) alSoltar(f);
            },
          }
        : {})}
    >
      <div className="rw-c-doc__cabeza">
        <span className="cl-icono-caja">
          {dibujo ?? <Icono nombre={icono} />}
        </span>
        <div>
          <h2>{titulo}</h2>
          <p>{detalle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** El campo escondido con el que se toma o se elige una foto. */
function EntradaFoto({ ref, etiqueta, camara, alElegir }: { ref: Ref<HTMLInputElement>; etiqueta: string; camara?: boolean; alElegir: (f: File) => void }) {
  return (
    <input
      ref={ref}
      className="cl-oculto"
      type="file"
      accept="image/jpeg,image/png"
      tabIndex={-1}
      aria-label={etiqueta}
      {...(camara ? { capture: 'environment' as const } : {})}
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) alElegir(f);
        e.target.value = '';
      }}
    />
  );
}

/** «Foto del chasis»: con la cámara, de las fotos o un archivo. */
function DialogoFoto({ titulo, alCerrar, alCamara, alFotos, alArchivo }: { titulo: string; alCerrar: () => void; alCamara: () => void; alFotos: () => void; alArchivo: () => void }) {
  const celular = useCelular();
  const filas: [NombreIcono, string, string, () => void][] = [
    ['camara', 'Tomar la foto', 'Completo y sin reflejos', alCamara],
    ['imagen', 'Elegir de mis fotos', '', alFotos],
    ['documento', 'Elegir un archivo', celular ? textoArchivosPermitidos('evidencia_foto').replace(/\.$/, '') : 'PDF, JPG o PNG hasta 10 MB', alArchivo],
  ];
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={titulo}>
      <div className="rw-c-agregar">
        {filas.map(([icono, t, detalle, fn]) => (
          <button key={t} type="button" onClick={fn}>
            <span className="cl-icono-caja">
              <Icono nombre={icono} />
            </span>
            <span className="rw-c-fila__texto">
              <b>{t}</b>
              {detalle ? <small>{sinCortar(detalle)}</small> : null}
            </span>
            <Icono nombre="adelante" tamano={20} />
          </button>
        ))}
      </div>
      <p className="rw-c-pequeno">La factura y la prueba de propiedad solo se reciben en PDF.</p>
    </Dialogo>
  );
}

function detalleArchivo(a: ArchivoConError): string {
  return [a.bytes > 0 ? formatearMB(a.bytes) : null, a.subida ? `subida hoy ${a.subida}` : null].filter(Boolean).join(' · ') || 'Archivo subido';
}

/**
 * Subir un PDF: el botón blanco, o el archivo con su estado (subiendo, listo, con error) y «Cambiar».
 * `nombre` completa el nombre accesible: «Subir factura de compra», «Cambiar factura de compra».
 */
export function CargaPdf({
  id,
  nombre,
  archivo,
  textoAgregar,
  error,
  titulo,
  detalle,
  leyendo,
  foto,
  fotoAbierta = false,
  alElegir,
  alCancelar,
}: {
  id: string;
  nombre: string;
  archivo: ArchivoConError | null | undefined;
  textoAgregar: string;
  /** Falta el archivo, o está pero no sirve por algo que no es del archivo. */
  error?: string | null | undefined;
  /** En lugar del nombre del archivo. */
  titulo?: string;
  detalle?: string;
  leyendo?: string | null;
  /** El archivo es una foto: ofrece la cámara, las fotos o un archivo. Es el título del diálogo. */
  foto?: string;
  /** Empieza con ese diálogo abierto. */
  fotoAbierta?: boolean;
  alElegir: (f: File) => void;
  alCancelar: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const camara = useRef<HTMLInputElement>(null);
  const fotos = useRef<HTMLInputElement>(null);
  const [eligiendo, setEligiendo] = useState(!!foto && fotoAbierta);
  const [tomando, setTomando] = useState(false);
  const celular = useCelular();
  const cerrar = useFija(() => setEligiendo(false));
  const malo = archivo?.error;
  const subiendo = archivo && (archivo.subiendo || (archivo.progreso !== undefined && archivo.progreso < 100));
  const abrir = () => (foto ? setEligiendo(true) : ref.current?.click());
  const mensaje = malo ?? error;
  return (
    <div className="rw-c-carga">
      <input
        ref={ref}
        id={id}
        className="cl-oculto"
        type="file"
        accept={foto ? ACEPTA_FOTO : ACEPTA_PDF}
        tabIndex={-1}
        aria-label={`${archivo ? 'Cambiar' : 'Subir'} ${nombre}`}
        {...(mensaje ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {})}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) alElegir(f);
          e.target.value = '';
        }}
      />
      {foto ? (
        <>
          <EntradaFoto ref={camara} etiqueta={`Tomar la foto: ${nombre}`} camara alElegir={alElegir} />
          <EntradaFoto ref={fotos} etiqueta={`Elegir de mis fotos: ${nombre}`} alElegir={alElegir} />
        </>
      ) : null}
      {foto && eligiendo ? <DialogoFoto titulo={foto} alCerrar={cerrar} alCamara={() => { cerrar(); if (celular) setTomando(true); else camara.current?.click(); }} alFotos={() => { cerrar(); fotos.current?.click(); }} alArchivo={() => { cerrar(); ref.current?.click(); }} /> : null}
      {foto && celular && tomando ? (
        <CamaraDocumento
          titulo={foto}
          guia="Encuadra el número completo"
          permiso={permisoDeNumero(foto)}
          alCerrar={() => setTomando(false)}
          alArchivo={() => { setTomando(false); ref.current?.click(); }}
          alUsar={(f) => { setTomando(false); alElegir(f); }}
        />
      ) : null}
      {!archivo ? (
        <>
          <Boton variante="secundario" compacto icono="subir" onClick={abrir} {...(error ? { 'aria-describedby': `${id}-error` } : {})}>
            {textoAgregar}
          </Boton>
          <ErrorTexto id={`${id}-error`}>{error}</ErrorTexto>
          {celular && !error ? <p className="rw-c-carga__ayuda">{sinCortar(textoArchivosPermitidos(foto ? 'evidencia_foto' : 'evidencia'))}</p> : null}
        </>
      ) : (
        <div className={`rw-c-archivo${malo || error ? ' is-mal' : archivoListo(archivo) && !leyendo ? ' is-listo' : leyendo && !subiendo ? ' is-leyendo' : ''}`}>
          <span className="cl-icono-caja">
            <Icono nombre={mensaje ? 'alerta' : subiendo || leyendo ? 'subir' : 'check'} />
          </span>
          <div className="rw-c-archivo__texto">
            {archivo.url && !malo ? (
              <a href={archivo.url} target="_blank" rel="noreferrer" aria-label={`Ver ${archivo.nombre}`}>
                {titulo ?? archivo.nombre}
              </a>
            ) : (
              <b>{titulo ?? archivo.nombre}</b>
            )}
            {mensaje ? (
              <p id={`${id}-error`} role="alert">
                {sinCortar(mensaje)}
              </p>
            ) : (
              <p {...(subiendo || leyendo ? { role: 'status' } : {})}>{subiendo ? `Subiendo…${archivo.progreso ? ` ${archivo.progreso}\u00a0%` : ''}` : (leyendo ?? detalle ?? (celular && !archivo.bytes && !archivo.subida ? 'Ya está subido' : detalleArchivo(archivo)))}</p>
            )}
            {(subiendo || leyendo) && !mensaje ? <span className="rw-c-archivo__barra" aria-hidden="true" /> : null}
          </div>
          {subiendo ? (
            <button type="button" className="cl-btn-icono" aria-label={`Cancelar la subida: ${nombre}`} onClick={alCancelar}>
              <Icono nombre="cerrar" tamano={20} />
            </button>
          ) : celular && leyendo && !mensaje ? null : (
            <Enlace onClick={abrir} etiqueta={`Cambiar ${nombre}`}>
              Cambiar
            </Enlace>
          )}
        </div>
      )}
    </div>
  );
}
