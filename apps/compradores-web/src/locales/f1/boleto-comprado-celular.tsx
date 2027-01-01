'use client';

/**
 * C7 · El boleto recién comprado en celular, como en la app: qué compraste, el boleto (o todos, pasándolos con el dedo),
 * lo que te llevas si es un combo y cuánto pagaste. Abajo, compartir y tus boletos. Guardar está arriba a la derecha.
 */
import { useEffect, useRef, useState } from 'react';
import { MEDIOS_PAGO, faltan, fecha, nivelDe, nombreLoteria, pesos, type BoletoConRifa, type MedioPago } from '@clover/datos-compradores';
import { Boleto } from '@clover/ui-web';
import { cuantosPremios, esCombo } from '@/locales/compra2026/combo';
import { QrEnlace } from '@/locales/compra2026/qr';
import { BotonCabecera, Boton, Caja, Enlace, Fila, Grupo, Hoja, Seccion, TituloGrande, useTx } from '@/locales/cuenta-celular/piezas';
import { HojaCelular } from '@/locales/f2/celular';
import { EstadoCelular } from './celular-piezas';
import { FilasPremio, MarcoCompraCelular, SimboloGirando } from './compra-celular';

const INICIO = '/descubrir';
/** La pregunta de los avisos sale un segundo después del boleto. */
const ESPERA_AVISOS_MS = 1000;

export function BoletoCompradoEspera({ fallo }: { fallo?: boolean }) {
  const t = useTx();
  return (
    <MarcoCompraCelular cerrar atras={INICIO}>
      {fallo ? (
        <>
          <TituloGrande detalle="Ya está a tu nombre.">Tu pago se aprobó</TituloGrande>
          <EstadoCelular nivel={2} icono="boleto" titulo="No pudimos mostrar el boleto" texto="Lo encuentras en Boletos.">
            <Boton href="/boletos">Ir a Boletos</Boton>
          </EstadoCelular>
        </>
      ) : (
        <>
          <h1 className="cw-oculto">{t('Tu boleto')}</h1>
          <p className="ca-generando" role="status">
            <SimboloGirando tamano={32} />
            {t('Generando tu boleto…')}
          </p>
          <span className="cl-esqueleto" style={{ height: 440 }} />
        </>
      )}
    </MarcoCompraCelular>
  );
}

export interface DatosBoletoComprado {
  boletos: readonly BoletoConRifa[];
  cual: number;
  alElegir: (i: number) => void;
  medio: MedioPago | null;
  /** Cuándo se pagó. */
  pagado: string;
  correo?: string | undefined;
  /** «Guardar todos en un PDF». */
  todosEnPdf: boolean;
  avisos: 'oculto' | 'preguntar' | 'negado';
  /** Ya se le preguntó antes: solo queda el enlace. */
  avisosActivos: boolean;
  alActivarAvisos: () => void;
  alAhoraNo: () => void;
  alCompartir: () => void;
  alCopiar: (codigo: string) => void;
  alGuardarImagen: (b: BoletoConRifa) => void;
  alGuardarPdf: (b?: BoletoConRifa) => void;
}

const codigoDe = (b: BoletoConRifa) => b.boleto.codigoCorto ?? b.boleto.codigo;

