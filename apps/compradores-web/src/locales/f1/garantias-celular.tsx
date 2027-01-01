'use client';

/** C3 · Garantías y su comprobante en celular (menos de 768), con el orden y los textos de la app. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { nivelDe, papelesDelCombo, pesos, porcentaje, type Comprobante, type ParametrosCompra, type Rifa, type Rifador } from '@clover/datos-compradores';
import { Etiqueta, FRASE_SIN_AUTORIZACION, Icono, InsigniaVerificado, Segmentado, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { cuantosPremios, esCombo, palabraPremio } from '../compra2026/combo';
import { Datos, Seccion } from './celular-piezas';
import { ORDEN_GARANTIAS, conComprobante, fichaGarantia, type FichaGarantia, type TipoGarantia } from './garantias';

const PAGINAS = 3;
const RENGLONES = [60, 100, 80, 100, 100, 60, 100, 90];

/** Lo que la app dice con otras palabras: el respaldo, la póliza y los derechos en corto, y el dato de cada una. */
function comoEnLaApp(f: FichaGarantia, rifa: Rifa, rifador: Rifador): FichaGarantia {
  const valor = pesos(rifa.valorPremio, rifa.moneda);
  const combo = esCombo(rifa);
  switch (f.tipo) {
    case 'rifador':
      return { ...f, dato: `${f.dato.split(' · ')[0]} · Verificado en ${rifador.enCloverDesde}` };
    case 'premio': {
      if (combo) return { ...f, descripcion: papelesDelCombo(rifa.premios ?? []) };
      const total = rifa.cantidadBoletos * rifa.precioBoleto;
      return {
        ...f,
        descripcion: `Revisamos la factura y el serial. Es nuevo y está a nombre del rifador.${nivelDe(rifa) === 'cinco' ? ` Vale el ${porcentaje(rifa.valorPremio, total)} % del total de boletos, por encima del mínimo de ley.` : ''}`,
        dato: `${f.dato} · ${valor}`,
      };
    }
    case 'poliza':
      return rifa.garantias.respaldo
        ? { ...f, titulo: 'Entrega respaldada por Clover', corto: combo ? 'Si falta alguno, respondemos' : 'Si no te entregan, respondemos' }
        : { ...f, corto: `Póliza por ${valor}`, filas: [...f.filas, { rotulo: 'Revisado por Clover', valor: 'DD/MM/AAAA' }] };
    case 'derechos':
      return { ...f, corto: 'Pagados por adelantado', ...(f.cumplida ? { descripcion: 'El rifador pagó por adelantado los derechos de explotación.' } : {}) };
    default:
      return f;
  }
}

export function garantiaCelular(tipo: TipoGarantia, rifa: Rifa, rifador: Rifador, parametros?: ParametrosCompra | null, comprobantes: Comprobante[] = []): FichaGarantia {
  return conComprobante(comoEnLaApp(fichaGarantia(tipo, rifa, rifador, parametros), rifa, rifador), comprobantes);
}

/** Las cinco, siempre en el mismo orden. */
export const garantiasCelular = (rifa: Rifa, rifador: Rifador, parametros?: ParametrosCompra | null, comprobantes: Comprobante[] = []): FichaGarantia[] =>
  ORDEN_GARANTIAS.map((t) => garantiaCelular(t, rifa, rifador, parametros, comprobantes));

