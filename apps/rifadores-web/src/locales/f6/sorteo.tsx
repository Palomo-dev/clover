'use client';

/**
 * R15 · Sorteo con lotería: el conteo hasta el sorteo, la confirmación del resultado, quién ganó y su verificación.
 * Tableros: SorteoCerradas, Esperando, Resultado, Verificando, Verificado, Rechazada, SinVender y sus diálogos.
 * Si la rifa sortea con número al azar, la pantalla es el día del sorteo (`dia-sorteo.tsx`).
 *
 * `?estado=` para revisar: cerradas, esperando, resultado, verificando, verificado, rechazada, sin-vender, sin-red, cargando, error.
 * Las horas y la cédula de la escena (`datos-locales.ts`) solo salen con los datos de ejemplo.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  boletoGanador,
  explicarGanador,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  numeroBoleto,
  sumarDias,
  tamanoDe,
  type BloqueNumeros,
  type Conversacion,
  type DiaSorteo,
  type EstadoNumero,
  type ReglasRifa,
  type ResultadoSorteo,
  type Rifa,
  type SelloBoletos,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { DIA_SORTEO_EN_VIVO, DIA_SORTEO_GANADOR, DIA_SORTEO_SIN_VENDER } from '@clover/datos-rifadores/ejemplo';
import { Bloque, Boton, CuadriculaNumeros, Icono, LeyendaNumeros, Selector } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, AvisoSinRed, Dialogo, EstadoCentrado, horaAhora, useCelular, useUltimos } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { HojaComo } from './celular/ganador';
import { MarcoEsperaApp, MarcoRifaApp } from './celular/marco-rifa';
import { FilaApp, FilasDatoApp, GrupoApp, HojaApp } from './celular/piezas';
import { SorteoCelular } from './celular/sorteo';
import { nombreParcial, razonCierre, rutaConversacion, textoPlazoReclamo, useRifaId } from './comunes';
import { HORA_ESCENA, RESULTADO_ESCENA } from './datos-locales';
import { DiaDelSorteo } from './dia-sorteo';
import { bloqueDe, estadoNorma, rangoBloque, rangoEnTexto, TAMANO_TRAMO, tramoDe, type EstadoNorma } from './mapa';
import { bajarPdf } from './pdf';
import {
  ahoraEnColombia,
  Acciones,
  CargandoRifa,
  CifrasPremio,
  Datos,
  diaDe,
  DialogoComo,
  ErrorRifa,
  fechaYHora,
  Fila,
  Filas,
  Ganador,
  LineaPasos,
  MarcoRifa,
  partirPremio,
  plural,
  textoCuentan,
  textoFalta,
  useAhora,
  type PasoLinea,
} from './piezas-sorteo';
import { NumeroSuelto, ProponerFecha, SolicitudEnviada, type Propuesta } from './proponer-fecha';

interface DatosSorteo {
  rifa: Rifa;
  resultado: ResultadoSorteo | null;
  reglas: ReglasRifa;
  tamano: TamanoRifa;
  bloques: BloqueNumeros[];
  conversaciones: Conversacion[];
  sello: SelloBoletos | null;
}

type CargaSorteo = { hora: string } & (({ tipo: 'loteria' } & DatosSorteo) | { tipo: 'aleatorio'; rifa: Rifa; dia: DiaSorteo | null; reglas: ReglasRifa | null; conversaciones: Conversacion[] });

/** Datos de ejemplo de cada estado del día del sorteo, para revisar por URL. */
const DIA_POR_VARIANTE: Record<string, DiaSorteo> = { 'en-vivo': DIA_SORTEO_EN_VIVO, 'en-vivo-sin-red': DIA_SORTEO_EN_VIVO, ganador: DIA_SORTEO_GANADOR, 'sin-vender': DIA_SORTEO_SIN_VENDER, 'sin-vender-error': { ...DIA_SORTEO_SIN_VENDER, reprogramacion: undefined } as DiaSorteo };

type Fase = 'abiertas' | 'cerradas' | 'esperando' | 'resultado' | 'verificando' | 'verificado' | 'rechazada' | 'sin-vender';
const FASES: readonly string[] = ['abiertas', 'cerradas', 'esperando', 'resultado', 'verificando', 'verificado', 'rechazada', 'sin-vender'];

