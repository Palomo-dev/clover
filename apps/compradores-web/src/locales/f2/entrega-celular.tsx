'use client';

/**
 * C14 · Entrega del premio en celular, como en la app: el día en su bloque, lo acordado, el código, los tres pasos, qué
 * llevar y los documentos. La lógica (aceptar, proponer, subir y confirmar) es la misma de la página.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ErrorDatos, fecha, identidadEnPersona, identidadVista, numeroBoleto, partesColombia, type Reclamo, type Rifa } from '@clover/datos-compradores';
import { Campo, Casilla, Entrada, Icono, useIdioma } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { CodigoEntrega } from '@/locales/compra2026/codigo-entrega';
import { diaYMes } from '@/locales/compra2026/caso';
import { FotoRifa } from '@/locales/kit/rifa';
import { errorDeArchivo, tamano } from './carga';
import { AvisoCelular, CajaCelular, Columna, DockCelular, EnlaceCelular, Fila, FichaChica, Grupo, HojaCelular, Seccion, TituloGrande } from './celular';
import { comoPdf } from './foto-a-pdf';
import { conPunto, mayuscula, premioCorto, pronombrePremio, segunPremio } from './formato';
import { FilaPlazoVencido } from './premio-celular';
import { enlaceReclamoPremio, type DatosPremio } from './proceso';

const UN_DIA = 24 * 60 * 60 * 1000;
const ACTA = '/ejemplo/acta-entrega.pdf';
const DECLARACION = '/ejemplo/declaracion-jurada.pdf';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Día de calendario en Colombia, «AAAA-MM-DD». */
function diaColombia(d: Date): string {
  const p = partesColombia(d);
  return `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
}

/** «Tu dirección en Medellín: Calle 00…» → «Medellín». */
const ciudadDe = (lugar: string) => /\ben ([^:]+):/.exec(lugar)?.[1];

/** La rifa con su foto y su detalle, sin enlace. */
export function FilaDeRifa({ rifa, foto, nombre, detalle, derecha }: { rifa: Rifa; /** En lugar de la foto y el nombre de la rifa: un premio de un combo. */ foto?: ReactNode; nombre?: string; detalle: string; derecha?: ReactNode }) {
  return (
    <div className="ca-tarjeta cb-filarifa">
      <span className="cb-filarifa__foto">
        {foto ?? <FotoRifa rifa={rifa} />}
      </span>
      <span className="cb-filarifa__texto">
        <b>{nombre ?? rifa.nombre}</b>
        <small>{detalle}</small>
      </span>
      {derecha}
    </div>
  );
}

/** Lo que maneja la página y esta pantalla solo muestra. */
export interface ControlEntrega {
  reclamo: Reclamo;
  direccion: string;
  setDireccion: (v: string) => void;
  ocupado: boolean;
  fallo: string | null;
  dialogo: 'recibiste' | 'fecha' | 'archivo' | null;
  abrir: (cual: 'recibiste' | 'fecha' | 'archivo') => void;
  cerrar: () => void;
  aceptar: () => Promise<void>;
  confirmar: () => Promise<void>;
  puedeConfirmar: boolean;
  vencio: boolean;
  recibi: boolean;
  setRecibi: (v: boolean) => void;
  archivo: { nombre: string; tamano?: number } | null;
  subir: (f: File) => Promise<void>;
  mostrar: (texto: string, icono?: 'alerta') => void;
  rutaActa: string;
  rutaDeclaracion: string;
}

export function EntregaCelular({ datos, control: c }: { datos: DatosPremio; control: ControlEntrega }) {
  const { t } = useIdioma();
  const { boleto, rifa, rifador } = datos.actual;
  const { reclamo } = c;
  const e = reclamo.entrega;
  const [subida, setSubida] = useState<{ nombre: string; error?: string } | null>(null);
  const premio = premioCorto(rifa);
  const lo = pronombrePremio(rifa);
  const esVehiculo = /\b(moto|carro)/i.test(premio);
  const numero = numeroBoleto(boleto.numero, datos.actual.rifa.cifras);
  const delCombo = Boolean(reclamo.combo && reclamo.premioId);
  const chat = `/mensajes/c-${rifador.id}`;
  const respaldo = `/boletos/${boleto.id}/premio/respaldo${reclamo.premioId ? `?premio=${encodeURIComponent(reclamo.premioId)}` : ''}`;
  const declaracion = Boolean(e?.declaracionSubida);

  if (e?.recibido || reclamo.pasos.declaracion === 'hecho')
    return (
      <>
        <Columna className="cb-sinpie">
          <div className="cb-foto43">
            <FotoRifa rifa={rifa} />
          </div>
          <div aria-live="polite">
            <TituloGrande nivel={2} detalle={e?.fecha ? `${segunPremio(rifa, 'Entregado')} el ${fecha(e.fecha)}${ciudadDe(e.lugar) ? ` en ${ciudadDe(e.lugar)}` : ''}.` : undefined}>{`Que ${lo} disfrutes`}</TituloGrande>
          </div>
          <MostrarEnPerfil avisar={c.mostrar} />
          <Seccion id="c-documentos" titulo="Documentos">
            <Grupo>
              {(
                [
                  ['Acta de entrega', [e?.acta, t('Firmada')].filter(Boolean).join(' · '), ACTA, c.rutaActa, 'Descargar el acta de entrega'],
                  ['Declaración jurada', 'Firmada', DECLARACION, c.rutaDeclaracion, 'Descargar la declaración jurada'],
                ] as const
              ).map(([titulo, detalle, ejemplo, api, etiqueta]) => (
                <Fila
                  key={titulo}
                  icono="documento"
                  titulo={titulo}
                  detalle={detalle}
                  derecha={
                    <EnlaceDocumento className="cl-btn-icono cb-redondo" ejemplo={ejemplo} api={api} aria-label={t(etiqueta)}>
                      <Icono nombre="descargar" />
                    </EnlaceDocumento>
                  }
                />
              ))}
            </Grupo>
          </Seccion>
        </Columna>
        <DockCelular>
          <Link className="cl-btn" href="/boletos">
            {t('Volver a mis boletos')}
          </Link>
        </DockCelular>
      </>
    );

  const acordada = Boolean(e?.acordada) && reclamo.pasos.entrega === 'hecho';
  const enviada = Boolean(e) && !acordada && reclamo.pasos.entrega === 'en_revision';
  // Sin fecha y sin poder proponerla: la entrega está en pausa, falta la identidad o Clover ya compró el premio.
  const enEspera = !e && reclamo.puedeProponer === false;
  const sinIdentidad = reclamo.pasos.identidad !== 'hecho';
  const enPersona = identidadEnPersona(reclamo);
  const [titulo, detalle] = !e
    ? enEspera
      ? reclamo.pausada
        ? ['La entrega está en pausa', 'Clover está revisando un caso. Te avisamos cuando puedan seguir.']
        : sinIdentidad
          ? ['Primero verifica tu identidad', 'Después acuerdas el día de la entrega.']
          : ['Clover acuerda la entrega contigo', 'Clover ya compró tu premio. Te avisamos el día y la hora.']
      : ['Coordina la entrega', conPunto(`Propón el día y la hora, y te avisamos cuando responda ${rifador.nombre}`)]
    : acordada
      ? [`Nos vemos el ${diaYMes(e.fecha)}`, undefined]
      : enviada
        ? ['Esperando respuesta', `Le enviamos tu propuesta a ${conPunto(rifador.nombre)} Te avisamos cuando responda.`]
        : ['¿Te sirve esta fecha?', undefined];
  const dia = e ? partesColombia(e.fecha) : null;
  const pasos = [
    [enPersona?.texto ?? 'Identidad verificada', identidadVista(reclamo)],
    ['Entrega acordada', reclamo.pasos.entrega === 'hecho'],
    ['Declaración jurada', declaracion],
  ] as const;
  const hechos = pasos.filter(([, hecho]) => hecho).length;
  const datosEntrega = [
    ...(e && !enviada && e.quienEntrega ? [['Quién entrega', e.quienEntrega] as const] : []),
    ...(e && !enviada && e.envio ? [['Envío e instalación', e.envio] as const] : []),
    ...(!e && !enEspera && reclamo.venceEntrega ? [[`Plazo para entregárte${lo}`, `Hasta el ${fecha(reclamo.venceEntrega)}`] as const] : []),
  ];

  const subir = async (f: File) => {
    const malo = errorDeArchivo(f);
    if (malo) return setSubida({ nombre: f.name, error: malo === 'peso' ? 'El archivo pesa más de 10 MB. Sube uno más liviano.' : 'Ese formato no sirve. Sube un PDF, JPG o PNG.' });
    setSubida({ nombre: f.name });
    try {
      await c.subir(await comoPdf(f));
      setSubida(null);
    } catch (x) {
      setSubida({ nombre: f.name, error: x instanceof ErrorDatos && x.codigo !== 'sin_conexion' && x.message ? x.message : 'No pudimos subir el archivo. Intenta de nuevo.' });
    }
  };
  const subiendo = Boolean(subida && !subida.error);

  return (
    <>
      <Columna>
        <TituloGrande nivel={2} detalle={detalle}>{titulo}</TituloGrande>

        {e && dia && (
          <section className={`cl-bloque cl-bloque--${acordada ? 'trebol' : enviada ? 'menta' : 'pino'} cb-cita`} aria-label={t(acordada ? 'Lo que acordaron' : enviada ? 'Tu propuesta' : `Propuesta de ${rifador.nombre}`)}>
            <p className="cb-cita__quien">{rifador.nombre}</p>
            <p className="cb-cita__dia">
              {dia.dia} {MESES[dia.mes - 1]}
            </p>
            <p className="cb-cita__hora">{e.franja}</p>
            <p className="cb-cita__lugar">
              <Icono nombre="ubicacion" tamano={20} />
              <span>{acordada ? e.lugar : e.lugar.split(': ')[0]}</span>
            </p>
          </section>
        )}

        {datosEntrega.length > 0 && (
          <dl className="ca-datos cb-datos1">
            {datosEntrega.map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt>{t(rotulo)}</dt>
                <dd>{t(valor)}</dd>
              </div>
            ))}
          </dl>
        )}

        {e && !acordada && !enviada && (
          <Campo etiqueta={t('Dirección de entrega')} ayuda={t(`Solo la ve ${rifador.nombre} para esta entrega.`)}>
            <Entrada valor={c.direccion} autoComplete="street-address" maxLength={200} alCambiar={c.setDireccion} />
          </Campo>
        )}
        {c.fallo && !c.dialogo && (
          <AvisoCelular tono="alerta" icono="alerta">
            {c.fallo}
          </AvisoCelular>
        )}

        {acordada && !delCombo && <CodigoEntrega key={boleto.id} boletoId={boleto.id} codigo={reclamo.codigoEntrega} />}
        {c.vencio && <FilaPlazoVencido boletoId={boleto.id} {...(reclamo.premioId ? { premioId: reclamo.premioId } : {})} clover={Boolean(rifa.garantias.respaldo)} />}

        <FilaDeRifa rifa={rifa} detalle={rifador.nombre} derecha={<FichaChica numero={numero} tono="ganador" />} />

        <div className="ca-tarjeta cb-trespasos">
          <span className="cb-progreso" role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={hechos} aria-label={t(`${hechos} de 3 pasos`)}>
            <i style={{ width: `${(hechos / 3) * 100}%` }} />
          </span>
          <small aria-hidden="true">{t(`${hechos} de 3 pasos`)}</small>
          <ul>
            {pasos.map(([texto, hecho], i) => (
              <li key={texto} className={hecho ? undefined : 'is-pendiente'}>
                <Icono nombre={hecho ? 'check-circulo' : 'reloj'} tamano={20} />
                <span>
                  {t(texto)}
                  <span className="cl-oculto">{t(hecho ? ', hecho' : ', por hacer')}</span>
                </span>
                {i === 0 && enPersona?.enlace && <EnlaceCelular href={`/boletos/${boleto.id}/premio/identidad?cambiar=1`}>{enPersona.enlace}</EnlaceCelular>}
              </li>
            ))}
          </ul>
        </div>

        {e && (
          <Seccion id="c-dia" titulo="El día de la entrega">
            <Grupo>
              <Fila icono="cedula" titulo="Tu cédula original" />
              <Fila icono="boleto" titulo={`Tu boleto ${numero} en Clover`} />
              <Fila icono="premio" titulo={`Revisa que sea ${segunPremio(rifa, 'nuevo')}`} detalle={esVehiculo ? 'Con tarjeta de propiedad y SOAT' : 'Con empaque, factura y garantía'} />
              <Fila icono="documento" titulo="Firma el acta al final" detalle={`Solo después de revisar${lo}`} />
            </Grupo>
          </Seccion>
        )}

        <section className="ca-seccion" aria-labelledby="c-documentos">
          <div className="cb-titulo2">
            <h2 id="c-documentos">{t('Documentos')}</h2>
            {!acordada && <p>{t('Disponibles cuando acuerden la entrega.')}</p>}
          </div>
          {acordada && e && (
            <>
              <Grupo>
                <Fila
                  icono="documento"
                  titulo="Acta de entrega"
                  detalle={[e.acta, t(e.actaFirmada ? 'Firmada' : 'Pendiente de firma')].filter(Boolean).join(' · ')}
                  // El acta sale cuando el rifador registra la entrega.
                  derecha={
                    e.acta ? (
                      <EnlaceDocumento className="ca-enlace" ejemplo={ACTA} api={c.rutaActa} aria-label={t('Ver el acta de entrega')}>
                        {t('Ver')}
                      </EnlaceDocumento>
                    ) : undefined
                  }
                />
                <Fila
                  icono="documento"
                  titulo="Declaración jurada"
                  detalle={
                    subiendo
                      ? `${t('Subiendo…')} ${subida?.nombre}`
                      : declaracion
                        ? [c.archivo?.nombre ?? reclamo.declaracion?.nombre ?? t('Subida'), c.archivo?.tamano || reclamo.declaracion?.tamano ? tamano(c.archivo?.tamano ?? reclamo.declaracion?.tamano ?? 0) : ''].filter(Boolean).join(' · ')
                        : 'Fírmala y sube la foto o el PDF'
                  }
                  derecha={
                    <button type="button" className={`cl-btn cl-btn--compacto${declaracion ? ' cl-btn--secundario' : ''}`} disabled={subiendo} aria-haspopup="dialog" aria-label={t(declaracion ? 'Cambiar la declaración' : 'Subir la declaración firmada')} onClick={() => c.abrir('archivo')}>
                      {t(declaracion ? 'Cambiar' : 'Subir')}
                    </button>
                  }
                />
              </Grupo>
              <p className="cb-pie">{t(`Con la declaración dices bajo juramento que recibiste el premio y que el boleto ${numero} es tuyo. El acta la firman tú y ${conPunto(rifador.nombre)}`)}</p>
              <EnlaceDocumento className="ca-enlace" ejemplo={DECLARACION} api={c.rutaDeclaracion}>
                {t('Ver el formato de la declaración')}
              </EnlaceDocumento>
              {subida?.error && (
                <AvisoCelular tono="alerta" icono="alerta">
                  {subida.error}
                </AvisoCelular>
              )}
            </>
          )}
        </section>

        {acordada && <p className="cb-pie">{t('Si algo cambia, acuérdalo por el chat de Clover: así queda registro.')}</p>}
        <div>
          <EnlaceCelular href={enlaceReclamoPremio(boleto.id)}>Tengo un problema con la entrega</EnlaceCelular>
        </div>
      </Columna>

      {acordada && e ? (
        <DockCelular nota={c.puedeConfirmar ? undefined : <span id="c-cuando">{t(declaracion ? `Se activa el ${fecha(e.fecha)}, el día de la entrega.` : `Se activa el ${fecha(e.fecha)}, cuando subas la declaración jurada.`)}</span>}>
          <button type="button" className="cl-btn cl-btn--compra" disabled={!c.puedeConfirmar} aria-describedby={c.puedeConfirmar ? undefined : 'c-cuando'} onClick={() => c.abrir('recibiste')}>
            {t(`Ya ${lo} recibí`)}
          </button>
        </DockCelular>
      ) : e && enviada ? (
        <DockCelular>
          {/* Con una propuesta enviada, el servidor espera la respuesta del rifador antes de recibir otra. */}
          {reclamo.puedeProponer === false ? (
            <Link className="cl-btn cl-btn--secundario" href={chat}>
              <Icono nombre="mensajes" />
              {t('Escribirle al rifador')}
            </Link>
          ) : (
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => c.abrir('fecha')}>
              {t('Cambiar la propuesta')}
            </button>
          )}
        </DockCelular>
      ) : e ? (
        <DockCelular>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => c.abrir('fecha')}>
            {t('Otra fecha')}
          </button>
          <button type="button" className="cl-btn cl-btn--compra" disabled={c.ocupado || !c.direccion.trim()} onClick={() => void c.aceptar()}>
            {t('Sí, me sirve')}
          </button>
        </DockCelular>
      ) : (
        <DockCelular>
          {!enEspera ? (
            <button type="button" className="cl-btn" onClick={() => c.abrir('fecha')}>
              {t('Proponer una fecha')}
            </button>
          ) : (
            <Link className="cl-btn" href={reclamo.pausada ? enlaceReclamoPremio(boleto.id) : sinIdentidad ? `/boletos/${boleto.id}/premio/identidad` : respaldo}>
              {t(reclamo.pausada ? 'Hablar con Clover' : sinIdentidad ? 'Verificar mi identidad' : 'Ver cómo va')}
            </Link>
          )}
        </DockCelular>
      )}

      <CajaCelular
        abierta={c.dialogo === 'recibiste'}
        alCerrar={c.cerrar}
        titulo={`¿Ya tienes ${premio}?`}
        texto="Al confirmar, la entrega queda cerrada y no se puede deshacer."
        acciones={
          <>
            <button type="button" className="cl-btn cl-btn--compra" disabled={!c.recibi || c.ocupado} onClick={() => void c.confirmar()}>
              {t(`Sí, ${lo} recibí`)}
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={c.cerrar}>
              {t('Todavía no')}
            </button>
          </>
        }
      >
        <Casilla marcada={c.recibi} alCambiar={c.setRecibi}>
          {t(`${mayuscula(lo)} recibí ${segunPremio(rifa, 'nuevo')}, ${esVehiculo ? 'con la tarjeta de propiedad y el SOAT' : 'en su empaque y en buen estado'}.`)}
        </Casilla>
        {!c.recibi && <p className="cb-pie">{t('Marca la casilla para confirmar.')}</p>}
        {c.fallo && (
          <AvisoCelular tono="alerta" icono="alerta">
            {c.fallo}
          </AvisoCelular>
        )}
      </CajaCelular>
      <HojaArchivo
        abierta={c.dialogo === 'archivo'}
        titulo="Sube la declaración"
        alCerrar={c.cerrar}
        alElegir={(f) => {
          c.cerrar();
          void subir(f);
        }}
      />
    </>
  );
}

/** «Tomar una foto», «Elegir de la galería» y «Elegir un archivo»: cada fila abre lo del celular. */
export function HojaArchivo({ abierta, titulo, alCerrar, alElegir, soloFotos }: { abierta: boolean; titulo: string; alCerrar: () => void; alElegir: (f: File) => void; /** Donde un PDF no sirve. */ soloFotos?: boolean }) {
  const { t } = useIdioma();
  const entrada = useRef<HTMLInputElement>(null);
  const pedir = (acepta: string, camara: boolean) => {
    const i = entrada.current;
    if (!i) return;
    i.accept = acepta;
    if (camara) i.setAttribute('capture', 'environment');
    else i.removeAttribute('capture');
    i.click();
  };
  return (
    <HojaCelular abierta={abierta} alCerrar={alCerrar} titulo={titulo}>
      <input
        ref={entrada}
        type="file"
        hidden
        aria-label={t(titulo)}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) alElegir(f);
        }}
      />
      <ul className="cb-filas">
        <Fila icono="camara" titulo="Tomar una foto" derecha={null} alTocar={() => pedir('image/*', true)} />
        <Fila icono="imagen" titulo="Elegir de la galería" derecha={null} alTocar={() => pedir('image/*', false)} />
        {!soloFotos && <Fila icono="documento" titulo="Elegir un archivo" detalle="PDF, JPG o PNG · máximo 10 MB" derecha={null} alTocar={() => pedir('application/pdf,image/jpeg,image/png', false)} />}
      </ul>
    </HojaCelular>
  );
}

/** Es la misma opción de Privacidad: vale para todos sus premios. */
function MostrarEnPerfil({ avisar }: { avisar: (texto: string, icono?: 'alerta') => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [activo, setActivo] = useState<boolean | null>(null);
  useEffect(() => {
    let vivo = true;
    repo.privacidad().then(
      (p) => vivo && setActivo(p.mostrarPremios),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [repo]);
  if (activo === null) return null;
  const cambiar = async (v: boolean) => {
    setActivo(v);
    try {
      await repo.guardarPrivacidad({ ...(await repo.privacidad()), mostrarPremios: v });
      avisar('Guardamos el cambio.');
    } catch {
      setActivo(!v);
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'alerta');
    }
  };
  return (
    <div className="ca-tarjeta">
      <label className="cb-interruptor">
        <span>
          <b>{t('Mostrar mis premios en mi perfil')}</b>
          <small>{t('Se ve la rifa y el número, nunca el valor.')}</small>
        </span>
        <input type="checkbox" role="switch" className="cl-interruptor" checked={activo} onChange={(ev) => void cambiar(ev.target.checked)} />
      </label>
    </div>
  );
}

/**
 * Desde mañana y hasta el plazo del rifador. Si el plazo ya pasó, igual se puede acordar un día del mes que sigue.
 * `dias`: los cinco primeros, sin domingos ni el que ya propusieron.
 */
export function diasParaProponer(ahora: Date, plazo: string, sinDia?: string): { minimo: string; maximo: string; dias: string[] } {
  const minimo = diaColombia(new Date(ahora.getTime() + UN_DIA));
  const limite = plazo.slice(0, 10);
  const maximo = limite < minimo ? diaColombia(new Date(ahora.getTime() + 31 * UN_DIA)) : limite;
  const dias: string[] = [];
  for (let i = 1; dias.length < 5 && i < 15; i++) {
    const d = diaColombia(new Date(ahora.getTime() + i * UN_DIA));
    if (d <= maximo && d !== sinDia && new Date(`${d}T12:00:00Z`).getUTCDay() !== 0) dias.push(d);
  }
  return { minimo, maximo, dias };
}
