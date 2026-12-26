import { ErrorRepositorio, formatearFecha, formatearPesos, type CertificadoRespaldo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { guardarArchivo } from '@/datos/descargas';
import { bajarPdf } from '@/locales/f6/pdf';

const NO_SE_PUDO = 'No pudimos descargar el respaldo. Inténtalo de nuevo.';

/** Baja el PDF del certificado: el del servidor o, en el ejemplo, uno armado aquí. Devuelve el mensaje si falla. */
export async function bajarRespaldo(repo: Pick<RepositorioRifadores, 'documentoRespaldo'>, c: CertificadoRespaldo): Promise<string | null> {
  try {
    const archivo = await repo.documentoRespaldo(c.codigo);
    const pudo = archivo
      ? guardarArchivo(`${c.codigo}.pdf`, archivo)
      : bajarPdf(`${c.codigo}.pdf`, {
          titulo: `Respaldo de entrega ${c.codigo}`,
          renglones: [
            ['Rifa', `${c.premio} (${c.rifaId})`],
            ...(c.rifador ? [['Rifador', c.rifador] as [string, string]] : []),
            ['Cubre hasta', formatearPesos(c.cubreHasta)],
            ['Vale desde', formatearFecha(c.emitido.slice(0, 10))],
            ['Hasta', 'El acta de entrega firmada'],
            ['Verifícalo en', c.enlace],
            '',
            'Clover S.A.S. responde ante quien gane si el rifador no entrega el premio. No es un seguro ni una póliza.',
            c.aviso,
          ],
        });
    return pudo ? null : NO_SE_PUDO;
  } catch (e) {
    return e instanceof ErrorRepositorio && e.codigo !== 'red' ? `No pudimos descargarlo. ${e.message}` : NO_SE_PUDO;
  }
}
