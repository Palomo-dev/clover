'use client';

/**
 * Respaldo de entrega en celular, tal como la app (`app/rifa/[id]/respaldo.tsx`): cada paso es una pantalla y va en la
 * dirección (`?paso=`), para que «atrás» del navegador también sirva. Sin paso, el certificado antes o después de publicar.
 * `?estado=` arma las mismas variantes que en computador: `uso`, `compra`, `cerrado`, `cargando`, `error` y las de la firma.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  ErrorRepositorio,
  escenaRespaldo,
  formatearFecha,
  formatearHora,
  formatearPesos,
  pasosDelCaso,
  type CasoRespaldoRifa,
  type CertificadoRespaldo,
  type CodigoEnviado,
  type Respaldo,
  type RespaldoDeRifa,
  type Rifa,
  type Rifador,
} from '@clover/datos-rifadores';
import { Bloque, Boton, Etiqueta, Icono, InsigniaVerificado, Logo, Qr, type TonoEtiqueta } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante } from '@/locales/kit';
import { ahoraDe } from '@/locales/regalos/comun';
import { bajarRespaldo } from '@/locales/respaldo/bajar';
import { useVariante } from '@/locales/variante';
import { CajaCodigo, mensajeServidor, useCodigo } from '../f4/codigo';
import { copiarTexto } from '../f6/comunes';
import { compartirOCopiar } from '../f6/piezas-sorteo';
import { EnlaceApp, ErrorApp, EstadoApp, FilaApp, GrupoApp, LineaApp, SeccionApp, SiluetaApp, sinCorte, TarjetaApp, type PasoApp } from '../f6/celular/piezas';
import { sinCortar } from './comun';
import { FilasPago, MarcoApp, rutaPasoRespaldo, rutaRevision, urlDe } from './r13-celular';
import { AVISOS_RESPALDO, detalleRespaldo, ENVIO_EJEMPLO, PasoPoliza, PASO_DE_VARIANTE, pendienteDe } from './respaldo';

const NO_ES_SEGURO = 'No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.';
const PASOS = ['compromiso', 'contrato', 'codigo', 'firmado', 'tope', 'persona', 'poliza', 'verificar'] as const;
type Paso = (typeof PASOS)[number];

type EstadoTarjeta = CertificadoRespaldo['estado'] | 'al-publicar' | 'no-aplica';
const ESTADO: Record<EstadoTarjeta, { texto: string; tono: TonoEtiqueta }> = {
  activo: { texto: 'Activo', tono: 'exito' },
  en_uso: { texto: 'En uso', tono: 'exito' },
  cerrado: { texto: 'Cerrado', tono: 'activa' },
  anulado: { texto: 'Anulado', tono: 'alerta' },
  'al-publicar': { texto: 'Al publicar', tono: 'neutra' },
  'no-aplica': { texto: 'No aplica todavía', tono: 'neutra' },
};

/** El certificado: en Pino; en uso o anulado, en negro; cerrado, en Menta. */
function TarjetaRespaldo({ codigo, premio, cubreHasta, estado, titulo: Titulo = 'h1' }: { codigo: string; premio: string; cubreHasta: number; estado: EstadoTarjeta; titulo?: 'h1' | 'h2' }) {
  const e = ESTADO[estado];
  const tono = estado === 'en_uso' || estado === 'anulado' ? 'negro' : estado === 'cerrado' ? 'menta' : 'pino';
  return (
    <Bloque tono={tono} className={`rw-ra-cert is-${tono}`}>
      <div className="rw-ra-cert__alto">
        <InsigniaVerificado tamano={40} decorativo />
        <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
      </div>
      <div className="rw-ra-cert__codigo">
        <p className="rwa-pief">Respaldo de entrega Clover</p>
        <Titulo>{codigo}</Titulo>
      </div>
      <dl>
        <div>
          <dt className="rwa-rotulo">Premio</dt>
          <dd className="rwa-h3">{premio}</dd>
        </div>
        <div>
          <dt className="rwa-rotulo">Cubre hasta</dt>
          <dd className="rwa-h3">{sinCortar(formatearPesos(cubreHasta))}</dd>
        </div>
      </dl>
    </Bloque>
  );
}

