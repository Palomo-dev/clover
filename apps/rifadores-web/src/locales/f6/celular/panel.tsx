'use client';

/**
 * R14 · El panel de la rifa en celular, igual que la app (`app/rifa/[id]/panel.tsx`): arriba la rifa y su recaudo; debajo,
 * las pestañas. Buscar un número, un tramo, todos los compradores y dónde se vende se abren en su propia pantalla.
 * Los datos y las reglas son los de `panel-rifa.tsx`; aquí solo cambia la forma.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { calcularAdelanto, formatearCantidad, formatearFecha, formatearHora, formatearPesos, numeroBoleto, quienAutoriza, quienesCompran, textoLugar, type CompraMinima, type Conversacion, type Entrega, type Liquidacion, type ReglasRifa, type ResultadoSorteo, type ResumenVentas, type Rifa, type Rifador, type SelloBoletos, type TamanoRifa, type VivoDeRifa } from '@clover/datos-rifadores';
import { Bloque, BotonIcono, Icono, useIdioma } from '@clover/ui-web';
import { textoCerrada, type EtapaRifa } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { enMayuscula, nombreCorto } from '../../f5/combo';
import { DibujoPremio } from '../../f5/combo-piezas';
import { estaEnVivo } from '../../vivo/bloque';
import { nombreSorteo } from '../comunes';
import { PestanaCompartir } from '../compartir';
import type { EstadoMapa } from '../mapa-numeros';
import type { GarantiaRifa } from '../panel-dialogos';
import { MinimaPanel, promedioCompra } from '../panel-partes';
import { textoBoletos } from '../panel-piezas';
import type { CifrasPanel } from '../panel-resumen';
import { CompradoresCelular, TodosLosCompradores, type Personas } from './compradores';
import { HojaComo } from './ganador';
import { BuscarNumero, HojaNumero, NumerosCelular, TramoCelular, VerComoLista } from './numeros';
import { CifraApp, DockApp, EncabezadoRifaApp, EnlaceApp, EstadoApp, FilaApp, GrupoApp, HojaApp, PastillaEnlaceApp, ProgresoApp, SeccionApp, sinCorte, SinRedApp, TarjetaApp } from './piezas';

export const SIN_AUTORIZACION = 'Esta rifa no tiene todavía autorización de operador.';

/** Las garantías con las palabras de la app. Cada una sale solo si los datos de la rifa la sostienen. */
export function garantiasApp(rifa: Rifa, rifador: Rifador, reglas: ReglasRifa): GarantiaRifa[] {
  const paso = (...estados: string[]) => [...rifa.linea].reverse().find((h) => estados.includes(h.estado));
  const aprobada = paso('Aprobada', 'Autorizada');
  const pruebas = rifa.evidencias.filter((e) => e.id !== 'propiedad');
  const filas: GarantiaRifa[] = [];
  if (rifador.verificado) filas.push({ icono: 'perfil', titulo: 'Rifador verificado', detalle: `${rifador.nombre}${rifador.nit ? ` · NIT ${rifador.nit}` : ''}` });
  if (rifa.autorizacion || aprobada || (pruebas.length > 0 && pruebas.every((e) => e.estado === 'Aprobada'))) {
    const cuando = aprobada ? ` · ${formatearFecha(aprobada.fecha)}` : '';
    filas.push(rifa.combo ? { icono: 'premio', titulo: `Los ${rifa.combo.premios.length} premios verificados`, detalle: `Uno por uno${cuando}` } : { icono: 'premio', titulo: 'Premio verificado', detalle: `Clover revisó sus documentos${cuando}` });
  }
  if (rifa.autorizacion) {
    const autorizada = paso('Autorizada');
    filas.push({ icono: 'autorizacion', titulo: `Autorización ${rifa.autorizacion}`, detalle: autorizada ? `Autorizada el ${formatearFecha(autorizada.fecha)}` : 'Autorizada' });
  }
  // Sin la firma del respaldo no se puede publicar: una verificada que salió a la venta lo tiene activo.
  if (rifa.nivelGarantias === 'verificada' && paso('En venta')) filas.push({ icono: 'poliza', titulo: 'Entrega respaldada por Clover', detalle: rifa.estado === 'Liquidada' ? 'Cerrado' : 'Respondemos si no se entrega' });
  if (rifa.poliza?.vigente) filas.push({ icono: 'poliza', titulo: 'Póliza vigente', detalle: [rifa.poliza.numero, rifa.poliza.modo === 'aliada' ? 'Aseguradora aliada' : 'Póliza propia'].filter(Boolean).join(' · ') });
  if (rifa.autorizacion && rifa.comprobanteDerechos) {
    const derechos = rifa.derechosPagados ?? calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes, polizaPropia: rifa.poliza?.modo === 'propia' }).derechos;
    filas.push({ icono: 'derechos-pagados', titulo: 'Derechos pagados', detalle: `${formatearPesos(derechos)} · N.º ${rifa.comprobanteDerechos.replace(/^(Comprobante\s*)?N\.º\s*/, '')}` });
  }
  return filas;
}

