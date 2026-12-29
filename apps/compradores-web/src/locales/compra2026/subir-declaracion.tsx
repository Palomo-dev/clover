/** «Sube la declaración»: el formato firmado, en PDF o en foto (la foto se vuelve PDF: es lo que recibe el servidor). */
'use client';

import { useId, useState } from 'react';
import { ErrorDatos } from '@clover/datos-compradores';
import { EnlaceDocumento } from '@/datos/documentos';
import { Dialogo } from '@/locales/kit';
import { Cuadro, Franja, ZonaCarga, errorDeArchivo, tamano, useMedia } from '@/locales/f2';
import { comoPdf } from '@/locales/f2/foto-a-pdf';

/** PDF de muestra, solo con datos de ejemplo. */
export const DECLARACION = '/ejemplo/declaracion-jurada.pdf';
const ERRORES_ARCHIVO = {
  peso: 'El archivo pesa más de 10 MB. Sube uno más liviano.',
  formato: 'Ese formato no sirve. Sube un PDF, JPG o PNG.',
  envio: 'No pudimos subir el archivo. Revisa tu conexión e intenta de nuevo.',
} as const;

export function SubirDeclaracion({ numero, formato, alCerrar, alSubir }: { numero: string; /** Ruta del formato en la API. */ formato: string; alCerrar: () => void; alSubir: (f: File) => Promise<void> }) {
  const idError = useId();
  const sinArrastre = useMedia('(hover: none), (max-width: 767px)');
  const [elegido, setElegido] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<keyof typeof ERRORES_ARCHIVO | null>(null);
  /** Lo que dijo el servidor, si explicó por qué no lo recibió. */
  const [detalle, setDetalle] = useState<string | null>(null);

  const elegir = ([f]: File[]) => {
    if (!f) return;
    const malo = errorDeArchivo(f);
    setError(malo);
    setElegido(malo ? null : f);
  };
  const subir = async () => {
    if (!elegido) return;
    setError(null);
    setDetalle(null);
    setSubiendo(true);
    try {
      await alSubir(await comoPdf(elegido));
    } catch (e) {
      setError('envio');
      setDetalle(e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message ? e.message : null);
      setSubiendo(false);
    }
  };

  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Sube la declaración"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alCerrar}>
            Cancelar
          </button>
          <button type="button" className="cl-btn" disabled={!elegido || subiendo} onClick={() => void subir()}>
            {subiendo ? 'Subiendo…' : error === 'envio' ? 'Subir de nuevo' : 'Subir'}
          </button>
        </>
      }
    >
      <p>
        Declaras bajo juramento que recibiste el premio y que el boleto {numero} es tuyo.{' '}
        <EnlaceDocumento ejemplo={DECLARACION} api={formato}>
          Descarga el formato (PDF)
        </EnlaceDocumento>
        , fírmalo y súbelo aquí.
      </p>
      {elegido ? (
        <div className="cw-documento cw-documento--elegido" role={subiendo ? 'status' : undefined}>
          <Cuadro icono="documento" />
          <div>
            <h3>{elegido.name}</h3>
            <p>{subiendo ? 'Subiendo…' : tamano(elegido.size)}</p>
            {subiendo && <progress aria-label="Subiendo la declaración" />}
          </div>
          {!subiendo && (
            <button type="button" className="cw-enlace" onClick={() => setElegido(null)}>
              Cambiar
            </button>
          )}
        </div>
      ) : (
        <ZonaCarga
          titulo={sinArrastre ? 'Elige la foto o el PDF' : 'Arrastra aquí el archivo'}
          ayuda="PDF, JPG o PNG · máximo 10 MB"
          alElegir={elegir}
          descrita={error ? idError : undefined}
        />
      )}
      {error && (
        <Franja icono="alerta" tono="ambar">
          <span id={idError}>{(error === 'envio' && detalle) || ERRORES_ARCHIVO[error]}</span>
        </Franja>
      )}
    </Dialogo>
  );
}
