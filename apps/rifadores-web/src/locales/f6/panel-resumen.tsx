'use client';

/** R14 · Pestaña «Resumen»: el recaudo con los últimos siete días, lo que hay por vender, lo que viene y las garantías. */
import { useEffect, useState } from 'react';
import { diaSemana, textoLugar, formatearCantidad, formatearFecha, formatearHora, formatearPesos, numeroBoleto, type CompraMinima, type Entrega, type InstanteISO, type Liquidacion, type ReglasRifa, type ResultadoSorteo, type ResumenVentas, type Rifa, type SelloBoletos, type VivoDeRifa } from '@clover/datos-rifadores';
import { anchoAvance, Icono, InsigniaVerificado, porcentaje, TextoApp, textoPorcentaje, useIdioma } from '@clover/ui-web';
import { letrasDe } from '@/locales/kit';
import { sinCortar } from '../f5/comun';
import { nombreSorteo, razonCierre } from './comunes';
import { EnlaceRifa } from './compartir';
import type { GarantiaRifa } from './panel-dialogos';
import { MinimaPanel, promedioCompra, QuePremioAtrae } from './panel-partes';
import { FilaPanel, ListaPanel, sinPartir, textoBoletos } from './panel-piezas';
import { BloqueVivo } from '../vivo/bloque';

