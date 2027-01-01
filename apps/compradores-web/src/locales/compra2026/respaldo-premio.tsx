'use client';

/**
 * El respaldo de un premio ganado: pedir que Clover responda, ver cómo va, decidir si sirve el equivalente y
 * confirmar que llegó. Tableros RespaldoDia30, RespaldoPedir, RespaldoCurso, RespaldoPropuesta, RespaldoAceptado y
 * RespaldoEntregado. El servidor decide si ya se puede pedir; aquí solo se dice por qué no.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { ErrorDatos, fecha, pesos, type MotivoRespaldo, type PremioRifa, type RespaldoPremio, type Rifa } from '@clover/datos-compradores';
import { AreaTexto, Campo, Entrada, Etiqueta } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { EnlaceDocumento } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { Icono, Migas, Pagina } from '@/locales';
import { Cargando, Columnas, Dialogo, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion, FotoRifa, Tarjeta } from '@/locales/kit';
import { useSinRed } from '@/locales/f1/comun';
import { Cuadro, Datos, Filas, Franja, Historia } from '@/locales/f2/comunes';
import { AvisoCelular, CajaCelular, Columna, DatosCelular, DockCelular, EnlaceCelular, EstadoCelular, Fila, Grupo, MensajeCelular, PasosCelular, useCelular } from '@/locales/f2/celular';
import { errorDeArchivo } from '@/locales/f2/carga';
import { FilaDeRifa, HojaArchivo } from '@/locales/f2/entrega-celular';
import { comoPdf } from '@/locales/f2/foto-a-pdf';
import { premioCorto, pronombrePremio, segunPremio } from '@/locales/f2/formato';
import { enlaceReclamoPremio, type DatosPremio } from '@/locales/f2/proceso';
import { BarraCelular } from './barra-celular';
import { ciudadDeDireccion, diaYMes, franjaConArticulo, momentoCaso, pasosDelCaso } from './caso';
import { PaginaCumplida } from './cumplida';
import { FotoDePremio } from './dibujos';
import { rutaRespaldo } from './respaldo';
import { DECLARACION, SubirDeclaracion } from './subir-declaracion';

const ACTA = '/ejemplo/acta-entrega.pdf';
const MOTIVOS: readonly (readonly [MotivoRespaldo, string])[] = [
  ['no_entregado', 'No me han entregado nada'],
  ['otra_cosa', 'Me entregaron otra cosa'],
  ['danado', 'Llegó dañado o incompleto'],
];
const PROMESAS: readonly (readonly [NombreIcono, string, string, string])[] = [
  ['verificado', 'No peleas con nadie', 'No tienes que pelear con nadie', 'Nosotros hablamos con el rifador'],
  ['regalo', 'Recibes el mismo premio', 'Recibes el mismo premio', 'O uno equivalente, de igual valor'],
  ['check', 'No pagas nada', 'No pagas nada', 'Tampoco el envío'],
];

const mensajeDe = (e: unknown, porDefecto: string) => (e instanceof ErrorDatos && e.message ? e.message : porDefecto);

export function RespaldoDelPremio({ datos, premioId }: { datos: DatosPremio; premioId?: string | undefined }) {
  const sinRed = useSinRed();
  const celular = useCelular();
  const { boleto, rifa } = datos.actual;
  const opciones = premioId ? { premioId } : undefined;
  const consulta = useConsulta((repo) => repo.respaldoPremio(boleto.id, opciones), [boleto.id, premioId]);
  const premio = rifa.premios?.find((p) => p.id === premioId);
  const migas = (
    <Migas
      pasos={[
        { texto: 'Boletos', href: '/boletos' },
        { texto: boleto.numero, href: `/boletos/${boleto.id}` },
        ...(premioId ? [{ texto: 'Tus premios', href: `/boletos/${boleto.id}/premio/entrega` }] : []),
        { texto: 'Respaldo de entrega' },
      ]}
    />
  );
  if (celular && consulta.estado !== 'listo')
    return (
      <Columna corta className="cb-sinpie cb-sindock">
        {consulta.estado === 'error' ? (
          <EstadoCelular
            error
            icono="alerta"
            titulo="No pudimos cargar el respaldo"
            texto="Intenta de nuevo en un momento."
            acciones={
              <button type="button" className="cl-btn" onClick={consulta.recargar}>
                Intentar de nuevo
              </button>
            }
          />
        ) : (
          <div className="cb-carga" role="status" aria-label="Cargando el respaldo">
            {[208, 88, 200].map((alto) => (
              <span key={alto} className="cl-esqueleto" style={{ height: alto }} />
            ))}
          </div>
        )}
      </Columna>
    );
  if (consulta.estado === 'error')
    return (
      <Pagina className="cw-llena">
        {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga titulo="No pudimos cargar el respaldo" alReintentar={consulta.recargar} />}
      </Pagina>
    );
  if (consulta.estado !== 'listo')
    return (
      <Pagina>
        {migas}
        <Cargando etiqueta="Cargando el respaldo">
          <div className="cw-premio__esqueleto" aria-hidden="true">
            <div>
              <Esqueleto alto={236} />
              <Esqueleto alto={160} />
            </div>
            <Esqueleto alto={440} />
          </div>
        </Cargando>
      </Pagina>
    );
  return <Caso r={consulta.datos} poner={consulta.poner} datos={datos} premio={premio} opciones={opciones} migas={migas} />;
}

function Caso({
  r,
  poner,
  datos,
  premio,
  opciones,
  migas,
}: {
  r: RespaldoPremio;
  poner: (r: RespaldoPremio) => void;
  datos: DatosPremio;
  premio: PremioRifa | undefined;
  opciones: { premioId: string } | undefined;
  migas: ReactNode;
}) {
  const repo = useRepositorio();
  const celular = useCelular();
  const pedido = useSearchParams().get('dialogo');
  const [dialogo, setDialogo] = useState<'pedir' | 'recibi' | 'declaracion' | null>(pedido === 'pedir' || pedido === 'recibi' ? pedido : null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const { boleto, rifa, rifador } = datos.actual;

  // En un combo se nombra el premio que falta, no el combo.
  const nombrado: Pick<Rifa, 'nombre' | 'premioCorto'> = premio || rifa.esCombo ? { nombre: r.premio } : rifa;
  const corto = premioCorto(nombrado);
  const lo = pronombrePremio(nombrado);
  const momento = momentoCaso(r);
  const caso = r.caso;
  const ciudad = caso ? ciudadDeDireccion(caso.direccion) : undefined;
  const clover = enlaceReclamoPremio(boleto.id);
  const entrega = `/boletos/${boleto.id}/premio/entrega`;

  const hacer = async (accion: () => Promise<RespaldoPremio>, porDefecto: string) => {
    setOcupado(true);
    setFallo(null);
    try {
      poner(await accion());
      setDialogo(null);
    } catch (e) {
      setFallo(mensajeDe(e, porDefecto));
    } finally {
      setOcupado(false);
    }
  };

  if (momento === 'cumplido' && caso)
    return (
      <PaginaCumplida
        icono="insignia"
        titulo="Clover cumplió"
        texto={`Recibiste ${corto.replace(/^(la|el) /, 'tu ')} el ${fecha(caso.recibidoEn ?? caso.entregadoEn ?? caso.pedidoEn)}. ${r.respaldo ? `El respaldo ${r.respaldo} quedó cerrado y guardamos el acta.` : 'Guardamos el acta.'}`}
        acciones={
          <>
            <EnlaceDocumento className="cl-btn" ejemplo={ACTA} api={`/premios/${encodeURIComponent(boleto.id)}/acta.pdf${opciones ? `?premio=${encodeURIComponent(opciones.premioId)}` : ''}`}>
              Ver el acta de entrega
            </EnlaceDocumento>
            <Link className="cl-btn cl-btn--secundario" href="/boletos">
              Volver a mis boletos
            </Link>
          </>
        }
      />
    );

  const elPremio = celular && (
    <FilaDeRifa
      rifa={rifa}
      {...(premio ? { foto: <FotoDePremio premio={premio} />, nombre: premio.nombre } : {})}
      detalle={rifador.nombre}
      derecha={
        <Etiqueta tono="activa">
          <span className="cl-oculto">Boleto </span>
          {boleto.numero}
        </Etiqueta>
      }
    />
  );
  // Si aceptó un premio equivalente, ese es el que va a recibir.
  const aceptado = caso?.equivalenteAceptado;
  const elAceptado = celular && aceptado && (
    <div className="ca-tarjeta cb-propuesta__cual">
      <span>
        <FotoDePremio premio={{ nombre: aceptado.descripcion, categoria: rifa.categoria, ...(aceptado.foto && /^(https?:|\/)/.test(aceptado.foto) ? { portada: aceptado.foto } : {}) }} />
      </span>
      <div>
        <small>Lo que aceptaste</small>
        <b>{aceptado.descripcion}</b>
        <small>{pesos(aceptado.valor, rifa.moneda)}</small>
      </div>
    </div>
  );
  const formatoDeclaracion = `/premios/${encodeURIComponent(boleto.id)}/declaracion.pdf${opciones ? `?premio=${encodeURIComponent(opciones.premioId)}` : ''}`;
  const subirDeclaracion = async (f: File) => {
    await repo.subirDeclaracion(boleto.id, { nombre: f.name, tamano: f.size, contenido: f }, opciones);
    return repo.respaldoPremio(boleto.id, opciones);
  };
  const lateral = (
    <>
      <Tarjeta className="cw-premio__tarjeta cw-caso__premio">
        <div className="cw-foto">{premio ? <FotoDePremio premio={premio} /> : <FotoRifa rifa={rifa} />}</div>
        <div className="cw-caso__nombre">
          <h2>{r.premio || rifa.nombre}</h2>
          <p className="cw-solo-celular">{rifador.nombre}</p>
        </div>
        <span className="cw-caso__numero cw-solo-celular">
          <span className="cl-oculto">Boleto </span>
          {boleto.numero}
        </span>
        <Filas
          className="cw-solo-escritorio"
          datos={[
            ['Valor', pesos(r.valorPremio ?? premio?.valor ?? rifa.valorPremio, rifa.moneda)],
            ['Rifador', rifador.nombre],
            ['Se sorteó', fecha(rifa.fechaSorteo)],
          ]}
        />
      </Tarjeta>
      <div className="cw-enlaces">
        {r.respaldo && (
          <Link className="cw-enlace" href={rutaRespaldo(r.respaldo)}>
            Qué es el respaldo
          </Link>
        )}
        <Link className="cw-enlace" href="/perfil/cuenta/reclamos">
          Mis reclamos
        </Link>
      </div>
    </>
  );
  const enCelular = (contenido: ReactNode, acciones?: ReactNode, apilado?: boolean) => (
    <>
      <Columna corta className={`cb-sinpie${apilado ? ' cb-dosbotones' : ''}`}>
        {contenido}
        {fallo && !dialogo && (
          <AvisoCelular tono="alerta" icono="alerta">
            {fallo}
          </AvisoCelular>
        )}
        {r.respaldo && <EnlaceCelular href={rutaRespaldo(r.respaldo)}>Qué es el respaldo</EnlaceCelular>}
      </Columna>
      {acciones && <DockCelular {...(apilado ? { apilado } : {})}>{acciones}</DockCelular>}
    </>
  );
  const enVista = (contenido: ReactNode, acciones?: ReactNode) => celular ? enCelular(contenido, acciones, momento === 'propuesta') : (
    <Pagina className="cw-caso">
      {migas}
      <Columnas className="cw-premio" etiquetaLateral="Tu premio" lateral={lateral}>
        {contenido}
        {fallo && !dialogo && (
          <Franja icono="alerta" tono="ambar" className="cw-caso__fallo">
            {fallo}
          </Franja>
        )}
        {acciones && <div className="cw-caso__acciones cw-solo-escritorio">{acciones}</div>}
      </Columnas>
      {acciones && <BarraCelular>{acciones}</BarraCelular>}
    </Pagina>
  );
  const pasos = caso && celular ? (
    <div className="ca-tarjeta">
      <PasosCelular etiqueta="Cómo va tu respaldo" pasos={pasosDelCaso(caso)} />
    </div>
  ) : caso && (
    <Tarjeta className="cw-caso__pasos">
      <Historia etiqueta="Cómo va tu respaldo" pasos={pasosDelCaso(caso)} />
    </Tarjeta>
  );
  const escribir = (
    <Link className="cl-btn" href={clover}>
      <Icono nombre="mensajes" />
      Escribirle a {caso?.atiende ?? 'Clover'}
    </Link>
  );

  const dialogoPedir = (
    <DialogoPedir
      abierto={dialogo === 'pedir'}
      direccionInicial={direccionDe(datos)}
      ocupado={ocupado}
      fallo={fallo}
      alCerrar={() => {
        setDialogo(null);
        setFallo(null);
      }}
      alEnviar={(p) => void hacer(() => repo.pedirRespaldo(boleto.id, p, opciones), 'No pudimos enviar tu pedido. Intenta de nuevo.')}
    />
  );
  if (momento === 'pedir' && celular)
    return (
      <>
        {enCelular(
          <>
            <Bloque
              tono="ambar"
              chapa="30 días"
              icono="reloj"
              titulo="Tu premio no ha llegado"
              texto={r.venceRifador ? `El plazo para entregarte ${corto} venció el ${fecha(r.venceRifador)}. Desde hoy responde Clover.` : `Venció el plazo para entregarte ${corto}. Desde hoy responde Clover.`}
            />
            {elPremio}
            <Grupo>
              <Fila icono="verificado" titulo="No tienes que pelear con nadie" detalle="Nosotros hablamos con el rifador" />
              <Fila icono="regalo" titulo="Recibes el mismo premio" detalle="O uno equivalente, de igual o mayor valor" />
              <Fila icono="check" titulo="No pagas nada" />
            </Grupo>
          </>,
          <button type="button" className="cl-btn" onClick={() => setDialogo('pedir')}>
            Pedir que Clover responda
          </button>,
        )}
        {dialogoPedir}
      </>
    );

  if (momento === 'pedir')
    return (
      <>
        {enVista(
          <>
            <Bloque
              tono="ambar"
              chapa="30 días"
              icono="reloj"
              titulo="Tu premio no ha llegado"
              texto={r.venceRifador ? `El plazo para entregarte ${corto} venció el ${fecha(r.venceRifador)}. Desde hoy responde Clover.` : `Venció el plazo para entregarte ${corto}. Desde hoy responde Clover.`}
            >
              <button type="button" className="cl-btn cw-solo-escritorio" onClick={() => setDialogo('pedir')}>
                Pedir que Clover responda
                <Icono nombre="adelante" />
              </button>
            </Bloque>
            <ul className="cw-caso__promesas">
              {PROMESAS.map(([icono, titulo, enCelular, texto]) => (
                <li key={titulo}>
                  <Cuadro icono={icono} />
                  <div>
                    <h2>
                      <span className="cw-solo-escritorio">{titulo}</span>
                      <span className="cw-solo-celular">{enCelular}</span>
                    </h2>
                    <p>{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </>,
        )}
        <BarraCelular>
          <button type="button" className="cl-btn" onClick={() => setDialogo('pedir')}>
            Pedir que Clover responda
          </button>
        </BarraCelular>
        {dialogoPedir}
      </>
    );

  if (momento === 'espera') {
    const { titulo, texto, accion } = porQueNoSePuede(r, { corto, base: `/boletos/${boleto.id}/premio`, entrega, reclamo: clover });
    return enVista(
      <>
        <Bloque tono="menta" chapa="Respaldo de entrega" icono="poliza" titulo={titulo} texto={texto} />
        {elPremio}
      </>,
      <>
        <Link className="cl-btn" href={accion.href}>
          {accion.texto}
        </Link>
      </>,
    );
  }

  if (momento === 'propuesta' && caso?.propuesta) {
    const p = caso.propuesta;
    const valia = r.valorPremio ?? premio?.valor ?? rifa.valorPremio;
    return enVista(
      <>
        <Bloque tono="trebol" chapa="Tú decides" titulo={`Encontramos ${lo === 'la' ? 'una' : 'uno'} ${p.valor >= valia ? 'igual o mejor' : 'parecido'.replace(/o$/, lo === 'la' ? 'a' : 'o')}`} texto={p.porQue ?? `El original no se consigue. Te proponemos ${lo === 'la' ? 'esta' : 'este'}.`} />
        {celular ? (
          <div className="ca-tarjeta cb-propuesta">
            <div className="cb-propuesta__cual">
              <span>
                <FotoDePremio premio={{ nombre: p.descripcion, categoria: rifa.categoria, ...(p.foto && /^(https?:|\/)/.test(p.foto) ? { portada: p.foto } : {}) }} />
              </span>
              <div>
                <h3>{p.descripcion}</h3>
                {p.detalle && <small>{p.detalle}</small>}
              </div>
            </div>
            <DatosCelular
              pares={[
                { rotulo: 'Valor', valor: pesos(p.valor, rifa.moneda) },
                { rotulo: `${lo === 'la' ? 'La tuya' : 'El tuyo'} valía`, valor: pesos(valia, rifa.moneda) },
                ...(caso.cita ? [{ rotulo: 'Llega el', valor: fecha(caso.cita.fecha) }] : []),
                ...(ciudad ? [{ rotulo: 'Dónde', valor: ciudad }] : []),
              ]}
            />
          </div>
        ) : (
        <Tarjeta className="cw-caso__propuesta">
          <span className="cw-caso__foto">
            <FotoDePremio premio={{ nombre: p.descripcion, categoria: rifa.categoria, ...(p.foto && /^(https?:|\/)/.test(p.foto) ? { portada: p.foto } : {}) }} />
          </span>
          <div className="cw-caso__cual">
            <h2>{p.descripcion}</h2>
            {p.detalle && <p>{p.detalle}</p>}
          </div>
          <Datos
            columnas={2}
            datos={[
              ['Valor', pesos(p.valor, rifa.moneda)],
              [`${lo === 'la' ? 'La tuya' : 'El tuyo'} valía`, pesos(valia, rifa.moneda)],
              caso.cita && ['Llega el', fecha(caso.cita.fecha)],
              ciudad && ['Dónde', ciudad],
            ]}
          />
        </Tarjeta>
        )}
        <p className={celular ? 'cb-pie' : 'cw-apoyo cw-caso__nota'}>Si no te sirve, seguimos buscando {lo === 'la' ? 'la' : 'el'} original. No pierdes tu premio por decir que no.</p>
      </>,
      <>
        <button type="button" className="cl-btn" disabled={ocupado || !r.puedeResponder} onClick={() => void hacer(() => repo.responderRespaldo(boleto.id, true, opciones), 'No pudimos guardar tu respuesta. Intenta de nuevo.')}>
          Aceptar {lo === 'la' ? 'esta' : 'este'}
        </button>
        <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado || !r.puedeResponder} onClick={() => void hacer(() => repo.responderRespaldo(boleto.id, false, opciones), 'No pudimos guardar tu respuesta. Intenta de nuevo.')}>
          Prefiero esperar {lo === 'la' ? 'la' : 'el'} original
        </button>
      </>,
    );
  }

  if ((momento === 'acordado' || momento === 'comprado' || momento === 'recibido') && caso) {
    const c = {
      acordado: {
        chapa: 'Entrega acordada',
        titulo: `Te llega el ${caso.cita ? diaYMes(caso.cita.fecha) : ''}`,
        texto: `${caso.cita?.franja ? franjaConArticulo(caso.cita.franja) : 'Durante el día'}${ciudad ? ` en ${ciudad}` : ''}. Ten tu cédula a la mano.`,
      },
      comprado: { chapa: 'Ya está comprado', titulo: 'Falta la fecha de entrega', texto: `Conseguimos ${celular && aceptado ? 'el premio que aceptaste' : corto}. Te avisamos aquí y por correo qué día ${lo} recibes.` },
      recibido: { chapa: 'Lo confirmaste', titulo: `Ya ${lo} tienes`, texto: 'Clover guarda el acta y cierra el respaldo. Te avisamos cuando quede listo.' },
    }[momento];
    return (
      <>
        {enVista(
          <>
            <Bloque tono="pino" chapa={c.chapa} icono="check" titulo={c.titulo} texto={c.texto} />
            {pasos}
            {caso.faltaDeclaracion && celular && (
              <div className="ca-tarjeta cb-falta">
                <b>Falta tu declaración firmada para cerrar la entrega.</b>
                <p className="cb-pie">Fírmala y sube la foto o el PDF.</p>
                <div>
                  <button type="button" className="cl-btn cl-btn--compacto" disabled={ocupado} aria-haspopup="dialog" aria-label="Subir la declaración firmada" onClick={() => setDialogo('declaracion')}>
                    {ocupado ? 'Subiendo…' : 'Subirla'}
                  </button>
                  <EnlaceDocumento className="ca-enlace" ejemplo={DECLARACION} api={formatoDeclaracion}>
                    Ver el formato
                  </EnlaceDocumento>
                </div>
              </div>
            )}
            {elAceptado}
            {elPremio}
            {caso.faltaDeclaracion && !celular && (
              <Franja
                icono="firma"
                tono="ambar"
                className="cw-caso__fallo"
                accion={
                  <button type="button" className="cw-enlace" onClick={() => setDialogo('declaracion')}>
                    Subirla
                  </button>
                }
              >
                Falta tu declaración firmada para cerrar la entrega.
              </Franja>
            )}
          </>,
          r.puedeConfirmar && momento !== 'recibido' ? (
            <button type="button" className="cl-btn cl-btn--compra" onClick={() => setDialogo('recibi')}>
              Ya {lo} recibí
            </button>
          ) : (
            escribir
          ),
        )}
        {celular && (
          <>
            <HojaArchivo
              abierta={dialogo === 'declaracion'}
              titulo="Sube la declaración"
              alCerrar={() => setDialogo(null)}
              alElegir={(f) => {
                setDialogo(null);
                const mal = errorDeArchivo(f);
                if (mal) return setFallo(mal === 'peso' ? 'El archivo pesa más de 10 MB. Sube uno más liviano.' : 'Ese formato no sirve. Sube un PDF, JPG o PNG.');
                void hacer(async () => subirDeclaracion(await comoPdf(f)), 'No pudimos subir el archivo. Intenta de nuevo.');
              }}
            />
            <CajaCelular
              abierta={dialogo === 'recibi'}
              alCerrar={() => {
                setDialogo(null);
                setFallo(null);
              }}
              titulo={`¿Ya tienes ${corto}?`}
              texto={`Confírmalo solo si ${lo} tienes en tus manos, ${segunPremio(nombrado, 'completo')} y en buen estado.`}
              acciones={
                <>
                  <button type="button" className="cl-btn cl-btn--compra" disabled={ocupado} onClick={() => void hacer(() => repo.confirmarRespaldo(boleto.id, opciones), 'No pudimos guardar tu confirmación. Intenta de nuevo.')}>
                    Sí, {lo} recibí
                  </button>
                  <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setDialogo(null)}>
                    Todavía no
                  </button>
                </>
              }
            >
              {fallo && (
                <AvisoCelular tono="alerta" icono="alerta">
                  {fallo}
                </AvisoCelular>
              )}
            </CajaCelular>
          </>
        )}
        {dialogo === 'declaracion' && !celular && (
          <SubirDeclaracion
            numero={boleto.numero}
            formato={formatoDeclaracion}
            alCerrar={() => setDialogo(null)}
            alSubir={async (f) => {
              poner(await subirDeclaracion(f));
              setDialogo(null);
            }}
          />
        )}
        <Dialogo
          abierto={dialogo === 'recibi' && !celular}
          alCerrar={() => {
            setDialogo(null);
            setFallo(null);
          }}
          titulo={`¿Ya tienes ${corto}?`}
          className="cw-dialogo--480"
          pie={
            <>
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setDialogo(null)}>
                Todavía no
              </button>
              <button type="button" className="cl-btn cl-btn--compra" disabled={ocupado} onClick={() => void hacer(() => repo.confirmarRespaldo(boleto.id, opciones), 'No pudimos guardar tu confirmación. Intenta de nuevo.')}>
                Sí, {lo} recibí
              </button>
            </>
          }
        >
          <p>Confírmalo solo si {lo} tienes en tus manos, {segunPremio(nombrado, 'completo')} y en buen estado.</p>
          {fallo && (
            <Franja icono="alerta" tono="ambar">
              {fallo}
            </Franja>
          )}
        </Dialogo>
      </>
    );
  }

  if (momento === 'cancelado' && celular)
    return (
      <Columna corta className="cb-sinpie cb-sindock">
        <MensajeCelular
          nivel={2}
          icono="documento"
          titulo="Cerramos este respaldo"
          texto="El rifador registró la entrega de tu premio. Si no lo tienes o algo no está bien, cuéntanos y lo revisamos."
          acciones={
            <>
              <Link className="cl-btn" href={clover}>
                Abrir un reclamo
              </Link>
              <Link className="cl-btn cl-btn--secundario" href={entrega}>
                Ver la entrega
              </Link>
            </>
          }
        />
      </Columna>
    );
  if (momento === 'cancelado')
    return (
      <Pagina className="cw-llena">
        <EstadoCentrado
          icono="documento"
          titulo="Cerramos este respaldo"
          texto="El rifador registró la entrega de tu premio. Si no lo tienes o algo no está bien, cuéntanos y lo revisamos."
          acciones={
            <>
              <Link className="cl-btn" href={clover}>
                Abrir un reclamo
              </Link>
              <Link className="cl-btn cl-btn--secundario" href={entrega}>
                Ver la entrega
              </Link>
            </>
          }
        />
      </Pagina>
    );

  return enVista(
    <>
      <Bloque
        tono="menta"
        chapa="En curso"
        icono="verificado"
        titulo="Clover está respondiendo"
        texto={`${caso?.atiende ? `Te atiende ${caso.atiende}, del equipo de Clover. ` : ''}Te contamos cada paso aquí y por correo.`}
      />
      {pasos}
      {elAceptado}
      {elPremio}
    </>,
    escribir,
  );
}

/** La dirección que ya dio para la entrega; la puede cambiar. */
function direccionDe({ actual, reclamo }: DatosPremio): string {
  const lugar = reclamo.entrega?.lugar ?? '';
  const [antes, calle] = lugar.split(/: (.+)/);
  if (!calle) return '';
  const ciudad = /\ben (.+)$/.exec(antes ?? '')?.[1];
  return ciudad && !calle.includes(ciudad) ? `${calle}, ${ciudad}` : calle || actual.boleto.titular;
}