export function GarantiasCelular({ rifa, rifador, parametros, comprobantes }: { rifa: Rifa; rifador: Rifador; parametros: ParametrosCompra | null; comprobantes: Comprobante[] }) {
  const { t } = useIdioma();
  const ruta = usePathname();
  const cinco = nivelDe(rifa) === 'cinco';
  return (
    <div className="ca-garantias">
      <div className={`ca-nivel cl-bloque cl-bloque--${cinco ? 'trebol' : 'pino'}`}>
        <InsigniaVerificado tamano={40} decorativo />
        <h1>{t(cinco ? '5 garantías' : 'Verificada por Clover')}</h1>
        <p>
          {esCombo(rifa) ? t(`Los ${cuantosPremios(rifa)} premios se revisan y se respaldan por aparte.`) : t(cinco ? 'Cada una tiene su comprobante. Clover los revisa antes de publicar la rifa.' : 'Revisamos a quien rifa y el premio.')}
          {!cinco && ` ${t(FRASE_SIN_AUTORIZACION)}`}
        </p>
      </div>
      <ul className="ca-grupo" aria-label={t('Garantías')}>
        {garantiasCelular(rifa, rifador, parametros, comprobantes).map((g) => (
          <li key={g.tipo} className="ca-garantia">
            <span className={`cl-icono-caja ca-caja${g.cumplida ? '' : ' cl-icono-caja--gris'}`}>
              {g.tipo === 'rifador' && g.cumplida ? <InsigniaVerificado tamano={24} decorativo /> : <Icono nombre={g.cumplida ? g.icono : 'reloj'} tamano={20} />}
            </span>
            <div>
              <h2>{t(g.titulo)}</h2>
              <p>{t(g.descripcion)}</p>
              {g.dato && <small>{t(g.dato.replaceAll('$ ', '$\u00a0'))}</small>}
              {g.cumplida && comprobantes.some((c) => c.tipo === g.tipo) && (
                <Link className="ca-enlace" href={`/rifas/${rifa.id}/garantias/${g.tipo}`} aria-label={t(`Ver comprobante: ${g.titulo}`)}>
                  {t('Ver comprobante')}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="ca-garantias__reporte">
        {t('¿Ves algo que no cuadra?')}
        <Link className="ca-enlace" scroll={false} href={`${ruta}?reportar=${encodeURIComponent(`rifa:${rifa.id}`)}`} aria-label={t('Reportar esta rifa')}>
          {t('Reportar')}
        </Link>
      </p>
    </div>
  );
}

const ESTADO: Record<TipoGarantia, string> = { rifador: 'Verificado', premio: 'Verificado', autorizacion: 'Autorizada', poliza: 'Vigente', derechos: 'Pagados' };

/** El comprobante: estado, documento por páginas, datos y cómo verificarlo. En un combo, el de cada premio. */
export function ComprobanteCelular({ rifa, ficha, documento, alReintentar }: { rifa: Rifa; ficha: FichaGarantia; documento?: string; alReintentar: () => void }) {
  const { t } = useIdioma();
  const { modo } = useRepositorio();
  const premios = ficha.tipo === 'premio' && esCombo(rifa) ? (rifa.premios ?? []) : [];
  const [cual, setCual] = useState(premios[0]?.id ?? '');
  const premio = premios.find((p) => p.id === cual);
  const papeles = premio?.papeles ?? [];
  const filas = premio
    ? [
        { rotulo: 'Premio', valor: palabraPremio(premio) },
        { rotulo: 'Valor', valor: pesos(premio.valor, premio.moneda) },
        ...(premio.datos ?? []),
        ...(papeles.length > 0 ? [{ rotulo: 'Revisamos', valor: papeles.join(' · ') }] : []),
      ]
    : ficha.filas;
  const titulo = premio?.nombre ?? ficha.titulo;
  // El servidor da los datos del comprobante, no siempre el documento: sin documento no hay visor.
  const conVisor = Boolean(documento) || modo !== 'api';
  return (
    <div className="ca-comprobante">
      <div className="ca-comprobante__cabeza">
        <Etiqueta tono="exito" icono="check">
          {t(ESTADO[ficha.tipo])}
        </Etiqueta>
        <h1>{t(titulo)}</h1>
        <p>{t(rifa.nombre)}</p>
      </div>
      {premio && <Segmentado etiqueta={t('Premio')} opciones={premios.map((p) => ({ clave: p.id, etiqueta: t(palabraPremio(p)) }))} activa={cual} alCambiar={setCual} />}
      {conVisor && <Visor documento={documento} alReintentar={alReintentar} ejemplo={modo !== 'api'} />}
      <div className="ca-tarjeta">
        <Datos pares={filas} />
      </div>
      {ficha.verificar && !premio ? (
        <Seccion id="ca-verificar" titulo="Verifícalo por tu cuenta">
          <p className="ca-ficha__texto">{t(ficha.verificar)}</p>
          <p className="ca-comprobante__nota">{t('Ocultamos los datos personales del documento.')}</p>
        </Seccion>
      ) : (
        <p className="ca-comprobante__nota">{t('Ocultamos los datos personales del documento.')}</p>
      )}
      {documento ? (
        <a className="cl-btn cl-btn--secundario cl-btn--bloque" href={documento} download>
          <Icono nombre="descargar" tamano={20} />
          {t('Guardar PDF')}
        </a>
      ) : (
        conVisor && (
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" disabled>
            <Icono nombre="descargar" tamano={20} />
            {t('Guardar PDF')}
          </button>
        )
      )}
    </div>
  );
}

/** Vista previa por páginas; se acerca con dos toques. */
function Visor({ documento, ejemplo, alReintentar }: { documento?: string; ejemplo: boolean; alReintentar: () => void }) {
  const { t } = useIdioma();
  const [pagina, setPagina] = useState(1);
  const [cerca, setCerca] = useState(false);
  if (!documento)
    return (
      <div className="ca-visor ca-visor--sin" role="status">
        <Icono nombre="alerta" tamano={32} />
        <p>{t('No pudimos abrir el comprobante.')}</p>
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={alReintentar}>
          {t('Reintentar')}
        </button>
      </div>
    );
  return (
    <div className="ca-visor">
      <div className={`ca-visor__hoja${cerca ? ' is-cerca' : ''}`} role="img" aria-label={t(`Vista previa, página ${pagina} de ${PAGINAS}`)} onDoubleClick={() => setCerca(!cerca)}>
        <div>
          <small>{t(ejemplo ? 'Documento de ejemplo' : 'Resumen de lo que revisó Clover')}</small>
          {RENGLONES.map((ancho, i) => (
            <i key={i} style={{ width: `${ancho}%` }} />
          ))}
        </div>
      </div>
      <button type="button" className="ca-visor__pagina cl-vidrio cl-vidrio--oscuro" aria-label={t(`Página ${pagina} de ${PAGINAS}. Siguiente página`)} onClick={() => setPagina(pagina >= PAGINAS ? 1 : pagina + 1)}>
        {t(`Página ${pagina} de ${PAGINAS}`)}
      </button>
    </div>
  );
}
