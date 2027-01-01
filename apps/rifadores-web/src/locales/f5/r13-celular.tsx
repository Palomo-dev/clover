'use client';

/**
 * R13 en celular, tal como la app (`app/rifa/[id]/revision.tsx`): la rifa arriba, en qué va, «Cómo va», lo que verán los
 * compradores y las hojas. El respaldo se firma en su página. En computador y tableta manda `r13-revision.tsx`.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  aprobados,
  conArticulo,
  construirLinea,
  devueltos,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  lineaCombo,
  loteria as datosLoteria,
  textoCorregir,
  textoLugar,
  textoObservacion,
  unir,
  type PasoRevision,
  type Respaldo,
  type Rifa,
  type Rifador,
  type VistaRevision,
} from '@clover/datos-rifadores';
import { Bloque, Boton, BotonIcono, Icono, LineaResponsable, SelloGarantias } from '@clover/ui-web';
import { AvisoFlotante, MiniaturaPremio } from '@/locales/kit';
import { PortadaPremio } from '@/locales/kit/miniatura';
import { Marco } from '@/locales/marcos';
import { compartirOCopiar } from '../f6/piezas-sorteo';
import { DockApp, EnlaceApp, ErrorApp, FilaApp, GrupoApp, HojaApp, LineaApp, SeccionApp, SinRedApp, TarjetaApp, type PasoApp } from '../f6/celular/piezas';
import { MosaicoCombo } from './combo-piezas';
import { PremiosRevisados, rutaCorregir } from './combo-revision';
import { soloNumero } from './comprobante';
import { sinCortar } from './comun';
import { Nota, SIN_AUTORIZACION } from './piezas';
import { detalleRespaldo, pendienteDe, type PasoRespaldo } from './respaldo';

export type HojaRevision = 'menu' | 'publicar' | 'comprobante' | 'resolucion';

export const rutaRevision = (id: string) => `/rifas/${encodeURIComponent(id)}/revision`;
export const rutaPasoRespaldo = (id: string, paso?: PasoRespaldo | 'documento' | 'verificar' | 'firmado') => `/rifas/${encodeURIComponent(id)}/respaldo${paso ? `?paso=${paso}` : ''}`;
export const urlDe = (enlace: string) => `https://${enlace.replace(/^https?:\/\//, '')}`;

/** El marco de la app: cabecera con «atrás» y, si hace falta, los botones pegados abajo. */
export function MarcoApp({ titulo, atras, acciones, accion, capas, clase, children }: { titulo?: string; atras: string | (() => void); acciones?: ReactNode; accion?: ReactNode; capas?: ReactNode; clase?: string; children: ReactNode }) {
  return (
    <Marco activo="rifas" sinBarra="celular" celular={{ ...(titulo ? { titulo } : {}), atras, ...(acciones ? { acciones } : {}) }} claseContenido={`rwa rw-r rw-ra${clase ? ` ${clase}` : ''}`} capas={capas}>
      {children}
      {accion ? <DockApp>{accion}</DockApp> : null}
    </Marco>
  );
}

