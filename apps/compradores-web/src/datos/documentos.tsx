'use client';

/**
 * Documentos que se descargan. En modo API son los PDF del servidor: los propios (boleto, acta, comprobantes) piden
 * sesión, así que un enlace normal no sirve; se bajan con el repositorio y se guardan en el equipo. Con datos de
 * ejemplo se abren los archivos de `public/ejemplo/`.
 */
import { useState, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { ErrorDatos, type ArchivoDescargado } from '@clover/datos-compradores';
import { URL_API } from './entorno';
import { useRepositorio } from './proveedor';

export function guardarArchivo(a: ArchivoDescargado): void {
  const url = URL.createObjectURL(a.contenido);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = a.nombre;
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ruta de la API dentro de una dirección completa («http://…/boletos/1/comprobante.pdf» → «/boletos/1/…»). */
export function rutaDeApi(url: string): string | null {
  const base = URL_API.replace(/\/+$/, '');
  return url.startsWith(`${base}/`) ? url.slice(base.length) : null;
}

const mensajeDe = (e: unknown) => (e instanceof ErrorDatos && e.message ? e.message : 'No pudimos descargar el documento. Intenta de nuevo.');

/** Baja un documento de la API y lo guarda. Devuelve el mensaje del error, o null si salió bien. */
export function useDescargar() {
  const repo = useRepositorio();
  const [ocupado, setOcupado] = useState(false);
  const descargar = async (ruta: string): Promise<string | null> => {
    setOcupado(true);
    try {
      guardarArchivo(await repo.descargar(ruta));
      return null;
    } catch (e) {
      return mensajeDe(e);
    } finally {
      setOcupado(false);
    }
  };
  return { descargar, ocupado };
}

/**
 * Enlace a un documento. `ejemplo`: el archivo de `public/ejemplo/`; `api`: su ruta en el servidor. Sin ruta en la API
 * no se pinta. Si la descarga falla, lo dice al lado.
 */
export function EnlaceDocumento({
  ejemplo,
  api,
  children,
  ...resto
}: { ejemplo: string; api?: string | undefined; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const repo = useRepositorio();
  const { descargar, ocupado } = useDescargar();
  const [error, setError] = useState<string | null>(null);
  if (repo.modo !== 'api') {
    return (
      <a target="_blank" rel="noopener noreferrer" {...resto} href={ejemplo}>
        {children}
      </a>
    );
  }
  if (!api) return null;
  return (
    <>
      <a
        {...resto}
        href={`${URL_API.replace(/\/+$/, '')}${api}`}
        aria-busy={ocupado || undefined}
        onClick={(e) => {
          e.preventDefault();
          if (ocupado) return;
          setError(null);
          void descargar(api).then(setError);
        }}
      >
        {children}
      </a>
      {error && <small role="alert"> {error}</small>}
    </>
  );
}
