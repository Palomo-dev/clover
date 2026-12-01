'use client';

/** R9 · Sorteo. Mesa: R9-1440. Fechas con `fechasSorteoValidas`; «hoy» del contexto (servidor con la API, `HOY_CREACION` con el ejemplo). */
import { useState } from 'react';
import {
  buscarTamano,
  capitalizar,
  fechasSorteoValidas,
  formatearBoleto,
  formatearFecha,
  horaCierreVentas,
  HOY_CREACION,
  loteria as datosLoteria,
  LOTERIAS,
  nombreDia,
  primeraFechaPosible,
  sumarDias,
  textoAyudaSorteo,
  type IdLoteria,
  type ReglasRifa,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';
import { AsistentePasos, Aviso, useAvisoBreve } from './asistente-pasos';
import { Calendario } from './calendario';
import { ChipSupuesto, conMono, M } from './comun';
import { useAsistente } from './contexto';
import { SimuladorConCalculo } from './simulador';

/** «viernes» → «viernes»; «sábado» → «sábados». */
function plural(dia: string): string {
  return dia.endsWith('s') ? dia : `${dia}s`;
}

/** Fechas válidas de una lotería hasta el último día de `hastaMes` (`AAAA-MM`). */
export function validasHasta(id: IdLoteria, reglas: ReglasRifa, hastaMes: string, hoy: string = HOY_CREACION): string[] {
  const [a, m] = hastaMes.split('-').map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  return fechasSorteoValidas(id, hoy, reglas.diasMinimosSorteo, ultimo);
}

function mesMas(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** Ejemplo del ganador con las cifras que cuentan subrayadas («5427» → «N.º 0427»). */
function EjemploGanador({ t }: { t: TamanoRifa }) {
  if (t.regla.tipo !== 'ultimas-cifras') return null;
  const n = t.regla.cifras;
  const mayor = '5427';
  const cuenta = mayor.slice(-n);
  const boleto = formatearBoleto(Number(cuenta), t.cifras).replace('N.º ', '');
  return (
    <p>
      Si el premio mayor es{' '}
      <span className="w5-mono">
        {mayor.slice(0, mayor.length - n)}
        <span className="w5-sub">{cuenta}</span>
      </span>
      , gana el boleto N.º&nbsp;
      <span className="w5-mono">
        {boleto.slice(0, boleto.length - n)}
        <span className="w5-sub">{boleto.slice(-n)}</span>
      </span>
      .
    </p>
  );
}

export function R9Sorteo() {
  const a = useAsistente();
  const { borrador: b, reglas } = a;
  const hoy = a.hoy;
  const primera = primeraFechaPosible(hoy, reglas?.diasMinimosSorteo ?? 30);
  const mesMinimo = primera.slice(0, 7);
  const [mes, setMes] = useState<string | null>(null);
  const [cambio, setCambio] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useAvisoBreve();

  // Mes visible: el de la fecha elegida (con el anterior si cabe) o el primero posible.
  const mesInicial = b.fechaSorteo ? (mesMas(b.fechaSorteo.slice(0, 7), -1) >= mesMinimo ? mesMas(b.fechaSorteo.slice(0, 7), -1) : mesMinimo) : mesMinimo;
  const mesVisible = mes ?? mesInicial;
  const lot = b.loteria;
  const validas = new Set(lot && reglas ? validasHasta(lot, reglas, mesMas(mesVisible, 1), hoy) : []);
  const tamano = reglas && b.boletos ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  const hora = lot ? datosLoteria(lot).hora : '23:00';
  const horas = new Set(LOTERIAS.map((l) => l.hora));

  const elegirLoteria = (id: IdLoteria) => {
    if (id === lot) return;
    const l = datosLoteria(id);
    if (b.fechaSorteo) setCambio(`Cambiaste a la ${l.nombre}. Juega los ${plural(nombreDia(primeraValida(id)))}: elige una fecha de nuevo.`);
    setError(null);
    setMes(null);
    a.cambiar((x) => {
      const { fechaSorteo: _quitada, ...resto } = x;
      void _quitada;
      return { ...resto, loteria: id };
    });
  };

  const primeraValida = (id: IdLoteria): string => (reglas ? (validasHasta(id, reglas, mesMas(mesMinimo, 1), hoy)[0] ?? primera) : primera);

  const noValida = (f: string) => {
    if (!lot || !reglas) return;
    const l = datosLoteria(lot);
    const dia = nombreDia(primeraValida(lot));
    if (f < primera) {
      setAviso(`El ${formatearFecha(f)} está a menos de ${reglas.diasMinimosSorteo} días. La primera fecha posible es el ${formatearFecha(primeraValida(lot))}.`);
    } else {
      setAviso(`El ${formatearFecha(f)} no juega la ${l.nombre}. Elige un ${dia}.`);
    }
  };

  const validar = () => {
    if (!lot) {
      setError('Elige una lotería.');
      return false;
    }
    if (!b.fechaSorteo) {
      setError('Elige la fecha del sorteo.');
      return false;
    }
    return true;
  };

  const fecha = b.fechaSorteo;
  const l = lot ? datosLoteria(lot) : null;
  const cierre = fecha && reglas ? `${formatearFecha(fecha)} · ${horaCierreVentas(hora, reglas.horasCierreAntesDelSorteo)}` : null;

  return (
    <AsistentePasos
      paso={3}
      validar={validar}
      simulador={reglas ? <SimuladorConCalculo borrador={b} reglas={reglas} /> : null}
      capas={<Aviso texto={aviso} />}
    >
      <div className="w5-form">
        <div className="w5-encabezado">
          <h2>¿Cuándo es el sorteo?</h2>
          <p>Tu sorteo usa el resultado de una lotería tradicional. Elige cuál y en qué fecha.</p>
        </div>
        <div className="cl-campo">
          <span className="cl-campo__etiqueta" id="r9-loteria">
            Lotería
          </span>
          <div className="w5-opciones" role="radiogroup" aria-labelledby="r9-loteria" style={{ gap: '16px 24px' }}>
            {LOTERIAS.map((x) => {
              const es = x.id === lot;
              const pf = primeraValida(x.id);
              return (
                <button key={x.id} type="button" role="radio" aria-checked={es} className={`w5-opcion${es ? ' is-elegida' : ''}`} onClick={() => elegirLoteria(x.id)}>
                  <span className="w5-radio" />
                  <div>
                    <p className="w5-opcion__t">{x.nombre}</p>
                    <p className="w5-opcion__d">
                      Juega los {plural(nombreDia(pf))} · Primera fecha posible: <M>{formatearFecha(pf)}</M>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          {error === 'Elige una lotería.' ? (
            <span className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tamano={16} />
              <span>{error}</span>
            </span>
          ) : null}
          <span className="cl-campo__ayuda">
            {horas.size === 1 ? (
              <>
                Todas sortean a las <M>{[...horas][0]}</M>.{' '}
              </>
            ) : null}
            La fecha debe estar a más de <M>{reglas?.diasMinimosSorteo ?? 30}</M> días de hoy.
          </span>
        </div>
        <div className="cl-campo">
          <span className="cl-campo__etiqueta">Fecha del sorteo</span>
          {cambio ? (
            <p className="r5-aviso-gris" role="status">
              {cambio}
            </p>
          ) : !lot ? (
            <p className="r5-aviso-gris">Elige primero una lotería para ver las fechas disponibles.</p>
          ) : null}
          <Calendario
            mes={mesVisible}
            mesMinimo={mesMinimo}
            alCambiarMes={setMes}
            validas={validas}
            elegida={fecha}
            descripcion="r9-explica"
            alElegir={(f) => {
              setError(null);
              setCambio(null);
              a.cambiar((x) => ({ ...x, fechaSorteo: f }));
            }}
            alNoValida={noValida}
          />
          <div className="w5-leyenda" style={{ marginTop: 12 }} aria-hidden="true">
            <span>
              <i className="l-disp" />
              Disponible
            </span>
            <span>
              <i className="l-eleg" />
              Elegida
            </span>
            <span>
              <i className="l-no" />
              No disponible
            </span>
          </div>
          {error === 'Elige la fecha del sorteo.' ? (
            <span className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tamano={16} />
              <span>{error}</span>
            </span>
          ) : null}
          {l && reglas ? (
            <p className="w5-gris" id="r9-explica" style={{ marginTop: 8 }}>
              Solo puedes elegir {plural(nombreDia(primeraValida(l.id)))}, cuando juega la {l.nombre}, a más de <M>{reglas.diasMinimosSorteo}</M> días de hoy (<M>{formatearFecha(hoy)}</M>). Por eso las demás fechas están apagadas.
            </p>
          ) : null}
        </div>
        {l ? (
          <section className="w5-tarjeta w5-tarjeta--tinta" aria-label="Tu sorteo" style={{ display: 'grid', gridTemplateColumns: '260px minmax(0,1fr)', gap: '16px 32px' }}>
            <div className="w5-pila-3">
              <div className="w5-fila" style={{ gap: 12 }}>
                <span className="cl-icono-caja">
                  <Icono nombre="sorteo" />
                </span>
                <h3 className="w5-h4">Tu sorteo</h3>
              </div>
              {fecha ? (
                <div aria-live="polite">
                  <p>{l.nombre}</p>
                  <p className="w5-mono" style={{ fontSize: 20, lineHeight: '25px' }}>
                    {capitalizar(nombreDia(fecha))}
                    <br />
                    {formatearFecha(fecha)} · {hora}
                  </p>
                </div>
              ) : (
                <p className="w5-gris">Elige una fecha en el calendario.</p>
              )}
            </div>
            {fecha ? (
              <div className="w5-pila-3">
                <div className="w5-des">
                  <span className="w5-des__et">Hora del sorteo</span>
                  <span className="w5-des__cifra">{hora}</span>
                  <span className="w5-des__base w5-fila" style={{ gap: 4 }}>
                    <Icono nombre="candado" tamano={16} />
                    La fija la lotería.
                  </span>
                </div>
                <div className="w5-des">
                  <span className="w5-des__et">Cierre de ventas</span>
                  <span className="w5-des__cifra">{cierre}</span>
                  <span className="w5-des__base">
                    <ChipSupuesto />
                    Tres horas antes del sorteo.
                  </span>
                </div>
                <div className="w5-des">
                  <span className="w5-des__et">Ventas</span>
                  <span className="w5-des__cifra" />
                  <span className="w5-des__base">Desde que publiques la rifa autorizada hasta el cierre.</span>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
        <section className="w5-tarjeta w5-tarjeta--gris w5-pila-3" aria-label="Cómo se elige al ganador">
          <div className="w5-fila" style={{ gap: 12 }}>
            <span className="cl-icono-caja" style={{ background: '#fff' }}>
              <Icono nombre="balota" />
            </span>
            <h3 className="w5-h4">Cómo se elige al ganador</h3>
          </div>
          {tamano && l && fecha ? (
            <p>{conMono(textoAyudaSorteo(tamano, l.id, formatearFecha(fecha)))}</p>
          ) : (
            <p>
              El ganador es el boleto cuyas cifras coinciden con las del premio mayor de la {l ? `${l.nombre} en la fecha que elijas` : 'lotería que elijas'}.
            </p>
          )}
          {tamano ? <EjemploGanador t={tamano} /> : null}
          {tamano ? (
            <p>
              Tus boletos van del N.º&nbsp;<M>{formatearBoleto(0, tamano.cifras).replace('N.º ', '')}</M> al N.º&nbsp;<M>{formatearBoleto(tamano.boletos - 1, tamano.cifras).replace('N.º ', '')}</M>.
            </p>
          ) : null}
          {l && fecha ? (
            <>
              <hr className="w5-linea" />
              <p className="w5-pie">
                <ChipSupuesto />
                Si ese boleto no se vendió, el premio se sortea de nuevo entre los boletos vendidos con el siguiente sorteo de la {l.nombre}, el <M>{formatearFecha(sumarDias(fecha, 7))}</M>.
              </p>
            </>
          ) : null}
        </section>
      </div>
    </AsistentePasos>
  );
}
