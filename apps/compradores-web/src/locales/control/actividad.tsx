'use client';

/** En qué has gastado: el mes, los últimos seis y cada compra. */
import { useState } from 'react';
import { cantidad, nombreMes, pesos, type ActividadGasto, type TuControl } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Esqueleto, Icono } from '@/locales';
import { Migas } from '@/locales/basicos';
import { ActividadCelular } from '../cuenta-celular/control-paginas';
import { segunPantalla } from '../cuenta-celular/piezas';
import { EstadoErrorCarga } from '../kit';
import { useBajarCompras } from './descarga-compras';
import { Compras, Meses } from './movimientos';
import { Centrado, MarcoControl, RUTA, conControl, useTexto } from './piezas';

const TITULO = 'En qué has gastado';

function Contenido({ control }: { control: TuControl }) {
  const { t } = useIdioma();
  const texto = useTexto();
  const [mes, setMes] = useState<string | undefined>(undefined);
  const { bajar, bajando } = useBajarCompras();
  const carga = useConsulta((r) => r.actividadGasto(mes), [mes]);
  // Al cambiar de mes se deja lo que se ve hasta que llegue el otro.
  const [visto, setVisto] = useState<ActividadGasto | null>(null);
  if (carga.estado === 'listo' && carga.datos !== visto) setVisto(carga.datos);
  const d = carga.estado === 'listo' ? carga.datos : carga.estado === 'cargando' ? visto : null;

  if (d && d.siempre.gastado === 0 && d.siempre.boletos === 0 && d.meses.every((m) => m.gastado === 0))
    return (
      <MarcoControl titulo={TITULO} atras={RUTA}>
        <Centrado
          icono="documento"
          titulo="Este mes no has gastado"
          texto="Aquí vas a ver cada compra y cuánto suman, mes a mes."
          acciones={[...(control.estado === 'libre' ? [{ texto: 'Poner un límite', href: `${RUTA}?abrir=limite` }] : []), { texto: 'Volver', href: RUTA }]}
        />
      </MarcoControl>
    );
  return (
    <MarcoControl titulo={TITULO} atras={RUTA}>
      <Migas pasos={[{ texto: t('Tu control'), href: RUTA }, { texto: t(TITULO) }]} />
      <div className="cw-ctl__encima">
        <h1 className="cw-ctl__titulo cw-solo-escritorio">{t(TITULO)}</h1>
        {d && (
          <button type="button" className="cl-btn cl-btn--secundario" disabled={bajando} onClick={() => void bajar(d)}>
            <Icono nombre="descargar" tam={20} />
            {t('Descargar en Excel')}
          </button>
        )}
      </div>
      {carga.estado === 'error' ? (
        <EstadoErrorCarga nivel={2} titulo={t('No pudimos cargar tus compras')} alReintentar={carga.recargar} />
      ) : !d ? (
        <Cargando etiqueta={t('Cargando tus compras')}>
          <div className="cw-ctl__dos">
            {[96, 96, 280, 280].map((alto, i) => (
              <Esqueleto key={i} alto={alto} className="cw-ctl__espera" />
            ))}
          </div>
        </Cargando>
      ) : (
        <>
          <dl className="cw-ctl__cifras">
            {[
              [nombreMes(d.mes), pesos(d.gastado, d.moneda)],
              ['Desde que entraste', pesos(d.siempre.gastado, d.moneda)],
              ['Devuelto', pesos(d.siempre.devuelto, d.moneda)],
              ['Boletos', String(d.siempre.boletos)],
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="cw-tarjeta">
                <dt>{texto(rotulo ?? '')}</dt>
                <dd>{texto(valor ?? '')}</dd>
              </div>
            ))}
          </dl>
          <div className="cw-ctl__dos" aria-busy={carga.estado === 'cargando'}>
            <Meses datos={d} alElegir={setMes} />
            <Compras datos={d} />
          </div>
          <p className="cw-apoyo cw-ctl__aparte">
            {t('Las devoluciones se restan. Los regalos no cuentan.')}
            {d.siempre.premios > 0 && ` ${t(d.siempre.premios === 1 ? 'Has ganado 1 premio.' : `Has ganado ${cantidad(d.siempre.premios, 'premio')}.`)}`}
          </p>
        </>
      )}
    </MarcoControl>
  );
}
export const Actividad = conControl(segunPantalla(ActividadCelular, Contenido), TITULO);
