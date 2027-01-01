'use client';

/** TR2 · El día del sorteo con número al azar en celular, igual que la app (`src/flujos/f6/DiaSorteo.tsx`). */
import Link from 'next/link';
import { formatearCantidad, formatearFecha, type DiaSorteo, type Rifa } from '@clover/datos-rifadores';
import { Bloque, Boton, BotonIcono, Icono, useIdioma } from '@clover/ui-web';
import { copiarTexto } from '../comunes';
import { diaDe, textoFalta, type PasoLinea } from '../piezas-sorteo';
import { BloqueGanador } from './ganador';
import { PasosApp } from './marco-rifa';
import { CifraApp, DockApp, FilaApp, FilasDatoApp, GrupoApp, HojaApp, PastillaEnlaceApp, SeccionApp, SinRedApp, TarjetaApp } from './piezas';

interface Comun {
  rifa: Rifa;
  dia: DiaSorteo;
  compartir: (texto: string, url?: string) => Promise<void>;
  avisar: (texto: string) => void;
}

export function PreparacionApp({ dia, rifa, ahora, pasos, redes, compartir, avisar }: Comun & { ahora: number; pasos: readonly PasoLinea[]; redes: string }) {
  const { t } = useIdioma();
  const falta = textoFalta(Math.floor((Date.parse(dia.instante) - ahora) / 1000));
  const copiar = async () => avisar((await copiarTexto(`https://${dia.enlace}`)) ? 'Enlace copiado.' : 'No pudimos copiar el enlace. Selecciónalo y cópialo.');
  return (
    <>
      <Bloque tono="menta" className="rwa-bloque" aria-label={t('Cuánto falta para el sorteo')}>
        <div role="timer" aria-live="off">
          <p className="rwa-pief is-verde">{t(falta ? 'Falta' : 'El sorteo')}</p>
          <CifraApp valor={falta || 'Empieza ya'} className="is-verde" />
          <p className="rwa-pief is-verde">{t(`${dia.fecha === diaDe(ahora) ? 'Hoy,' : 'El'} ${formatearFecha(dia.fecha)} a las ${dia.hora}`)}</p>
        </div>
        {/* Sin el dato no se afirma que se avisó. */}
        {dia.avisados > 0 ? (
          <p className="rwa-avisados is-verde">
            <Icono nombre="check" tamano={20} />
            <span>{t(`Ya avisamos a los ${formatearCantidad(dia.avisados)} compradores`)}</span>
          </p>
        ) : null}
      </Bloque>
      <SeccionApp titulo="Cómo será" arriba={8}>
        <PasosApp pasos={pasos} />
      </SeccionApp>
      <SeccionApp titulo="Compártelo" arriba={8}>
        <PastillaEnlaceApp enlace={dia.enlace} alCopiar={() => void copiar()} />
        {redes ? <p className="rwa-pie is-2">{t(`También sale en ${redes} de Clover.`)}</p> : null}
      </SeccionApp>
      <DockApp>
        <div className="rwa-dock__fila">
          <Boton icono="reproducir" href={`https://${dia.enlace}`} target="_blank" rel="noreferrer">{t('Ver la transmisión')}</Boton>
          <BotonIcono icono="compartir" etiqueta={t('Compartir el enlace del sorteo')} variante="relleno" onClick={() => void compartir(`Mira en vivo el sorteo de ${rifa.titulo}, el ${formatearFecha(dia.fecha)} a las ${dia.hora}.`)} />
        </div>
      </DockApp>
    </>
  );
}

