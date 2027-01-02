'use client';

/** R15 · Sorteo con lotería en celular, igual que la app (`app/rifa/[id]/sorteo.tsx`). Los datos y las fases son los de `sorteo.tsx`. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { explicarGanador, formatearCantidad, formatearFecha, formatearHora, formatearPesos, loteria, type ResultadoSorteo } from '@clover/datos-rifadores';
import { Bloque, Boton, Icono, useIdioma } from '@clover/ui-web';
import { nombreParcial } from '../comunes';
import { RESULTADO_ESCENA } from '../datos-locales';
import { CifrasPremio, diaDe, plural, type PartesPremio, type PasoLinea } from '../piezas-sorteo';
import type { Contexto } from '../sorteo';
import { BloqueGanador, NumeroSuelto } from './ganador';
import { MarcoRifaApp, PasosApp } from './marco-rifa';
import { CifraApp, DockApp, EstadoApp, FilaApp, GrupoApp, SeccionApp, SinRedApp, TarjetaApp } from './piezas';

const EN_PALABRAS = ['', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
/** «Cuentan las últimas tres cifras: 427.» */
export const textoUltimas = (cuentan: string) => (cuentan.length === 1 ? `Cuenta la última cifra: ${cuentan}.` : `Cuentan las últimas ${EN_PALABRAS[cuentan.length] ?? cuentan.length} cifras: ${cuentan}.`);

const dos = (n: number) => String(n).padStart(2, '0');
/** «46 días 10:19:00»; sin días, «02:48:00»; vacío cuando ya no falta nada. */
export function formatearCuenta(segundos: number): string {
  if (segundos <= 0) return '';
  const dias = Math.floor(segundos / 86_400);
  const resto = segundos % 86_400;
  return `${dias ? `${dias} ${dias === 1 ? 'día' : 'días'} ` : ''}${dos(Math.floor(resto / 3600))}:${dos(Math.floor((resto % 3600) / 60))}:${dos(resto % 60)}`;
}

