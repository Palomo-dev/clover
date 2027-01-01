'use client';

/**
 * C14 · Entrega del premio (tableros Entrega, EntregaFecha, EntregaEnviada, EntregaAcordada, EntregaArchivo,
 * EntregaConfirmar, EntregaLista y los de tableta). La propuesta del rifador, lo acordado, la declaración firmada y la
 * confirmación de que el premio llegó.
 * Revisión: `?reclamo=propuesta|declaracion|subida|completo`, `?dialogo=recibiste|fecha|archivo`.
 */
import { EnlaceDocumento } from '@/datos/documentos';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { ErrorDatos, fecha, partesColombia, type Reclamo } from '@clover/datos-compradores';
import { AreaTexto, Calendario, Campo, Casilla, Entrada, Interruptor } from '@clover/ui-web';
import { useParametros } from '@/datos/parametros';
import { useRepositorio } from '@/datos/proveedor';
import { Icono, Migas, Pagina } from '@/locales';
import { Columnas, Dialogo, Encabezado, Esqueleto, FotoRifa, Tarjeta } from '@/locales/kit';
import {
  Cuadro,
  Filas,
  Franja,
  PantallaPremio,
  TarjetaPremio,
  conPunto,
  enlaceReclamoPremio,
  mayuscula,
  premioCorto,
  premioDe,
  pronombrePremio,
  reclamoDemo,
  segunPremio,
  tamano,
  useAhora,
  useAviso,
  type DatosPremio,
} from '@/locales/f2';
import { DECLARACION, SubirDeclaracion } from '@/locales/compra2026/subir-declaracion';
import { CodigoEntrega } from '@/locales/compra2026/codigo-entrega';
import { corto, premioDeLaRifa } from '@/locales/compra2026/entrega';
import { mensajeError } from '@/locales/cuenta2026/regalo-piezas';
import { EntregaCombo, EscrituraVivienda } from '@/locales/compra2026/entrega-combo';
import { HojaCelular, useCelular } from '@/locales/f2/celular';
import { diasParaProponer, EntregaCelular } from '@/locales/f2/entrega-celular';

