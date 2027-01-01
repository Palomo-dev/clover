'use client';

/**
 * R13 · Estado de la revisión. Arriba, en qué va la rifa; al lado, «Cómo va» (`linea.ts`). Con observaciones lleva a
 * corregir; aprobada, muestra lo que verán los compradores, pide la firma del respaldo si la rifa lo lleva y publica
 * (`publicarRifa`).
 * Estados: `en-revision`, `observaciones`, `corregida`, `radicada`, `autorizada` (con número), `aprobada` (sin número),
 * `en-venta`, `publicada`, `previa`, los del respaldo (`PASO_DE_VARIANTE`, `firmada`, `poliza-enviada`), `sin-conexion`, `cargando`, `error`. Sin parámetro, el estado real.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorRepositorio, formatearCantidad, formatearFecha, formatearHora, formatearPesos, loteria as datosLoteria, type Respaldo, type Rifa } from '@clover/datos-rifadores';
import { Boton, BotonIcono, Icono, SelloGarantias, type TonoEtiqueta } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, AvisoSinRed, BarraAccion, Dialogo, FilaMenu, horaAhora, MenuEmergente, useCelular, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useTextosPendientes } from '@/locales/marco/textos-pendientes';
import { useVariante } from '@/locales/variante';
import { adelantoDe, descargarComprobante, soloNumero } from './comprobante';
import { reglaCierre, sinCortar } from './comun';
import { MosaicoCombo } from './combo-piezas';
import { BotonCorregir, EstadoCombo, lineaCombo, PremiosRevisados } from './combo-revision';
import { TarjetaGarantias } from './garantias';
import { construirLinea, vistaDe, type PasoLinea, type VistaRevision } from './linea';
import { Enlace, Nota, SIN_AUTORIZACION, useFija } from './piezas';
import { PreviaCelular, PublicadaCelular, RevisionCelular, rutaPasoRespaldo, textoCierre, type HojaRevision } from './r13-celular';
import { AVISOS_RESPALDO, detalleRespaldo, DialogosRespaldo, PASO_DE_VARIANTE, pendienteDe, type PasoRespaldo } from './respaldo';
import { MarcoRevision, RevisionCargando, RevisionError, textoObservacion } from './revision-marco';
import { PortadaPremio } from '@/locales/kit/miniatura';

/** `menu` es la hoja de «Más opciones» de celular; en computador se despliega. */
type Capa = HojaRevision | null;

const LEIDO: Record<PasoLinea['tipo'], string> = { hecho: 'hecho', actual: 'paso actual', observacion: 'te pedimos un cambio', pendiente: 'pendiente' };