/** Lo que dice la rifa arriba: «desde 5», «últimos 3» o «sin mínimo». */
export function estadoMinima(minima: Pick<CompraMinima, 'cantidad'> | undefined, disponibles: number): string | null {
  if (!minima) return null;
  if (minima.cantidad < 2) return 'sin mínimo';
  return disponibles > 0 && disponibles < minima.cantidad ? `últimos ${formatearCantidad(disponibles)}` : `desde ${formatearCantidad(minima.cantidad)}`;
}

/** «634 de 640 sellados». */
export const textoSellados = (s: Pick<SelloBoletos, 'sellados' | 'vendidos'>) => `${formatearCantidad(s.sellados)} de ${formatearCantidad(s.vendidos)} sellados`;
/** «2 boletos con sello demorado». */
export const textoDemorados = (n: number) => `${textoBoletos(n)} con sello demorado`;

type Pestana = 'resumen' | 'numeros' | 'compradores' | 'compartir' | 'donde';
const NOMBRES = { resumen: 'Resumen', numeros: 'Números', compradores: 'Compradores', compartir: 'Compartir' } as const;

export interface PropsPanelCelular {
  rifa: Rifa;
  rifador: Rifador;
  reglas: ReglasRifa;
  tamano: TamanoRifa;
  ventas: ResumenVentas;
  cifras: CifrasPanel;
  compradores: number;
  compras: number | undefined;
  sinVentas: boolean;
  etapa: EtapaRifa;
  hoy: string;
  /** «09:41». */
  hora: string;
  /** La última actualización falló: se ven los últimos datos buenos. */
  viejo: boolean;
  cierre: string | undefined;
  resultado: ResultadoSorteo | null;
  entrega: Entrega | null;
  liquidacion: Liquidacion | null;
  sello: SelloBoletos | null;
  vivo: VivoDeRifa | null;
  garantias: readonly GarantiaRifa[];
  conversaciones: readonly Conversacion[];
  canal: string;
  rutas: Record<'resumen' | 'numeros' | 'compradores' | 'compartir' | 'regalos' | 'entrega' | 'pago', string>;
  rutaSorteo: string;
  pestana: Pestana;
  variante: string;
  m: EstadoMapa;
  /** Hojas y avisos que ya arma el panel. */
  capas: ReactNode;
  alAvisar: (texto: string) => void;
  alCopiar: () => void;
  alActualizar: () => void;
  alCambiarMinima: (m: CompraMinima | undefined) => void;
  alVerComprobantes: () => void;
  alVerReporte: () => void;
}

