/**
 * Descargas: con la API se baja el documento del servidor (con la marca y su nombre); con los datos de ejemplo
 * `descargarDocumento` da null y la pantalla arma el archivo en el navegador, como antes.
 */
import { ErrorRepositorio, type PedidoDescarga, type RepositorioRifadores } from '@clover/datos-rifadores';

export type ResultadoDescarga = { ok: true } | { ok: false; mensaje: string };

const NO_SE_PUDO = 'No pudimos descargar el archivo. Inténtalo de nuevo.';

/** Le entrega un archivo al navegador. Devuelve si pudo. */
export function guardarArchivo(nombre: string, contenido: Blob): boolean {
  try {
    const url = URL.createObjectURL(contenido);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Se suelta después: algunos navegadores leen el archivo un momento más tarde.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

/** Baja `pedido` del servidor o, en el ejemplo, hace lo que diga `ejemplo` (devuelve si pudo). */
export async function descargar(repo: Pick<RepositorioRifadores, 'descargarDocumento'>, pedido: PedidoDescarga, ejemplo: () => unknown): Promise<ResultadoDescarga> {
  try {
    const a = await repo.descargarDocumento(pedido);
    const pudo = a ? guardarArchivo(a.nombre, a.contenido) : ejemplo() !== false;
    return pudo ? { ok: true } : { ok: false, mensaje: NO_SE_PUDO };
  } catch (e) {
    return { ok: false, mensaje: e instanceof ErrorRepositorio && e.codigo !== 'red' ? `No pudimos descargarlo. ${e.message}` : NO_SE_PUDO };
  }
}