function porQueNoSePuede(r: RespaldoPremio, d: { corto: string; base: string; entrega: string; reclamo: string }): { titulo: string; texto: string; accion: { texto: string; href: string } } {
  const texto = r.porQueNo?.texto;
  const ver = { texto: 'Ver la entrega', href: d.entrega };
  switch (r.porQueNo?.codigo) {
    case 'PLAZO_VIGENTE':
      return { titulo: 'El rifador está a tiempo', texto: texto ?? `Todavía puede entregarte ${d.corto}.`, accion: ver };
    case 'FALTA_VERIFICAR':
      return { titulo: 'Primero verifica tu identidad', texto: texto ?? 'Desde ahí corre el plazo del rifador.', accion: { texto: 'Verificar mi identidad', href: `${d.base}/identidad` } };
    case 'ENTREGA_CERRADA':
      return { titulo: 'Esta entrega ya se cerró', texto: texto ?? 'Si algo salió mal, abre un reclamo.', accion: { texto: 'Abrir un reclamo', href: d.reclamo } };
    case 'ENTREGA_PAUSADA':
      return { titulo: 'La entrega está en pausa', texto: texto ?? 'Clover está revisando un caso.', accion: ver };
    default:
      return { titulo: 'Te ayudamos por otro camino', texto: texto ?? 'Esta rifa no tiene el respaldo de Clover. Abre un reclamo y te ayudamos.', accion: { texto: 'Abrir un reclamo', href: d.reclamo } };
  }
}