/** Título y dato, con una línea entre filas: la «FilaPago» de la app. */
export function FilasPago({ filas }: { filas: readonly (readonly [string, string, boolean?])[] }) {
  return (
    <dl className="rw-ra-pagos">
      {filas.map(([k, v, grande]) => (
        <div key={k} className={grande ? 'is-grande' : undefined}>
          <dt>{k}</dt>
          <dd>{sinCortar(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** «Cómo va» con la letra de la app: lo primero que dice cada paso va pequeño. */
function aPasos(pasos: readonly PasoRevision[], alVerResolucion: () => void): PasoApp[] {
  return pasos.map((x) => ({
    titulo: x.titulo,
    estado: x.tipo,
    fecha: x.detalles[0],
    texto: x.detalles.length > 1 ? x.detalles.slice(1).join(' · ') : undefined,
    ...(x.resolucion ? { accion: <EnlaceApp alTocar={alVerResolucion}>Ver la autorización</EnlaceApp> } : {}),
  }));
}

/** El bloque que dice en qué va la rifa. */
function Estado({ rifa, vista, falta, alVerPrevia }: { rifa: Rifa; vista: VistaRevision; falta: ReturnType<typeof pendienteDe>; alVerPrevia: () => void }) {
  const verificada = rifa.nivelGarantias === 'verificada';
  if (vista === 'cerrada') {
    const motivo = [...rifa.linea].reverse().find((h) => h.nota)?.nota;
    return (
      <TarjetaApp className="rw-ra-aviso">
        <h2 className="rwa-h2">{rifa.estado === 'Cancelada' ? 'Esta rifa se canceló' : 'Clover no aprobó tu rifa'}</h2>
        {motivo ? <p className="rwa-cuerpo">{motivo}</p> : null}
      </TarjetaApp>
    );
  }
  if (vista === 'observaciones') {
    const mal = rifa.combo ? devueltos(rifa.combo) : [];
    if (rifa.combo && mal.length) {
      const bien = aprobados(rifa.combo).length;
      const cuales = unir(mal.map(conArticulo));
      return (
        <section className="rw-ra-titulo">
          <h2 className="rwa-h1">{bien ? `Ya revisamos ${bien} de ${rifa.combo.premios.length}` : 'Hay algo que corregir'}</h2>
          <p className="rwa-cuerpo is-2">{`${bien ? `Solo falta que corrijas ${cuales}. Lo demás ya quedó.` : `Corrige ${cuales}.`}${verificada ? '' : ' No tienes que pagar de nuevo.'}`}</p>
        </section>
      );
    }
    const obs = textoObservacion(rifa);
    return (
      <TarjetaApp className="rw-ra-aviso">
        <h2 className="rwa-h2">
          <Icono nombre="alerta" />
          Qué corregir
        </h2>
        <p className="rwa-cuerpo">{`${obs.texto} ${verificada ? 'Lo demás está bien.' : 'Lo demás está bien y no tienes que pagar de nuevo.'}`.trim()}</p>
        <p className="rwa-pie is-2">Equipo de Clover{obs.fecha ? ` · ${obs.fecha}` : ''}</p>
      </TarjetaApp>
    );
  }
  if (vista === 'autorizada' || vista === 'en-venta') {
    const venta = vista === 'en-venta';
    return (
      <Bloque tono="trebol" className="rw-ra-estado">
        <h2 className="rwa-h1">{venta ? 'Tu rifa está en venta' : rifa.autorizacion ? 'Tu rifa está autorizada' : <>Clover aprobó tu&nbsp;rifa</>}</h2>
        <p className="rwa-fuerte">
          {venta
            ? 'Está publicada y ya se puede comprar.'
            : falta === 'firma'
              ? 'Falta tu firma en el respaldo de entrega. Después la publicas.'
              : falta === 'poliza'
                ? 'Estamos revisando tu póliza. Te avisamos y la publicas.'
                : falta === 'tope'
                  ? 'Falta resolver el respaldo de entrega. Después la publicas.'
                  : rifa.autorizacion
                    ? 'Ya puedes publicarla. Los compradores verán las cinco garantías.'
                    : 'Ya puedes publicarla. Desde ese momento se puede comprar.'}
        </p>
        <EnlaceApp alTocar={alVerPrevia}>Ver cómo la verán</EnlaceApp>
      </Bloque>
    );
  }
  const [titulo, texto] =
    vista === 'corregida'
      ? ['Recibimos tu corrección', 'La revisamos y te avisamos aquí y por correo.']
      : vista === 'radicada'
        ? ['Esperamos la autorización', 'Clover ya presentó tu rifa ante el operador. Te avisamos aquí y por correo cuando responda.']
        : ['La estamos revisando', `El equipo de Clover revisa tu identidad, el premio${verificada ? ' y las evidencias' : ', las evidencias y la póliza'}. Si falta algo, te avisamos aquí y por correo.`];
  return (
    <Bloque tono="menta" className="rw-ra-estado">
      <h2 className="rwa-h1">{titulo}</h2>
      <p className="rwa-fuerte">{texto}</p>
    </Bloque>
  );
}

/** Las garantías tal como las ven los compradores. */
function Garantias({ rifa, respaldo, rifador, alVer }: { rifa: Rifa; respaldo: Respaldo | null; rifador?: string | undefined; alVer: (h: HojaRevision) => void }) {
  const cinco = !!rifa.autorizacion;
  const poliza = rifa.poliza?.vigente ? rifa.poliza : undefined;
  return (
    <TarjetaApp className="rw-ra-garantias">
      <SelloGarantias nivel={cinco ? 'cinco' : 'verificada'} {...(rifa.autorizacion ? { resolucion: rifa.autorizacion } : {})} />
      <GrupoApp suelta>
        <FilaApp titulo="Rifador verificado" detalle={rifador} icono="perfil" />
        <FilaApp titulo={rifa.combo ? 'Premios verificados' : 'Premio verificado'} detalle="Clover revisó los papeles" icono="premio" />
        {cinco ? <FilaApp titulo="Rifa autorizada" detalle={rifa.autorizacion} icono="autorizacion" alTocar={() => alVer('resolucion')} /> : null}
        {poliza ? (
          <FilaApp titulo="Póliza vigente" detalle={sinCortar([poliza.numero ? soloNumero(poliza.numero) : '', `Por ${formatearPesos(poliza.valorAsegurado)}`].filter(Boolean).join(' · '))} icono="poliza" />
        ) : respaldo ? (
          <FilaApp titulo="Entrega respaldada por Clover" detalle={pendienteDe(respaldo) === 'firma' ? 'Firma tu compromiso' : detalleRespaldo(respaldo)} icono="poliza" href={rutaPasoRespaldo(rifa.id)} />
        ) : null}
        {cinco ? <FilaApp titulo="Derechos pagados" detalle={rifa.comprobanteDerechos ? soloNumero(rifa.comprobanteDerechos) : undefined} icono="derechos-pagados" alTocar={() => alVer('comprobante')} /> : null}
      </GrupoApp>
      {cinco ? null : (
        <div className="rw-ra-garantias__nota">
          <Nota>{SIN_AUTORIZACION}</Nota>
        </div>
      )}
    </TarjetaApp>
  );
}

export function RevisionCelular({
  rifa,
  vista,
  respaldo,
  rifador,
  total,
  fechaPago,
  conceptos,
  cierre,
  cupo,
  sinRed,
  recargar,
  hoja,
  alHoja,
  alVerPrevia,
  antesDePublicar,
  publicar,
  publicando,
  falloPublicar,
  descargar,
  falloDescarga,
  capas,
}: {
  rifa: Rifa;
  vista: VistaRevision;
  respaldo: Respaldo | null;
  rifador: Rifador | null;
  /** Lo que pagó por adelantado; 0, nada. */
  total: number;
  fechaPago: string;
  conceptos: string;
  /** «14/01/2027 · 23:00», o la regla si la rifa no trae el cierre. */
  cierre: string;
  cupo: { mes: string; usadas: number; maximo: number } | null;
  sinRed: boolean;
  recargar: () => void;
  hoja: HojaRevision | null;
  alHoja: (h: HojaRevision | null) => void;
  alVerPrevia: () => void;
  /** Los textos legales que cambiaron se aceptan antes de abrir la hoja. */
  antesDePublicar: (seguir: () => void) => void;
  publicar: () => void;
  publicando: boolean;
  falloPublicar: string | null;
  descargar: () => void;
  falloDescarga: string | null;
  capas?: ReactNode;
}) {
  const router = useRouter();
  const id = rifa.id;
  const falta = pendienteDe(respaldo);
  const plan = rifa.combo;
  const mal = vista === 'observaciones' && plan ? devueltos(plan) : [];
  const cerrar = () => alHoja(null);
  const soporte = '/historial?seccion=soporte';
  const quedan = cupo ? cupo.maximo - cupo.usadas : null;
  /** Publicar pide antes la firma del respaldo: sin ella el servidor no la publica. */
  const pedirPublicar = () => {
    if (falta === 'firma') return router.push(rutaPasoRespaldo(id, 'compromiso'));
    if (falta === 'tope') return router.push(rutaPasoRespaldo(id, respaldo?.topePedido ? 'persona' : 'tope'));
    antesDePublicar(() => alHoja('publicar'));
  };
  const barra =
    vista === 'observaciones' ? (
      <Boton variante="compra" onClick={() => router.push(rutaCorregir(id))}>
        {mal[0] ? textoCorregir(mal[0]) : 'Corregir'}
      </Boton>
    ) : vista === 'autorizada' && falta !== 'poliza' ? (
      <Boton onClick={pedirPublicar}>{falta === 'tope' ? 'Resolver el respaldo' : 'Publicar rifa'}</Boton>
    ) : vista === 'en-venta' ? (
      <Boton comoEnlace={Link} href={`/rifas/${encodeURIComponent(id)}`}>
        Ver el panel de ventas
      </Boton>
    ) : null;

  return (
    <MarcoApp
      titulo="Tu rifa"
      atras="/rifas"
      acciones={<BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="relleno" aria-haspopup="dialog" onClick={() => alHoja('menu')} />}
      accion={barra}
      capas={
        <>
          {hoja === 'menu' ? (
            <HojaApp titulo="Tu rifa" alCerrar={cerrar}>
              <GrupoApp suelta>
                <FilaApp
                  icono="ojo"
                  titulo="Ver cómo la verán"
                  alTocar={() => {
                    cerrar();
                    alVerPrevia();
                  }}
                />
                {total > 0 ? <FilaApp icono="derechos-pagados" titulo="Ver el comprobante" alTocar={() => alHoja('comprobante')} /> : null}
                <FilaApp icono="mensajes" titulo="Escribir a soporte" href={soporte} />
              </GrupoApp>
            </HojaApp>
          ) : null}
          {hoja === 'publicar' && vista === 'autorizada' ? (
            <HojaApp
              titulo={falloPublicar ? 'No pudimos publicarla' : '¿Publicar tu rifa?'}
              alCerrar={cerrar}
              acciones={
                <>
                  <Boton variante="secundario" onClick={cerrar} deshabilitado={publicando}>
                    {falloPublicar ? 'Ahora no' : 'Todavía no'}
                  </Boton>
                  <Boton variante="compra" cargando={publicando} onClick={publicar}>
                    {publicando ? 'Publicando…' : falloPublicar ? 'Intentar de nuevo' : 'Publicar ahora'}
                  </Boton>
                </>
              }
            >
              {falloPublicar ? (
                <p role="alert">Tu rifa sigue aprobada y nada cambió. {falloPublicar}</p>
              ) : (
                <>
                  <FilasPago
                    filas={[
                      ['Boletos', `${formatearCantidad(rifa.boletos)} a ${formatearPesos(rifa.precio)}`],
                      ['Se vende en', textoLugar(rifa.lugar)],
                      ['Cierran las ventas', cierre],
                      ['Sorteo', `${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`],
                      ['Con', rifa.tipoSorteo === 'aleatorio' ? 'Número al azar en vivo' : datosLoteria(rifa.loteria).nombre],
                    ]}
                  />
                  <Nota>{rifa.autorizacion ? `Los compradores verán «5 garantías» con el número ${rifa.autorizacion}.` : `${SIN_AUTORIZACION} Los compradores verán «Verificada por Clover».`}</Nota>
                  <p className="rwa-pie is-2">Después de publicarla no puedes cambiar el premio, el precio, la fecha ni dónde se vende.</p>
                </>
              )}
            </HojaApp>
          ) : null}
          {hoja === 'comprobante' ? (
            <HojaApp
              titulo="Comprobante"
              alCerrar={cerrar}
              acciones={
                <Boton icono="descargar" onClick={descargar}>
                  Descargar PDF
                </Boton>
              }
            >
              <FilasPago
                filas={[
                  ['Pagaste', formatearPesos(total), true],
                  ['Concepto', conceptos],
                  ['Fecha', formatearFecha(fechaPago)],
                  ...(rifa.comprobanteDerechos ? [['Comprobante', soloNumero(rifa.comprobanteDerechos)] as const] : []),
                ]}
              />
              {falloDescarga ? <p role="alert">{falloDescarga}</p> : null}
            </HojaApp>
          ) : null}
          {hoja === 'resolucion' ? (
            <HojaApp titulo="Autorización del operador" alCerrar={cerrar} acciones={<Boton onClick={cerrar}>Entendido</Boton>}>
              {rifa.autorizacion ? <p className="rwa-h2">{rifa.autorizacion}</p> : null}
              <p className="rwa-cuerpo is-2">El operador autorizó la rifa «{rifa.titulo}». El documento de la resolución lo entrega el operador.</p>
            </HojaApp>
          ) : null}
          {capas}
        </>
      }
    >
      <header className="rw-ra-cabeza">
        {plan ? <MosaicoCombo premios={plan.premios} className="rw-ra-cabeza__foto" /> : <MiniaturaPremio premio={rifa.premio} className="rw-ra-cabeza__foto" />}
        <div>
          <h1 className="rwa-h3">{rifa.titulo}</h1>
          <p className="rwa-pie is-2">{sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)}</p>
          <p className="rwa-pie is-2">{`${textoLugar(rifa.lugar)} · Sortea el ${formatearFecha(rifa.fechaSorteo)}`}</p>
        </div>
      </header>

      {sinRed ? <SinRedApp texto="Sin conexión. Es el último estado que tenemos." alReintentar={recargar} /> : null}

      <Estado rifa={rifa} vista={vista} falta={falta} alVerPrevia={alVerPrevia} />

      {plan && (mal.length > 0 || vista === 'en-revision' || vista === 'corregida') ? <PremiosRevisados rifa={rifa} plan={plan} /> : null}

      <SeccionApp arriba={0} titulo={mal.length > 0 ? 'Lo que falta para publicar' : 'Cómo va'}>
        <TarjetaApp>
          <LineaApp pasos={aPasos(mal.length > 0 && plan ? lineaCombo(rifa, plan) : construirLinea(rifa, vista), () => alHoja('resolucion'))} />
        </TarjetaApp>
      </SeccionApp>

      {vista === 'autorizada' ? (
        <SeccionApp arriba={0} titulo="Lo que verán los compradores">
          <Garantias rifa={rifa} respaldo={respaldo} rifador={rifador?.nombre} alVer={alHoja} />
        </SeccionApp>
      ) : null}

      <div className="rw-ra-final">
        <GrupoApp etiqueta={total > 0 ? 'Tu pago y ayuda' : 'Respaldo y ayuda'}>
          {respaldo && vista !== 'autorizada' ? <FilaApp icono="poliza" titulo="Respaldo de entrega" detalle={detalleRespaldo(respaldo)} href={rutaPasoRespaldo(id)} /> : null}
          {total > 0 ? <FilaApp icono="derechos-pagados" titulo={sinCortar(`Pagaste ${formatearPesos(total)}`)} detalle={`${formatearFecha(fechaPago)} · ${conceptos}`} etiqueta={`Pagaste ${formatearPesos(total)}, ver el comprobante`} alTocar={() => alHoja('comprobante')} /> : null}
          <FilaApp icono="mensajes" titulo="¿Dudas? Escríbenos" href={soporte} />
        </GrupoApp>
        {vista === 'en-revision' && cupo && quedan !== null ? (
          <p className="rwa-pie is-2">{quedan === 1 ? `Te queda 1 rifa en ${cupo.mes}.` : quedan > 1 ? `Te quedan ${quedan} rifas en ${cupo.mes}.` : `Ya usaste tus ${cupo.maximo} rifas de ${cupo.mes}.`}</p>
        ) : null}
      </div>
    </MarcoApp>
  );
}

/** «14/01/2027 · 23:00», o lo que diga la regla. */
export const textoCierre = (rifa: Pick<Rifa, 'cierreVentas'>, regla: string) => (rifa.cierreVentas ? `${formatearFecha(rifa.cierreVentas)} · ${formatearHora(rifa.cierreVentas)}` : regla);

/** «Tu rifa está al aire»: con la X a la izquierda y los dos botones abajo. */
export function PublicadaCelular({ rifa }: { rifa: Rifa }) {
  const router = useRouter();
  const [aviso, setAviso] = useState('');
  const panel = `/rifas/${encodeURIComponent(rifa.id)}`;
  const compartir = async () => {
    if (!rifa.enlace) return router.push(`${panel}?pestana=compartir`);
    const que = await compartirOCopiar({ title: rifa.titulo, text: rifa.titulo, url: urlDe(rifa.enlace) });
    if (que === 'copiado') setAviso('Enlace copiado');
  };
  return (
    <Marco
      activo="rifas"
      sinBarra="celular"
      celular={{ titulo: ' ', inicio: <BotonIcono icono="cerrar" etiqueta="Cerrar" variante="relleno" onClick={() => router.push('/rifas')} /> }}
      claseContenido="rwa rw-r rw-ra rwa--12"
      capas={aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
    >
      <Bloque tono="trebol" className="rw-ra-estado" role="status">
        <p className="rwa-pief">Ya está en venta</p>
        <h1 className="rwa-h1 rw-ra-aire">Tu rifa está al aire</h1>
        <p className="rwa-fuerte">Compártela para que lleguen los primeros compradores.</p>
      </Bloque>
      {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-ra-portada" /> : <PortadaPremio premio={rifa.premio} tamanoIcono={32} areaPatron={{ ancho: 350, alto: 210 }} className="rw-ra-portada" />}
      <div className="rw-ra-pie">
        <h2 className="rwa-h2">{rifa.titulo}</h2>
        <p className="rwa-pie is-2">{`${sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)} · ${textoLugar(rifa.lugar)}`}</p>
        <p className="rwa-pie is-2">Sortea el {formatearFecha(rifa.fechaSorteo)}</p>
      </div>
      <DockApp etiqueta="Tu rifa ya está en venta">
        <Boton icono="compartir" onClick={() => void compartir()}>
          Compartir mi rifa
        </Boton>
        <Boton variante="secundario" comoEnlace={Link} href={panel}>
          Ver el panel de ventas
        </Boton>
      </DockApp>
    </Marco>
  );
}

/** La rifa como la verán los compradores, a pantalla completa. */
export function PreviaCelular({ rifa, rifador, alVolver }: { rifa: Rifa; rifador: string | null; alVolver: () => void }) {
  return (
    <div className="rw-raiz rwa-raiz rw-r rw-ra-previa">
      <div className="rw-ra-previa__alto">
        <BotonIcono icono="cerrar" etiqueta="Cerrar la vista previa" variante="relleno" onClick={alVolver} />
        <span className="rwa-rotulo">Vista previa</span>
      </div>
      <main id="contenido">
        {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-ra-previa__foto" /> : <PortadaPremio premio={rifa.premio} tamanoIcono={48} areaPatron={{ ancho: 390, alto: 360 }} className="rw-ra-previa__foto" />}
        <div className="rw-ra-previa__datos">
          <div className="rw-ra-previa__nombre">
            <SelloGarantias nivel={rifa.autorizacion ? 'cinco' : 'verificada'} {...(rifa.autorizacion ? { resolucion: rifa.autorizacion } : {})} />
            <h1 className="rwa-h1">{rifa.titulo}</h1>
            {rifador ? <p className="rwa-pie is-2">{rifador}</p> : null}
          </div>
          <dl>
            {[
              ['Boleto', sinCortar(formatearPesos(rifa.precio))],
              ['Sorteo', formatearFecha(rifa.fechaSorteo)],
              ['Boletos', formatearCantidad(rifa.boletos)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="rwa-rotulo is-2">{k}</dt>
                <dd className="rwa-h3">{v}</dd>
              </div>
            ))}
          </dl>
          {rifa.autorizacion ? null : <Nota>{SIN_AUTORIZACION}</Nota>}
          <LineaResponsable />
        </div>
      </main>
      <DockApp>
        <Boton onClick={alVolver}>Volver a mi rifa</Boton>
      </DockApp>
    </div>
  );
}

export function EsperaCelular({ titulo = 'Tu rifa', atras = '/rifas' }: { titulo?: string; atras?: string }) {
  return (
    <MarcoApp titulo={titulo} atras={atras}>
      <div className="rw-ra-silueta" role="status" aria-label="Cargando el estado de la revisión">
        <span className="cl-esqueleto" />
        <span className="cl-esqueleto" />
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <span className="cl-esqueleto" />
            <div>
              <span className="cl-esqueleto" />
              <span className="cl-esqueleto" />
            </div>
          </div>
        ))}
      </div>
    </MarcoApp>
  );
}

export function FallaCelular({ titulo = 'Tu rifa', error = 'No pudimos cargar esto', texto, atras = '/rifas', reintentar }: { titulo?: string; error?: string; texto?: string; atras?: string; reintentar: () => void }) {
  return (
    <MarcoApp titulo={titulo} atras={atras}>
      <ErrorApp nivel={1} titulo={error} {...(texto ? { texto } : {})} alReintentar={reintentar} />
    </MarcoApp>
  );
}