function Linea({ pasos, alVerResolucion }: { pasos: PasoLinea[]; alVerResolucion: () => void }) {
  return (
    <ol className="rw-c-tarjeta rw-r-linea" aria-label="Pasos de la revisión">
      {pasos.map((p) => (
        <li key={p.titulo} className={`is-${p.tipo}`} {...(p.tipo === 'actual' || p.tipo === 'observacion' ? { 'aria-current': 'step' as const } : {})}>
          <span className="rw-r-linea__marca" aria-hidden="true">
            {p.tipo === 'hecho' ? <Icono nombre="check" tamano={16} /> : p.tipo === 'observacion' ? <Icono nombre="alerta" tamano={16} /> : p.tipo === 'actual' ? <i /> : null}
          </span>
          <div>
            <b>
              {p.titulo}
              <span className="cl-solo-lector"> ({LEIDO[p.tipo]})</span>
            </b>
            {p.detalles.map((d) => (
              <p key={d}>{d}</p>
            ))}
            {p.resolucion ? <Enlace onClick={alVerResolucion}>Ver la resolución</Enlace> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function etiquetaDe(rifa: Rifa, vista: VistaRevision): { tono: TonoEtiqueta; texto: string } {
  switch (vista) {
    case 'observaciones':
      return { tono: 'alerta', texto: 'Con observaciones' };
    case 'radicada':
      return { tono: 'pendiente', texto: 'En trámite' };
    case 'autorizada':
      return { tono: 'exito', texto: rifa.autorizacion ? 'Autorizada' : 'Aprobada' };
    case 'en-venta':
      return { tono: 'exito', texto: 'En venta' };
    case 'cerrada':
      return { tono: 'alerta', texto: rifa.estado === 'Cancelada' ? 'Cancelada' : 'No aprobada' };
    default:
      return { tono: 'pendiente', texto: 'En revisión' };
  }
}

/** El bloque de arriba: en qué va y qué sigue. */
function Estado({ rifa, vista, falta, alVerPrevia }: { rifa: Rifa; vista: VistaRevision; falta: ReturnType<typeof pendienteDe>; alVerPrevia: () => void }) {
  const verificada = rifa.nivelGarantias === 'verificada';
  if (vista === 'cerrada') {
    const motivo = [...rifa.linea].reverse().find((h) => h.nota)?.nota;
    return (
      <section className="rw-r-estado">
        <h2>{rifa.estado === 'Cancelada' ? 'Esta rifa se canceló' : 'Clover no aprobó tu rifa'}</h2>
        {motivo ? <p>{motivo}</p> : null}
      </section>
    );
  }
  if (vista === 'observaciones') {
    const obs = textoObservacion(rifa);
    return (
      <section className="rw-c-tarjeta rw-r-corregir">
        <h2>
          <Icono nombre="alerta" />
          Qué corregir
        </h2>
        <p>{obs.texto}</p>
        <p>{verificada ? 'Lo demás está bien.' : 'Lo demás está bien y no tienes que pagar de nuevo.'}</p>
        <small>Equipo de Clover{obs.fecha ? ` · ${obs.fecha}` : ''}</small>
      </section>
    );
  }
  if (vista === 'autorizada' || vista === 'en-venta') {
    const venta = vista === 'en-venta';
    return (
      <section className="rw-r-estado rw-r-estado--trebol">
        <h2>{venta ? 'Tu rifa está en venta' : rifa.autorizacion ? 'Tu rifa está autorizada' : 'Clover aprobó tu rifa'}</h2>
        <p>{venta ? 'Está publicada y ya se puede comprar.' : rifa.autorizacion ? 'Ya puedes publicarla. Los compradores verán las cinco garantías.' : falta === 'firma' ? 'Falta tu firma en el respaldo de entrega. Después la publicas.' : falta === 'poliza' ? 'Estamos revisando tu póliza. Cuando la aceptemos, la publicas.' : falta === 'tope' ? 'Falta resolver el respaldo de entrega. Después la publicas.' : 'Ya puedes publicarla. Desde ese momento se puede comprar.'}</p>
        <Enlace onClick={alVerPrevia}>Ver cómo la verán</Enlace>
      </section>
    );
  }
  const [titulo, texto] =
    vista === 'corregida'
      ? ['Recibimos tu corrección', 'La revisamos y te avisamos aquí y por correo.']
      : vista === 'radicada'
        ? ['Esperamos la autorización', 'Clover ya presentó tu rifa ante el operador. Te avisamos aquí y por correo cuando responda.']
        : ['La estamos revisando', `El equipo de Clover revisa tu identidad, el premio${verificada ? ' y las pruebas' : ', las evidencias y la póliza'}. Si falta algo, te avisamos aquí y por correo.`];
  return (
    <section className="rw-r-estado">
      <h2>{titulo}</h2>
      <p>{texto}</p>
    </section>
  );
}

/** La ficha como la verán los compradores. Sin foto en los datos: el dibujo de la categoría. */
function Previa({ rifa, rifador, alVolver }: { rifa: Rifa; rifador: string | null; alVolver: () => void }) {
  const azar = rifa.tipoSorteo === 'aleatorio';
  const datos: [string, string][] = [
    ['Sorteo', formatearFecha(rifa.fechaSorteo)],
    ['Boletos', formatearCantidad(rifa.boletos)],
    ['Hora', rifa.horaSorteo],
    azar ? ['Ganador', 'Al azar en vivo'] : ['Lotería', datosLoteria(rifa.loteria).nombre.replace(/^Lotería (de |del )?/, '')],
  ];
  return (
    <Marco activo="rifas" celular={{ titulo: 'Vista previa', atras: `/rifas/${encodeURIComponent(rifa.id)}/revision` }}>
      <div className="rw-r-previa__tira" role="status">
        <Icono nombre="ojo" />
        <p>Vista previa. Los botones no funcionan aquí.</p>
        <Boton variante="secundario" compacto onClick={alVolver}>
          Volver a mi rifa
        </Boton>
      </div>
      <div className="rw-r-previa">
        {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-r-previa__foto" /> : <PortadaPremio premio={rifa.premio} tamanoIcono={48} className="rw-r-previa__foto" />}
        <div className="rw-r-previa__datos">
          <SelloGarantias nivel={rifa.autorizacion ? 'cinco' : 'verificada'} {...(rifa.autorizacion ? { resolucion: rifa.autorizacion } : {})} />
          <h1>{rifa.titulo}</h1>
          {rifa.combo ? <p className="rw-r-previa__rifador">{`${rifa.combo.premios.length} premios para una sola persona`}</p> : null}
          {rifador ? <p className="rw-r-previa__rifador">{rifador}</p> : null}
          <p className="rw-r-previa__precio">
            <b>{sinCortar(formatearPesos(rifa.precio))}</b>
            <span>por boleto</span>
          </p>
          <dl>
            {datos.map(([t, v]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {rifa.autorizacion ? null : <Nota>{SIN_AUTORIZACION}</Nota>}
          <Boton className="rw-r-previa__boton" deshabilitado>
            Elegir números
          </Boton>
        </div>
      </div>
    </Marco>
  );
}

function Publicada({ rifa }: { rifa: Rifa }) {
  const panel = `/rifas/${encodeURIComponent(rifa.id)}`;
  const acciones = (
    <>
      <Boton icono="compartir" comoEnlace={Link} href={`${panel}?pestana=compartir`}>
        Compartir mi rifa
      </Boton>
      <Boton variante="secundario" comoEnlace={Link} href={panel}>
        Ver el panel de ventas
      </Boton>
    </>
  );
  return (
    <MarcoRevision rifa={rifa} estado={{ tono: 'exito', texto: 'En venta' }}>
      <div className="rw-r-publicada">
        <section className="rw-r-estado rw-r-estado--trebol" role="status">
          <small>Ya está en venta</small>
          <h2>Tu rifa está al aire</h2>
          <p>Compártela para que lleguen los primeros compradores.</p>
        </section>
        {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-r-publicada__foto" /> : <PortadaPremio premio={rifa.premio} tamanoIcono={32} className="rw-r-publicada__foto" />}
        <h3>{rifa.titulo}</h3>
        <p>
          {sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)}
          <br />
          Sortea el {formatearFecha(rifa.fechaSorteo)}
        </p>
        <div className="rw-r-acciones rw-solo-escritorio">{acciones}</div>
      </div>
      <div className="rw-p-solo-barra rw-p-solo-barra--dos">
        <BarraAccion accion={acciones} etiqueta="Tu rifa ya está en venta" />
      </div>
    </MarcoRevision>
  );
}

/** `firmada` y `poliza-enviada`: el respaldo como queda, sin pasar por el código. */
function respaldoDeVariante(r: Respaldo | null, variante: string): Respaldo | null {
  if (!r || (variante !== 'firmada' && variante !== 'poliza-enviada')) return r;
  if (variante === 'firmada') return { ...r, estado: 'firmado', puedeFirmar: false, cumple: 'respaldo', compromiso: { ...r.compromiso, firmado: '2026-11-30T10:50:00-05:00' } };
  const { cumple: _, ...resto } = r;
  return { ...resto, poliza: { aseguradora: 'Aseguradora de ejemplo', numero: '0000000', valorAsegurado: r.cubreHasta, vigenteHasta: '2027-05-15', documentoRef: 'ARC-1', estado: 'En revisión' } };
}

export function R13Revision({ id }: { id: string }) {
  const variante = useVariante();
  const repo = useRepositorio();
  const router = useRouter();
  const celular = useCelular();
  /** Al firmar el respaldo en celular se vuelve con la hoja de publicar abierta. */
  const pidePublicar = useSearchParams().get('publicar') === '1';
  const carga = useDatos(
    async (r) => {
      const [rifa, reglas, inicio, rifador, respaldo] = await Promise.all([r.obtenerRifa(id), r.obtenerReglas(), r.obtenerInicio().catch(() => null), r.obtenerRifador().catch(() => null), r.obtenerRespaldo(id).catch(() => null)]);
      return { rifa, reglas, cupo: inicio?.cupo ?? null, rifador, respaldo, hora: horaAhora() };
    },
    [id],
  );
  const { datos, viejo } = useUltimos(carga);
  const [capa, setCapa] = useState<Capa>(pidePublicar ? 'publicar' : null);
  const [previa, setPrevia] = useState(variante === 'previa');
  const [publicada, setPublicada] = useState<Rifa | null>(null);
  const [publicando, setPublicando] = useState(false);
  /** Publicar sí espera a que acepte los textos legales que cambiaron. */
  const textos = useTextosPendientes();
  /** Por qué no se publicó: lo que responde el servidor o un problema de conexión. */
  const [falloPublicar, setFalloPublicar] = useState<string | null>(null);
  const [falloDescarga, setFalloDescarga] = useState<string | null>(null);
  const [pasoRespaldo, setPasoRespaldo] = useState<PasoRespaldo | null>(PASO_DE_VARIANTE[variante] ?? null);
  /** El respaldo después de firmar o de subir la póliza, sin volver a cargar la página. */
  const [respaldoNuevo, setRespaldoNuevo] = useState<Respaldo | null>(null);
  /** Al volver de «Corregir» en celular. */
  const corregida = useSearchParams().get('aviso') === 'correccion';
  const [aviso, setAviso] = useState<string | null>(variante === 'firmada' ? AVISOS_RESPALDO.firmado : variante === 'poliza-enviada' ? AVISOS_RESPALDO.poliza : corregida ? 'Enviamos tu corrección.' : null);
  const cerrar = useFija(() => {
    if (publicando) return;
    setCapa(null);
    setFalloPublicar(null);
    setFalloDescarga(null);
  });

  if (variante === 'error' || (carga.estado === 'error' && !datos)) return <RevisionError reintentar={carga.recargar} />;
  if (variante === 'cargando' || !datos) return <RevisionCargando />;

  const { reglas, cupo, rifador, hora } = datos;
  // «aprobada» muestra la rifa del ejemplo sin número: el nivel «Verificada por Clover».
  const rifa: Rifa = variante === 'aprobada' ? (({ autorizacion: _, ...r }) => r)(datos.rifa) : datos.rifa;
  if (publicada || variante === 'publicada') return celular ? <PublicadaCelular rifa={publicada ?? rifa} /> : <Publicada rifa={publicada ?? rifa} />;
  if (previa) {
    const VistaPrevia = celular ? PreviaCelular : Previa;
    return <VistaPrevia rifa={rifa} rifador={rifador ? [rifador.nombre, rifador.ciudad].filter(Boolean).join(' · ') : null} alVolver={() => setPrevia(false)} />;
  }

  const vista = variante === 'sin-conexion' || variante === 'previa' ? 'en-revision' : vistaDe(rifa, variante);
  const total = adelantoDe(rifa, reglas);
  const respaldo = vista === 'cerrada' ? null : (respaldoNuevo ?? respaldoDeVariante(datos.respaldo, variante));
  const falta = pendienteDe(respaldo);
  /** Una «Verificada por Clover» no paga antes: no hay comprobante. */
  const sinPago = rifa.nivelGarantias === 'verificada' || !total;
  const fechaPago = rifa.enviada ?? rifa.creada;
  const conceptos = rifa.poliza?.modo === 'propia' ? 'Derechos y comisión' : 'Derechos, comisión y póliza';
  const quedan = cupo ? cupo.maximo - cupo.usadas : null;

  const publicar = async () => {
    setPublicando(true);
    setFalloPublicar(null);
    try {
      const r = await repo.publicarRifa(id);
      setCapa(null);
      setPublicada(r);
    } catch (e) {
      const api = e instanceof ErrorRepositorio ? e.codigoApi : undefined;
      if (respaldo && (api === 'RESPALDO_SIN_FIRMAR' || api === 'RESPALDO_SUPERA_TOPE')) {
        const paso = api === 'RESPALDO_SIN_FIRMAR' ? 'compromiso' : 'tope';
        setCapa(null);
        if (celular) router.push(rutaPasoRespaldo(id, paso));
        else setPasoRespaldo(paso);
        return;
      }
      setFalloPublicar(e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'Revisa tu conexión e intenta de nuevo.');
    } finally {
      setPublicando(false);
    }
  };

  const bajarComprobante = () =>
    void descargar(repo, { clave: 'comprobante_publicacion', rifaId: rifa.id }, () => descargarComprobante({ numero: rifa.comprobanteDerechos, titulo: rifa.titulo, valor: total, fecha: fechaPago })).then((r) => setFalloDescarga(r.ok ? null : r.mensaje));

  if (celular) {
    return (
      <RevisionCelular
        rifa={rifa}
        vista={vista}
        respaldo={respaldo}
        rifador={rifador}
        total={sinPago ? 0 : total}
        fechaPago={fechaPago}
        conceptos={conceptos}
        cierre={textoCierre(rifa, reglaCierre(reglas).texto)}
        cupo={cupo}
        sinRed={viejo || variante === 'sin-conexion'}
        recargar={carga.recargar}
        hoja={capa}
        alHoja={(h) => (h ? setCapa(h) : cerrar())}
        alVerPrevia={() => setPrevia(true)}
        antesDePublicar={textos.antesDe}
        publicar={() => void publicar()}
        publicando={publicando}
        falloPublicar={falloPublicar}
        descargar={bajarComprobante}
        falloDescarga={falloDescarga}
        capas={
          <>
            {textos.dialogo}
            {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso(null)} /> : null}
          </>
        }
      />
    );
  }

  const combo = rifa.combo;
  const devuelto = vista === 'observaciones' && !!combo?.premios.some((p) => p.estado === 'devuelto');
  const accion =
    devuelto && combo ? (
      <BotonCorregir rifa={rifa} plan={combo} />
    ) : vista === 'observaciones' ? (
      <Boton variante="compra" onClick={() => router.push(`/crear/evidencias?estado=correccion&rifa=${encodeURIComponent(id)}`)}>
        Corregir
      </Boton>
    ) : vista === 'autorizada' && falta === 'firma' ? (
      <Boton variante="compra" onClick={() => setPasoRespaldo('compromiso')}>
        Firmar el compromiso
      </Boton>
    ) : vista === 'autorizada' && falta === 'tope' ? (
      <Boton onClick={() => setPasoRespaldo(respaldo?.topePedido ? 'persona' : 'tope')}>Resolver el respaldo</Boton>
    ) : vista === 'autorizada' && falta === 'poliza' ? null : vista === 'autorizada' ? (
      <Boton onClick={() => textos.antesDe(() => setCapa('publicar'))}>Publicar rifa</Boton>
    ) : vista === 'en-venta' ? (
      <Boton comoEnlace={Link} href={`/rifas/${encodeURIComponent(id)}`}>Ver el panel de ventas</Boton>
    ) : null;

  const menu = (
    <MenuEmergente etiqueta="Más opciones" ancho={336} boton={(p) => <BotonIcono icono="mas-opciones" etiqueta="Más opciones" {...p} />}>
      <FilaMenu icono="ojo" alElegir={() => setPrevia(true)}>
        Ver cómo la verán
      </FilaMenu>
      {sinPago ? null : (
        <FilaMenu icono="derechos-pagados" alElegir={() => setCapa('comprobante')}>
          Ver el comprobante
        </FilaMenu>
      )}
      <FilaMenu icono="mensajes" href="/historial?seccion=soporte">
        Escribir a soporte
      </FilaMenu>
    </MenuEmergente>
  );

  return (
    <MarcoRevision
      rifa={rifa}
      estado={etiquetaDe(rifa, vista)}
      acciones={menu}
      capas={
        <>
          {textos.dialogo}
          <Dialogo
            abierto={capa === 'publicar'}
            alCerrar={cerrar}
            titulo={falloPublicar ? 'No pudimos publicarla' : '¿Publicar tu rifa?'}
            pie={
              <>
                <Boton variante="secundario" onClick={cerrar} deshabilitado={publicando}>
                  {falloPublicar ? 'Ahora no' : 'Todavía no'}
                </Boton>
                <Boton variante="compra" cargando={publicando} onClick={() => void publicar()}>
                  {falloPublicar ? 'Intentar de nuevo' : 'Publicar ahora'}
                </Boton>
              </>
            }
          >
            {falloPublicar ? (
              <p role="alert">Tu rifa sigue aprobada y nada cambió. {falloPublicar}</p>
            ) : (
              <>
                <dl className="rw-r-filas">
                  <div>
                    <dt>Boletos</dt>
                    <dd>{sinCortar(`${formatearCantidad(rifa.boletos)} a ${formatearPesos(rifa.precio)}`)}</dd>
                  </div>
                  <div>
                    <dt>Cierran las ventas</dt>
                    <dd>{rifa.cierreVentas ? `${formatearFecha(rifa.cierreVentas)} · ${formatearHora(rifa.cierreVentas)}` : reglaCierre(reglas).texto}</dd>
                  </div>
                  <div>
                    <dt>Sorteo</dt>
                    <dd>
                      {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}
                    </dd>
                  </div>
                  <div>
                    <dt>Con</dt>
                    <dd>{rifa.tipoSorteo === 'aleatorio' ? 'Número al azar en vivo' : datosLoteria(rifa.loteria).nombre}</dd>
                  </div>
                </dl>
                <Nota>{rifa.autorizacion ? `Los compradores verán «5 garantías» con el número ${rifa.autorizacion}.` : `${SIN_AUTORIZACION} Los compradores verán «Verificada por Clover».`}</Nota>
                <p className="rw-c-pequeno">Saldrá en Descubrir y en Rifas, y se abren las ventas. Después de publicarla no puedes cambiar el premio, el precio ni la fecha.</p>
              </>
            )}
          </Dialogo>
          <Dialogo
            abierto={capa === 'comprobante'}
            alCerrar={cerrar}
            titulo="Comprobante"
            pie={
              <Boton
                icono="descargar"
                onClick={bajarComprobante}
              >
                Descargar comprobante
              </Boton>
            }
          >
            <dl className="rw-r-filas">
              <div className="is-total">
                <dt>Pagaste</dt>
                <dd>{sinCortar(formatearPesos(total))}</dd>
              </div>
              <div>
                <dt>Concepto</dt>
                <dd>{conceptos}</dd>
              </div>
              <div>
                <dt>Fecha</dt>
                <dd>{formatearFecha(fechaPago)}</dd>
              </div>
              {rifa.comprobanteDerechos ? (
                <div>
                  <dt>Número</dt>
                  <dd>{soloNumero(rifa.comprobanteDerechos)}</dd>
                </div>
              ) : null}
            </dl>
            {falloDescarga ? <p role="alert">{falloDescarga}</p> : null}
          </Dialogo>
          <Dialogo abierto={capa === 'resolucion'} alCerrar={cerrar} titulo="Autorización del operador" pie={<Boton onClick={cerrar}>Entendido</Boton>}>
            <p className="rw-r-resolucion">{rifa.autorizacion}</p>
            <p>El operador autorizó la rifa «{rifa.titulo}». El documento de la resolución lo entrega el operador.</p>
          </Dialogo>
          {respaldo ? (
            <DialogosRespaldo
              rifa={rifa}
              respaldo={respaldo}
              rifador={rifador}
              paso={pasoRespaldo}
              variante={variante}
              alPaso={setPasoRespaldo}
              alCambiar={(r, que) => {
                setRespaldoNuevo(r);
                if (que !== 'persona') setAviso(AVISOS_RESPALDO[que]);
              }}
            />
          ) : null}
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso(null)} /> : null}
        </>
      }
    >
      {viejo || variante === 'sin-conexion' ? <AvisoSinRed hora={hora} alReintentar={carga.recargar} texto="Es el último estado que tenemos, de las" /> : null}
      <div className="rw-r-cols">
        <div>
          {devuelto && combo ? <EstadoCombo plan={combo} verificada={rifa.nivelGarantias === 'verificada'} /> : <Estado rifa={rifa} vista={vista} falta={falta} alVerPrevia={() => setPrevia(true)} />}
          {combo && (devuelto || vista === 'en-revision' || vista === 'corregida') ? <PremiosRevisados rifa={rifa} plan={combo} /> : null}
          {accion ? <div className="rw-r-acciones rw-solo-escritorio">{accion}</div> : null}
        </div>
        <div className="rw-r-lado">
          <section>
            <h2>{devuelto ? 'Lo que falta para publicar' : 'Cómo va'}</h2>
            <Linea pasos={devuelto && combo ? lineaCombo(rifa, combo) : construirLinea(rifa, vista)} alVerResolucion={() => setCapa('resolucion')} />
          </section>
          {vista === 'autorizada' ? (
            <section>
              <h2>Lo que verán los compradores</h2>
              <TarjetaGarantias rifa={rifa} {...(rifador ? { rifador: rifador.nombre } : {})} alVer={{ autorizacion: () => setCapa('resolucion'), derechos: () => setCapa('comprobante') }} />
            </section>
          ) : null}
          <section aria-label={sinPago ? 'Respaldo y ayuda' : 'Tu pago y ayuda'}>
            <div className="rw-c-tarjeta rw-r-lista">
              {respaldo ? (
                <button type="button" onClick={() => router.push(`/rifas/${encodeURIComponent(id)}/respaldo`)}>
                  <span className="cl-icono-caja">
                    <Icono nombre="poliza" />
                  </span>
                  <span className="rw-c-fila__texto">
                    <b>Respaldo de entrega</b>
                    <small>{detalleRespaldo(respaldo)}</small>
                  </span>
                  <Icono nombre="adelante" tamano={20} />
                </button>
              ) : null}
              {sinPago ? null : <button type="button" onClick={() => setCapa('comprobante')} aria-label={`Pagaste ${formatearPesos(total)}, ver el comprobante`}>
                <span className="cl-icono-caja">
                  <Icono nombre="derechos-pagados" />
                </span>
                <span className="rw-c-fila__texto">
                  <b>Pagaste {sinCortar(formatearPesos(total))}</b>
                  <small>
                    {formatearFecha(fechaPago)} · {conceptos}
                  </small>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </button>}
              <button type="button" onClick={() => router.push('/historial?seccion=soporte')}>
                <span className="cl-icono-caja">
                  <Icono nombre="mensajes" />
                </span>
                <span className="rw-c-fila__texto">
                  <b>¿Dudas? Escríbenos</b>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </button>
            </div>
            {vista === 'en-revision' && cupo && quedan !== null ? (
              <p className="rw-c-pequeno">{quedan === 1 ? `Te queda 1 rifa en ${cupo.mes}.` : quedan > 1 ? `Te quedan ${quedan} rifas en ${cupo.mes}.` : `Ya usaste tus ${cupo.maximo} rifas de ${cupo.mes}.`}</p>
            ) : null}
          </section>
        </div>
      </div>
      {accion ? (
        <div className="rw-p-solo-barra">
          <BarraAccion accion={accion} etiqueta="Qué sigue" />
        </div>
      ) : null}
    </MarcoRevision>
  );
}
