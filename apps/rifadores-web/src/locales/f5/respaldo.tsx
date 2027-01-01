'use client';

/**
 * Respaldo de entrega Clover antes de publicar: el certificado, firmar el compromiso con el código, el tope y la póliza
 * propia. Nunca se le dice seguro ni póliza. Lo usan la revisión (R13), su página (`/rifas/…/respaldo`) y «Revisar».
 */
import { useRef, useState, type ReactNode } from 'react';
import { agruparMiles, formatearFecha, formatearPesos, textoArchivosPermitidos, type CodigoEnviado, type Respaldo, type Rifa, type Rifador } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Etiqueta, Icono, Logo, Qr } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/kit';
import { CajaCodigo, mensajeServidor, useCodigo } from '../f4/codigo';
import { leerPesos, mensajeSubida, revisarArchivo, sinCortar } from './comun';
import { CargaPdf, type ArchivoConError } from './documento';
import { vigenciaMinima } from './ejemplo';
import { CampoForm, describe, useFija } from './piezas';

export type PasoRespaldo = 'compromiso' | 'contrato' | 'codigo' | 'tope' | 'poliza' | 'persona' | 'info';

/** Lo que muestra `?estado=` en la revisión y en su página. */
export const PASO_DE_VARIANTE: Readonly<Record<string, PasoRespaldo>> = {
  compromiso: 'compromiso',
  contrato: 'contrato',
  'firma-codigo': 'codigo',
  'firma-incorrecto': 'codigo',
  'firma-vencido': 'codigo',
  'firma-agotado': 'codigo',
  'firma-red': 'codigo',
  tope: 'tope',
  'poliza-propia': 'poliza',
  'poliza-propia-errores': 'poliza',
  persona: 'persona',
};

/** Con qué se puede publicar: `firma` (falta), `poliza` (la está revisando el equipo), `tope` (pasa el tope) o nada pendiente. */
export function pendienteDe(r: Respaldo | null): 'firma' | 'poliza' | 'tope' | null {
  if (!r || r.cumple) return null;
  if (r.poliza && r.poliza.estado !== 'Rechazada') return 'poliza';
  return r.topeSuperado ? 'tope' : 'firma';
}

/** Lo que va bajo «Respaldo de entrega» en una fila. */
export function detalleRespaldo(r: Respaldo): string {
  const p = pendienteDe(r);
  if (r.poliza?.estado === 'Rechazada') return 'No pudimos aceptar tu póliza';
  if (p === 'poliza') return 'Estamos revisando tu póliza';
  if (p === 'tope') return r.topePedido ? 'Te escribirá una persona de Clover' : 'Tu premio pasa el tope';
  if (r.cumple === 'poliza') return `Póliza ${r.poliza?.numero ?? 'aceptada'}`;
  return `${r.codigo} · ${r.estado === 'activo' ? 'activo' : r.cumple ? 'firmado, se activa al publicar' : 'falta tu firma'}`;
}

function Fila({ icono, titulo, detalle, onClick }: { icono: NombreIcono; titulo: string; detalle: string; onClick?: () => void }) {
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="rw-c-fila__texto">
        <b>{titulo}</b>
        <small>{sinCortar(detalle)}</small>
      </span>
      {onClick ? <Icono nombre="adelante" tamano={20} /> : null}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick}>
      {dentro}
    </button>
  ) : (
    <li>{dentro}</li>
  );
}

