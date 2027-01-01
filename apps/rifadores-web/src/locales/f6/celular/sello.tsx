'use client';

/** TR3 · Sello de tus boletos en celular, igual que la app (`app/rifa/[id]/sello.tsx`). Los datos llegan de `sello.tsx`. */
import { formatearCantidad, formatearFecha, formatearHora, type Rifa, type SelloBoletos } from '@clover/datos-rifadores';
import { Boton, Icono, useIdioma } from '@clover/ui-web';
import { CifraApp, FilaApp, FilasDatoApp, GrupoApp, ProgresoApp, SeccionApp, TarjetaApp } from './piezas';

const TITULO = 'Sello de tus boletos';
const QUE_ES = 'Cada boleto tiene una huella: un código que sale de sus datos. Si alguien cambia el boleto, la huella deja de coincidir. Guardamos esa huella en un registro público.';

function QueEs() {
  const { t } = useIdioma();
  return (
    <SeccionApp arriba={0} titulo="Qué es el sello">
      <p className="rwa-cuerpo">{t(QUE_ES)}</p>
      <p className="rwa-pie is-2">{t('No tienes que hacer nada: Clover lo hace solo.')}</p>
    </SeccionApp>
  );
}

/** Todavía sin boletos vendidos. */
export function SinSelloCelular() {
  const { t } = useIdioma();
  return (
    <>
      <h1 className="rwa-h1">{t(TITULO)}</h1>
      <p className="rwa-cuerpo">{t('Cuando vendas el primer boleto, su sello empieza solo.')}</p>
      <QueEs />
    </>
  );
}

export function SelloCelular({ rifa, sello, filas, tecnico, pct, descargando, alDescargar, alCompartir }: { rifa: Rifa; sello: SelloBoletos; filas: readonly (readonly [string, string])[]; tecnico: boolean; pct: number; descargando: boolean; alDescargar: () => void; alCompartir: () => void }) {
  const { t } = useIdioma();
  const cuenta = `${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)}`;
  if (tecnico) {
    return (
      <>
        <TarjetaApp className="rwa-tarjeta--datos">
          <FilasDatoApp filas={filas.map(([concepto, valor]) => ({ concepto, valor }))} />
        </TarjetaApp>
        <SeccionApp arriba={0} titulo="Reporte" detalle="Trae número, huella, estado, registro y fecha de cada boleto.">
          <Boton bloque icono="descargar" cargando={descargando} onClick={alDescargar}>{t('Descargar el reporte (CSV)')}</Boton>
        </SeccionApp>
      </>
    );
  }
  return (
    <>
      <h1 className="rwa-h1">{t(TITULO)}</h1>
      {sello.sellados >= sello.vendidos ? (
        <div className="rwa-sellados">
          <span className="cl-icono-caja cl-icono-caja--l"><Icono nombre="check" tamano={32} /></span>
          <div>
            <h2 className="rwa-h2">{t('Todos tus boletos están sellados')}</h2>
            <p className="rwa-pie is-2">{t(`${cuenta}${sello.ultimoSello ? ` · terminó el ${formatearFecha(sello.ultimoSello)} a las ${formatearHora(sello.ultimoSello)}` : ''}`)}</p>
          </div>
        </div>
      ) : (
        <div>
          <CifraApp valor={cuenta} />
          <p className="rwa-fuerte">{t('boletos sellados')}</p>
          <div style={{ margin: '12px 0 8px' }}>
            <ProgresoApp valor={pct} etiqueta={`Boletos sellados: ${cuenta}`} />
          </div>
          <p className="rwa-pie is-2">
            {t(sello.demorados ? `${formatearCantidad(sello.sellando)} en camino y ${formatearCantidad(sello.demorados)} ${sello.demorados === 1 ? 'demorado' : 'demorados'}.` : `${formatearCantidad(sello.sellando)} en camino. Es normal: tarda unas horas.`)}
          </p>
        </div>
      )}
      {sello.demorados > 0 ? (
        <TarjetaApp>
          <div className="rwa-demora" role="status">
            <Icono nombre="reloj" tamano={24} />
            <div>
              <h2 className="rwa-h3">{t(sello.demorados === 1 ? '1 boleto se demora en sellarse' : `${formatearCantidad(sello.demorados)} boletos se demoran en sellarse`)}</h2>
              <p className="rwa-pie is-2">{t('Clover los reintenta solo. El sorteo no se mueve por esto.')}</p>
            </div>
          </div>
          <ul className="rwa-demorados">
            {sello.listaDemorados.map((d) => (
              <li key={d.numero}>
                <p className="rwa-entre">
                  <span className="rwa-dato"><span className="cl-solo-lector">{t('Boleto')} </span>{d.numero}</span>
                  <span className="rwa-dato">{t(`Intento ${d.intento} de ${d.intentos}`)}</span>
                </p>
                <p className="rwa-pie is-2">{t(`Vuelve a intentar a las ${formatearHora(d.proximo)}`)}</p>
              </li>
            ))}
          </ul>
          <p className="rwa-pie is-2">{t(`Si en ${formatearCantidad(sello.horasRevision)} horas siguen sin sello, los revisa el equipo de Clover.`)}</p>
        </TarjetaApp>
      ) : null}
      <QueEs />
      <div className="rwa-verificador">
        <Boton variante="secundario" icono="compartir" bloque onClick={alCompartir}>{t('Compartir el verificador')}</Boton>
        <p className="rwa-pie is-2 is-centrado">{t('Con ese enlace, tus compradores revisan su boleto.')}</p>
      </div>
      <GrupoApp>
        <FilaApp icono="ajustes" titulo="Detalle técnico" detalle="Último sello, intentos y reporte" href={`/rifas/${encodeURIComponent(rifa.id)}/sello?vista=tecnico`} />
      </GrupoApp>
    </>
  );
}