export function PanelCelular(p: PropsPanelCelular) {
  const { rifa, etapa, pestana, m, rutas, cifras } = p;
  const { t } = useIdioma();
  const router = useRouter();
  const [vista, setVista] = useState<'buscar' | 'compradores' | null>(null);
  const [hoja, setHoja] = useState<'menu' | 'como' | null>(null);
  const enVenta = etapa === 'venta';
  const cerrado = etapa === 'cerrada' || etapa === 'terminada';
  const personas: Personas = { rifaId: rifa.id, total: p.compradores, vendidos: cifras.vendidos, hoy: p.hoy };
  const marco = { activo: 'rifas', sinBarra: 'celular' } as const;
  const numero = <HojaNumero m={m} reglas={p.reglas} conversaciones={p.conversaciones} alCerrar={() => m.setDetalle(null)} alCompartir={enVenta ? () => (m.setDetalle(null), router.push(rutas.compartir, { scroll: false })) : undefined} />;
  const menu = (
    <BotonIcono icono="mas-opciones" etiqueta={t('Más opciones')} variante="relleno" aria-haspopup="dialog" onClick={() => setHoja('menu')} />
  );
  const hojaMenu = hoja === 'menu' ? <Menu {...p} alCerrar={() => setHoja(null)} /> : null;

  if (etapa === 'antes')
    return (
      <Marco {...marco} celular={{ atras: '/rifas', acciones: menu }} claseContenido="rwa rwa--14" capas={<>{p.capas}{hojaMenu}</>}>
        <EncabezadoRifaApp rifa={rifa} titulo="h1" estado={rifa.estado} />
        <EstadoApp icono="reloj" titulo="Tu rifa aún no está en venta" texto="Cuando la publiques, aquí ves lo que vendes, tus números y tus compradores." acciones={<Link className="cl-btn" href={`${rutas.resumen}/revision`}>{t('Ver en qué va')}</Link>} />
      </Marco>
    );

  // Lo que se abre encima del panel sin cambiar de página.
  if (pestana === 'numeros' && vista === 'buscar')
    return (
      <Marco {...marco} celular={{ titulo: t('Números'), atras: () => setVista(null) }} claseContenido="rwa rwa--8">
        <h1 className="cl-solo-lector">{t('Buscar un número')}</h1>
        <BuscarNumero m={m} alEncontrar={() => setVista(null)} />
      </Marco>
    );
  if (pestana === 'numeros' && m.camino.length > 0)
    return (
      <Marco {...marco} celular={{ titulo: t('Números'), atras: m.volver ?? rutas.numeros, acciones: <VerComoLista m={m} /> }} claseContenido="rwa rwa--16 rwa-eltramo" capas={numero}>
        <h1 className="cl-solo-lector">{t('Números')}</h1>
        <TramoCelular m={m} />
      </Marco>
    );
  if (pestana === 'compradores' && vista === 'compradores')
    return (
      <Marco {...marco} celular={{ titulo: t('Compradores'), atras: () => setVista(null) }} claseContenido="rwa rwa--14">
        <h1 className="cl-solo-lector">{t('Compradores')}</h1>
        <TodosLosCompradores personas={personas} />
      </Marco>
    );

  const compartir = (
    <Link className="cl-btn cl-btn--compra" href={rutas.compartir} scroll={false}>
      <Icono nombre="compartir" tamano={20} />
      {t('Compartir')}
    </Link>
  );
  if (pestana === 'donde')
    return (
      <Marco {...marco} celular={{ titulo: t('Dónde se vende'), atras: rutas.resumen }} claseContenido="rwa rwa--14" capas={p.capas}>
        <h1 className="cl-solo-lector">{t('Dónde se vende')}</h1>
        <Donde rifa={rifa} ventas={p.sinVentas ? null : p.ventas} />
        {enVenta ? <DockApp>{compartir}</DockApp> : null}
      </Marco>
    );

  const estado = etapa === 'terminada' ? 'Terminada' : etapa === 'cerrada' ? textoCerrada(rifa.estado) : rifa.estado;
  const mas = cerrado ? null : rifa.combo ? `${rifa.combo.premios.length} premios` : estadoMinima(rifa.compraMinima, cifras.disponibles);
  const pestanas = (['resumen', 'numeros', 'compradores', 'compartir'] as const).filter((x) => x !== 'compartir' || enVenta);
  const sinCompradores = pestana === 'compradores' && p.compradores === 0;
  return (
    <Marco
      {...marco}
      celular={{ atras: '/rifas', acciones: menu }}
      claseContenido="rwa rwa--14"
      capas={
        <>
          {p.capas}
          {numero}
          {hojaMenu}
          {hoja === 'como' ? <HojaComo rifa={rifa} tamano={p.tamano} alCerrar={() => setHoja(null)} /> : null}
        </>
      }
    >
      <EncabezadoRifaApp rifa={rifa} titulo="h1" tono={etapa === 'terminada' ? 'trebol' : 'pino'} estado={[estado, mas].filter((x): x is string => Boolean(x)).map(t).join(' · ')} />
      {pestana === 'resumen' ? <Arriba {...p} /> : null}
      <nav className="rwa-tabs" aria-label={t('Partes de la rifa')}>
        {pestanas.map((x) => (
          <Link key={x} href={rutas[x]} scroll={false} {...(x === pestana ? { 'aria-current': 'page' as const } : {})}>
            {t(NOMBRES[x])}
          </Link>
        ))}
      </nav>
      {pestana === 'resumen' ? (
        <Resumen {...p} alComo={() => setHoja('como')} />
      ) : pestana === 'numeros' ? (
        <NumerosCelular m={m} totales={cifras} alBuscar={() => setVista('buscar')} />
      ) : pestana === 'compradores' ? (
        <CompradoresCelular personas={personas} alCopiar={enVenta ? p.alCopiar : undefined} alVerTodos={() => setVista('compradores')} />
      ) : (
        <PestanaCompartir rifa={rifa} rifador={p.rifador} tamano={p.tamano} alAvisar={p.alAvisar} />
      )}
      {pestana === 'compartir' || etapa === 'terminada' || sinCompradores ? null : (
        <DockApp>
          {enVenta ? (
            compartir
          ) : (
            <Link className="cl-btn" href={p.rutaSorteo}>
              <Icono nombre="boleto" tamano={20} />
              {t('Ver el sorteo')}
            </Link>
          )}
        </DockApp>
      )}
    </Marco>
  );
}