export function BoletoCompradoCelular(p: DatosBoletoComprado & { children?: React.ReactNode }) {
  const t = useTx();
  const { boletos, cual } = p;
  const actual = boletos[cual] ?? boletos[0];
  const [hoja, setHoja] = useState<'guardar' | 'qr' | 'avisos' | null>(null);
  const preguntar = p.avisos !== 'oculto';
  useEffect(() => {
    if (!preguntar) return;
    const espera = window.setTimeout(() => setHoja((h) => h ?? 'avisos'), ESPERA_AVISOS_MS);
    return () => window.clearTimeout(espera);
  }, [preguntar]);

  const pista = useRef<HTMLDivElement>(null);
  const quieto = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(quieto.current), []);
  if (!actual) return null;

  const { rifa } = actual;
  const n = boletos.length;
  const varios = n > 1;
  const combo = esCombo(rifa);
  const total = boletos.reduce((s, b) => s + b.boleto.valor, 0);
  const falta = new Date(rifa.fechaSorteo) > new Date() ? ` Faltan ${faltan(new Date(), rifa.fechaSorteo)}.` : '';
  const cerrar = () => setHoja(null);
  const noAvisar = () => {
    p.alAhoraNo();
    cerrar();
  };
  const ir = (i: number) => {
    const caja = pista.current;
    p.alElegir(i);
    caja?.scrollTo({ left: i * caja.clientWidth, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const alPasar = () => {
    window.clearTimeout(quieto.current);
    quieto.current = window.setTimeout(() => {
      const caja = pista.current;
      if (caja) p.alElegir(Math.min(n - 1, Math.round(caja.scrollLeft / Math.max(1, caja.clientWidth))));
    }, 120);
  };
  const talon = (b: BoletoConRifa) => (
    <Boleto
      className="cb-boleto"
      numero={b.boleto.numero}
      rifa={b.rifa.nombre}
      rifador={b.rifador.nombre}
      nivel={nivelDe(b.rifa)}
      sorteo={fecha(b.rifa.fechaSorteo)}
      loteria={nombreLoteria(b.rifa.loteria)}
      valor={pesos(b.boleto.valor, b.boleto.moneda)}
      titular={b.boleto.titular}
      codigo={codigoDe(b)}
      alCopiar={() => p.alCopiar(codigoDe(b))}
      alAbrirQr={() => setHoja('qr')}
    />
  );
  const negado = p.avisos === 'negado';

  return (
    <MarcoCompraCelular
      cerrar
      atras={INICIO}
      className="ca-comprado"
      acciones={<BotonCabecera icono="descargar" etiqueta="Guardar boleto" alTocar={() => setHoja('guardar')} />}
      dock={
        <div className="ca-dos">
          <Boton icono="compartir" alTocar={p.alCompartir}>
            Compartir
          </Boton>
          <Boton variante="secundario" href="/boletos" etiqueta="Ver mis boletos">
            Mis boletos
          </Boton>
        </div>
      }
    >
      <TituloGrande detalle={`${varios ? `Tus ${n} boletos quedaron a tu nombre.` : 'Tu boleto quedó a tu nombre.'}${falta}`}>
        {combo ? `Ya juegas por los ${cuantosPremios(rifa)}` : varios ? `Ya juegas con ${n}` : 'Ya estás jugando'}
      </TituloGrande>

      <div className="ca-pase">
        <div className="cb-varios__pista" ref={pista} {...(varios ? { onScroll: alPasar, role: 'group', 'aria-label': t('Tus boletos de esta rifa') } : {})}>
          {boletos.map((b, i) => (
            <div key={b.boleto.id} inert={b !== actual && i !== cual}>
              {talon(b)}
            </div>
          ))}
        </div>
        {varios && (
          <div className="ca-puntos" aria-hidden="true">
            {boletos.map((b) => (
              <i key={b.boleto.id} className={b === actual ? 'is-actual' : undefined} />
            ))}
          </div>
        )}
        <p className="cc-pie cc-suave cc-centro" aria-live="polite">
          {t([varios ? `Boleto ${cual + 1} de ${n}` : null, actual.boleto.titular, pesos(actual.boleto.valor, actual.boleto.moneda)].filter(Boolean).join(' · '))}
        </p>
      </div>

      {combo && (
        <Seccion titulo="Lo que te llevas si sale">
          <FilasPremio premios={rifa.premios ?? []} />
        </Seccion>
      )}
      {varios && (
        <Seccion titulo={n === 2 ? 'El otro' : `Los otros ${n - 1}`}>
          <div className="ca-otros">
            {boletos.map(
              (b, i) =>
                b !== actual && (
                  <button key={b.boleto.id} type="button" className="cl-numero is-mio" aria-label={t(`Ver el boleto ${b.boleto.numero}`)} onClick={() => ir(i)}>
                    {b.boleto.numero}
                  </button>
                ),
            )}
          </div>
        </Seccion>
      )}

      <p className="cc-pie cc-suave cc-centro">
        {t(`Pagaste ${pesos(total, actual.boleto.moneda)}${p.medio ? ` con ${MEDIOS_PAGO[p.medio]}` : ''} el ${fecha(p.pagado)}.`)}
        {p.correo ? ` ${t(`Te enviamos el comprobante a ${p.correo}.`)}` : ''}
      </p>
      {!p.avisosActivos && (
        <Enlace centrado alTocar={() => setHoja('avisos')}>
          Avísame el resultado
        </Enlace>
      )}

      {hoja === 'guardar' && (
        <Hoja titulo="Guardar boleto" alCerrar={cerrar}>
          <Grupo>
            <Fila
              icono="imagen"
              titulo="Guardar imagen"
              alTocar={() => {
                cerrar();
                p.alGuardarImagen(actual);
              }}
            />
            <Fila
              icono="documento"
              titulo="Guardar PDF"
              alTocar={() => {
                cerrar();
                p.alGuardarPdf(actual);
              }}
            />
            {varios && p.todosEnPdf && (
              <Fila
                icono="documento"
                titulo="Guardar todos en un PDF"
                alTocar={() => {
                  cerrar();
                  p.alGuardarPdf();
                }}
              />
            )}
          </Grupo>
        </Hoja>
      )}
      {hoja === 'avisos' && (
        <Hoja
          titulo={negado ? 'Permite las notificaciones en tu navegador' : '¿Te avisamos del sorteo?'}
          alCerrar={noAvisar}
          acciones={
            <>
              <Boton alTocar={p.alActivarAvisos}>{negado ? 'Intentar de nuevo' : 'Activar notificaciones'}</Boton>
              <Boton variante="texto" alTocar={noAvisar}>
                Ahora no
              </Boton>
            </>
          }
        >
          <div className="ca-avisame">
            <Caja icono="notificaciones" />
            <p className="cc-suave">
              {t(negado ? 'Actívalas en los ajustes del navegador y vuelve a intentarlo.' : 'Cuando se acerque el sorteo, cuando salga el resultado y si hay novedades de tus rifas. Nada más.')}
            </p>
          </div>
        </Hoja>
      )}
      <HojaCelular abierta={hoja === 'qr'} alCerrar={cerrar} titulo={`Boleto ${actual.boleto.numero}`} className="cb-qr">
        <p className="cb-qr__numero" aria-hidden="true" style={{ '--n': actual.boleto.numero.length } as React.CSSProperties}>
          {actual.boleto.numero}
        </p>
        <div className="cb-qr__marco">
          <QrEnlace enlace={`https://goclover.app/v/${codigoDe(actual)}`} etiqueta={`Código QR del boleto ${actual.boleto.numero}`} />
        </div>
        <p className="cb-qr__codigo">{codigoDe(actual)}</p>
        <p className="cb-qr__nota">{t('Cualquiera puede comprobarlo, sin cuenta.')}</p>
      </HojaCelular>
      {p.children}
    </MarcoCompraCelular>
  );
}