export function EnVivoApp({ rifa, dia, pasos, compartir, sinRed, recargar }: Comun & { pasos: readonly PasoLinea[]; sinRed: string | null; recargar: () => void }) {
  const { t } = useIdioma();
  const tr = dia.transmision;
  const numero = dia.resultado?.numero;
  return (
    <>
      <div className="rwa-video" role="group" aria-label={t('Transmisión del sorteo')}>
        <p className="rwa-video__arriba rwa-rotulo">
          <span className="is-vivo">{t('En vivo')}</span>
          {sinRed || tr ? <span>{sinRed ?? t(`${formatearCantidad(tr?.total ?? 0)} conectados`)}</span> : null}
        </p>
        <div className="rwa-video__centro" role="status">
          {sinRed ? (
            <>
              <h2 className="rwa-h2">{t('Se cortó tu conexión')}</h2>
              <p className="rwa-pie">{t('El sorteo sigue. Estamos volviendo a entrar.')}</p>
            </>
          ) : (
            <>
              <p className="rwa-pief">{t(numero ? 'Número' : 'Esperando el número')}</p>
              {numero ? <b>{numero}</b> : <span aria-hidden="true">{Array.from({ length: String(rifa.boletos - 1).length }, (_, i) => <i key={i} />)}</span>}
            </>
          )}
        </div>
        <p className="rwa-video__pie rwa-rotulo">{t(`${rifa.autorizacion ?? 'Verificada por Clover'} · +18 · Juega con responsabilidad`)}</p>
      </div>
      {sinRed ? <SinRedApp texto={`Últimos datos de las ${sinRed}.`} alReintentar={recargar} /> : null}
      {pasos.length ? (
        <div aria-live="polite">
          <SeccionApp titulo="Paso a paso" arriba={8}>
            <PasosApp pasos={pasos} />
          </SeccionApp>
        </div>
      ) : null}
      {tr && !sinRed ? (
        <SeccionApp titulo="Quién lo está viendo" arriba={8}>
          <TarjetaApp className="rwa-tarjeta--datos">
            <FilasDatoApp
              filas={[
                ...tr.audiencia.map((a) => ({ concepto: a.canal, valor: formatearCantidad(a.personas) })),
                { concepto: 'Total', valor: formatearCantidad(tr.total), fuerte: true, detalle: 'La cuenta de cada red la da la red y puede tardar' },
              ]}
            />
          </TarjetaApp>
        </SeccionApp>
      ) : null}
      <DockApp>
        <Boton icono="compartir" onClick={() => void compartir(`Mira en vivo el sorteo de ${rifa.titulo}.`)}>{t('Compartir la transmisión')}</Boton>
      </DockApp>
    </>
  );
}

export function ConGanadorApp({ rifa, dia, registrado, alVerPrueba }: Comun & { registrado: string; alVerPrueba: () => void }) {
  const { t } = useIdioma();
  const r = dia.resultado;
  if (!r) return null;
  return (
    <>
      <BloqueGanador boleto={r.numero} definitivo nombre={r.ganador ? [r.ganador.nombre, r.ganador.ciudad].filter(Boolean).join(' · ') : 'Boleto vendido'} detalle="No tienes que registrar nada: el resultado y su prueba ya quedaron guardados." />
      <SeccionApp titulo="Lo que sigue" arriba={8}>
        <PasosApp
          pasos={[
            { titulo: 'Clover verifica a quien ganó', detalle: 'Identidad y boleto, antes de la entrega', estado: 'actual' },
            { titulo: 'Entregas el premio', detalle: 'Coordina fecha y lugar', estado: 'pendiente' },
            { titulo: 'Te desembolsamos', detalle: 'Después de la entrega', estado: 'pendiente' },
          ]}
        />
        <GrupoApp>
          <FilaApp icono="azar" titulo="Un número que nadie puede escoger" detalle={`${registrado} · Ver la prueba`} alTocar={alVerPrueba} />
        </GrupoApp>
      </SeccionApp>
      <DockApp>
        <Link className="cl-btn" href={`/rifas/${encodeURIComponent(rifa.id)}/entrega`}>{t('Ir a la entrega del premio')}</Link>
      </DockApp>
    </>
  );
}

export function HojaPrueba({ dia, registrado, alCerrar, alCompartir }: { dia: DiaSorteo; registrado: string; alCerrar: () => void; alCompartir: () => void }) {
  const { t } = useIdioma();
  const r = dia.resultado;
  if (!r) return null;
  return (
    <HojaApp titulo="Un número al azar que nadie puede escoger" alCerrar={alCerrar} acciones={<Boton icono="compartir" onClick={alCompartir}>{t('Compartir la prueba')}</Boton>}>
      <p>{t('Clover lo pide a un generador público. Cualquiera puede revisar que nadie lo cambió: ni tú, ni Clover.')}</p>
      <FilasDatoApp
        filas={[
          { concepto: 'Boleto ganador', valor: r.numero },
          { concepto: 'Número al azar', valor: r.numeroAlAzar },
          { concepto: 'Registrado', valor: registrado },
          { concepto: 'Prueba', valor: r.prueba },
        ]}
      />
    </HojaApp>
  );
}