/** «De dónde sale la plata» y «Cuándo se usa». */
function ComoResponde({ guardado, firmado, dias, compromiso }: { guardado?: number; firmado: boolean; dias: number; /** A dónde se lee el compromiso. */ compromiso?: string | undefined }) {
  return (
    <>
      <SeccionApp arriba={0} titulo="De dónde sale la plata">
        <GrupoApp>
          <FilaApp icono="candado" titulo="Primero, de tus ventas" detalle={guardado ? sinCortar(`${formatearPesos(guardado)} guardados hoy`) : 'Clover la guarda desde la primera venta'} />
          <FilaApp icono="banco" titulo="Si no alcanza, del fondo de Clover" detalle="La diferencia la pone Clover" />
          <FilaApp icono="documento" titulo={firmado ? 'Tu compromiso firmado' : 'Tu compromiso'} detalle="Le respondes a Clover por lo que pague" {...(compromiso ? { href: compromiso } : {})} />
        </GrupoApp>
      </SeccionApp>
      <SeccionApp arriba={0} titulo="Cuándo se usa">
        <GrupoApp>
          <FilaApp icono="reloj" titulo={`Si pasan ${dias} días sin entrega`} detalle="Contados desde que Clover verifica a quien ganó" />
          <FilaApp icono="regalo" titulo="Quien ganó recibe el mismo premio" detalle="O uno equivalente, de igual valor" />
        </GrupoApp>
      </SeccionApp>
    </>
  );
}

function ErrorLinea({ children }: { children: string }) {
  return (
    <p className="rw-al-error" role="alert">
      <Icono nombre="alerta" tamano={20} />
      {children}
    </p>
  );
}

const Aclaracion = ({ children }: { children: string }) => <p className="rwa-pie is-2">{children}</p>;

/** Quién firma y en calidad de qué. */
export function firmanteDe(r: Respaldo, rifador?: Rifador | null): string | undefined {
  const representante = rifador?.tipoPersona === 'juridica' ? rifador.representante?.nombre : undefined;
  const nombre = r.compromiso.firmante ?? representante ?? rifador?.nombre;
  return nombre && nombre === representante ? `${nombre}, representante legal` : nombre;
}

const dia = (i: string) => formatearFecha(i.slice(0, 10));

/** «Se venció el plazo» … «Cuenta final», con lo que el servidor diga del caso. */
export function pasosCaso(r: Pick<RespaldoDeRifa, 'entregarHasta'>, caso: CasoRespaldoRifa): PasoApp[] {
  const hechos = pasosDelCaso(caso);
  const debes = caso.cuenta?.debes ?? 0;
  const pasos: { titulo: string; texto?: string }[] = [
    { titulo: 'Se venció el plazo', texto: dia(r.entregarHasta ?? caso.pedido) },
    { titulo: hechos > 1 ? 'Clover te llamó' : 'Clover te llama', ...(hechos > 1 ? {} : { texto: 'Ten a la mano los datos de la entrega' }) },
    { titulo: hechos > 2 ? 'Clover compró el premio' : 'Clover compra el premio', ...(caso.estado === 'espera_ganador' ? { texto: 'Quien ganó decide si acepta uno equivalente' } : {}) },
    { titulo: 'Se entrega a quien ganó', texto: 'Con acta y fotos' },
    { titulo: 'Cuenta final', texto: debes > 0 ? `Debes ${formatearPesos(debes)}` : 'Te devolvemos lo que sobre' },
  ];
  return pasos.map((p, i) => ({ ...p, estado: i < hechos ? 'hecho' : i === hechos ? 'actual' : 'pendiente' }));
}

/** Compartir, copiar y bajar el certificado, con su aviso. */
function useCertificado() {
  const repo = useRepositorio();
  const [aviso, setAviso] = useState('');
  const [bajando, setBajando] = useState(false);
  return {
    avisar: setAviso,
    bajando,
    compartir: async (c: CertificadoRespaldo) => {
      const que = await compartirOCopiar({ title: `Respaldo ${c.codigo}`, text: `${c.premio}: la entrega tiene el respaldo de Clover, ${c.codigo}. Compruébalo en`, url: urlDe(c.enlace) });
      if (que === 'copiado') setAviso('Enlace copiado');
    },
    copiar: async (c: CertificadoRespaldo) => setAviso((await copiarTexto(urlDe(c.enlace))) ? 'Enlace copiado' : 'No pudimos copiar el enlace'),
    bajar: async (c: CertificadoRespaldo) => {
      setBajando(true);
      const mal = await bajarRespaldo(repo, c);
      setBajando(false);
      setAviso(mal ?? 'Respaldo descargado');
    },
    nodo: aviso ? <AvisoFlotante key={aviso} texto={aviso} icono={aviso.startsWith('No pudimos') ? 'alerta' : 'check'} alCerrar={() => setAviso('')} /> : null,
  };
}