export function SorteoCelular({
  ctx,
  resultado,
  visto,
  pasos,
  plazo,
  sinRed,
  recargar,
  capas,
  alProponer,
}: {
  ctx: Contexto;
  /** Solo cuando ya se puede mostrar. */
  resultado: ResultadoSorteo | null;
  /** El premio mayor que se muestra y el boleto que sale de él. */
  visto: { numero: string; partes: PartesPremio; boleto: string } | null;
  pasos: readonly PasoLinea[];
  plazo: string;
  sinRed: string | null;
  recargar: () => void;
  capas: ReactNode;
  alProponer: () => void;
}) {
  const { d, escena, ahora, fase, vendidos, canal, abrir } = ctx;
  const { rifa, tamano, sello } = d;
  const { t } = useIdioma();
  const lot = loteria(rifa.loteria).nombre;
  const base = `/rifas/${encodeURIComponent(rifa.id)}`;
  const verificado = fase === 'verificado';
  const filaComo = <FilaApp key="como" icono="info" titulo="Cómo se elige al ganador" alTocar={() => abrir('como')} />;
  const filaCanal = <FilaApp key="canal" icono="canal" titulo={fase === 'sin-vender' ? 'Cuéntales a tus compradores' : 'Escribir en el canal'} detalle="Les llega a todos tus compradores" href={canal} />;
  const aviso = sinRed ? <SinRedApp texto={`Es lo último que cargamos, a las ${sinRed}.`} alReintentar={recargar} /> : null;

  if (fase === 'abiertas') {
    const cierre = rifa.cierreVentas;
    return (
      <MarcoRifaApp rifa={rifa} tono="pino" capas={capas}>
        {aviso}
        <EstadoApp
          icono="reloj"
          titulo="Las ventas siguen abiertas"
          texto={`${cierre ? `Cierran el ${formatearFecha(cierre)} a las ${formatearHora(cierre)}. ` : ''}El sorteo es el ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo} con la ${lot}. Ese día lo sigues aquí.`}
          acciones={<Link className="cl-btn" href={base}>{t('Ver la rifa')}</Link>}
        />
      </MarcoRifaApp>
    );
  }

  if (!resultado || !visto) {
    const sinVender = rifa.boletos - vendidos;
    const falta = formatearCuenta(Math.floor((Date.parse(`${rifa.fechaSorteo}T${rifa.horaSorteo}:00-05:00`) - ahora) / 1000));
    return (
      <MarcoRifaApp rifa={rifa} tono="pino" capas={capas}>
        {aviso}
        {fase === 'esperando' ? (
          <>
            <Bloque tono="menta" role="status" className="rwa-bloque rwa-bloque--8">
              <h2 className="rwa-h1 is-verde">{t('Estamos confirmando el resultado')}</h2>
              <p className="rwa-fuerte is-verde">{t('La lotería ya jugó. Lo revisamos en dos fuentes de la lotería antes de publicarlo.')}</p>
            </Bloque>
            <GrupoApp>
              <FilaApp icono="documento" titulo={`Sitio web de la ${lot}`} detalle="Consultando…" />
              <FilaApp icono="reproducir" titulo={`Transmisión de la ${lot}`} detalle="Consultando…" />
            </GrupoApp>
          </>
        ) : (
          <Bloque tono="pino" className="rwa-bloque" aria-label={t('Cuánto falta para el sorteo')}>
            <div role="timer" aria-live="off">
              <p className="rwa-pief is-menta">{t(falta ? 'El sorteo empieza en' : 'El sorteo')}</p>
              <CifraApp valor={falta || 'Empieza ya'} />
              <p className="rwa-pief15 is-menta">{t(`${diaDe(ahora) === rifa.fechaSorteo ? 'Hoy, ' : ''}${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo} · ${lot}`)}</p>
            </div>
            <dl className="rwa-pares">
              <div>
                <dt className="is-menta">{t('Vendidos')}</dt>
                <dd className="rwa-h3">{t(`${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)}`)}</dd>
              </div>
              <div>
                <dt className="is-menta">{t('Recaudo')}</dt>
                <dd className="rwa-h3">{t(formatearPesos(vendidos * rifa.precio))}</dd>
              </div>
            </dl>
          </Bloque>
        )}
        <p className="rwa-pie is-2">
          {t(sinVender === 1 ? 'El boleto sin vender no participa en el sorteo.' : sinVender > 0 ? `Los ${formatearCantidad(sinVender)} boletos sin vender no participan en el sorteo.` : 'Todos los boletos participan en el sorteo.')}
        </p>
        <SeccionApp titulo="Reporte antes del sorteo" arriba={8}>
          <PasosApp pasos={pasos} />
          <GrupoApp>
            <FilaApp icono="documento" titulo="Ver el reporte" detalle={`PDF · ${plural(vendidos, 'boleto', 'boletos')}`} alTocar={() => abrir('reporte')} />
          </GrupoApp>
        </SeccionApp>
        {/* El sello solo cambia la lista mientras no está completo: su detalle está en el panel. */}
        <GrupoApp>
          {filaComo}
          {filaCanal}
          {!escena && sello && sello.sellados < sello.vendidos ? <FilaApp icono="candado" titulo="Sello de tus boletos" href={`${base}/sello`} /> : null}
        </GrupoApp>
      </MarcoRifaApp>
    );
  }

  const ge = resultado.ganadorEntrega;
  const g = resultado.ganador;
  const avisado = !ge || Boolean(ge.notificado);
  const nombre = ge?.nombreCompleto || g?.nombre || '';
  const parcial = ge?.nombrePublico || nombreParcial(nombre) || g?.alias || '';
  const explicacion = tamano.regla.tipo === 'ultimas-cifras' ? `${textoUltimas(visto.partes.cuentan)}${fase === 'sin-vender' || !avisado ? '' : ' Clover ya le avisó a quien ganó.'}` : explicarGanador({ numero: resultado.numeroPremioMayor, ...(resultado.seriePremioMayor ? { serie: resultado.seriePremioMayor } : {}) }, tamano);
  const accion =
    fase === 'sin-vender' ? (
      escena ? <Boton variante="compra" onClick={alProponer}>{t('Proponer una fecha')}</Boton> : null
    ) : verificado ? (
      <Link className="cl-btn" href={`${base}/entrega`}>{t('Coordinar la entrega')}</Link>
    ) : fase === 'rechazada' ? (
      <Link className="cl-btn cl-btn--secundario" href={canal}>{t('Escribir en el canal')}</Link>
    ) : null;

  return (
    <MarcoRifaApp rifa={rifa} tono={verificado ? 'trebol' : 'menta'} capas={capas}>
      {aviso}
      {fase === 'sin-vender' ? (
        <>
          <NumeroSuelto rotulo="Salió el número" numero={visto.boleto} titulo="Nadie tenía ese boleto">
            {`No hay ganador en este intento. Tu rifa sigue y ${vendidos === 1 ? 'el boleto vendido vuelve' : `los ${formatearCantidad(vendidos)} boletos vendidos vuelven`} a participar.`}
          </NumeroSuelto>
          {/* El siguiente sorteo lo programa el servidor: aquí no hay nada que pedir. */}
          {escena ? null : (
            <p className="rwa-pie is-2">
              {t(resultado.siguienteSorteo ? `Se sortea de nuevo el ${formatearFecha(resultado.siguienteSorteo)} con la ${lot}, entre los boletos vendidos. No tienes que hacer nada.` : 'Clover está definiendo qué sigue. Te avisamos apenas haya una fecha.')}
            </p>
          )}
          <GrupoApp>{filaCanal}</GrupoApp>
        </>
      ) : fase === 'rechazada' ? (
        <NumeroSuelto rotulo="Boleto ganador" numero={visto.boleto} titulo="Todavía no pudimos verificar al ganador">
          El documento no coincide con la compra. Clover habla con esa persona. No le entregues el premio hasta que te avisemos.
        </NumeroSuelto>
      ) : (
        <>
          <BloqueGanador
            boleto={visto.boleto}
            definitivo={verificado}
            nombre={verificado ? nombre : parcial ? `Lo tiene ${parcial}` : 'Ya tiene dueño'}
            detalle={
              verificado
                ? [ge?.ciudad || g?.ciudad, escena && !ge ? `C.C. terminada en ${RESULTADO_ESCENA.cedulaTermina} · 6 boletos` : null].filter(Boolean).join(' · ')
                : fase === 'verificando'
                  ? 'Podrás coordinar la entrega cuando Clover verifique su identidad'
                  : 'Verás su nombre completo cuando Clover verifique su identidad'
            }
          />
          {verificado ? (
            <p className="rwa-listo rwa-fuerte">
              <Icono nombre="check" tamano={20} />
              <span>{t(`${ge?.verificacionTexto || 'Identidad verificada'}. Ya puedes coordinar la entrega.`)}</span>
            </p>
          ) : null}
        </>
      )}

      {fase === 'sin-vender' ? null : (
        <SeccionApp titulo="Verificación del ganador" arriba={8}>
          <PasosApp pasos={pasos} />
        </SeccionApp>
      )}

      <SeccionApp titulo={visto.partes.serie ? 'Así se formó el número' : 'Resultado'} arriba={8}>
        <TarjetaApp className="rwa-resultado">
          <p className="rwa-pie is-2">{t(`Premio mayor · ${lot}`)}</p>
          <CifrasPremio numero={visto.numero} partes={visto.partes} />
          <p className="rwa-pie is-2">{t(explicacion)}</p>
        </TarjetaApp>
        <GrupoApp>
          <FilaApp icono="imagen" titulo="Evidencia del resultado" detalle="Captura y dos fuentes de la lotería" alTocar={() => abrir('evidencia')} />
          {filaComo}
        </GrupoApp>
      </SeccionApp>
      {(fase === 'resultado' || fase === 'verificando') && plazo ? <p className="rwa-pie is-2">{t(plazo)}</p> : null}
      {accion ? <DockApp>{accion}</DockApp> : null}
    </MarcoRifaApp>
  );
}