export function SorteoResultado() {
  const id = useRifaId();
  const variante = useVariante();
  const carga = useDatos<CargaSorteo>(async (r) => {
    // Lo de la lotería se pide a la vez que la rifa; si la rifa sortea con número al azar, no se usa.
    const conversaciones = r.listarConversaciones();
    const resto = Promise.all([r.obtenerResultado(id), r.obtenerReglas(), r.obtenerBloques(id), conversaciones, r.obtenerSello(id).catch(() => null)]);
    resto.catch(() => undefined);
    const rifa = await r.obtenerRifa(id);
    if (rifa.tipoSorteo === 'aleatorio') {
      const [dia, reglas, c] = await Promise.all([r.obtenerDiaSorteo(id), r.obtenerReglas().catch(() => null), conversaciones.catch(() => [])]);
      return { tipo: 'aleatorio', rifa, dia, reglas, conversaciones: c, hora: horaAhora() };
    }
    const [resultado, reglas, bloques, c, sello] = await resto;
    return { tipo: 'loteria', rifa, resultado, reglas, tamano: tamanoDe(rifa.boletos, reglas.tamanos), bloques, conversaciones: c, sello, hora: horaAhora() };
  }, [id]);
  const { datos, viejo } = useUltimos(carga);
  const celular = useCelular();
  const fallo = variante === 'error' || (carga.estado === 'error' && !datos);

  if (celular && (fallo || variante === 'cargando' || !datos)) {
    // Mientras no llega la rifa no se sabe si sortea con lotería: el aviso sirve para las dos.
    return <MarcoEsperaApp id={id} titulo="Sorteo" error={fallo ? 'No pudimos cargar el resultado' : undefined} alReintentar={carga.recargar} cargando="Cargando el sorteo" bloque={240} />;
  }
  if (fallo) {
    return <ErrorRifa id={id} tituloCelular="Sorteo" titulo="No pudimos cargar el sorteo" alReintentar={carga.recargar} />;
  }
  if (variante === 'cargando' || !datos) return <CargandoRifa id={id} titulo="Sorteo" etiqueta="Cargando el sorteo" />;

  const sinRed = viejo || variante.endsWith('sin-red');
  if (datos.tipo === 'aleatorio') {
    return (
      <DiaDelSorteo
        key={variante}
        rifa={datos.rifa}
        dia={DIA_POR_VARIANTE[variante] ?? datos.dia}
        reglas={datos.reglas}
        canal={rutaDelCanal(datos.conversaciones, id)}
        sinRed={sinRed ? datos.hora : null}
        recargar={carga.recargar}
        fijo={variante in DIA_POR_VARIANTE}
      />
    );
  }
  return <ConLoteria key={variante} d={datos} variante={variante} sinRed={sinRed ? datos.hora : null} recargar={carga.recargar} />;
}

function rutaDelCanal(conversaciones: readonly Conversacion[], id: string): string {
  return rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === id);
}

/** En qué va el sorteo, según lo que ya se sabe del resultado. */
function faseDe({ rifa, resultado }: DatosSorteo, ahora: number): Fase {
  if (resultado) {
    if (!resultado.vendido) return 'sin-vender';
    const ge = resultado.ganadorEntrega;
    if (!ge) return resultado.ganador?.verificado ? 'verificado' : 'resultado';
    if (ge.verificacionIdentidad === 'verificada') return 'verificado';
    if (ge.verificacionIdentidad === 'rechazada') return 'rechazada';
    const mirando = resultado.lineaGanador?.some((p) => p.paso === 'verificando_identidad' && p.estado !== 'pendiente');
    return mirando ? 'verificando' : 'resultado';
  }
  if (!['Ventas cerradas', 'Sorteada', 'Ganador no vendido'].includes(rifa.estado)) return 'abiertas';
  return ahora >= Date.parse(`${rifa.fechaSorteo}T${rifa.horaSorteo}:00-05:00`) ? 'esperando' : 'cerradas';
}

type Hoja = 'reporte' | 'como' | 'evidencia' | 'numeros' | null;