interface DatosRespaldo {
  rifa: Rifa;
  rifador: Rifador | null;
  /** La firma: antes de publicar. `null`: lleva la póliza de una aseguradora. */
  firma: Respaldo | null;
  /** El certificado y los casos. */
  dado: RespaldoDeRifa | null;
  /** Por qué el servidor dice que esta rifa no lo lleva. */
  sinRespaldo: string;
  entregado?: string | undefined;
}

export function RespaldoCelular({ id }: { id: string }) {
  const variante = useVariante();
  const carga = useDatos(
    async (r): Promise<DatosRespaldo> => {
      let sinRespaldo = '';
      // Las rifas anteriores al respaldo no lo tienen: el servidor lo dice con un 404 y no es una falla.
      const sin = (e: unknown) => {
        if (!(e instanceof ErrorRepositorio && e.codigoApi === 'RESPALDO_NO_ENCONTRADO')) throw e;
        sinRespaldo = e.message;
        return null;
      };
      // Antes de publicar puede no haber certificado: no es una falla si la rifa sí está.
      const sinCertificado = (e: unknown) => (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado' ? null : sin(e));
      const [rifa, rifador, firma, dado, entrega] = await Promise.all([r.obtenerRifa(id), r.obtenerRifador().catch(() => null), r.obtenerRespaldo(id).catch(sin), r.respaldoDeRifa(id).catch(sinCertificado), r.obtenerEntrega(id).catch(() => null)]);
      return { rifa, rifador, firma, dado: dado && r.origen === 'ejemplo' ? escenaRespaldo(variante, dado) : dado, sinRespaldo, entregado: entrega?.estado === 'Validada' ? entrega.fecha : undefined };
    },
    [id, variante],
  );
  const volver = rutaRevision(id);
  if (variante === 'error' || (carga.estado === 'error' && !carga.datos)) {
    return (
      <MarcoApp atras={volver}>
        <ErrorApp nivel={1} titulo="No pudimos cargar el respaldo" texto="Sigue en pie aunque no lo veas. Intenta de nuevo." alReintentar={carga.recargar} />
      </MarcoApp>
    );
  }
  if (variante === 'cargando' || !carga.datos) {
    return (
      <MarcoApp atras={volver}>
        <SiluetaApp etiqueta="Cargando el respaldo" bloque={230} filas={3} />
      </MarcoApp>
    );
  }
  return <Contenido key={id} datos={carga.datos} variante={variante} recargar={carga.recargar} />;
}

function Contenido({ datos, variante, recargar }: { datos: DatosRespaldo; variante: string; recargar: () => void }) {
  const { rifa, rifador, dado } = datos;
  const repo = useRepositorio();
  const router = useRouter();
  const pedido = useSearchParams().get('paso');
  const armado = PASO_DE_VARIANTE[variante];
  const vista: Paso | null = PASOS.find((x) => x === pedido) ?? PASOS.find((x) => x === armado) ?? null;
  /** Si se entró directo a un paso, «atrás» sale; si se llegó desde el respaldo, vuelve a él. */
  const [inicial] = useState(vista);
  const [nuevo, setNuevo] = useState<Respaldo | null>(null);
  const [envio, setEnvio] = useState<CodigoEnviado | null>(armado === 'codigo' ? ENVIO_EJEMPLO : null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const cert = useCertificado();
  const firma = nuevo ?? datos.firma;
  const c = dado?.certificado;
  const falta = pendienteDe(firma);
  const id = rifa.id;
  const ruta = (p?: Paso) => rutaPasoRespaldo(id, p);
  const ir = (p?: Paso) => {
    setFallo(null);
    router.push(ruta(p));
  };
  const volver = c ? `/rifas/${encodeURIComponent(id)}` : rutaRevision(id);
  const atras = !vista || vista === 'firmado' ? volver : vista === 'contrato' || vista === 'codigo' ? ruta('compromiso') : vista === inicial && vista !== 'persona' ? volver : ruta();
  const publicar = () => router.push(`${rutaRevision(id)}?publicar=1`);

  const hacer = async (que: () => Promise<void>, sinRed: string) => {
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await que();
    } catch (e) {
      setFallo(mensajeServidor(e) ?? sinRed);
    } finally {
      setOcupado(false);
    }
  };
  const pedirCodigo = () =>
    hacer(async () => {
      setEnvio(await repo.pedirCodigoRespaldo(id));
      router.push(ruta('codigo'));
    }, 'No pudimos enviar el código. Revisa tu conexión e intenta de nuevo.');
  const pedirPersona = () =>
    hacer(async () => {
      if (firma?.puedePedirTope) setNuevo(await repo.pedirTopeRespaldo(id));
      router.push(ruta('persona'));
    }, 'No pudimos avisarle al equipo. Revisa tu conexión e intenta de nuevo.');

  /* ----- Los pasos de la firma ----- */
  // Sin código enviado (se recargó la página) o ya firmado, se vuelve al compromiso.
  if (vista === 'codigo' && firma && envio && !firma.compromiso.firmado) {
    return (
      <PaginaCodigo
        envio={envio}
        armado={variante.replace(/^firma-/, '')}
        pedir={() => repo.pedirCodigoRespaldo(id)}
        usar={async (codigo) => {
          setNuevo(await repo.firmarRespaldo(id, codigo));
          recargar();
          router.replace(ruta('firmado'));
        }}
        atras={atras}
      />
    );
  }
  if (vista === 'firmado') {
    const publicable = rifa.estado === 'Aprobada' || rifa.estado === 'Autorizada';
    return (
      <MarcoApp atras={atras}>
        <EstadoApp
          nivel={1}
          icono="autorizacion"
          titulo="Compromiso firmado"
          texto="El respaldo se activa solo cuando publiques la rifa."
          acciones={
            <>
              {publicable ? <Boton onClick={publicar}>Publicar la rifa</Boton> : <Boton onClick={() => router.push(volver)}>Volver a mi rifa</Boton>}
              <Boton variante="secundario" onClick={() => ir('compromiso')}>
                Ver el compromiso
              </Boton>
            </>
          }
        />
      </MarcoApp>
    );
  }
  const compromiso = firma?.compromiso ?? dado?.compromiso;
  if (vista === 'contrato' && compromiso) {
    return (
      <MarcoApp atras={atras} accion={<Boton onClick={() => ir('compromiso')}>Volver al compromiso</Boton>}>
        <h1 className="rwa-h1">El contrato completo</h1>
        <TarjetaApp className="rw-ra-aviso">
          <p className="rwa-cuerpo">{sinCorte(compromiso.texto)}</p>
        </TarjetaApp>
        <GrupoApp>
          <FilaApp icono="candado" titulo="Guardamos la plata de las ventas" detalle="Se libera cuando quien ganó firma el acta" />
          <FilaApp icono="premio" titulo={`Si no entregas en ${firma?.diasEntrega ?? 30} días`} detalle="Compramos el premio con esa plata o le damos a quien gane un bien equivalente" />
          <FilaApp icono="autorizacion" titulo="Tú firmas un compromiso" detalle="Si Clover pone algo de su bolsillo, nos lo devuelves" />
          <FilaApp icono="escanear" titulo="Queda un código que cualquiera verifica" detalle={`${firma?.codigo ?? dado?.codigo ?? ''} · se activa al publicar`} />
        </GrupoApp>
        <Aclaracion>{firma?.aviso ?? NO_ES_SEGURO}</Aclaracion>
      </MarcoApp>
    );
  }
  if ((vista === 'compromiso' || vista === 'codigo') && compromiso) {
    const firmado = compromiso.firmado;
    const quien = firma ? firmanteDe(firma, rifador) : compromiso.firmante;
    return (
      <MarcoApp
        atras={vista === 'codigo' ? volver : atras}
        accion={
          !firmado && firma?.puedeFirmar ? (
            <Boton variante="compra" cargando={ocupado} onClick={() => void pedirCodigo()}>
              Firmar con código
            </Boton>
          ) : null
        }
      >
        <h1 className="rwa-h1">
          Tu compromiso
          <br />
          con Clover
        </h1>
        <TarjetaApp className="rw-ra-aviso">
          <p className="rwa-cuerpo">{sinCorte(compromiso.texto)}</p>
        </TarjetaApp>
        <TarjetaApp className="rw-ra-lista">
          <FilasPago
            filas={[
              ...(quien ? [[firmado ? 'Firmó' : 'Firma', quien] as const] : []),
              ...(firmado ? [['Fecha', formatearFecha(firmado)] as const] : []),
              ['Cubre hasta', formatearPesos(firma?.cubreHasta ?? c?.cubreHasta ?? rifa.premio.valor)],
              ['Costo para ti', firma?.costoTexto ?? 'Incluido en la comisión'],
            ]}
          />
        </TarjetaApp>
        {fallo ? <ErrorLinea>{fallo}</ErrorLinea> : null}
        {firmado ? null : <EnlaceApp href={ruta('contrato')}>Leer el contrato completo</EnlaceApp>}
      </MarcoApp>
    );
  }

  /* ----- El premio pasa el tope, o va con la póliza de una aseguradora ----- */
  const subirPoliza = (deshabilitado = false) =>
    firma?.puedeSubirPoliza ? (
      <Boton variante="secundario" deshabilitado={deshabilitado} onClick={() => ir('poliza')}>
        Subir una póliza
      </Boton>
    ) : null;
  if (vista === 'tope' && firma) {
    return (
      <MarcoApp atras={atras}>
        <EstadoApp
          nivel={1}
          icono="poliza"
          titulo="Tu premio pasa el tope"
          texto={sinCortar(firma.topeTexto ?? 'Para este premio te pedimos la póliza de una aseguradora, o te acompaña una persona de Clover.')}
          acciones={
            <>
              {fallo ? <ErrorLinea>{fallo}</ErrorLinea> : null}
              <Boton cargando={ocupado} onClick={() => void pedirPersona()}>
                Hablar con Clover
              </Boton>
              {subirPoliza(ocupado)}
            </>
          }
        />
      </MarcoApp>
    );
  }
  if (vista === 'persona') {
    return (
      <MarcoApp atras={atras}>
        <EstadoApp
          nivel={1}
          icono="mensajes"
          titulo="Te escribirá una persona de Clover"
          texto={sinCortar(`Recibimos tu pedido para respaldar un premio de ${formatearPesos(rifa.premio.valor)}. Te respondemos en Mensajes y por correo.`)}
          acciones={
            <>
              <Boton onClick={() => router.push(volver)}>Entendido</Boton>
              {subirPoliza()}
            </>
          }
        />
      </MarcoApp>
    );
  }
  if (vista === 'poliza') {
    return (
      <PasoPoliza
        rifa={rifa}
        armado={variante === 'poliza-propia-errores'}
        alVolver={() => router.push(atras)}
        alSubir={(r) => {
          setNuevo(r);
          cert.avisar(AVISOS_RESPALDO.poliza);
          router.replace(ruta());
        }}
        pagina={(campos, enviar) => (
          <MarcoApp atras={atras} accion={enviar}>
            <div className="rw-ra-titulo">
              <h1 className="rwa-h1">Sube tu póliza</h1>
              <p className="rwa-cuerpo is-2">{sinCortar(`De una aseguradora, por ${formatearPesos(rifa.premio.valor)} o más. La revisamos y te avisamos.`)}</p>
            </div>
            {campos}
          </MarcoApp>
        )}
      />
    );
  }
  if (vista === 'verificar' && c) return <Verificador codigo={c.codigo} atras={atras} />;

  /* ----- La rifa no lleva el respaldo ----- */
  if (!firma && !dado) {
    return (
      <MarcoApp atras={volver}>
        <EstadoApp
          nivel={1}
          icono="poliza"
          titulo={datos.sinRespaldo ? 'Esta rifa no lleva respaldo' : 'Esta rifa lleva una póliza'}
          texto={datos.sinRespaldo || 'La entrega la cubre la póliza de una aseguradora, no el respaldo de Clover.'}
          acciones={<Boton onClick={() => router.push(volver)}>Volver a la rifa</Boton>}
        />
      </MarcoApp>
    );
  }

  /* ----- Antes de publicar ----- */
  if (!c) {
    const accion =
      falta === 'firma' && firma?.puedeFirmar ? (
        <Boton variante="compra" icono="autorizacion" onClick={() => ir('compromiso')}>
          Firmar el compromiso
        </Boton>
      ) : falta === 'tope' ? (
        <Boton onClick={() => ir(firma?.topePedido ? 'persona' : 'tope')}>Resolver el respaldo</Boton>
      ) : !falta && (rifa.estado === 'Aprobada' || rifa.estado === 'Autorizada') ? (
        <Boton onClick={publicar}>Publicar la rifa</Boton>
      ) : null;
    return (
      <MarcoApp atras={volver} accion={accion} capas={cert.nodo}>
        <TarjetaRespaldo codigo={firma?.codigo ?? dado?.codigo ?? ''} premio={rifa.premio.nombre} cubreHasta={firma?.cubreHasta ?? rifa.premio.valor} estado={firma?.topeSuperado ? 'no-aplica' : 'al-publicar'} />
        {firma && (falta === 'poliza' || firma.cumple === 'poliza' || firma.poliza?.estado === 'Rechazada') ? (
          <TarjetaApp>
            <p className="rwa-fuerte">{detalleRespaldo(firma)}</p>
            <p className="rwa-pie is-2">{firma.poliza?.estado === 'Rechazada' ? 'Sube otra, o firma el compromiso para usar el respaldo de Clover.' : 'Con la póliza de una aseguradora no hace falta el respaldo de Clover.'}</p>
          </TarjetaApp>
        ) : null}
        <ComoResponde firmado={!!firma?.compromiso.firmado} dias={firma?.diasEntrega ?? 30} compromiso={firma?.topeSuperado ? undefined : ruta('compromiso')} />
        {firma?.puedeSubirPoliza && falta === 'firma' ? <EnlaceApp href={ruta('poliza')}>Tengo la póliza de una aseguradora</EnlaceApp> : null}
        <Aclaracion>{NO_ES_SEGURO}</Aclaracion>
      </MarcoApp>
    );
  }

  /* ----- Ya publicada ----- */
  const entrega = `/rifas/${encodeURIComponent(id)}/entrega`;
  const caso = dado?.casos.find((x) => x.estado !== 'cancelado');
  const documento = <FilaApp icono="documento" titulo="Ver el documento" detalle="PDF con código QR" href={`${ruta()}/pdf`} />;
  if (caso && dado && caso.estado !== 'entregado') {
    const comprado = caso.estado === 'compra_aprobada';
    return (
      <MarcoApp
        atras={volver}
        capas={cert.nodo}
        accion={
          comprado ? null : (
            <Boton comoEnlace={Link} href={entrega}>
              Entregar el premio
            </Boton>
          )
        }
      >
        <TarjetaRespaldo codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado="en_uso" />
        <TarjetaApp className="rw-ra-aviso">
          <h2 className="rwa-h2">{comprado ? 'Clover ya compró el premio' : 'No entregaste a tiempo'}</h2>
          <p className="rwa-cuerpo">{comprado ? 'Se lo entregamos a quien ganó. Después hacemos la cuenta final contigo.' : 'Clover está comprando el premio con la plata de tus ventas. Todavía puedes entregarlo tú mientras no aprobemos la compra.'}</p>
        </TarjetaApp>
        <TarjetaApp className="rw-ra-aviso">
          <LineaApp pasos={pasosCaso(dado, caso)} />
        </TarjetaApp>
        {caso.cuenta ? <CuentaDelCaso cuenta={caso.cuenta} /> : null}
        <GrupoApp>
          <FilaApp icono="mensajes" titulo="Hablar con Clover" href="/historial?seccion=soporte" />
          {documento}
        </GrupoApp>
      </MarcoApp>
    );
  }
  if (c.estado === 'cerrado' || caso?.estado === 'entregado') {
    return (
      <MarcoApp atras={volver} capas={cert.nodo}>
        <TarjetaRespaldo codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado={c.estado === 'activo' ? 'cerrado' : c.estado} />
        {caso ? (
          <>
            <TarjetaApp className="rw-ra-aviso">
              <h2 className="rwa-h2">Clover entregó el premio</h2>
              <p className="rwa-cuerpo">Lo compró con la plata de tus ventas.</p>
            </TarjetaApp>
            {caso.cuenta ? <CuentaDelCaso cuenta={caso.cuenta} /> : null}
          </>
        ) : (
          <Bloque tono="trebol" className="rw-ra-cumplio">
            <h2 className="rwa-h2">Cumpliste. No se usó.</h2>
            <p className="rwa-pief">{datos.entregado ? `El premio se entregó el ${formatearFecha(datos.entregado)}.` : 'Entregaste el premio y el respaldo quedó cerrado.'}</p>
          </Bloque>
        )}
        <GrupoApp>
          {documento}
          <FilaApp icono="autorizacion" titulo="Ver el acta de entrega" href={entrega} />
        </GrupoApp>
      </MarcoApp>
    );
  }
  return (
    <MarcoApp
      atras={volver}
      capas={cert.nodo}
      accion={
        c.estado === 'activo' ? (
          <Boton icono="compartir" onClick={() => void cert.compartir(c)}>
            Compartir el respaldo
          </Boton>
        ) : null
      }
    >
      <TarjetaRespaldo codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado={c.estado} />
      <div className="rw-ra-copia">
        <GrupoApp>
          {documento}
          {c.estado === 'activo' ? <FilaApp icono="copiar" titulo="Copiar el enlace" detalle={c.enlace.replace(/^https?:\/\//, '')} alTocar={() => void cert.copiar(c)} /> : null}
          <FilaApp icono="ojo" titulo="Ver como comprador" href={ruta('verificar')} />
        </GrupoApp>
      </div>
      <ComoResponde guardado={rifa.vendidos * rifa.precio} firmado={!!dado?.compromiso.firmado} dias={c.diasEntrega} compromiso={ruta('compromiso')} />
      <Aclaracion>{NO_ES_SEGURO}</Aclaracion>
    </MarcoApp>
  );
}

function CuentaDelCaso({ cuenta }: { cuenta: NonNullable<CasoRespaldoRifa['cuenta']> }) {
  return (
    <TarjetaApp className="rw-ra-lista">
      <FilasPago
        filas={[
          ['La compra', formatearPesos(cuenta.compra)],
          ['Salió de tus ventas', formatearPesos(cuenta.deTusVentas)],
          ['La puso Clover', formatearPesos(cuenta.teCobramos)],
          ...(cuenta.pagaste ? [['Ya pagaste', formatearPesos(cuenta.pagaste)] as const] : []),
          ['Debes', formatearPesos(cuenta.debes), true],
        ]}
      />
    </TarjetaApp>
  );
}

function PaginaCodigo({ envio, armado, pedir, usar, atras }: { envio: CodigoEnviado; armado: string; pedir: () => Promise<CodigoEnviado>; usar: (codigo: string) => Promise<void>; atras: string }) {
  const c = useCodigo({ enviado: envio, pedir, usar, armado });
  const destino = c.envio.enviadoA.replace(/^(correo|celular) /, '');
  return (
    <MarcoApp
      atras={atras}
      accion={
        c.pideOtro ? (
          <Boton variante="compra" cargando={c.pidiendo} onClick={() => void c.reenviar()}>
            Pedir un código nuevo
          </Boton>
        ) : (
          <Boton variante="compra" cargando={c.verificando} deshabilitado={c.codigo.length < c.cifras || c.fallo?.tipo === 'no-coincide'} onClick={() => void c.verificar()}>
            {c.verificando ? 'Firmando…' : c.fallo?.tipo === 'red' ? 'Reintentar' : 'Firmar'}
          </Boton>
        )
      }
    >
      <div className="rw-ra-titulo">
        <h1 className="rwa-h1">Escribe el código</h1>
        <p className="rwa-cuerpo is-2">{`Lo enviamos ${c.envio.canal === 'celular' ? 'por SMS al celular ' : 'a '}${destino}. Al escribirlo, firmas el compromiso.`}</p>
      </div>
      <div className="rw-ra-codigo">
        <CajaCodigo c={c} etiqueta="Código para firmar el compromiso" />
      </div>
    </MarcoApp>
  );
}

const TITULO_VERIFICADOR: Record<CertificadoRespaldo['estado'], string> = {
  activo: 'Es real y está activo',
  en_uso: 'Es real y Clover está respondiendo',
  cerrado: 'Es real y ya se cerró',
  anulado: 'Este respaldo se anuló',
};

/** Lo que ve cualquiera que abra el enlace. También es la página pública `/rc/[codigo]` en celular. */
export function Verificado({ c, cuando }: { c: CertificadoRespaldo; cuando: string }) {
  return (
    <>
      <div className="rw-ra-real">
        {c.estado === 'anulado' ? null : <InsigniaVerificado tamano={40} decorativo />}
        <div className="rw-ra-titulo">
          <h1 className="rwa-h1">{TITULO_VERIFICADOR[c.estado]}</h1>
          <p className="rwa-cuerpo is-2">{`Consultado hoy, ${formatearFecha(cuando)} · ${formatearHora(cuando)}`}</p>
        </div>
      </div>
      <TarjetaRespaldo titulo="h2" codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado={c.estado} />
      <GrupoApp>
        <FilaApp icono="premio" titulo={c.premio} />
        {c.rifador ? <FilaApp icono="perfil" titulo={c.rifador} /> : null}
      </GrupoApp>
      <Aclaracion>{`${NO_ES_SEGURO} ${c.aviso}`}</Aclaracion>
    </>
  );
}

function Verificador({ codigo, atras }: { codigo: string; atras: string }) {
  const router = useRouter();
  const carga = useDatos(async (r) => {
    const [c, cuando] = await Promise.all([r.verificarRespaldo(codigo), ahoraDe(r)]);
    return { c, cuando };
  }, [codigo]);
  let cuerpo: ReactNode;
  if (carga.estado === 'error') cuerpo = <ErrorApp nivel={1} titulo="No pudimos verificarlo" alReintentar={carga.recargar} />;
  else if (!carga.datos) cuerpo = <SiluetaApp etiqueta="Verificando el respaldo" bloque={230} filas={2} />;
  else cuerpo = <Verificado {...carga.datos} />;
  return (
    <MarcoApp
      titulo="Verificador"
      atras={atras}
      accion={
        carga.datos ? (
          <Boton variante="secundario" onClick={() => router.push(atras)}>
            Volver a mi respaldo
          </Boton>
        ) : null
      }
    >
      {cuerpo}
    </MarcoApp>
  );
}

/** La hoja del PDF, con su QR. La descarga trae la del servidor. */
export function DocumentoCelular({ c, atras }: { c: CertificadoRespaldo; atras: string }) {
  const cert = useCertificado();
  const datos: [string, string][] = [
    ['Código', c.codigo],
    ['Emitido', formatearFecha(c.emitido)],
    ['Cubre hasta', sinCortar(formatearPesos(c.cubreHasta))],
    ['Estado', c.estadoTexto],
    ['Premio', c.premio],
    ...(c.rifador ? [['Rifador', c.rifador] as [string, string]] : []),
  ];
  const enlace = c.enlace.replace(/^https?:\/\//, '');
  return (
    <MarcoApp
      titulo={`${c.codigo}.pdf`}
      atras={atras}
      capas={cert.nodo}
      accion={
        <div className="rw-ra-dos">
          <Boton variante="secundario" icono="compartir" onClick={() => void cert.compartir(c)}>
            Compartir
          </Boton>
          <Boton icono="descargar" cargando={cert.bajando} onClick={() => void cert.bajar(c)}>
            Descargar
          </Boton>
        </div>
      }
    >
      <TarjetaApp className="rw-ra-hoja">
        <Logo alto={26} alt="Clover" />
        <div>
          <h1 className="rwa-h2">Respaldo de entrega</h1>
          <p className="rwa-pie">{`Clover S.A.S. responde ante quien gane si el rifador no entrega el premio en ${c.diasEntrega} días.`}</p>
        </div>
        <dl>
          {datos.map(([k, v]) => (
            <div key={k}>
              <dt className="rwa-rotulo is-2">{k}</dt>
              <dd className="rwa-h3">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="rw-ra-hoja__qr">
          <Qr valor={urlDe(c.enlace)} etiqueta={`Código QR para verificar ${c.codigo}`} />
          <p className="rwa-rotulo is-2">{`Escanéalo para comprobar que sigue activo, o entra a ${enlace}`}</p>
        </div>
        <p className="rwa-rotulo is-2">{`${NO_ES_SEGURO} ${c.aviso}`}</p>
      </TarjetaApp>
    </MarcoApp>
  );
}