function Bloque({ tono, chapa, icono, titulo, texto, children }: { tono: 'ambar' | 'menta' | 'trebol' | 'pino'; chapa: string; icono?: NombreIcono; titulo: string; texto: string; children?: ReactNode }) {
  const Titulo = useCelular() ? 'h2' : 'h1';
  return (
    <section className={`cw-caso__bloque cw-caso__bloque--${tono}${tono === 'ambar' ? '' : ` cl-bloque--${tono}`}`} aria-live="polite">
      <Etiqueta tono={tono === 'pino' ? 'exito' : 'activa'} {...(icono ? { icono } : {})}>
        {chapa}
      </Etiqueta>
      <Titulo>{titulo}</Titulo>
      <p>{texto}</p>
      {children}
    </section>
  );
}

function DialogoPedir({
  abierto,
  direccionInicial,
  ocupado,
  fallo,
  alCerrar,
  alEnviar,
}: {
  abierto: boolean;
  direccionInicial: string;
  ocupado: boolean;
  fallo: string | null;
  alCerrar: () => void;
  alEnviar: (p: { motivo: MotivoRespaldo; direccion: string; detalle?: string }) => void;
}) {
  const [motivo, setMotivo] = useState<MotivoRespaldo>('no_entregado');
  const [direccion, setDireccion] = useState(direccionInicial);
  const [detalle, setDetalle] = useState('');
  const corta = direccion.trim().length < 8;
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Confirma cómo estás"
      className="cw-dialogo--540 cw-caso-pedir"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" disabled={corta || ocupado} onClick={() => alEnviar({ motivo, direccion: direccion.trim(), ...(detalle.trim() ? { detalle: detalle.trim() } : {}) })}>
          {ocupado ? 'Enviando…' : 'Enviar'}
        </button>
      }
    >
      <fieldset className="cw-opciones-radio">
        <legend>¿Te ha llegado algo?</legend>
        {MOTIVOS.map(([valor, texto]) => (
          <label key={valor}>
            <b>{texto}</b>
            <input type="radio" name="motivo-respaldo" className="cw-radio" checked={motivo === valor} onChange={() => setMotivo(valor)} />
          </label>
        ))}
      </fieldset>
      {motivo !== 'no_entregado' && (
        <Campo etiqueta="Qué pasó" opcional>
          <AreaTexto valor={detalle} alCambiar={setDetalle} filas={2} maxLength={500} placeholder="Máximo 500 caracteres" />
        </Campo>
      )}
      <Campo etiqueta="Dirección de entrega" {...(direccion && corta ? { error: 'Escríbela completa, con la ciudad.' } : {})}>
        <Entrada valor={direccion} autoComplete="street-address" maxLength={200} alCambiar={setDireccion} />
      </Campo>
      {fallo && (
        <Franja icono="alerta" tono="ambar">
          {fallo}
        </Franja>
      )}
    </Dialogo>
  );
}