const ACTA = '/ejemplo/acta-entrega.pdf';
/** En la API. Un combo entrega premio por premio, con un acta y una declaración para cada uno. */
const rutaPremio = (reclamo: Reclamo, cual: 'acta' | 'declaracion') =>
  `/premios/${encodeURIComponent(reclamo.boletoId)}/${cual}.pdf${reclamo.premioId ? `?premio=${encodeURIComponent(reclamo.premioId)}` : ''}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

type Abierto = 'recibiste' | 'fecha' | 'archivo';

export default function PaginaEntrega() {
  return (
    <PantallaPremio titulo={tituloCelular} hoja="Entrega" volverAlPremio enCelular={cabezaCelular} invita="Ingresa para ver la entrega de tu premio.">
      {(datos) => <EntregaSegun datos={datos} />}
    </PantallaPremio>
  );
}

/** «Tus premios» en un combo, el nombre de la vivienda en su escritura y «Entrega» en lo demás. */
const tituloCelular = ({ reclamo }: DatosPremio) =>
  reclamo.combo && !reclamo.combo.premios.every((p) => p.entregado) ? (reclamo.vivienda && reclamo.premio ? reclamo.premio.nombre : 'Tus premios') : 'Entrega';

/** En celular, la cabecera de la app: a quién escribirle y, en un premio del combo, de vuelta a la lista. */
const cabezaCelular = (d: DatosPremio | null) => {
  if (!d) return { titulo: 'Entrega del premio' };
  const { reclamo, actual } = d;
  const lista = `/boletos/${actual.boleto.id}/premio/entrega`;
  const deUno = Boolean(reclamo.combo) && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('premio');
  if (reclamo.combo && !deUno) return { titulo: reclamo.combo.premios.every((p) => p.entregado) ? '' : 'Tus premios' };
  if (reclamo.vivienda) return { titulo: reclamo.combo?.premios.find((p) => p.id === reclamo.premioId)?.nombre ?? actual.rifa.nombre, ...(deUno ? { atras: lista } : {}) };
  return {
    titulo: 'Entrega del premio',
    ...(deUno ? { atras: lista } : {}),
    acciones: (
      <Link className="cl-btn-icono" href={`/mensajes/c-${actual.rifador.id}`} aria-label={`Escribir a ${actual.rifador.nombre}`}>
        <Icono nombre="mensajes" />
      </Link>
    ),
  };
};

/** En un combo, la lista de premios; con `?premio=`, la entrega de ese premio (si es una vivienda, su escritura). */
function EntregaSegun({ datos }: { datos: DatosPremio }) {
  const premioId = useSearchParams().get('premio');
  const { reclamo, actual } = datos;
  const p = reclamo.combo?.premios.find((x) => x.id === premioId);
  if (reclamo.combo && !p) return <EntregaCombo key={actual.boleto.id} datos={datos} />;
  if (reclamo.vivienda) return <EscrituraVivienda datos={datos} />;
  if (!p) return <Entrega datos={datos} />;
  // Se habla de ese premio, no del combo.
  const { premioCorto: _corto, portada: _portada, ...rifa } = actual.rifa;
  const suyo = premioDeLaRifa(actual.rifa, p);
  return (
    <Entrega
      key={p.id}
      datos={{ reclamo, actual: { ...actual, rifa: { ...rifa, nombre: p.nombre, premioCorto: corto(p), valorPremio: p.valor, esCombo: false, ...(suyo?.portada ? { portada: suyo.portada } : {}) } } }}
    />
  );
}

/** Es la misma opción de Privacidad: vale para todos sus premios. Sin saber cómo está, no se ofrece. */
function MostrarEnPerfil({ avisar }: { avisar: (texto: string, icono?: NombreIcono) => void }) {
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
      avisar('Guardamos el cambio');
    } catch {
      setActivo(!v);
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'alerta');
    }
  };
  return (
    <Tarjeta className="cw-entrega__perfil">
      <div>
        <h2>Mostrar mis premios en mi perfil</h2>
        <p>
          Se ve la rifa y el número, nunca el valor. También lo cambias en <Link href="/perfil/privacidad">Privacidad</Link>.
        </p>
      </div>
      <Interruptor activo={activo} alCambiar={(v) => void cambiar(v)} etiqueta="Mostrar mis premios en mi perfil" />
    </Tarjeta>
  );
}

function Entrega({ datos }: { datos: DatosPremio }) {
  const params = useSearchParams();
  const repo = useRepositorio();
  const ahora = useAhora();
  const celular = useCelular();
  const { boleto, rifa, rifador } = datos.actual;
  const [reclamo, setReclamo] = useState(() => reclamoDemo(datos.reclamo, params.get('reclamo')));
  const e = reclamo.entrega;
  const [direccion, setDireccion] = useState(() => e?.lugar.split(': ')[1] ?? '');
  const [ocupado, setOcupado] = useState(false);
  const pedido = params.get('dialogo');
  const [dialogo, setDialogo] = useState<Abierto | null>(pedido === 'recibiste' || pedido === 'fecha' || pedido === 'archivo' ? pedido : null);
  const [recibi, setRecibi] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [archivo, setArchivo] = useState<{ nombre: string; tamano?: number; fecha: Date } | null>(null);
  const { mostrar, aviso } = useAviso();

  const base = `/boletos/${boleto.id}/premio`;
  // En un combo todo se hace con un premio a la vez.
  const opciones = reclamo.premioId ? { premioId: reclamo.premioId } : undefined;
  const vencio = Boolean(reclamo.venceEntrega && ahora && ahora.getTime() > Date.parse(reclamo.venceEntrega));
  const respaldo = `${base}/respaldo${opciones ? `?premio=${encodeURIComponent(opciones.premioId)}` : ''}`;
  const premio = premioCorto(rifa);
  const esVehiculo = /\b(moto|carro)/i.test(premio);
  const lo = pronombrePremio(rifa);
  const acordada = Boolean(e?.acordada) && reclamo.pasos.entrega === 'hecho';
  const cerrada = Boolean(e?.recibido) || reclamo.pasos.declaracion === 'hecho';
  // Tu propuesta queda «en revisión» hasta que el rifador responda.
  const enviada = Boolean(e) && !acordada && reclamo.pasos.entrega === 'en_revision';
  const diaEntrega = e?.fecha ? Date.parse(`${e.fecha.slice(0, 10)}T00:00:00-05:00`) : Infinity;
  const puedeConfirmar = Boolean(e?.declaracionSubida) && ahora !== null && ahora.getTime() >= diaEntrega;
  // Al revisar el tablero se puede confirmar antes de la fecha.
  const forzado = pedido === 'recibiste';

  const cerrarDialogo = () => {
    setDialogo(null);
    setFallo(null);
  };

  const aceptar = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      setReclamo(await repo.aceptarEntrega(boleto.id, direccion, opciones));
      mostrar('Listo, quedó acordada la entrega');
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos guardar tu respuesta. Intenta de nuevo.'));
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      setReclamo(await repo.confirmarRecibido(boleto.id, opciones));
      setDialogo(null);
    } catch (e) {
      if (forzado) {
        setReclamo(reclamoDemo(reclamo, 'completo'));
        setDialogo(null);
      } else setFallo(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos guardar tu confirmación. Intenta de nuevo.');
    } finally {
      setOcupado(false);
    }
  };

  // El archivo real (File): la API lo sube con el propósito `declaracion_jurada`; el ejemplo toma nombre y tamaño.
  const subirDeclaracion = async (f: File) => {
    setReclamo(await repo.subirDeclaracion(boleto.id, { nombre: f.name, tamano: f.size, contenido: f }, opciones));
    setArchivo({ nombre: f.name, tamano: f.size, fecha: new Date() });
    cerrarDialogo();
    mostrar('Recibimos tu declaración');
  };
  const propon = dialogo === 'fecha' && (
    <ProponerFecha
      primera={!e}
      rifador={rifador.nombre}
      plazo={reclamo.venceEntrega ?? reclamo.plazo}
      propuestas={reclamo.franjas}
      sinDia={e?.fecha.slice(0, 10)}
      alCerrar={cerrarDialogo}
      alEnviar={async (dia, franja, comentario, donde) => {
        setReclamo(await repo.proponerEntrega(boleto.id, dia, franja, comentario || undefined, { ...opciones, ...(donde ? { direccion: donde } : {}) }));
        if (donde) setDireccion(donde);
        cerrarDialogo();
      }}
    />
  );
  if (celular)
    return (
      <>
        <EntregaCelular
          datos={datos}
          control={{
            reclamo,
            direccion,
            setDireccion,
            ocupado,
            fallo,
            dialogo,
            abrir: setDialogo,
            cerrar: cerrarDialogo,
            aceptar,
            confirmar,
            puedeConfirmar: puedeConfirmar || forzado,
            vencio,
            recibi,
            setRecibi,
            archivo,
            subir: subirDeclaracion,
            mostrar,
            rutaActa: rutaPremio(reclamo, 'acta'),
            rutaDeclaracion: rutaPremio(reclamo, 'declaracion'),
          }}
        />
        {propon}
        {aviso}
      </>
    );

  const nombreDeclaracion = archivo?.nombre ?? reclamo.declaracion?.nombre;
  const pesoDeclaracion = archivo?.tamano ?? reclamo.declaracion?.tamano;
  const subidaEl = archivo?.fecha ?? reclamo.fechas?.declaracion;
  const migas = (
    <Migas
      pasos={
        reclamo.combo
          ? [{ texto: 'Boletos', href: '/boletos' }, { texto: boleto.numero, href: `/boletos/${boleto.id}` }, { texto: 'Tus premios', href: `${base}/entrega` }, { texto: mayuscula(premio.replace(/^(el|la) /, '')) }]
          : [{ texto: 'Boletos', href: '/boletos' }, { texto: premioDe(rifa), href: base }, { texto: 'Entrega' }]
      }
    />
  );
  const documentos = (
    <section className="cw-entrega__documentos">
      <h2>Documentos</h2>
      <div>
        <Documento titulo="Acta de entrega" texto={[e?.acta, cerrada || e?.actaFirmada ? 'Firmada' : 'Pendiente de firma'].filter(Boolean).join(' · ')}>
          <EnlaceDocumento className="cl-btn cl-btn--secundario cl-btn--compacto" ejemplo={ACTA} api={rutaPremio(reclamo, 'acta')} aria-label="Ver el acta de entrega (PDF)">
            Ver
          </EnlaceDocumento>
        </Documento>
        <Documento
          titulo="Declaración jurada"
          texto={
            cerrada
              ? 'Firmada'
              : e?.declaracionSubida
                ? [nombreDeclaracion ?? 'Archivo subido', pesoDeclaracion ? tamano(pesoDeclaracion) : '', subidaEl ? fecha(subidaEl) : ''].filter(Boolean).join(' · ')
                : 'Fírmala y sube la foto o el PDF'
          }
        >
          {cerrada ? (
            <EnlaceDocumento className="cl-btn cl-btn--secundario cl-btn--compacto" ejemplo={DECLARACION} api={rutaPremio(reclamo, 'declaracion')} aria-label="Ver la declaración jurada (PDF)">
              Ver
            </EnlaceDocumento>
          ) : (
            <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setDialogo('archivo')}>
              {e?.declaracionSubida ? 'Cambiar' : 'Subir'}
            </button>
          )}
        </Documento>
      </div>
    </section>
  );

  if (cerrada)
    return (
      <Pagina className="cw-entrega">
        {migas}
        <Columnas className="cw-premio" etiquetaLateral="Tu premio" lateral={<TarjetaPremio rifa={rifa} rifador={rifador} />}>
          <section className="cw-entrega__lista cl-bloque--trebol" aria-live="polite">
            <div>
              <h1>Que {lo} disfrutes</h1>
              {e?.fecha && (
                <p>
                  {segunPremio(rifa, 'Entregado')} el {fecha(e.fecha)}
                  {ciudadDe(e.lugar) ? ` en ${ciudadDe(e.lugar)}` : ''}.
                </p>
              )}
            </div>
            <div className="cw-foto">
              <FotoRifa rifa={rifa} />
            </div>
          </section>
          <MostrarEnPerfil avisar={mostrar} />
          {documentos}
          <Link className="cl-btn cw-entrega__volver" href="/boletos">
            Volver a mis boletos
          </Link>
        </Columnas>
      </Pagina>
    );

  const partes = e?.fecha ? partesColombia(e.fecha) : null;
  const fechaLarga = partes ? `${partes.dia} de ${MESES[partes.mes - 1]}` : '';
  // Sin fecha y sin poder proponerla: la entrega está en pausa o Clover ya compró el premio y la acuerda.
  const enEspera = !e && reclamo.puedeProponer === false;
  const titulo = !e ? (enEspera ? (reclamo.pausada ? 'La entrega está en pausa' : 'Clover acuerda la entrega contigo') : 'Coordina la entrega') : acordada ? `Nos vemos el ${fechaLarga}` : enviada ? 'Esperando respuesta' : '¿Te sirve esta fecha?';
  const apoyo = !e
    ? enEspera
      ? reclamo.pausada
        ? 'Clover está revisando un caso. Te avisamos cuando puedan seguir.'
        : 'Clover ya compró tu premio. Te avisamos el día y la hora.'
      : conPunto(`Propón el día y la hora, y te avisamos cuando responda ${rifador.nombre}`)
    : acordada
      ? undefined
      : enviada
        ? `Le enviamos tu propuesta a ${conPunto(rifador.nombre)} Te avisamos cuando responda.`
        : `${rifador.nombre} te propone este día.`;

  return (
    <>
      <Pagina className="cw-entrega">
        {migas}
        <Columnas
          className="cw-entrega__columnas"
          etiquetaLateral="El día de la entrega"
          lateral={
            <>
              <Tarjeta className="cw-entrega__dia">
                <h2>El día de la entrega</h2>
                <ul>
                  <Consejo icono="cedula" titulo="Tu cédula original" texto={`Y tu boleto ${boleto.numero} en Clover`} />
                  <Consejo icono="ojo" titulo={`Revisa que sea ${segunPremio(rifa, 'nuevo')}`} texto={esVehiculo ? 'Con tarjeta de propiedad y SOAT' : 'Con empaque, factura y garantía'} />
                  <Consejo icono="firma" titulo="Firma el acta al final" texto="Solo después de revisarla" />
                </ul>
              </Tarjeta>
              <Link className="cw-enlace" href={enlaceReclamoPremio(boleto.id)}>
                Tengo un problema con la entrega
              </Link>
            </>
          }
        >
          <Encabezado titulo={titulo} apoyo={apoyo} />
          {!e && !enEspera && (
            <Tarjeta className="cw-entrega__datos">
              <Filas
                datos={[
                  ['Premio', rifa.nombre],
                  ['Rifador', rifador.nombre],
                  reclamo.venceEntrega && [`Plazo para entregárte${lo}`, `Hasta el ${fecha(reclamo.venceEntrega)}`],
                ]}
              />
            </Tarjeta>
          )}
          {e && partes && (
            <section className="cw-entrega__cita cl-bloque--menta" aria-label={acordada ? 'Lo que acordaron' : enviada ? 'Tu propuesta' : `Propuesta de ${rifador.nombre}`}>
              <p className="cw-entrega__fecha">
                <span aria-hidden="true">
                  {partes.dia} {MESES[partes.mes - 1]?.slice(0, 3)}
                </span>
                <span className="cl-oculto">{fechaLarga}</span>
              </p>
              <div>
                <h2>{e.franja}</h2>
                <p>
                  <b>{rifador.nombre}</b>
                </p>
                <p>{e.lugar}</p>
              </div>
            </section>
          )}
          {e && !enviada && (
            <Tarjeta className="cw-entrega__datos">
              <Filas
                datos={[
                  e.quienEntrega && ['Quién entrega', e.quienEntrega],
                  e.envio && ['Envío e instalación', e.envio],
                ]}
              />
              {!acordada && (
                <Campo etiqueta="Dirección de entrega" ayuda={`Solo la ve ${rifador.nombre} para esta entrega.`}>
                  <Entrada valor={direccion} autoComplete="street-address" alCambiar={setDireccion} />
                </Campo>
              )}
            </Tarjeta>
          )}
          {fallo && !dialogo && (
            <Franja icono="alerta" tono="ambar" className="cw-entrega__fallo">
              {fallo}
            </Franja>
          )}
          {vencio && (
            <Franja
              icono="reloj"
              tono="ambar"
              className="cw-entrega__fallo"
              accion={
                <Link className="cw-enlace" href={respaldo}>
                  Ver el respaldo
                </Link>
              }
            >
              El plazo para entregarte {premio} venció el {fecha(reclamo.venceEntrega ?? '')}.
            </Franja>
          )}
          {acordada && <CodigoEntrega key={reclamo.premioId ?? boleto.id} boletoId={boleto.id} codigo={reclamo.codigoEntrega} />}
          {acordada && documentos}
          <div className="cw-entrega__acciones">
            {enEspera ? (
              reclamo.pausada ? (
                <Link className="cl-btn" href={enlaceReclamoPremio(boleto.id)}>
                  Hablar con Clover
                </Link>
              ) : (
                <Link className="cl-btn" href={respaldo}>
                  Ver cómo va
                </Link>
              )
            ) : !e ? (
              <button type="button" className="cl-btn" onClick={() => setDialogo('fecha')}>
                Proponer una fecha
              </button>
            ) : acordada ? (
              <>
                <button type="button" className="cl-btn" disabled={!puedeConfirmar && !forzado} aria-describedby={puedeConfirmar ? undefined : 'cuando-c14'} onClick={() => setDialogo('recibiste')}>
                  Ya {lo} recibí
                </button>
                <Link className="cl-btn cl-btn--secundario" href={`/mensajes/c-${rifador.id}`}>
                  <Icono nombre="mensajes" />
                  Escribirle al rifador
                </Link>
                <p className="cw-apoyo">
                  {!puedeConfirmar && <span id="cuando-c14">Confirmas desde el {fecha(e.fecha)}, cuando subas la declaración. </span>}
                  Si algo cambia, acuérdalo por el chat: así queda registro.
                </p>
              </>
            ) : enviada ? (
              // Con una propuesta enviada, el servidor espera la respuesta del rifador antes de recibir otra.
              reclamo.puedeProponer === false ? (
                <Link className="cl-btn cl-btn--secundario" href={`/mensajes/c-${rifador.id}`}>
                  <Icono nombre="mensajes" />
                  Escribirle al rifador
                </Link>
              ) : (
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setDialogo('fecha')}>
                  Cambiar la propuesta
                </button>
              )
            ) : (
              <>
                <button type="button" className="cl-btn" disabled={ocupado || !direccion.trim()} onClick={() => void aceptar()}>
                  Sí, me sirve
                </button>
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setDialogo('fecha')}>
                  Otra fecha
                </button>
              </>
            )}
          </div>
        </Columnas>
      </Pagina>

      <Dialogo
        abierto={dialogo === 'recibiste'}
        alCerrar={cerrarDialogo}
        titulo={`¿Ya tienes ${premio}?`}
        className="cw-dialogo--480"
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={cerrarDialogo}>
              Todavía no
            </button>
            <button type="button" className="cl-btn cl-btn--compra" disabled={!recibi || ocupado} onClick={() => void confirmar()}>
              Sí, {lo} recibí
            </button>
          </>
        }
      >
        <p>Al confirmar, la entrega queda cerrada y no se puede deshacer.</p>
        <Casilla marcada={recibi} alCambiar={setRecibi}>
          {mayuscula(lo)} recibí {segunPremio(rifa, 'nuevo')}, {esVehiculo ? 'con la tarjeta de propiedad y el SOAT' : 'en su empaque y en buen estado'}.
        </Casilla>
        {fallo && (
          <Franja icono="alerta" tono="ambar">
            {fallo}
          </Franja>
        )}
      </Dialogo>

      {dialogo === 'archivo' && (
        <SubirDeclaracion formato={rutaPremio(reclamo, 'declaracion')}
          numero={boleto.numero}
          alCerrar={cerrarDialogo}
          alSubir={subirDeclaracion}
        />
      )}

      {propon}
      {aviso}
    </>
  );
}

/** «Tu dirección en Medellín: Calle 00…» → «Medellín». */
function ciudadDe(lugar: string): string | undefined {
  return /\ben ([^:]+):/.exec(lugar)?.[1];
}

function Consejo({ icono, titulo, texto }: { icono: NombreIcono; titulo: string; texto: string }) {
  return (
    <li>
      <Cuadro icono={icono} />
      <div>
        <b>{titulo}</b>
        <span>{texto}</span>
      </div>
    </li>
  );
}

function Documento({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <div className="cw-documento">
      <Cuadro icono="documento" />
      <div>
        <h3>{titulo}</h3>
        <p>{texto}</p>
      </div>
      {children}
    </div>
  );
}

function ProponerFecha({
  primera,
  rifador,
  plazo,
  propuestas,
  sinDia,
  alCerrar,
  alEnviar,
}: {
  /** Todavía nadie ha propuesto: también se dice dónde recibirlo. */
  primera: boolean;
  rifador: string;
  plazo: string;
  /** Franjas que manda el servidor para este premio. */
  propuestas?: string[] | undefined;
  /** El día que ya propusieron: no se ofrece otra vez. */
  sinDia?: string | undefined;
  alCerrar: () => void;
  alEnviar: (fechaIso: string, franja: string, comentario: string, direccion: string) => Promise<void>;
}) {
  const ahora = useAhora();
  const idDia = useId();
  // Franjas de entrega de los parámetros (`entrega_franjas`), no escritas a mano.
  const parametros = useParametros();
  const franjas = propuestas ?? parametros?.franjasEntrega ?? [];
  const [dia, setDia] = useState('');
  const [otro, setOtro] = useState(false);
  const [franja, setFranja] = useState('');
  const [comentario, setComentario] = useState('');
  const [direccion, setDireccion] = useState('');
  const [estado, setEstado] = useState<'quieto' | 'enviando'>('quieto');
  const [fallo, setFallo] = useState<string | null>(null);

  // Los cinco días siguientes, sin domingos; los demás, con «Otro día». Si el rifador ya se pasó del plazo, igual se puede acordar.
  const { minimo, maximo, dias } = ahora ? diasParaProponer(ahora, plazo, sinDia) : { minimo: undefined, maximo: plazo.slice(0, 10), dias: [] };
  const celular = useCelular();
  const falta = !dia || !franja || (primera && direccion.trim().length < 10);

  const enviar = async () => {
    if (falta) return;
    setEstado('enviando');
    setFallo(null);
    try {
      await alEnviar(`${dia}T${franja.match(/\d{2}:\d{2}/)?.[0] ?? '09:00'}:00-05:00`, franja, comentario.trim(), primera ? direccion.trim() : '');
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos enviar tu propuesta. Intenta de nuevo.'));
      setEstado('quieto');
    }
  };

  const boton = (
    <button type="button" className="cl-btn cl-btn--bloque" disabled={falta || estado === 'enviando'} onClick={() => void enviar()}>
      {estado === 'enviando' ? 'Enviando…' : 'Enviar propuesta'}
    </button>
  );
  const contenido = (
    <>
      <h3 id={idDia}>Día</h3>
      {celular && otro ? (
        <Calendario etiqueta="Día de la entrega" {...(dia ? { valor: dia } : {})} {...(minimo ? { minimo } : {})} maximo={maximo} alElegir={setDia} />
      ) : (
      <div className="cw-propon__dias" role="radiogroup" aria-labelledby={idDia}>
        {dias.map((d) => {
          const f = new Date(`${d}T12:00:00Z`);
          return (
            <label key={d}>
              <input
                type="radio"
                name="dia-entrega"
                checked={dia === d && !otro}
                onChange={() => {
                  setOtro(false);
                  setDia(d);
                }}
                aria-label={`${DIAS[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`}
              />
              <span aria-hidden="true">{DIAS[f.getUTCDay()]}</span>
              <b aria-hidden="true">{f.getUTCDate()}</b>
            </label>
          );
        })}
      </div>
      )}
      {celular && otro ? (
        <p className="cb-pie">
          {dia ? `Elegiste el ${fecha(`${dia}T12:00:00-05:00`)}. ` : ''}Puedes elegir hasta el {fecha(`${maximo}T12:00:00-05:00`)}.
        </p>
      ) : otro ? (
        <Campo etiqueta="Otro día" ayuda={`Desde mañana hasta el ${fecha(maximo)}.`} className="cw-propon__otro">
          <span className="cl-entrada">
            <input type="date" min={minimo} max={maximo} value={dia} onChange={(ev) => setDia(ev.target.value)} />
          </span>
        </Campo>
      ) : (
        <button
          type="button"
          className="cw-enlace"
          onClick={() => {
            setOtro(true);
            setDia('');
          }}
        >
          Elegir otro día
        </button>
      )}
      <h3>Hora</h3>
      <div className="cl-chips cw-propon__horas" role="radiogroup" aria-label="Hora">
        {franjas.length === 0 && <Esqueleto ancho={160} alto={40} />}
        {franjas.map((f) => (
          <button key={f} type="button" className={`cl-chip${franja === f ? ' is-activo' : ''}`} role="radio" aria-checked={franja === f} onClick={() => setFranja(f)}>
            {f.replace(/^entre (.+) y (.+)$/i, '$1 a $2')}
          </button>
        ))}
      </div>
      {primera && (
        <Campo etiqueta="Dirección de entrega" ayuda={`Completa, con la ciudad. Solo la ve ${conPunto(rifador)}`}>
          <Entrada valor={direccion} autoComplete="street-address" maxLength={200} alCambiar={setDireccion} />
        </Campo>
      )}
      <Campo etiqueta="Comentario para el rifador" opcional>
        <AreaTexto maxLength={200} placeholder="Máximo 200 caracteres" valor={comentario} alCambiar={setComentario} />
      </Campo>
      {fallo && (
        <Franja icono="alerta" tono="ambar">
          {fallo}
        </Franja>
      )}
    </>
  );
  const titulo = primera ? 'Propón la fecha' : 'Propón otra fecha';
  return celular ? (
    <HojaCelular abierta alCerrar={alCerrar} titulo={titulo} className="cw-propon cb-propon" acciones={boton}>
      {contenido}
    </HojaCelular>
  ) : (
    <Dialogo abierto alCerrar={alCerrar} titulo={titulo} className="cw-dialogo--560 cw-propon" pie={boton}>
      {contenido}
    </Dialogo>
  );
}
