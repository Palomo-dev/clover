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
import { premioCorto, pronombrePremio, segunPremio } from '@/locales/f2/formato';
import { enlaceReclamoPremio, type DatosPremio } from '@/locales/f2/proceso';
import { BarraCelular } from './barra-celular';
import { ciudadDeDireccion, diaYMes, franjaConArticulo, momentoCaso, pasosDelCaso } from './caso';
import { PaginaCumplida } from './cumplida';
import { FotoDePremio } from './dibujos';
import { rutaRespaldo } from './respaldo';
import { SubirDeclaracion } from './subir-declaracion';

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
  const enVista = (contenido: ReactNode, acciones?: ReactNode) => (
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
  const pasos = caso && (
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
      </>
    );

  if (momento === 'espera') {
    const { titulo, texto, accion } = porQueNoSePuede(r, { corto, base: `/boletos/${boleto.id}/premio`, entrega, reclamo: clover });
    return enVista(
      <Bloque tono="menta" chapa="Respaldo de entrega" icono="poliza" titulo={titulo} texto={texto} />,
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
        <p className="cw-apoyo cw-caso__nota">Si no te sirve, seguimos buscando {lo === 'la' ? 'la' : 'el'} original. No pierdes tu premio por decir que no.</p>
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
      comprado: { chapa: 'Ya está comprado', titulo: 'Falta la fecha de entrega', texto: `Conseguimos ${corto}. Te avisamos aquí y por correo qué día ${lo} recibes.` },
      recibido: { chapa: 'Lo confirmaste', titulo: `Ya ${lo} tienes`, texto: 'Clover guarda el acta y cierra el respaldo. Te avisamos cuando quede listo.' },
    }[momento];
    return (
      <>
        {enVista(
          <>
            <Bloque tono="pino" chapa={c.chapa} icono="check" titulo={c.titulo} texto={c.texto} />
            {pasos}
            {caso.faltaDeclaracion && (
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
        {dialogo === 'declaracion' && (
          <SubirDeclaracion
            numero={boleto.numero}
            formato={`/premios/${encodeURIComponent(boleto.id)}/declaracion.pdf${opciones ? `?premio=${encodeURIComponent(opciones.premioId)}` : ''}`}
            alCerrar={() => setDialogo(null)}
            alSubir={async (f) => {
              await repo.subirDeclaracion(boleto.id, { nombre: f.name, tamano: f.size, contenido: f }, opciones);
              poner(await repo.respaldoPremio(boleto.id, opciones));
              setDialogo(null);
            }}
          />
        )}
        <Dialogo
          abierto={dialogo === 'recibi'}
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
  return (
    <section className={`cw-caso__bloque cw-caso__bloque--${tono}${tono === 'ambar' ? '' : ` cl-bloque--${tono}`}`} aria-live="polite">
      <Etiqueta tono={tono === 'pino' ? 'exito' : 'activa'} {...(icono ? { icono } : {})}>
        {chapa}
      </Etiqueta>
      <h1>{titulo}</h1>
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