// ---------------------------------------------------------------- el recaudo, o el estreno

function Arriba({ rifa, cifras, etapa, hora, viejo, cierre, entrega, sinVentas, alCopiar, alActualizar }: PropsPanelCelular) {
  const { t } = useIdioma();
  if (sinVentas && etapa === 'venta')
    return (
      <Bloque tono="menta" className="rwa-bloque rwa-estreno">
        <h2>{t('Tu rifa ya está en venta')}</h2>
        <p className="rwa-fuerte is-verde">{t('Comparte el enlace para que lleguen los primeros compradores.')}</p>
        <PastillaEnlaceApp enlace={rifa.enlace} alCopiar={alCopiar} />
      </Bloque>
    );
  const cerrado = etapa !== 'venta';
  // Falta por vender: nunca dice 100 %.
  const pct = Math.min(cifras.vendidos < rifa.boletos ? 99 : 100, Math.round((cifras.vendidos * 100) / rifa.boletos));
  const vendidosDe = `${formatearCantidad(cifras.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`;
  const plata = t(formatearPesos(cifras.recaudo));
  const sinVender = rifa.boletos - cifras.vendidos;
  const cuando = etapa === 'terminada' ? 'Final' : cerrado ? (cierre ? `${formatearFecha(cierre).slice(0, 5)} · ${formatearHora(cierre)}` : '') : hora;
  const pie =
    etapa === 'terminada'
      ? entrega?.fecha ? `Premio entregado el ${formatearFecha(entrega.fecha)}` : 'Premio entregado'
      : cerrado
        ? sinVender > 0 ? `${textoBoletos(sinVender)} sin vender no participan` : 'Vendiste todos los boletos'
        : `Hoy: ${textoBoletos(cifras.hoy.boletos)} · ${formatearPesos(cifras.hoy.recaudo)}`;
  return (
    <>
      {viejo ? <SinRedApp texto={`No pudimos actualizar. Estos son los datos de las ${hora}.`} alReintentar={alActualizar} /> : null}
      <Bloque tono="pino" className="rwa-bloque rwa-recaudo" aria-label={t('Ventas')}>
        <p className="rwa-entre rwa-pief is-menta">
          <span>{t(cerrado ? 'Recaudo final' : 'Recaudo')}</span>
          <span className="rwa-recaudo__hora" aria-live="polite">{t(cuando)}</span>
        </p>
        <CifraApp valor={plata} />
        <ProgresoApp fina valor={pct} etiqueta={`${pct} % vendido: ${vendidosDe}`} />
        <p className="rwa-entre">
          <span className="rwa-pief">{t(vendidosDe)}</span>
          <span className="rwa-dato">{pct} %</span>
        </p>
        <p className="rwa-recaudo__pie rwa-pief is-menta">{t(pie)}</p>
      </Bloque>
    </>
  );
}