/** `N días HH:MM:SS`. */
export function formatearCuenta(segundos: number): string {
  const d = Math.floor(segundos / 86_400);
  const r = segundos % 86_400;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d} ${d === 1 ? 'día' : 'días'} ${p(Math.floor(r / 3600))}:${p(Math.floor((r % 3600) / 60))}:${p(r % 60)}`;
}

function CuentaRegresiva({ inicial }: { inicial: number }) {
  const [s, setS] = useState(inicial);
  useEffect(() => {
    const t = setInterval(() => setS((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="rw-p-cuenta" role="timer" aria-live="off">
      <TextoApp>{formatearCuenta(s)}</TextoApp>
    </span>
  );
}

const CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** Siete columnas, la de hoy en Trébol. */
function UltimosDias({ dias, hoy }: { dias: ResumenVentas['ultimosDias']; hoy: string }) {
  const ultimos = dias.slice(-7);
  const mayor = Math.max(1, ...ultimos.map((d) => d.boletos));
  const nombre = (fecha: string) => (fecha === hoy ? 'Hoy' : (CORTOS[diaSemana(fecha)] ?? ''));
  return (
    <div className="rw-p-dias" role="img" aria-label={`Boletos vendidos por día: ${ultimos.map((d) => `${nombre(d.fecha)} ${d.boletos}`).join(', ')}`}>
      {ultimos.map((d) => (
        <div key={d.fecha} className={d.fecha === hoy ? 'is-hoy' : undefined}>
          <b>{formatearCantidad(d.boletos)}</b>
          <i style={{ height: `${Math.max(4, Math.round((d.boletos * 92) / mayor))}px` }} />
          <span><TextoApp>{nombre(d.fecha)}</TextoApp></span>
        </div>
      ))}
    </div>
  );
}

export interface CifrasPanel {
  vendidos: number;
  reservados: number;
  disponibles: number;
  recaudo: number;
  hoy: { boletos: number; recaudo: number };
}

export interface PropsResumen {
  rifa: Rifa;
  reglas: ReglasRifa;
  cifras: CifrasPanel;
  compradores: number;
  etapa: 'venta' | 'cerrada' | 'terminada';
  /** «09:41». */
  actualizado: string;
  hoy: string;
  ultimosDias: ResumenVentas['ultimosDias'];
  /** Cuándo cierran o cerraron las ventas, si la rifa lo dice. */
  cierre: InstanteISO | undefined;
  segundosCierre: number | null;
  resultado: ResultadoSorteo | null;
  entrega: Entrega | null;
  liquidacion: Liquidacion | null;
  sello: SelloBoletos | null;
  /** El en vivo; `null` si la rifa no está en venta o no se pudo leer. */
  vivo: VivoDeRifa | null;
  garantias: readonly GarantiaRifa[];
  rutaSorteo: string;
  rutas: { entrega: string; pago: string; compradores: string; resumen: string };
  /** Compras pagadas, si el servidor las cuenta. */
  compras: number | undefined;
  porPremio: ResumenVentas['porPremio'];
  variante: string;
  alCambiarMinima: (m: CompraMinima | undefined) => void;
  cifrasBoleto: number;
  alVerComprobantes: () => void;
  alAvisar: (texto: string) => void;
}

function BloqueRecaudo(p: PropsResumen) {
  const { rifa, cifras, etapa, cierre } = p;
  const { t } = useIdioma();
  const avance = textoPorcentaje(cifras.vendidos, rifa.boletos);
  const vendidosDe = `${formatearCantidad(cifras.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`;
  const corte = etapa === 'terminada' ? '' : etapa === 'cerrada' ? (cierre ? `${formatearFecha(cierre).slice(0, 5)} · ${formatearHora(cierre)}` : '') : p.actualizado;
  const sinVender = rifa.boletos - cifras.vendidos;
  const razon = razonCierre(p.reglas);
  return (
    <section className="rw-p-recaudo" aria-label="Ventas">
      <div className="rw-p-recaudo__cifras">
        <p className="rw-p-recaudo__rotulo">
          {t(etapa === 'venta' ? 'Recaudo' : 'Recaudo final')} {corte ? <span>{t(corte)}</span> : null}
        </p>
        <p className="rw-p-recaudo__valor" style={letrasDe(t(formatearPesos(cifras.recaudo)))}>
          {t(formatearPesos(cifras.recaudo))}
        </p>
        <div className="rw-p-recaudo__barra" role="progressbar" aria-label="Boletos vendidos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje(cifras.vendidos, rifa.boletos)} aria-valuetext={`${avance} vendido: ${formatearCantidad(cifras.vendidos)} de ${formatearCantidad(rifa.boletos)} boletos`}>
          <i style={{ width: `${anchoAvance(cifras.vendidos, rifa.boletos)}%` }} />
        </div>
        <p className="rw-p-recaudo__avance">
          <span>{t(vendidosDe)}</span>
          <span>{t(avance)}</span>
        </p>
        <p className="rw-p-recaudo__pie">
          {t(etapa === 'terminada'
            ? p.entrega?.fecha
              ? `Premio entregado el ${formatearFecha(p.entrega.fecha)}`
              : 'Premio entregado'
            : etapa === 'cerrada'
              ? sinVender > 0
                ? `${textoBoletos(sinVender)} sin vender no participan`
                : 'Vendiste todos los boletos'
              : `Hoy: ${textoBoletos(cifras.hoy.boletos)} · ${formatearPesos(cifras.hoy.recaudo)}`)}
        </p>
        {etapa === 'cerrada' ? (
          <p className="rw-p-recaudo__cierre">
            {t(cierre ? `Las ventas se cerraron el ${formatearFecha(cierre)} a las ${formatearHora(cierre)}` : 'Las ventas se cerraron')}
            {razon ? `, ${t(razon)}` : ''}.
          </p>
        ) : null}
      </div>
      {etapa === 'venta' && p.ultimosDias.length > 0 ? <UltimosDias dias={p.ultimosDias} hoy={p.hoy} /> : null}
    </section>
  );
}

function Cuenta({ nombre, valor, apoyo }: { nombre: string; valor: number | string; apoyo?: string }) {
  return (
    <div className="rw-p-cifra">
      <dt><TextoApp>{nombre}</TextoApp></dt>
      <dd>
        <b><TextoApp>{typeof valor === 'string' ? valor : formatearCantidad(valor)}</TextoApp></b>
        {apoyo ? <small><TextoApp>{apoyo}</TextoApp></small> : null}
      </dd>
    </div>
  );
}

function FilaCierre({ cierre, segundos, reglas }: { cierre: InstanteISO | undefined; segundos: number | null; reglas: ReglasRifa }) {
  const { t } = useIdioma();
  const razon = razonCierre(reglas);
  if (!cierre) return <FilaPanel icono="reloj" titulo="Cierre de ventas" apoyo={`${razon ? `Las ventas cierran ${razon}.` : 'Las ventas cierran antes del sorteo.'} Después ya no se puede comprar.`} />;
  return (
    <FilaPanel
      icono="reloj"
      titulo={
        <>
          {t('Cierran las ventas en')} {segundos === null ? null : <CuentaRegresiva key={cierre} inicial={segundos} />}
        </>
      }
      apoyo={
        <>
          {t(`${formatearFecha(cierre)} · ${formatearHora(cierre)}`)}
          {razon ? `, ${t(razon)}` : ''}. {t('Después ya no se puede comprar.')}
        </>
      }
    />
  );
}

export function textoSello(s: SelloBoletos | null, sinVentas: boolean): string {
  if (sinVentas || s?.vendidos === 0) return 'Se sellan solos cuando empieces a vender';
  if (!s) return 'Todavía no hay datos del sello';
  const base = `${formatearCantidad(s.sellados)} de ${formatearCantidad(s.vendidos)} sellados`;
  return s.demorados > 0 ? `${base} · ${formatearCantidad(s.demorados)} ${s.demorados === 1 ? 'demorado' : 'demorados'}` : base;
}

export function PestanaResumen(p: PropsResumen) {
  const { rifa, reglas, cifras, etapa, resultado, sello } = p;
  const { t } = useIdioma();
  const sinVentas = etapa === 'venta' && cifras.vendidos === 0 && cifras.reservados === 0;
  const min = reglas.reservaMinutos;
  const minutos = min === undefined ? null : `${formatearCantidad(min)} ${min === 1 ? 'minuto' : 'minutos'}`;
  const azar = rifa.tipoSorteo === 'aleatorio';
  const cuandoSorteo = `${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo} · ${azar ? 'Número al azar en vivo' : nombreSorteo(rifa)}`;
  const filaSello = <FilaPanel icono="candado" titulo="Sello de tus boletos" apoyo={textoSello(sello, sinVentas)} href={`${p.rutas.resumen}/sello`} />;
  const minima = etapa === 'venta' && !!rifa.compraMinima;
  // Con compra mínima cuentan las compras; sin ese dato, lo de siempre.
  const porCompras = minima && p.compras !== undefined && !sinVentas;
  // Con compra mínima o en un combo, lo que viene pasa al lateral.
  const vieneAlLado = etapa === 'venta' && (minima || !!rifa.combo);
  const viene = (
        <section className="rw-p-viene" aria-label={etapa === 'venta' ? undefined : 'Partes de la rifa'}>
          {etapa === 'venta' ? <h2>{t('Lo que viene')}</h2> : null}
          <ListaPanel>
            {etapa === 'terminada' ? (
              <>
                <FilaPanel icono="boleto" titulo="Sorteo" apoyo={resultado ? `Ganó el ${numeroBoleto(resultado.boletoGanador, p.cifrasBoleto)}` : cuandoSorteo} href={p.rutaSorteo} />
                <FilaPanel icono="premio" titulo="Entrega" apoyo={[p.entrega?.fecha ? formatearFecha(p.entrega.fecha) : null, resultado?.ganador?.nombre].filter(Boolean).join(' · ') || 'Premio entregado'} href={p.rutas.entrega} />
                <FilaPanel icono="banco" titulo="Liquidación" apoyo={p.liquidacion ? sinCortar(`Te desembolsamos ${formatearPesos(p.liquidacion.desembolso)}`) : 'Mira tu liquidación'} href={p.rutas.pago} />
              </>
            ) : (
              <>
                {etapa === 'venta' ? <FilaCierre cierre={p.cierre} segundos={p.segundosCierre} reglas={reglas} /> : null}
                <FilaPanel icono={azar ? 'azar' : 'boleto'} titulo={etapa === 'venta' ? 'Sorteo' : 'El sorteo'} apoyo={cuandoSorteo} href={p.rutaSorteo} />
              </>
            )}
            {etapa === 'venta' ? <FilaPanel icono="ubicacion" titulo="Dónde se vende" apoyo={textoLugar(rifa.lugar)} href={`${p.rutas.resumen}?pestana=donde`} /> : <FilaPanel icono="usuarios" titulo="Compradores" apoyo={p.compradores > 0 ? `${formatearCantidad(p.compradores)} ${p.compradores === 1 ? 'persona compró' : 'personas compraron'}` : 'Las compras de esta rifa'} href={p.rutas.compradores} />}
            {filaSello}
          </ListaPanel>
        </section>
  );
  return (
    <div className={`rw-p-resumen${vieneAlLado ? ' rw-p-resumen--lado' : ''}${p.vivo ? ' rw-p-resumen--vivo' : ''}`}>
      {p.vivo ? <BloqueVivo vivo={p.vivo} ruta={p.rutas.resumen} /> : null}
      <div className="rw-p-resumen__principal">
        {sinVentas ? (
          <section className="rw-p-estreno">
            <h2>{t('Tu rifa ya está en venta')}</h2>
            <p>{t('Comparte el enlace para que lleguen los primeros compradores.')}</p>
            <EnlaceRifa enlace={rifa.enlace} alAvisar={p.alAvisar} />
          </section>
        ) : (
          <BloqueRecaudo {...p} />
        )}
        {etapa === 'venta' ? (
          <>
            <dl className="rw-p-cifras">
              {porCompras ? (
                <>
                  <Cuenta nombre="Compras" valor={p.compras ?? 0} apoyo="Cada una con su pago" />
                  <Cuenta nombre="Boletos por compra" valor={promedioCompra(cifras.vendidos, p.compras ?? 0)} apoyo="En promedio" />
                </>
              ) : (
                <>
                  <Cuenta nombre="Compradores" valor={p.compradores} apoyo="Ves su alias" />
                  <Cuenta nombre="Reservados" valor={cifras.reservados} apoyo={minutos ? `${minutos} para pagar` : 'Con el pago en curso'} />
                </>
              )}
              <Cuenta nombre="Disponibles" valor={cifras.disponibles} />
            </dl>
            {porCompras ? null : <p className="rw-p-nota rw-solo-celular">{t(minutos ? `Un reservado vuelve a quedar disponible si no se paga en ${minutos}.` : 'Un reservado vuelve a quedar disponible si no se paga a tiempo.')}</p>}
          </>
        ) : null}
        {etapa === 'venta' && rifa.combo ? <QuePremioAtrae rifa={rifa} porPremio={p.porPremio} /> : null}
        {vieneAlLado ? null : viene}
      </div>
      <aside className="rw-p-resumen__lateral" aria-label={vieneAlLado ? 'Más de tu rifa' : 'Garantías'}>
        {minima ? (
          <>
            <MinimaPanel key={p.variante} rifa={rifa} disponibles={cifras.disponibles} vista={p.variante} alAvisar={p.alAvisar} alCambiar={p.alCambiarMinima} />
            {viene}
          </>
        ) : null}
        <div className="rw-p-titulo">
          <h2>{t('Garantías')}</h2>
          {p.garantias.length > 0 ? (
            <button type="button" className="rw-c-enlace" onClick={p.alVerComprobantes}>
              {t('Ver los comprobantes')}
            </button>
          ) : null}
        </div>
        <div className="rw-p-garantias">
          {rifa.autorizacion ? (
            <h3>
              <InsigniaVerificado tamano={24} decorativo />5 garantías
            </h3>
          ) : null}
          <ListaPanel className="rw-p-lista--suelta">
            {p.garantias.map((g) => (
              <FilaPanel key={g.titulo} icono={g.icono} titulo={g.titulo} apoyo={t(g.detalle) === g.detalle ? sinPartir(g.detalle) : t(g.detalle)} alElegir={p.alVerComprobantes} />
            ))}
          </ListaPanel>
          {rifa.autorizacion ? null : (
            <p>
              <Icono nombre="info" tamano={20} />
              {t('Esta rifa no tiene todavía autorización de operador ni derechos pagados.')}
            </p>
          )}
          <p className="rw-p-nota">{t('Tus compradores ven este mismo sello en la ficha y en su boleto.')}</p>
        </div>
        {vieneAlLado && !minima ? viene : null}
      </aside>
    </div>
  );
}