/** El certificado como va a quedar. El de una rifa publicada es el de `locales/respaldo`. */
export function CertificadoRespaldo({ rifa, respaldo: r, rifador }: { rifa: Rifa; respaldo: Respaldo; rifador?: string | undefined }) {
  const filas: [string, string][] = [
    ['Rifa', rifa.titulo],
    ...(rifador ? [['Rifador', rifador] as [string, string]] : []),
    ['Cubre hasta', formatearPesos(r.cubreHasta)],
    ['Vale desde', 'Que publiques la rifa'],
    ['Hasta', 'El acta de entrega firmada'],
  ];
  return (
    <section className="rw-rc" aria-label={`Respaldo de entrega ${r.codigo}`}>
      <header className="rw-rc__cabeza">
        <div>
          <Logo variante="horizontal_negativo_sinfondo" alto={40} />
          <Etiqueta tono="pendiente">{r.topeSuperado ? 'No aplica todavía' : 'Se activa al publicar'}</Etiqueta>
        </div>
        <p>Respaldo de entrega</p>
        <h2>{r.codigo}</h2>
      </header>
      <div className="rw-rc__cuerpo">
        <dl>
          {filas.map(([t, v]) => (
            <div key={t} className={t === 'Cubre hasta' ? 'is-total' : undefined}>
              <dt>{t}</dt>
              <dd>
                {sinCortar(v)}
                {t === 'Rifa' ? (
                  <>
                    {' · '}
                    <span className="rw-cert__codigo">{rifa.id}</span>
                  </>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
        {r.enlace ? (
          <figure>
            <Qr valor={`https://${r.enlace.replace(/^https?:\/\//, '')}`} etiqueta={`Código QR para verificar ${r.codigo}`} />
            <figcaption>{r.enlace.replace(/^https?:\/\//, '')}</figcaption>
          </figure>
        ) : null}
      </div>
      <p className="rw-rc__pie">Clover S.A.S. responde ante quien gane si el rifador no entrega el premio. No es un seguro ni una póliza.</p>
    </section>
  );
}

/** «De dónde sale» y «Cuándo se usa». */
export function LadoRespaldo({ respaldo: r, alVerCompromiso }: { respaldo: Respaldo; alVerCompromiso?: () => void }) {
  return (
    <>
      <section>
        <h2>De dónde sale</h2>
        <ul className="rw-c-tarjeta rw-r-lista">
          <Fila icono="candado" titulo="Primero, la plata de las ventas" detalle="Clover la guarda desde la primera venta" />
          <Fila icono="banco" titulo="Si no alcanza, el fondo de Clover" detalle="La diferencia la pone Clover" />
          {alVerCompromiso ? (
            <li className="rw-rc__boton">
              <Fila icono="autorizacion" titulo={r.compromiso.firmado ? 'Tu compromiso firmado' : 'Tu compromiso'} detalle="Tú le respondes a Clover por lo que pague" onClick={alVerCompromiso} />
            </li>
          ) : (
            <Fila icono="autorizacion" titulo="Tu compromiso" detalle="Tú le respondes a Clover por lo que pague" />
          )}
        </ul>
      </section>
      <section>
        <h2>Cuándo se usa</h2>
        <ul className="rw-c-tarjeta rw-r-lista">
          <Fila icono="reloj" titulo={`Si pasan ${r.diasEntrega} días sin entrega`} detalle="Contados desde que Clover verifica a quien ganó" />
          <Fila icono="premio" titulo="Quien ganó recibe el mismo premio" detalle="O uno equivalente, de igual valor" />
        </ul>
      </section>
    </>
  );
}

/** «Cómo funciona», desde Revisar y como contrato antes de firmar. */
function ComoFunciona({ valor, codigo, dias }: { valor: number; codigo?: string | undefined; dias: number }) {
  return (
    <>
      <p>Mientras cerramos el acuerdo con una aseguradora, Clover responde con su propio contrato. No es un seguro ni una póliza.</p>
      <ul className="rw-r-lista rw-rc__info">
        <Fila icono="poliza" titulo="Hace las veces de la póliza" detalle="Cuando haya aseguradora, responde su póliza" />
        <Fila icono="candado" titulo="Guardamos la plata de las ventas" detalle="Se libera cuando quien ganó firma el acta" />
        <Fila icono="premio" titulo={`Si no entregas en ${dias} días`} detalle="Compramos el premio con esa plata o le damos a quien gane un bien equivalente" />
        <Fila icono="autorizacion" titulo="Tú firmas un compromiso" detalle="Si Clover pone algo de su bolsillo, nos lo devuelves" />
        <Fila icono="escanear" titulo="Queda un código que cualquiera verifica" detalle={codigo ? `${codigo} · se activa al publicar` : 'Se activa al publicar'} />
      </ul>
      <p className="rw-c-pequeno">{sinCortar(`Cubre hasta ${formatearPesos(valor)}, el valor de la factura.`)}</p>
    </>
  );
}

export function DialogoComoFunciona({ abierto, alCerrar, valor, codigo, dias = 30 }: { abierto: boolean; alCerrar: () => void; valor: number; codigo?: string | undefined; dias?: number }) {
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Respaldo de entrega Clover" pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
      <ComoFunciona valor={valor} codigo={codigo} dias={dias} />
    </Dialogo>
  );
}

export const ENVIO_EJEMPLO: CodigoEnviado = { enviadoA: 'terminado en 00', canal: 'celular', cifras: 4, segundosParaReenviar: 45 };

function PasoCodigo({ rifaId, envio, armado, alVolver, alFirmar }: { rifaId: string; envio: CodigoEnviado; armado: string; alVolver: () => void; alFirmar: (r: Respaldo) => void }) {
  const repo = useRepositorio();
  const c = useCodigo({ enviado: envio, pedir: () => repo.pedirCodigoRespaldo(rifaId), usar: async (codigo) => alFirmar(await repo.firmarRespaldo(rifaId, codigo)), armado });
  return (
    <Dialogo
      abierto
      alCerrar={alVolver}
      titulo="Firma con el código"
      pie={
        <>
          <Boton variante="secundario" onClick={alVolver} deshabilitado={c.verificando}>
            Volver
          </Boton>
          {c.pideOtro ? (
            <Boton onClick={() => void c.reenviar()} deshabilitado={c.pidiendo}>
              Pedir un código nuevo
            </Boton>
          ) : (
            <Boton variante="compra" cargando={c.verificando} onClick={() => void c.verificar()}>
              {c.fallo?.tipo === 'red' ? 'Reintentar' : 'Firmar'}
            </Boton>
          )}
        </>
      }
    >
      <p>
        Lo enviamos {c.envio.canal === 'celular' ? 'a tu celular' : c.envio.canal === 'correo' ? 'a tu correo' : 'a'} {c.envio.enviadoA.replace(/^(correo|celular) /, '')}. Al escribirlo, firmas el compromiso.
      </p>
      <div className="rw-rc__codigo">
        <CajaCodigo c={c} etiqueta="Código para firmar" />
      </div>
    </Dialogo>
  );
}

type CampoPoliza = 'archivo' | 'aseguradora' | 'numero' | 'valor' | 'vigencia';

/** Lo que hace falta de la rifa: sirve también con un borrador, desde «Revisa y envía». */
export type RifaRespaldo = Pick<Rifa, 'id' | 'fechaSorteo'> & { estado?: Rifa['estado']; premio: Pick<Rifa['premio'], 'valor'> };

/** Pone las barras de la fecha mientras se escribe: «15/05/2027». */
export function conBarras(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

/** En un diálogo; con `pagina`, como la pantalla de celular: recibe los campos y el botón de enviar. */
export function PasoPoliza({ rifa, armado, alVolver, alSubir, pagina }: { rifa: RifaRespaldo; armado: boolean; alVolver: () => void; alSubir: (r: Respaldo) => void; pagina?: (campos: ReactNode, enviar: ReactNode) => ReactNode }) {
  const repo = useRepositorio();
  const minima = vigenciaMinima(rifa.fechaSorteo);
  const [f, setF] = useState({ aseguradora: '', numero: '', valor: armado ? '25000000' : '', vigencia: '' });
  const [archivo, setArchivo] = useState<ArchivoConError | null>(null);
  const [errores, setErrores] = useState<Partial<Record<CampoPoliza, string>>>(
    armado ? { archivo: 'Sube la póliza en PDF.', aseguradora: 'Escribe el nombre de la aseguradora.', valor: `Cubre ${formatearPesos(25_000_000)}. Debe cubrir al menos ${formatearPesos(rifa.premio.valor)}.` } : {},
  );
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const pedido = useRef(0);

  const poner = (k: 'aseguradora' | 'numero' | 'valor' | 'vigencia', v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrores((x) => Object.fromEntries(Object.entries(x).filter(([c]) => c !== k)));
  };
  const elegir = (a: File) => {
    const e = revisarArchivo('poliza', a);
    if (e) return setErrores((x) => ({ ...x, archivo: e }));
    setErrores(({ archivo: _, ...x }) => x);
    const mio = ++pedido.current;
    setArchivo({ nombre: a.name, bytes: a.size, subiendo: true });
    repo.subirArchivo('poliza', a, a.name).then(
      (s) => mio === pedido.current && setArchivo({ nombre: a.name, bytes: a.size, referencia: s.referencia }),
      (err: unknown) => {
        if (mio !== pedido.current) return;
        setArchivo(null);
        setErrores((x) => ({ ...x, archivo: mensajeSubida(err) }));
      },
    );
  };

  const enviar = async () => {
    const e: Partial<Record<CampoPoliza, string>> = {};
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(f.vigencia.trim());
    const hasta = m ? `${m[3]}-${m[2]}-${m[1]}` : null;
    const cubre = leerPesos(f.valor) ?? 0;
    if (!archivo) e.archivo = 'Sube la póliza en PDF.';
    else if (archivo.subiendo) e.archivo = 'Espera a que termine de subir la póliza.';
    if (!f.aseguradora.trim()) e.aseguradora = 'Escribe el nombre de la aseguradora.';
    if (!f.numero.trim()) e.numero = 'Escribe el número de póliza.';
    if (cubre < rifa.premio.valor) e.valor = cubre ? `Cubre ${formatearPesos(cubre)}. Debe cubrir al menos ${formatearPesos(rifa.premio.valor)}.` : 'Escribe cuánto cubre la póliza.';
    if (!hasta) e.vigencia = 'Escribe hasta cuándo está vigente: DD/MM/AAAA.';
    else if (hasta < minima) e.vigencia = `Debe estar vigente al menos hasta el ${formatearFecha(minima)}.`;
    setErrores(e);
    setFallo(null);
    const primero = (['archivo', 'aseguradora', 'numero', 'valor', 'vigencia'] as const).find((k) => e[k]);
    if (primero) return document.getElementById(`rc-${primero}`)?.focus();
    setEnviando(true);
    try {
      alSubir(await repo.subirPolizaRespaldo(rifa.id, { aseguradora: f.aseguradora.trim(), numero: f.numero.trim(), valorAsegurado: cubre, vigenteHasta: hasta ?? minima, documentoRef: archivo?.referencia ?? '' }));
    } catch (err) {
      setFallo(mensajeServidor(err) ?? 'No pudimos enviar la póliza. Revisa tu conexión: lo que escribiste sigue aquí.');
      setEnviando(false);
    }
  };

  const campo = (k: 'aseguradora' | 'numero' | 'valor' | 'vigencia', etiqueta: string, extra: { ayuda?: string; marcador?: string; numerico?: boolean } = {}) => (
    <CampoForm id={`rc-${k}`} etiqueta={etiqueta} error={errores[k]} {...(extra.ayuda ? { ayuda: extra.ayuda } : {})}>
      <span className="cl-entrada">
        {k === 'valor' ? <span aria-hidden="true">$</span> : null}
        <input
          id={`rc-${k}`}
          value={k === 'valor' && f.valor ? agruparMiles(Number(f.valor)) : f[k]}
          {...(extra.numerico ? { inputMode: 'numeric' as const } : {})}
          {...(extra.marcador ? { placeholder: extra.marcador } : {})}
          {...describe(`rc-${k}`, errores[k], !!extra.ayuda)}
          onChange={(e) => poner(k, k === 'valor' ? e.target.value.replace(/\D/g, '').slice(0, 12) : k === 'vigencia' && pagina ? conBarras(e.target.value) : e.target.value)}
        />
      </span>
    </CampoForm>
  );

  const campos = (
    <>
      {campo('aseguradora', 'Aseguradora')}
      {campo('numero', 'Número de póliza')}
      {campo('valor', 'Cubre hasta', { numerico: true, ayuda: `Al menos ${formatearPesos(rifa.premio.valor)}` })}
      {campo('vigencia', 'Vigente hasta', { numerico: true, marcador: 'DD/MM/AAAA', ayuda: `Al menos hasta el ${formatearFecha(minima)}` })}
    </>
  );
  const error = fallo ? (
    <p className="rw-al-error" role="alert">
      <Icono nombre="alerta" tamano={20} />
      {fallo}
    </p>
  ) : null;
  if (pagina) {
    return pagina(
      <>
        <div className="rw-c-tarjeta">
          <CargaPdf id="rc-archivo" nombre="póliza en PDF" archivo={archivo} textoAgregar="Subir la póliza" error={errores.archivo} alElegir={elegir} alCancelar={() => { pedido.current++; setArchivo(null); }} />
        </div>
        {campos}
        {error}
      </>,
      <Boton cargando={enviando} onClick={() => void enviar()}>
        {enviando ? 'Enviando…' : 'Enviar la póliza'}
      </Boton>,
    );
  }

  return (
    <Dialogo
      abierto
      alCerrar={alVolver}
      titulo="Sube tu póliza"
      ancho={600}
      pie={
        <>
          <Boton variante="secundario" onClick={alVolver} deshabilitado={enviando}>
            Volver
          </Boton>
          <Boton cargando={enviando} onClick={() => void enviar()}>
            Enviar la póliza
          </Boton>
        </>
      }
    >
      <p>{sinCortar(`De una aseguradora, por ${formatearPesos(rifa.premio.valor)} o más. La revisamos y te avisamos. Con ella no hace falta el respaldo de Clover.`)}</p>
      <div className="rw-rc__poliza">
        <div className="rw-rc__ancho">
          <CargaPdf id="rc-archivo" nombre="póliza en PDF" archivo={archivo} textoAgregar="Subir la póliza en PDF" error={errores.archivo} alElegir={elegir} alCancelar={() => { pedido.current++; setArchivo(null); }} />
          {archivo || errores.archivo ? null : <p className="cl-campo__ayuda">{sinCortar(textoArchivosPermitidos('poliza'))}</p>}
        </div>
        {campos}
      </div>
      {error}
    </Dialogo>
  );
}

/**
 * Los diálogos del respaldo. `paso` lo abre; `alCambiar` recibe el respaldo nuevo cuando se firma, se sube la póliza o se
 * pide que una persona acompañe el premio.
 */
export function DialogosRespaldo({
  rifa,
  respaldo: r,
  rifador,
  paso,
  variante = '',
  alPaso,
  alCambiar,
}: {
  rifa: RifaRespaldo;
  respaldo: Respaldo;
  rifador?: Rifador | null | undefined;
  paso: PasoRespaldo | null;
  variante?: string;
  alPaso: (p: PasoRespaldo | null) => void;
  alCambiar: (r: Respaldo, que: 'firmado' | 'poliza' | 'persona') => void;
}) {
  const repo = useRepositorio();
  const [envio, setEnvio] = useState<CodigoEnviado>(ENVIO_EJEMPLO);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const cerrar = useFija(() => {
    setFallo(null);
    alPaso(null);
  });
  const firmado = r.compromiso.firmado;
  const firma = r.compromiso.firmante ?? (rifador?.representante ? `${rifador.representante.nombre}, representante legal` : rifador?.nombre);
  const terminaCelular = rifador?.celular.replace(/\D/g, '').slice(-2);

  const hacer = async (que: () => Promise<void>, sinRed: string) => {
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
  const pedir = () =>
    hacer(async () => {
      setEnvio(await repo.pedirCodigoRespaldo(rifa.id));
      alPaso('codigo');
    }, 'No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.');
  const pedirPersona = () =>
    hacer(async () => {
      alCambiar(await repo.pedirTopeRespaldo(rifa.id), 'persona');
      alPaso('persona');
    }, 'No pudimos avisarle al equipo. Revisa tu conexión e inténtalo de nuevo.');
  const error: ReactNode = fallo ? (
    <p className="rw-al-error" role="alert">
      <Icono nombre="alerta" tamano={20} />
      {fallo}
    </p>
  ) : null;

  switch (paso) {
    case 'compromiso':
      return (
        <Dialogo
          abierto
          alCerrar={cerrar}
          titulo="Tu compromiso con Clover"
          pie={
            firmado ? (
              <Boton onClick={cerrar}>Listo</Boton>
            ) : (
              <>
                <Boton variante="secundario" onClick={() => alPaso('contrato')} deshabilitado={ocupado}>
                  Leer el contrato completo
                </Boton>
                <Boton variante="compra" cargando={ocupado} onClick={() => void pedir()}>
                  Firmar con código
                </Boton>
              </>
            )
          }
        >
          <p className="rw-rc__texto">{sinCortar(r.compromiso.texto)}</p>
          <dl className="rw-r-filas">
            {firma ? (
              <div>
                <dt>{firmado ? 'Firmó' : 'Firma'}</dt>
                <dd>{firma}</dd>
              </div>
            ) : null}
            {firmado ? (
              <div>
                <dt>Fecha</dt>
                <dd>{formatearFecha(firmado)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Cubre hasta</dt>
              <dd>{sinCortar(formatearPesos(r.cubreHasta))}</dd>
            </div>
            <div>
              <dt>Costo para ti</dt>
              <dd>{r.costoTexto}</dd>
            </div>
          </dl>
          {firmado ? null : <p className="rw-c-pequeno">{terminaCelular ? `Firmas con un código que llega a tu celular terminado en ${terminaCelular}.` : 'Firmas con un código que te enviamos.'}</p>}
          {error}
        </Dialogo>
      );
    case 'contrato':
      return (
        <Dialogo abierto alCerrar={cerrar} titulo="El contrato completo" ancho={600} pie={<Boton onClick={() => alPaso('compromiso')}>Volver al compromiso</Boton>}>
          <p className="rw-rc__texto">{sinCortar(r.compromiso.texto)}</p>
          <ComoFunciona valor={r.cubreHasta} codigo={r.codigo} dias={r.diasEntrega} />
          <p className="rw-c-pequeno">{r.aviso}</p>
        </Dialogo>
      );
    case 'codigo':
      return (
        <PasoCodigo
          rifaId={rifa.id}
          envio={envio}
          armado={variante.replace(/^firma-/, '')}
          alVolver={() => alPaso('compromiso')}
          alFirmar={(nuevo) => {
            alPaso(null);
            alCambiar(nuevo, 'firmado');
          }}
        />
      );
    case 'tope':
      return (
        <Dialogo
          abierto
          alCerrar={cerrar}
          titulo="Tu premio pasa el tope del respaldo"
          pie={
            <>
              <Boton variante="secundario" onClick={() => alPaso('poliza')} deshabilitado={ocupado}>
                Subir una póliza
              </Boton>
              <Boton cargando={ocupado} onClick={() => (r.puedePedirTope ? void pedirPersona() : alPaso('persona'))}>
                Hablar con Clover
              </Boton>
            </>
          }
        >
          <p>{sinCortar(r.topeTexto ?? 'Para este premio te pedimos una póliza de una aseguradora, o te acompaña una persona de Clover.')}</p>
          {error}
        </Dialogo>
      );
    case 'persona':
      return (
        <Dialogo
          abierto
          alCerrar={cerrar}
          titulo="Te escribirá una persona de Clover"
          pie={
            <>
              <Boton variante="secundario" onClick={() => alPaso('poliza')}>
                Subir una póliza
              </Boton>
              <Boton onClick={cerrar}>Entendido</Boton>
            </>
          }
        >
          <p>{sinCortar(`Recibimos tu pedido para respaldar un premio de ${formatearPesos(rifa.premio.valor)}. Te respondemos en Mensajes y por correo. Mientras tanto, ${!rifa.estado || rifa.estado === 'Borrador' ? 'puedes enviar la rifa a revisión' : 'la rifa sigue aprobada y sin publicar'}.`)}</p>
        </Dialogo>
      );
    case 'poliza':
      return (
        <PasoPoliza
          rifa={rifa}
          armado={variante === 'poliza-propia-errores'}
          alVolver={() => alPaso(r.topeSuperado ? 'tope' : null)}
          alSubir={(nuevo) => {
            alPaso(null);
            alCambiar(nuevo, 'poliza');
          }}
        />
      );
    case 'info':
      return <DialogoComoFunciona abierto alCerrar={cerrar} valor={r.cubreHasta} codigo={r.codigo} dias={r.diasEntrega} />;
    default:
      return null;
  }
}

export const AVISOS_RESPALDO = {
  firmado: 'Firmado. El respaldo se activa cuando publiques.',
  poliza: 'Recibimos tu póliza. Te avisamos cuando la revisemos.',
  persona: 'Le avisamos al equipo de Clover.',
} as const;