function ConLoteria({ d, variante, sinRed, recargar }: { d: DatosSorteo; variante: string; sinRed: string | null; recargar: () => void }) {
  const { rifa, resultado, tamano, reglas, conversaciones } = d;
  const escena = useRepositorio().origen === 'ejemplo';
  const celular = useCelular();
  const ahora = useAhora(escena ? `${rifa.fechaSorteo}T${HORA_ESCENA}:00-05:00` : undefined);
  const fase: Fase = variante === 'sin-red' ? 'cerradas' : FASES.includes(variante) ? (variante as Fase) : faseDe(d, ahora);
  const [hoja, setHoja] = useState<Hoja>(null);
  const [aviso, setAviso] = useState('');
  const [proponiendo, setProponiendo] = useState(false);
  const [enviada, setEnviada] = useState<(Propuesta & { cuando: string }) | null>(null);
  const cerrar = useCallback(() => setHoja(null), []);
  const canal = rutaDelCanal(conversaciones, rifa.id);
  const vendidos = resultado?.vendidosAlCierre ?? rifa.vendidos;
  const conResultado = resultado && !['abiertas', 'cerradas', 'esperando'].includes(fase) ? resultado : null;
  const ctx: Contexto = { d, escena, ahora, fase, vendidos, canal, abrir: setHoja };

  const premio = conResultado ? { numero: conResultado.numeroPremioMayor, serie: conResultado.seriePremioMayor } : undefined;
  if (celular) {
    const visto = conResultado ? premioVistoDe(ctx, conResultado) : null;
    const capas = (
      <>
        {hoja === 'como' ? <HojaComo rifa={rifa} tamano={tamano} resultado={premio} alCerrar={cerrar} /> : null}
        <DialogoReporte abierto={hoja === 'reporte'} alCerrar={cerrar} ctx={ctx} avisar={setAviso} />
        {conResultado ? <DialogoEvidencia abierto={hoja === 'evidencia'} alCerrar={cerrar} ctx={ctx} resultado={conResultado} avisar={setAviso} /> : null}
        {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
      </>
    );
    if (conResultado && (enviada || proponiendo)) {
      return (
        <MarcoRifaApp rifa={rifa} atras={() => (setProponiendo(false), setEnviada(null))} capas={capas} aire={enviada ? 14 : 24}>
          {enviada ? (
            <SolicitudEnviada propuesta={enviada} motivo="Boleto sin vender" siguen={vendidos} enviada={enviada.cuando} canal={canal} autorizada={Boolean(rifa.autorizacion)} alVerComo={() => setHoja('como')} />
          ) : (
            <ProponerLoteria ctx={ctx} resultado={conResultado} reglas={reglas} alVolver={() => setProponiendo(false)} alEnviar={setEnviada} />
          )}
        </MarcoRifaApp>
      );
    }
    return (
      <SorteoCelular
        ctx={ctx}
        resultado={conResultado}
        visto={visto}
        pasos={conResultado ? pasosVerificacion(ctx, conResultado) : pasosReporte(ctx)}
        plazo={plazoParaReclamar(rifa, reglas)}
        sinRed={sinRed}
        recargar={recargar}
        capas={capas}
        alProponer={() => setProponiendo(true)}
      />
    );
  }
  return (
    <MarcoRifa
      rifa={rifa}
      activa="sorteo"
      canal={canal}
      {...(fase === 'abiertas' ? {} : { vendidos, etapa: rifa.estado === 'Liquidada' ? 'terminada' : 'cerrada' })}
      capas={
        <>
          <DialogoComo abierto={hoja === 'como'} alCerrar={cerrar} rifa={rifa} tamano={tamano} resultado={premio} />
          <DialogoReporte abierto={hoja === 'reporte'} alCerrar={cerrar} ctx={ctx} avisar={setAviso} />
          {conResultado ? <DialogoEvidencia abierto={hoja === 'evidencia'} alCerrar={cerrar} ctx={ctx} resultado={conResultado} avisar={setAviso} /> : null}
          {fase !== 'abiertas' ? <DialogoNumeros abierto={hoja === 'numeros'} alCerrar={cerrar} d={d} ganador={conResultado} /> : null}
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      {sinRed ? <AvisoSinRed hora={sinRed} texto="Es lo último que cargamos, a las" alReintentar={recargar} /> : null}
      {fase === 'abiertas' ? (
        <VentasAbiertas ctx={ctx} />
      ) : !conResultado ? (
        <AntesDelResultado ctx={ctx} />
      ) : enviada ? (
        <SolicitudEnviada
          propuesta={enviada}
          motivo="Boleto sin vender"
          siguen={vendidos}
          enviada={enviada.cuando}
          canal={canal}
          alVerComo={() => setHoja('como')}
        />
      ) : proponiendo ? (
        <ProponerLoteria ctx={ctx} resultado={conResultado} reglas={reglas} alVolver={() => setProponiendo(false)} alEnviar={setEnviada} />
      ) : (
        <ConResultado ctx={ctx} resultado={conResultado} alProponer={() => setProponiendo(true)} />
      )}
    </MarcoRifa>
  );
}

export interface Contexto {
  d: DatosSorteo;
  escena: boolean;
  ahora: number;
  fase: Fase;
  vendidos: number;
  canal: string;
  abrir: (h: Hoja) => void;
}

/** El instante en que cerraron las ventas: el del resultado o el de la rifa. La app no lo calcula. */
function cierreDe({ rifa, resultado }: DatosSorteo): string | undefined {
  return resultado?.ventasCerradas || rifa.cierreVentas || resultado?.cierreVentas || undefined;
}

// ---------------------------------------------------------------- todavía se vende

function VentasAbiertas({ ctx }: { ctx: Contexto }) {
  const { rifa, reglas } = ctx.d;
  const cierre = rifa.cierreVentas;
  const razon = razonCierre(reglas);
  return (
    <EstadoCentrado
      icono="reloj"
      nivel={2}
      titulo="Las ventas siguen abiertas"
      texto={`${cierre ? `Cierran el ${formatearFecha(cierre)} a las ${formatearHora(cierre)}${razon ? `, ${razon}` : ''}. ` : ''}El sorteo es el ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo} con la ${loteria(rifa.loteria).nombre}. Ese día lo sigues aquí.`}
      acciones={
        <>
          <Boton href={`/rifas/${encodeURIComponent(rifa.id)}`} comoEnlace={Link}>
            Ver la rifa
          </Boton>
          <Boton variante="secundario" onClick={() => ctx.abrir('como')}>
            Cómo se elige al ganador
          </Boton>
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- antes del resultado

function AntesDelResultado({ ctx }: { ctx: Contexto }) {
  const { d, ahora, fase, vendidos, canal, abrir } = ctx;
  const { rifa } = d;
  const lot = loteria(rifa.loteria).nombre;
  const sinVender = rifa.boletos - vendidos;
  const falta = textoFalta(Math.floor((Date.parse(`${rifa.fechaSorteo}T${rifa.horaSorteo}:00-05:00`) - ahora) / 1000));
  const hoy = diaDe(ahora) === rifa.fechaSorteo;
  return (
    <div className="rw-dos rw-dos--400">
      <div className="rw-dos__principal">
        {fase === 'esperando' ? (
          <>
            <Bloque tono="menta" role="status">
              <h2 className="rw-bloque-t">Estamos confirmando el resultado</h2>
              <p className="rw-bloque-p">La lotería ya jugó. Lo revisamos en dos fuentes de la lotería antes de publicarlo.</p>
            </Bloque>
            <Filas className="rw-aire-12">
              <Fila icono="documento" titulo={`Sitio web de la ${lot}`} detalle="Consultando…" />
              <Fila icono="reproducir" titulo={`Transmisión de la ${lot}`} detalle="Consultando…" />
            </Filas>
          </>
        ) : (
          <>
            <Bloque tono="pino" aria-label="Cuánto falta para el sorteo">
              <div className="rw-monto" role="timer" aria-live="off">
                <span>{falta ? 'El sorteo empieza en' : 'El sorteo'}</span>
                <b>{falta || 'Empieza ya'}</b>
                <span className="rw-monto__pie">
                  {hoy ? 'Hoy, ' : ''}
                  {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo} · {lot}
                </span>
              </div>
              <dl className="rw-pares">
                <div>
                  <dt>Vendidos</dt>
                  <dd>
                    {formatearCantidad(vendidos)} de {formatearCantidad(rifa.boletos)}
                  </dd>
                </div>
                <div>
                  <dt>Recaudo</dt>
                  <dd>{formatearPesos(vendidos * rifa.precio)}</dd>
                </div>
              </dl>
            </Bloque>
            <p className="rw-nota rw-aire-12">
              {sinVender > 0
                ? sinVender === 1
                  ? 'El boleto sin vender no participa en el sorteo.'
                  : `Los ${formatearCantidad(sinVender)} boletos sin vender no participan en el sorteo.`
                : 'Se vendieron todos: todos los boletos participan en el sorteo.'}
            </p>
          </>
        )}
      </div>
      <div className="rw-dos__lateral">
        <Reporte ctx={ctx} />
        <Filas className="rw-aire-24">
          <Fila icono="info" titulo="Cómo se elige al ganador" alPresionar={() => abrir('como')} />
          <Fila icono="boleto" titulo="Los números al cierre" detalle={`${formatearCantidad(vendidos)} vendidos, ${formatearCantidad(sinVender)} sin vender`} alPresionar={() => abrir('numeros')} />
          <Fila icono="canal" titulo="Escribir en el canal" detalle="Les llega a todos tus compradores" href={canal} />
        </Filas>
      </div>
    </div>
  );
}

/** «R-00142-0114»: el código de la lista en la escena. El servidor todavía no lo da. */
function codigoReporte(ctx: Contexto): string | null {
  const cierre = cierreDe(ctx.d);
  return ctx.escena && cierre ? `R-${ctx.d.rifa.id.replace(/\D/g, '')}-${cierre.slice(5, 7)}${cierre.slice(8, 10)}` : null;
}

/** La lista de boletos, desde que cerraron las ventas. Solo dice «sellada» si lo está. */
function pasosReporte(ctx: Contexto): PasoLinea[] {
  const { d, vendidos, escena } = ctx;
  const { rifa, sello } = d;
  const cierre = cierreDe(d);
  const sinVender = rifa.boletos - vendidos;
  const sellada = escena || (sello !== null && sello.vendidos > 0 && sello.sellados >= sello.vendidos);
  const codigo = codigoReporte(ctx);
  return [
    { titulo: 'Se cerraron las ventas', detalle: cierre ? fechaYHora(cierre) : razonCierre(d.reglas), estado: 'hecho' },
    { titulo: 'Se guardó la lista de boletos', detalle: `${formatearCantidad(vendidos)} vendidos, ${formatearCantidad(sinVender)} sin vender`, estado: 'hecho' },
    sellada
      ? { titulo: 'Se selló la lista', detalle: 'Nadie la puede cambiar', estado: 'hecho' }
      : { titulo: 'Estamos sellando la lista', detalle: sello ? `${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)} boletos` : 'Para que nadie la pueda cambiar', estado: 'actual' },
    { titulo: 'Lista publicada', detalle: codigo ? `Código ${codigo}` : undefined, estado: sellada ? 'hecho' : 'pendiente' },
  ];
}

function Reporte({ ctx }: { ctx: Contexto }) {
  const { vendidos, abrir } = ctx;
  return (
    <section aria-label="Reporte antes del sorteo">
      <h2 className="rw-h2">Reporte antes del sorteo</h2>
      <LineaPasos pasos={pasosReporte(ctx)} etiqueta="Reporte antes del sorteo" />
      <Filas className="rw-aire-12">
        <Fila icono="documento" titulo="Ver el reporte" detalle={`PDF · ${plural(vendidos, 'boleto', 'boletos')}`} alPresionar={() => abrir('reporte')} />
      </Filas>
    </section>
  );
}

function DialogoReporte({ abierto, alCerrar, ctx, avisar }: { abierto: boolean; alCerrar: () => void; ctx: Contexto; avisar: (t: string) => void }) {
  const { rifa } = ctx.d;
  const cierre = cierreDe(ctx.d);
  const codigo = codigoReporte(ctx);
  const filas = [
    ...(codigo ? [{ concepto: 'Código', valor: codigo }] : []),
    { concepto: 'Boletos vendidos', valor: formatearCantidad(ctx.vendidos) },
    { concepto: 'Sin vender', valor: formatearCantidad(rifa.boletos - ctx.vendidos) },
    ...(cierre ? [{ concepto: 'Cierre', valor: fechaYHora(cierre) }] : []),
  ];
  const quien = `Tú ves el alias y el boleto. Clover ${rifa.autorizacion ? 'y el operador reciben' : 'recibe'} además el nombre y el documento de cada comprador.`;
  const repo = useRepositorio();
  const bajar = async () => {
    alCerrar();
    const r = await descargar(repo, { clave: 'reporte_previo', rifaId: rifa.id }, () => bajarPdf(`reporte-${rifa.id}.pdf`, {
      titulo: 'Reporte antes del sorteo',
      renglones: [['Rifa', `${rifa.titulo} · ${rifa.id}`], ['Sorteo', `${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo} · ${loteria(rifa.loteria).nombre}`], ...filas.map((f) => [f.concepto, f.valor] as const), '', quien],
    }));
    avisar(r.ok ? 'Reporte descargado.' : r.mensaje);
  };
  const celular = useCelular();
  const boton = (
    <Boton icono="descargar" onClick={() => void bajar()}>
      Descargar PDF
    </Boton>
  );
  if (celular) {
    return abierto ? (
      <HojaApp titulo="Reporte antes del sorteo" alCerrar={alCerrar} acciones={boton}>
        <FilasDatoApp filas={filas} />
        <p className="rwa-pie is-2">{quien}</p>
      </HojaApp>
    ) : null;
  }
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Reporte antes del sorteo" ancho={600} pie={boton}>
      <Datos className="rw-filas rw-filas--gris" filas={filas} />
      <p className="rw-nota rw-aire-12">{quien}</p>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- con resultado

/** El premio mayor que se muestra, en partes, y el boleto que sale de él. */
function premioVistoDe({ d, fase, escena }: Contexto, resultado: ResultadoSorteo) {
  const premio = { numero: resultado.numeroPremioMayor, ...(resultado.seriePremioMayor ? { serie: resultado.seriePremioMayor } : {}) };
  // La variante «sin-vender» muestra el premio mayor de su tablero, no el del ganador de ejemplo.
  const visto = fase === 'sin-vender' && resultado.vendido && escena ? { ...premio, numero: '5315' } : premio;
  return { premio: visto, numero: visto.numero, partes: partirPremio(visto.numero, visto.serie, d.tamano), boleto: numeroBoleto(boletoGanador(visto, d.tamano), d.tamano.cifras) };
}

function ConResultado({ ctx, resultado, alProponer }: { ctx: Contexto; resultado: ResultadoSorteo; alProponer: () => void }) {
  const { d, escena, fase, vendidos, canal, abrir } = ctx;
  const { rifa, tamano, reglas } = d;
  const { premio: premioVisto, partes, boleto } = premioVistoDe(ctx, resultado);
  const lot = loteria(rifa.loteria).nombre;
  const g = resultado.ganador;
  const ge = resultado.ganadorEntrega;
  const nombre = ge?.nombreCompleto || g?.nombre || '';
  const parcial = ge?.nombrePublico || nombreParcial(nombre) || g?.alias || '';
  const ciudad = ge?.ciudad || g?.ciudad || 'Ciudad por confirmar';
  const avisado = ge ? Boolean(ge.notificado) : true;
  const explicacion = `${tamano.regla.tipo === 'ultimas-cifras' ? textoCuentan(partes) : explicarGanador(premioVisto, tamano)}${fase !== 'sin-vender' && avisado ? ' Clover ya le avisó al ganador.' : ''}`;
  const plazo = plazoParaReclamar(rifa, reglas);

  const tarjetaResultado = (conEvidencia: boolean) => (
    <section aria-label="Resultado" className="rw-aire-28">
      <h2 className="rw-h2">{partes.serie ? 'Así se formó el número' : 'Resultado'}</h2>
      <div className="rw-filas rw-filas--suelta">
        <p className="rw-nota">Premio mayor · {lot}</p>
        <CifrasPremio numero={premioVisto.numero} partes={partes} />
        <p className="rw-nota">{explicacion}</p>
      </div>
      {conEvidencia ? filasEvidencia : null}
    </section>
  );
  const filasEvidencia = (
    <Filas className="rw-aire-12">
      <Fila icono="imagen" titulo="Evidencia del resultado" detalle="Captura y dos fuentes de la lotería" alPresionar={() => abrir('evidencia')} />
      <Fila icono="info" titulo="Cómo se elige al ganador" alPresionar={() => abrir('como')} />
      <Fila icono="boleto" titulo="Los números al cierre" detalle={`${formatearCantidad(vendidos)} vendidos, ${formatearCantidad(rifa.boletos - vendidos)} sin vender`} alPresionar={() => abrir('numeros')} />
    </Filas>
  );

  if (fase === 'sin-vender') {
    return (
      <div className="rw-dos rw-dos--400">
        <div className="rw-dos__principal">
          <NumeroSuelto rotulo="Salió el número" numero={boleto} titulo="Nadie tenía ese boleto">
            No hay ganador en este intento. Tu rifa sigue y {vendidos === 1 ? 'el boleto vendido vuelve' : `los ${formatearCantidad(vendidos)} boletos vendidos vuelven`} a participar.
          </NumeroSuelto>
          <Filas className="rw-aire-20">
            <Fila icono="canal" titulo="Cuéntales a tus compradores" href={canal} />
          </Filas>
          {escena ? (
            <Acciones>
              <Boton variante="compra" onClick={alProponer}>
                Proponer una fecha
              </Boton>
            </Acciones>
          ) : (
            // El siguiente sorteo lo programa el servidor: aquí no hay nada que pedir.
            <p className="rw-nota rw-aire-12">
              {resultado.siguienteSorteo
                ? `Se sortea de nuevo el ${formatearFecha(resultado.siguienteSorteo)} con la ${loteria(rifa.loteria).nombre}, entre los boletos vendidos. No tienes que hacer nada.`
                : 'Clover está definiendo qué sigue. Te avisamos apenas haya una fecha.'}
            </p>
          )}
        </div>
        <div className="rw-dos__lateral">
          {tarjetaResultado(true)}
        </div>
      </div>
    );
  }

  if (fase === 'rechazada') {
    return (
      <div className="rw-angosta">
        <NumeroSuelto rotulo="Boleto ganador" numero={boleto} titulo="Todavía no pudimos verificar al ganador">
          El documento no coincide con la compra. Clover habla con esa persona. No le entregues el premio hasta que te avisemos.
        </NumeroSuelto>
        <div className="rw-aire-20">
          <LineaPasos etiqueta="Verificación del ganador" pasos={pasosVerificacion(ctx, resultado)} />
        </div>
        {filasEvidencia}
        <Acciones>
          <Boton variante="secundario" href={canal} comoEnlace={Link}>
            Escribir en el canal
          </Boton>
        </Acciones>
      </div>
    );
  }

  const verificado = fase === 'verificado';
  const boletosCompra = escena && !ge ? ' · 6 boletos' : '';
  const detalle: ReactNode = verificado
    ? `${ciudad}${escena && !ge ? ` · C.C. terminada en ${RESULTADO_ESCENA.cedulaTermina}${boletosCompra}` : ''}`
    : fase === 'resultado'
      ? 'Verás su nombre completo cuando Clover verifique su identidad'
      : 'Podrás coordinar la entrega cuando Clover verifique su identidad';
  const dias = reglas.plazoEntregaDias;
  return (
    <div className="rw-dos rw-dos--400">
      <div className="rw-dos__principal">
        <Bloque tono={verificado ? 'trebol' : 'menta'} aria-label="Boleto ganador">
          <Ganador rotulo={verificado ? 'Ganó el boleto' : 'Boleto ganador'} numero={boleto} nombre={verificado ? nombre : parcial ? `Lo tiene ${parcial}` : 'Ya tiene dueño'} detalle={detalle} />
        </Bloque>
        {verificado ? (
          <>
            <p className="rw-listo">
              <Icono nombre="check" tamano={20} />
              {ge?.verificacionTexto || 'Identidad verificada'}. Ya puedes coordinar la entrega.
            </p>
            {dias !== undefined ? (
              <p className="rw-nota rw-aire-8">
                Tienes {plural(dias, 'día', 'días')} para entregar el premio, desde que Clover verificó a quien ganó.
              </p>
            ) : null}
            <Acciones>
              <Boton href={`/rifas/${encodeURIComponent(rifa.id)}/entrega`} comoEnlace={Link}>
                Coordinar la entrega
              </Boton>
            </Acciones>
          </>
        ) : plazo ? (
          <p className="rw-nota rw-aire-12">{plazo}</p>
        ) : null}
      </div>
      <div className="rw-dos__lateral">
        <section aria-label="Verificación del ganador">
          <h2 className="rw-h2">Verificación del ganador</h2>
          <LineaPasos etiqueta="Verificación del ganador" pasos={pasosVerificacion(ctx, resultado)} />
          {ge && !verificado && ge.verificacionTexto ? (
            <p className="rw-nota rw-aire-8" role="status">
              {ge.verificacionTexto}
            </p>
          ) : null}
        </section>
        {tarjetaResultado(true)}
      </div>
    </div>
  );
}

/** «Tiene hasta el 15/01/2028 para reclamar el premio.» Con las reglas, nunca escrito a mano. */
function plazoParaReclamar(rifa: Rifa, reglas: ReglasRifa): string {
  const p = reglas.plazoReclamoPremio;
  if (p?.meses !== undefined && p.meses % 12 === 0) {
    const [a, resto] = [Number(rifa.fechaSorteo.slice(0, 4)), rifa.fechaSorteo.slice(4)];
    return `Tiene hasta el ${formatearFecha(`${a + p.meses / 12}${resto === '-02-29' ? '-02-28' : resto}`)} para reclamar el premio.`;
  }
  if (p?.dias !== undefined) return `Tiene hasta el ${formatearFecha(sumarDias(rifa.fechaSorteo, p.dias))} para reclamar el premio.`;
  const texto = textoPlazoReclamo(reglas);
  return texto ? `Tiene ${texto} desde el sorteo para reclamar el premio.` : '';
}

function pasosVerificacion({ d, escena, fase }: Contexto, r: ResultadoSorteo): PasoLinea[] {
  const linea = (paso: string) => r.lineaGanador?.find((p) => p.paso === paso);
  const ge = r.ganadorEntrega;
  const conDatos = Boolean(ge || r.lineaGanador?.length);
  const aviso = linea('ganador_notificado')?.fecha ?? ge?.notificado;
  const avisado = conDatos ? Boolean(aviso) || linea('ganador_notificado')?.estado === 'hecho' : true;
  const verificado = fase === 'verificado';
  const fecha = ge?.identidadVerificada || r.ganador?.verificado;
  const sorteo = formatearFecha(d.rifa.fechaSorteo);
  const siguiente = formatearFecha(sumarDias(d.rifa.fechaSorteo, 1));
  const pasos: PasoLinea[] = [
    {
      titulo: avisado ? 'Le avisamos' : 'Le vamos a avisar',
      detalle: aviso ? fechaYHora(aviso) : escena && !conDatos ? `${sorteo} · 23:20` : undefined,
      estado: avisado ? 'hecho' : 'actual',
    },
  ];
  // Que la persona confirme su boleto solo se sabe en la escena: el servidor no trae ese paso.
  if (escena && !conDatos) {
    pasos.push(fase === 'resultado' ? { titulo: 'Confirma que es su boleto', detalle: 'Esperamos su respuesta', estado: 'actual' } : { titulo: 'Confirma que es su boleto', detalle: `${siguiente} · 08:12`, estado: 'hecho' });
  }
  if (fase === 'rechazada') {
    pasos.push({ titulo: 'El documento no coincide', detalle: escena && !conDatos ? `Clover pidió uno nuevo · ${formatearFecha(sumarDias(d.rifa.fechaSorteo, 2))}` : ge?.verificacionTexto || 'Clover pidió uno nuevo', estado: 'observacion' });
  } else {
    pasos.push({ titulo: 'Revisamos su documento', detalle: 'Clover compara la cédula y su cara', estado: verificado ? 'hecho' : fase === 'verificando' ? 'actual' : 'pendiente' });
  }
  pasos.push({ titulo: 'Listo para la entrega', detalle: verificado && conDatos && fecha ? formatearFecha(fecha) : undefined, estado: verificado ? 'hecho' : 'pendiente' });
  return pasos;
}

function DialogoEvidencia({ abierto, alCerrar, ctx, resultado, avisar }: { abierto: boolean; alCerrar: () => void; ctx: Contexto; resultado: ResultadoSorteo; avisar: (t: string) => void }) {
  const { rifa, tamano } = ctx.d;
  const lot = loteria(rifa.loteria).nombre;
  const fecha = formatearFecha(resultado.fecha);
  const confirmado = resultado.resultadoPublicado ? fechaYHora(resultado.resultadoPublicado) : ctx.escena ? `${fecha} · ${RESULTADO_ESCENA.confirmado}` : fecha;
  const serie = resultado.seriePremioMayor;
  const repo = useRepositorio();
  const bajar = async () => {
    alCerrar();
    const r = await descargar(repo, { clave: 'acta_resultado', rifaId: rifa.id }, () => bajarPdf(`evidencia-${rifa.id}.pdf`, {
      titulo: 'Evidencia del resultado',
      renglones: [
        ['Rifa', `${rifa.titulo} · ${rifa.id}`],
        ['Lotería', `${lot} · ${fecha}`],
        ['Premio mayor', `${resultado.numeroPremioMayor}${serie ? ` · serie ${serie}` : ''}`],
        ['Boleto ganador', numeroBoleto(resultado.boletoGanador, tamano.cifras)],
        ['Fuente 1', `Sitio web de la ${lot}`],
        ['Fuente 2', `Transmisión de la ${lot}`],
        ['Confirmado por Clover', confirmado],
        '',
        explicarGanador({ numero: resultado.numeroPremioMayor, ...(serie ? { serie } : {}) }, tamano),
      ],
    }));
    avisar(r.ok ? 'Evidencia descargada.' : r.mensaje);
  };
  const celular = useCelular();
  const boton = (
    <Boton icono="descargar" onClick={() => void bajar()}>
      Descargar
    </Boton>
  );
  if (celular) {
    return abierto ? (
      <HojaApp titulo="Evidencia del resultado" alCerrar={alCerrar} acciones={boton}>
        <div className="rwa-captura rwa-pie is-2">
          <span>Captura del resultado</span>
          <b>{resultado.numeroPremioMayor}</b>
          <span>{`${serie ? `Serie ${serie} · ` : ''}${lot} · ${fecha}`}</span>
        </div>
        <GrupoApp suelta>
          <FilaApp icono="documento" titulo={`Sitio web de la ${lot}`} detalle="Fuente 1" />
          <FilaApp icono="reproducir" titulo="Transmisión de la lotería" detalle="Fuente 2" />
          <FilaApp icono="verificado" titulo="Confirmado por Clover" detalle={confirmado} />
        </GrupoApp>
      </HojaApp>
    ) : null;
  }
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Evidencia del resultado" ancho={600} pie={boton}>
      <div className="rw-captura">
        <span>Captura del resultado</span>
        <b>{resultado.numeroPremioMayor}</b>
        <span>
          {serie ? `Serie ${serie} · ` : ''}
          {lot} · {fecha}
        </span>
      </div>
      <Filas className="rw-filas--gris rw-aire-12">
        <Fila icono="documento" titulo={`Sitio web de la ${lot}`} detalle={ctx.escena ? 'Consultado a las 23:14' : 'Fuente 1'} />
        <Fila icono="reproducir" titulo="Transmisión de la lotería" detalle={ctx.escena ? 'Consultada a las 23:16' : 'Fuente 2'} />
        <Fila icono="verificado" titulo="Confirmado por Clover" detalle={confirmado} />
      </Filas>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- otra fecha

function ProponerLoteria({ ctx, resultado, reglas, alVolver, alEnviar }: { ctx: Contexto; resultado: ResultadoSorteo; reglas: ReglasRifa; alVolver: () => void; alEnviar: (p: Propuesta & { cuando: string }) => void }) {
  const repo = useRepositorio();
  const { rifa, tamano } = ctx.d;
  const numero = ctx.escena && resultado.vendido ? '0315' : numeroBoleto(resultado.boletoGanador, tamano.cifras);
  return (
    <ProponerFecha
      numero={numero}
      desde={rifa.fechaSorteo}
      inicial={{ hora: loteria(rifa.loteria).hora }}
      reglas={reglas}
      idLoteria={rifa.loteria}
      siguen={ctx.vendidos}
      alVolver={alVolver}
      alEnviar={async (p) => {
        // En los datos de ejemplo la solicitud queda en la pantalla: el repositorio de ejemplo solo la guarda para el número al azar.
        const dia = repo.origen === 'ejemplo' ? null : await repo.pedirReprogramacion(rifa.id, p);
        alEnviar({ ...p, cuando: dia?.reprogramacion?.enviada ?? (ctx.escena ? `${rifa.fechaSorteo}T23:40:00-05:00` : ahoraEnColombia()) });
      }}
    />
  );
}

// ---------------------------------------------------------------- los números al cierre

const CELDA: Record<EstadoNorma, 'vendido' | 'no-vendido' | 'ganador'> = { Vendido: 'vendido', Reservado: 'no-vendido', Disponible: 'no-vendido', 'No vendido': 'no-vendido', Ganador: 'ganador' };
const NADA = () => undefined;

/** Los números como quedaron al cerrar las ventas, de a 100, empezando por el tramo del ganador. */
function DialogoNumeros({ abierto, alCerrar, d, ganador }: { abierto: boolean; alCerrar: () => void; d: DatosSorteo; ganador: ResultadoSorteo | null }) {
  const repo = useRepositorio();
  const { rifa, bloques, tamano } = d;
  const numero = ganador?.boletoGanador ?? 0;
  const [bloque, setBloque] = useState(() => bloqueDe(numero, bloques));
  const [pedido, setPedido] = useState(0);
  const b = bloques[bloque];
  const desde = b ? (ganador && numero >= b.desde && numero <= b.hasta ? tramoDe(numero) : b.desde) : 0;
  const hasta = Math.min(rifa.boletos - 1, desde + TAMANO_TRAMO - 1);
  const [estados, setEstados] = useState<{ desde: number; lista: EstadoNumero[] | null } | null>(null);

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    repo.obtenerMapa(rifa.id, { desde, hasta }).then(
      (m) => vivo && setEstados({ desde, lista: m.estados }),
      () => vivo && setEstados({ desde, lista: null }),
    );
    return () => {
      vivo = false;
    };
  }, [abierto, repo, rifa.id, desde, hasta, pedido]);

  const actual = estados && estados.desde === desde ? estados : null;
  const cierre = { cerrada: true, ganador: ganador?.vendido ? numero : null };
  const lista = actual?.lista?.map((e, i) => estadoNorma(e, desde + i, cierre));
  const vendidos = lista?.filter((e) => e !== 'No vendido').length ?? 0;
  const rango = rangoEnTexto({ desde, hasta }, tamano.cifras);
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Los números al cierre" ancho={720}>
      <div className="rw-numeros__cabeza">
        <p>
          <b>{rango}</b>
          <span>{lista ? `${formatearCantidad(vendidos)} vendidos · ${formatearCantidad(lista.length - vendidos)} no vendidos` : ' '}</span>
        </p>
        <label>
          <span>Bloque</span>
          <Selector
            aria-label="Elegir bloque"
            opciones={bloques.map((x, i) => ({ valor: String(i), etiqueta: rangoBloque(x, tamano.cifras) }))}
            valor={String(bloque)}
            alCambiar={(v) => setBloque(Number(v))}
          />
        </label>
      </div>
      {actual && !actual.lista ? (
        <p className="rw-error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          No pudimos cargar estos números.
          <button type="button" className="cl-enlace" onClick={() => setPedido((n) => n + 1)}>
            Reintentar
          </button>
        </p>
      ) : (
        <div className="rw-numeros" aria-busy={!lista}>
          {lista ? (
            <CuadriculaNumeros etiqueta={`Números ${rango}`} alAlternar={NADA} numeros={lista.map((e, i) => ({ numero: numeroBoleto(desde + i, tamano.cifras), estado: CELDA[e] }))} />
          ) : (
            <span className="cl-esqueleto rw-esq-lateral" />
          )}
        </div>
      )}
      <LeyendaNumeros
        abierta
        items={[{ estado: 'vendido', texto: 'Vendido' }, { estado: 'no-vendido', texto: 'No vendido' }, ...(ganador?.vendido ? [{ estado: 'ganador' as const, texto: 'Ganador' }] : [])]}
      />
    </Dialogo>
  );
}