// ---------------------------------------------------------------- Resumen

function Cuenta({ nombre, valor }: { nombre: string; valor: string }) {
  const { t } = useIdioma();
  return (
    <TarjetaApp className="rwa-cuenta">
      <dt className="rwa-pief">{t(nombre)}</dt>
      <dd>{valor}</dd>
    </TarjetaApp>
  );
}

function Resumen(p: PropsPanelCelular & { alComo: () => void }) {
  const { rifa, reglas, cifras, etapa, sinVentas, compras, resultado, entrega, liquidacion, sello, rutas, garantias } = p;
  const { t } = useIdioma();
  const enVenta = etapa === 'venta';
  const azar = rifa.tipoSorteo === 'aleatorio';
  const sorteo = azar ? 'Número al azar en vivo' : nombreSorteo(rifa);
  const min = reglas.reservaMinutos;
  const conMinima = enVenta && Boolean(rifa.compraMinima);
  const filaSorteo = (
    <FilaApp
      key="sorteo"
      icono={azar ? 'azar' : 'boleto'}
      titulo={enVenta ? 'Sorteo' : 'El sorteo'}
      detalle={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo} · ${sorteo}`}
      {...(enVenta && !azar ? { alTocar: p.alComo } : { href: p.rutaSorteo })}
    />
  );
  const filaSello = sello ? (
    <FilaApp
      key="sello"
      icono="candado"
      titulo="Sello de tus boletos"
      detalle={sinVentas ? 'Se sellan solos cuando empieces a vender' : sello.demorados > 0 ? `${textoSellados(sello)}. ${textoDemorados(sello.demorados)}: Clover los reintenta solo.` : textoSellados(sello)}
      href={`${rutas.resumen}/sello`}
    />
  ) : null;
  return (
    <>
      {enVenta ? (
        <div className="rwa-cuentas">
          {conMinima && !sinVentas && compras !== undefined ? (
            <dl>
              <Cuenta nombre="Compras" valor={formatearCantidad(compras)} />
              <Cuenta nombre="Boletos por compra" valor={promedioCompra(cifras.vendidos, compras)} />
            </dl>
          ) : (
            <>
              <dl>
                <Cuenta nombre="Reservados" valor={formatearCantidad(cifras.reservados)} />
                <Cuenta nombre="Disponibles" valor={formatearCantidad(cifras.disponibles)} />
              </dl>
              <p className="rwa-pie is-2">{t(min ? `Un reservado vuelve a quedar disponible si no se paga en ${min} minutos.` : 'Un reservado vuelve a quedar disponible si no se paga a tiempo.')}</p>
            </>
          )}
        </div>
      ) : null}
      {conMinima ? <MinimaPanel key={p.variante} rifa={rifa} disponibles={cifras.disponibles} vista={p.variante} alAvisar={p.alAvisar} alCambiar={p.alCambiarMinima} /> : null}
      {enVenta && !sinVentas ? <QueAtrae rifa={rifa} porPremio={p.ventas.porPremio} /> : null}
      {etapa === 'terminada' ? (
        <GrupoApp etiqueta={t('Partes de la rifa')}>
          <FilaApp icono="boleto" titulo="Sorteo" detalle={resultado ? `Ganó el ${numeroBoleto(resultado.boletoGanador, p.tamano.cifras)}` : sorteo} href={p.rutaSorteo} />
          <FilaApp icono="premio" titulo="Entrega" detalle={[entrega?.fecha ? formatearFecha(entrega.fecha) : null, resultado?.ganador?.nombre].filter(Boolean).join(' · ') || 'Premio entregado'} href={rutas.entrega} />
          <FilaApp icono="banco" titulo="Liquidación" detalle={liquidacion ? sinCorte(`Te desembolsamos ${formatearPesos(liquidacion.desembolso)}`) : 'Mira tu liquidación'} href={rutas.pago} />
        </GrupoApp>
      ) : (
        <SeccionApp {...(enVenta ? { titulo: 'Lo que viene' } : {})} arriba={enVenta ? 12 : 0}>
          <GrupoApp>
            {enVenta ? <FilaApp icono="ubicacion" titulo="Dónde se vende" detalle={textoLugar(rifa.lugar)} href={`${rutas.resumen}?pestana=donde`} /> : null}
            {enVenta && p.cierre ? <FilaApp icono="reloj" titulo="Cierran las ventas" detalle={`${formatearFecha(p.cierre)} · ${formatearHora(p.cierre)}${reglas.cierreVentas?.regla === 'dia_habil_anterior' ? ', el día hábil anterior al sorteo' : ''}`} /> : null}
            {filaSorteo}
            {filaSello}
          </GrupoApp>
        </SeccionApp>
      )}
      <SeccionApp titulo={garantias.length === 5 ? '5 garantías' : 'Garantías'} {...(garantias.length ? { accion: <EnlaceApp alTocar={p.alVerComprobantes}>Ver los comprobantes</EnlaceApp> } : {})}>
        <GrupoApp>
          {garantias.map((g) => (
            <FilaApp key={g.titulo} icono={g.icono} titulo={g.titulo} detalle={sinCorte(g.detalle)} alTocar={p.alVerComprobantes} />
          ))}
          <div className="rwa-alpie rwa-pie">
            {rifa.autorizacion ? null : <p>{t(SIN_AUTORIZACION)}</p>}
            <p className="is-gris">{t('Tus compradores ven este mismo sello en la ficha y en su boleto.')}</p>
          </div>
        </GrupoApp>
      </SeccionApp>
    </>
  );
}

// ---------------------------------------------------------------- barras: qué premio atrae y desde dónde compran

function Barra({ nombre, valor, parte }: { nombre: string; valor: string; parte: number }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-barra">
      <p className="rwa-entre">
        <span className="rwa-pief">{t(nombre)}</span>
        <span className="rwa-dato">{valor}</span>
      </p>
      <ProgresoApp fina valor={Math.max(1, Math.round(parte * 100))} />
    </div>
  );
}

function QueAtrae({ rifa, porPremio }: { rifa: Rifa; porPremio: ResumenVentas['porPremio'] }) {
  const { t } = useIdioma();
  const filas = (porPremio ?? []).flatMap((x) => {
    const premio = rifa.combo?.premios.find((y) => y.id === x.premioId);
    return premio ? [{ premio, porcentaje: x.porcentaje }] : [];
  });
  if (!filas.length) return null;
  return (
    <SeccionApp titulo="Qué premio atrae más" {...(rifa.premio.tieneVideo ? { accion: <EnlaceApp href="/videos">Ver el video</EnlaceApp> } : {})}>
      <TarjetaApp className="rwa-tarjeta--14">
        {filas.map(({ premio, porcentaje }) => (
          <div key={premio.id} className="rwa-atrae">
            <DibujoPremio premio={premio} className="rwa-mini40" />
            <Barra nombre={enMayuscula(nombreCorto(premio))} valor={`${formatearCantidad(porcentaje)} %`} parte={porcentaje / 100} />
          </div>
        ))}
        <p className="rwa-pie is-2">{t('Por qué premio llegaron quienes compraron.')}</p>
      </TarjetaApp>
    </SeccionApp>
  );
}

function Donde({ rifa, ventas }: { rifa: Rifa; ventas: ResumenVentas | null }) {
  const { t } = useIdioma();
  const pais = !rifa.lugar || rifa.lugar.tipo === 'pais';
  const lugares = (ventas?.porDepartamento ?? []).filter((x) => x.boletos > 0);
  const total = lugares.reduce((s, x) => s + x.boletos, 0);
  return (
    <>
      <EncabezadoRifaApp rifa={rifa} />
      <Bloque tono="pino" className="rwa-bloque rwa-lugar">
        <p className="rwa-pief is-menta">{t('Se vende en')}</p>
        <h2>{t(textoLugar(rifa.lugar))}</h2>
        <p className="rwa-pief">{t(`La compran ${quienesCompran(rifa.lugar).replace(/^Q/, 'q')}.${rifa.nivelGarantias === 'verificada' ? '' : ` Le corresponde autorizarla a ${quienAutoriza(rifa.lugar)}.`}`)}</p>
      </Bloque>
      {total ? (
        <SeccionApp titulo="Desde dónde compran">
          <TarjetaApp className="rwa-tarjeta--14">
            {lugares.map((x) => (
              <Barra key={x.nombre} nombre={x.nombre} valor={formatearCantidad(x.boletos)} parte={x.boletos / total} />
            ))}
          </TarjetaApp>
          <p className="rwa-pie is-2">{t('Son boletos por departamento. No ves la ubicación de ninguna persona.')}</p>
        </SeccionApp>
      ) : null}
      <GrupoApp>
        <FilaApp icono="candado" titulo="Ya no se puede cambiar" detalle="Quedó fijo al publicar. Para vender en otro lugar, crea otra rifa." />
        <FilaApp icono="compartir" titulo="Si la compartes por fuera" detalle={`Quien esté en otro ${pais ? 'país' : 'lugar'} la ve, pero no la puede comprar.`} />
      </GrupoApp>
    </>
  );
}

// ---------------------------------------------------------------- «Esta rifa»

/** Lo de la app y, seguido, lo que solo tiene la web: salir en vivo, subir un video, el respaldo y las respuestas automáticas. */
function Menu({ rifa, vivo, etapa, canal, rutas, sello, alCerrar, alVerReporte }: PropsPanelCelular & { alCerrar: () => void }) {
  const vivir = `${rutas.resumen}/en-vivo`;
  const ya = estaEnVivo(vivo);
  return (
    <HojaApp titulo="Esta rifa" alCerrar={alCerrar}>
      <GrupoApp suelta>
        <FilaApp icono="ojo" titulo="Ver la ficha pública" href={`${rutas.resumen}/revision?estado=previa`} />
        <FilaApp icono="canal" titulo="Canal de la rifa" href={canal} />
        <FilaApp icono="mensajes" titulo="Preguntas" href="/preguntas" />
        <FilaApp icono="regalo" titulo="Regalos" detalle="Para quienes ya compraron" href={rutas.regalos} />
        {etapa === 'venta' ? <FilaApp icono="ubicacion" titulo="Dónde se vende" detalle={textoLugar(rifa.lugar)} href={`${rutas.resumen}?pestana=donde`} /> : null}
        {vivo ? ya || vivo.puede ? <FilaApp icono="camara" titulo={ya ? 'Volver a tu en vivo' : 'Salir en vivo'} href={vivir} /> : <FilaApp icono="camara" titulo="Salir en vivo" detalle={vivo.porQueNo?.texto ?? 'Ahora no puedes salir en vivo'} /> : null}
        {vivo?.puede && !ya ? <FilaApp icono="fecha" titulo={vivo.programadoPara ? 'Cambiar el día o la hora del en vivo' : 'Programar un en vivo'} {...(vivo.programadoPara ? { detalle: `${formatearFecha(vivo.programadoPara)} · ${formatearHora(vivo.programadoPara)}` } : {})} href={`${vivir}/programar`} /> : null}
        {vivo?.ultimo && !ya ? <FilaApp icono="historial" titulo="Cómo te fue en tu último en vivo" href={`${vivir}?ver=ultimo`} /> : null}
        {etapa === 'venta' ? <FilaApp icono="video" titulo="Subir video" href="/videos/nuevo" /> : null}
        {rifa.nivelGarantias === 'verificada' && etapa !== 'antes' ? <FilaApp icono="poliza" titulo="Respaldo de entrega" href={`${rutas.resumen}/respaldo`} /> : null}
        {etapa === 'terminada' && sello ? <FilaApp icono="candado" titulo="Sello de tus boletos" detalle={textoSellados(sello)} href={`${rutas.resumen}/sello`} /> : null}
        <FilaApp icono="automatica" titulo="Respuestas automáticas" href="/respuestas-automaticas" />
        {etapa === 'antes' ? null : <FilaApp icono="descargar" titulo="Reporte de ventas" alTocar={() => (alCerrar(), alVerReporte())} />}
        <FilaApp icono="info" titulo="Ayuda con esta rifa" href="/historial?seccion=soporte" />
      </GrupoApp>
    </HojaApp>
  );
}

