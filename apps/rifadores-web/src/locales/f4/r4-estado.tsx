'use client';

/**
 * R4 · Estado de la verificación. Lee `obtenerVerificacion`.
 * Si pidió la videollamada, `v.videollamada` dice si ya tiene hora y, mientras está agendada, el enlace para entrar.
 * `?estado=revision|rechazada|videollamada|videollamada-agendada|aprobada` pinta esas variantes con las fechas de la verificación del
 * repositorio; `?estado=rechazada&motivo=frente|reverso|selfie|representante|vencida` elige el motivo.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { formatearFecha, sumarDias, type EstadoVerificacion as EstadoDeVerificacion, type ReglasRifa, type Rifador, type Verificacion } from '@clover/datos-rifadores';
import { Bloque, Boton, ElementoLista, Etiqueta, InsigniaVerificado, Lista, Pasos, type PasoDato } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado } from '@/locales/kit';
import { EnlaceSalida, MarcoPasos, PASOS_ALTA } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { fechaHora, sumarMinutos } from './comun';
import { AccionesAlta, CargandoAlta, CedulaDibujada, EnlaceAlta, Silueta, TituloAlta } from './piezas-alta';

/** Motivos de rechazo: `clave` reconoce el texto que escribe quien revisa en el panel. */
export const MOTIVOS = [
  {
    id: 'reverso',
    clave: /reverso/i,
    titulo: 'El reverso quedó cortado',
    motivo: 'No se ven los números de la parte de abajo.',
    pasos: ['Pon la cédula sobre una superficie oscura', 'Aleja un poco el celular hasta ver las cuatro esquinas', 'Toma de nuevo solo el reverso'],
    boton: 'Repetir el reverso',
    ruta: '/identidad?paso=reverso',
  },
  {
    id: 'frente',
    clave: /frente|borrosa/i,
    titulo: 'No se lee tu cédula',
    motivo: 'La foto del frente salió borrosa y no se ven tus datos.',
    pasos: ['Sácala del estuche', 'Ponla sobre una mesa, sin flash', 'Toma de nuevo el frente, con el celular quieto'],
    boton: 'Repetir el frente',
    ruta: '/identidad?paso=frente',
  },
  {
    id: 'selfie',
    clave: /selfie/i,
    titulo: 'La selfie no coincide',
    motivo: 'La cara no se parece a la de la cédula. Suele pasar por poca luz.',
    pasos: ['Pon la luz de frente', 'Quítate gafas y gorra', 'Si cambiaste mucho de aspecto, pide la videollamada'],
    boton: 'Repetir la selfie',
    ruta: '/identidad?paso=selfie',
  },
  {
    id: 'representante',
    clave: /c[aá]mara de comercio|representante/i,
    titulo: 'El representante no coincide',
    motivo: 'El nombre de la cédula no es el del representante legal en el certificado de Cámara de Comercio.',
    pasos: ['Revisa que el certificado sea el más reciente', 'Debe verificarse la persona que figura como representante legal'],
    boton: 'Revisar mis datos',
    ruta: '/registro',
  },
  {
    id: 'vencida',
    clave: /vencida|reportada/i,
    titulo: 'Tu cédula no está vigente',
    motivo: 'La cédula está vencida o reportada.',
    pasos: ['Verifícate con tu cédula vigente', 'Si crees que es un error, escríbenos'],
    boton: 'Hablar con soporte',
    ruta: '/historial?seccion=soporte',
  },
] as const;

export function motivoDe(texto?: string) {
  return MOTIVOS.find((m) => texto && m.clave.test(texto)) ?? MOTIVOS[0];
}

type Variante = EstadoDeVerificacion | 'videollamada';

/** Solo se abre un enlace seguro: llega en un dato. */
const enlaceSeguro = (url: string | undefined) => (url && /^https:\/\//i.test(url) ? url : undefined);

const SALIDA = <EnlaceSalida href="/inicio">Ir al inicio</EnlaceSalida>;

function Marco({ paso, pasos, capas, children }: { paso: 3 | 4; pasos?: readonly PasoDato[]; capas?: ReactNode; children: ReactNode }) {
  return (
    <MarcoPasos
      pasos={PASOS_ALTA}
      actual={paso}
      ancho={pasos ? 'angosto' : 'normal'}
      salida={SALIDA}
      capas={capas}
      {...(pasos
        ? {
            etiquetaLateral: 'Tu verificación',
            lateral: (
              <>
                <h2 className="rw-al-seccion">Tu verificación</h2>
                <Pasos className="rw-al-pasos" pasos={pasos} aria-label="Línea de tiempo de la verificación" />
              </>
            ),
          }
        : {})}
    >
      {children}
    </MarcoPasos>
  );
}

function Siguiente({ titulo, filas }: { titulo: string; filas: readonly { icono: NombreIcono; titulo: string; detalle?: string; href?: string; final?: ReactNode }[] }) {
  return (
    <>
      <h2 className="rw-al-seccion">{titulo}</h2>
      <Lista className="rw-al-tarjeta" sinLineaFinal>
        {filas.map((f) => (
          <ElementoLista key={f.titulo} icono={f.icono} titulo={f.titulo} {...(f.detalle ? { detalle: f.detalle } : {})} {...(f.href ? { href: f.href, comoEnlace: Link } : {})} {...(f.final ? { final: f.final } : {})} />
        ))}
      </Lista>
    </>
  );
}

function Aprobada({ v, rifador }: { v: Verificacion; rifador: Rifador }) {
  const resuelta = fechaHora(v.resuelta ?? v.enviada);
  const empresa = rifador.tipoPersona === 'juridica' && rifador.representante;
  return (
    <Marco
      paso={4}
      pasos={[
        { titulo: 'Datos enviados', fecha: fechaHora(v.enviada), estado: 'hecho' },
        { titulo: 'Revisados por Clover', fecha: resuelta, estado: 'hecho' },
        { titulo: 'Aprobada', fecha: resuelta, estado: 'hecho' },
      ]}
    >
      <Bloque tono="trebol" className="rw-verif">
        <InsigniaVerificado tamano={40} tono="pino" decorativo />
        <h1>Identidad verificada</h1>
        <p>
          {empresa ? `${rifador.representante?.nombre} quedó con la verificación aprobada como representante legal de ${rifador.nombre.replace(/\.$/, '')}.` : 'Ya eres un rifador verificado.'} Tu perfil muestra la insignia.
        </p>
      </Bloque>
      <Siguiente
        titulo="Qué sigue"
        filas={[
          { icono: 'banco', titulo: 'Registra tu cuenta bancaria', detalle: 'Ahí te desembolsamos', href: '/banco' },
          { icono: 'crear', titulo: 'Crea tu primera rifa', detalle: 'El premio lo verificamos en cada rifa', href: '/crear/premio' },
        ]}
      />
      <AccionesAlta>
        <Boton iconoFinal="adelante" href="/banco" comoEnlace={Link}>
          Registrar mi cuenta
        </Boton>
      </AccionesAlta>
    </Marco>
  );
}

function EnRevision({ v, video, rifador, real, reglas }: { v: Verificacion; video: boolean; rifador: Rifador; real: boolean; reglas: ReglasRifa }) {
  const [avisos, setAvisos] = useState<'sin-pedir' | 'activas' | 'correo'>('sin-pedir');
  const [permiso, setPermiso] = useState(false);

  // Permiso de notificaciones: 600 ms después, solo si el navegador no ha preguntado y la revisión es real.
  useEffect(() => {
    if (!real || typeof Notification === 'undefined' || Notification.permission !== 'default') return undefined;
    const t = setTimeout(() => setPermiso(true), 600);
    return () => clearTimeout(t);
  }, [real]);

  async function activar() {
    setPermiso(false);
    try {
      setAvisos((await Notification.requestPermission()) === 'granted' ? 'activas' : 'correo');
    } catch {
      setAvisos('correo');
    }
  }

  // La fecha límite la calcula la API (días hábiles, festivos y hora límite de los parámetros). Solo la
  // fuente de ejemplo, que no la trae, la arma con los mismos parámetros (sin escribir plazos a mano).
  const llamada = video ? v.videollamada : undefined;
  const agendada = llamada?.estado === 'agendada' ? llamada.agendadaPara : undefined;
  const enlace = agendada ? enlaceSeguro(llamada?.enlace) : undefined;
  const estimada = llamada?.agendarAntesDe ?? v.respuestaEstimada?.en;
  const dias = video ? reglas.verificacionVideollamadaDiasHabiles : reglas.verificacionDiasHabiles;
  const limite = estimada
    ? `${formatearFecha(estimada.slice(0, 10))} · ${estimada.slice(11, 16)}`
    : dias !== undefined
      ? `${formatearFecha(sumarDias(v.enviada.slice(0, 10), dias))}${reglas.verificacionHoraLimite ? ` · ${reglas.verificacionHoraLimite}` : ''}`
      : '—';

  const enviada = fechaHora(v.enviada);
  const pasos: PasoDato[] = video
    ? [
        { titulo: 'Videollamada pedida', fecha: enviada, estado: 'hecho' },
        agendada ? { titulo: 'Videollamada agendada', fecha: fechaHora(agendada), estado: 'actual' } : { titulo: 'Por agendar', detalle: 'Revisa tu correo', estado: 'actual' },
        { titulo: 'Respuesta', detalle: 'Pendiente', estado: 'pendiente' },
      ]
    : [
        { titulo: 'Datos enviados', fecha: enviada, estado: 'hecho' },
        { titulo: 'En revisión', fecha: `Desde ${fechaHora(sumarMinutos(v.enviada, 1))}`, detalle: 'Una persona de Clover los mira', estado: 'actual' },
        { titulo: 'Respuesta', detalle: 'Pendiente', estado: 'pendiente' },
      ];

  return (
    <Marco
      paso={3}
      pasos={pasos}
      capas={
        <Dialogo
          abierto={permiso}
          alCerrar={() => setPermiso(false)}
          titulo="¿Te avisamos cuando tengamos respuesta?"
          pie={
            <>
              <Boton variante="secundario" onClick={() => setPermiso(false)}>
                Ahora no
              </Boton>
              <Boton onClick={() => void activar()}>Activar notificaciones</Boton>
            </>
          }
        >
          <p>Te contamos apenas revisemos tu identidad. Después te avisamos de ventas, preguntas y del sorteo de tus rifas.</p>
          <p className="rw-al-pie">Puedes cambiarlo cuando quieras en Historial, Notificaciones.</p>
        </Dialogo>
      }
    >
      <Bloque tono="menta" className="rw-verif">
        <h1 className="rw-verif__rotulo">{agendada ? 'Tu videollamada es el' : video ? 'Videollamada por agendar' : 'Estamos revisando tus datos'}</h1>
        <p className="rw-verif__dato">{agendada ? fechaHora(agendada) : video && dias !== undefined ? `${dias} días hábiles` : limite}</p>
        <p className="rw-verif__rotulo">{agendada ? 'Dura unos 10 minutos' : video ? (dias !== undefined ? `Como máximo, hasta el ${limite}` : 'Como máximo') : 'Respuesta a más tardar'}</p>
      </Bloque>
      <p className="rw-al-texto">
        {agendada
          ? `Ten a mano tu cédula original y busca un lugar con luz. ${enlace ? 'Entra a la hora acordada con el botón de abajo.' : `El enlace te llega a ${rifador.correo}.`}`
          : video
          ? `Te escribimos a ${rifador.correo} para acordar la hora.`
          : `${v.respuestaEstimada?.pie || 'Normalmente es en menos de 1 día hábil. Te avisamos aquí y por correo.'} No significa que haya un problema.`}
      </p>
      <Siguiente
        titulo="Mientras tanto"
        filas={[
          { icono: 'banco', titulo: 'Registra tu cuenta bancaria', detalle: 'La usamos cuando tengas un desembolso', href: '/banco' },
          { icono: 'crear', titulo: 'Prepara el borrador de tu rifa', detalle: 'La envías cuando te aprobemos', href: '/crear/premio' },
          avisos === 'sin-pedir'
            ? {
                icono: 'notificaciones',
                titulo: 'Te avisamos la respuesta',
                detalle: 'Activa las notificaciones',
                final: (
                  <EnlaceAlta alPresionar={() => void activar()} etiqueta="Activar las notificaciones">
                    Activar
                  </EnlaceAlta>
                ),
              }
            : avisos === 'activas'
              ? { icono: 'notificaciones', titulo: 'Notificaciones activadas', detalle: 'Te avisamos aquí y por correo' }
              : { icono: 'correo', titulo: 'Te avisaremos por correo', detalle: rifador.correo },
        ]}
      />
      <AccionesAlta>
        {enlace ? (
          <Boton variante="compra" icono="video" href={enlace} target="_blank" rel="noopener noreferrer">
            Entrar a la videollamada
          </Boton>
        ) : (
          <Boton variante="compra" href="/banco" comoEnlace={Link}>
            Continuar
          </Boton>
        )}
        <Boton variante="secundario" href="/inicio" comoEnlace={Link}>
          Ir al inicio
        </Boton>
      </AccionesAlta>
    </Marco>
  );
}

function Rechazada({ v, motivo: pedido }: { v: Verificacion; motivo: string | null }) {
  const m = MOTIVOS.find((x) => x.id === pedido) ?? motivoDe(v.motivo);
  const revisada = fechaHora(v.resuelta ?? v.enviada);
  return (
    <Marco
      paso={3}
      pasos={[
        { titulo: 'Datos enviados', fecha: fechaHora(v.enviada), estado: 'hecho' },
        { titulo: 'Revisados por Clover', fecha: revisada, estado: 'hecho' },
        { titulo: 'Hay que corregir algo', fecha: revisada, estado: 'observacion' },
      ]}
    >
      <Etiqueta tono="alerta">Hay que corregir algo</Etiqueta>
      <TituloAlta apoyo={m.motivo}>{m.titulo}</TituloAlta>
      <div className="rw-dibujo rw-dibujo--gris" role="img" aria-label="Dibujo de la foto que hay que repetir">
        {m.id === 'selfie' ? <Silueta /> : <CedulaDibujada reverso={m.id === 'reverso'} borrosa={m.id === 'frente'} />}
      </div>
      <h2 className="rw-al-seccion">Cómo corregirlo</h2>
      <ol className="rw-lista-corta">
        {m.pasos.map((p, i) => (
          <li key={p}>
            <b aria-hidden="true">{i + 1}</b>
            <span>{p}</span>
          </li>
        ))}
      </ol>
      <p className="rw-al-pie">Lo demás quedó bien. Puedes corregir y reenviar las veces que necesites.</p>
      <EnlaceAlta href="/historial?seccion=soporte">¿Crees que es un error? Escríbenos</EnlaceAlta>
      <AccionesAlta>
        <Boton variante="compra" href={m.ruta} comoEnlace={Link}>
          {m.boton}
        </Boton>
      </AccionesAlta>
    </Marco>
  );
}

/** Variante para ver la videollamada con hora. */
const AGENDADA: NonNullable<Verificacion['videollamada']> = { estado: 'agendada', agendarAntesDe: '2026-12-03T17:00:00-05:00', agendadaPara: '2026-12-02T15:30:00-05:00', enlace: 'https://videollamada.invalid/clover' };

const VARIANTES: Record<string, Variante> = { revision: 'En revisión manual', rechazada: 'Rechazada', videollamada: 'videollamada', 'videollamada-agendada': 'videollamada', aprobada: 'Aprobada' };

export function EstadoVerificacion() {
  const variante = useVariante();
  const motivo = useSearchParams().get('motivo');
  const datos = useDatos(async (r) => {
    const [verificacion, rifador, reglas] = await Promise.all([r.obtenerVerificacion(), r.obtenerRifador(), r.obtenerReglas()]);
    return { verificacion, rifador, reglas };
  }, []);

  if (datos.estado === 'cargando') {
    return (
      <Marco paso={3}>
        <CargandoAlta etiqueta="Cargando el estado de tu verificación" />
      </Marco>
    );
  }
  if (datos.estado === 'error') {
    return (
      <Marco paso={3}>
        <EstadoCentrado
          tono="error"
          icono="sin-red"
          titulo="No pudimos cargar tu estado"
          texto="Tu verificación sigue su curso. Intenta de nuevo en un momento."
          acciones={
            <>
              <Boton onClick={datos.recargar}>Reintentar</Boton>
              <Boton variante="secundario" href="/inicio" comoEnlace={Link}>
                Ir al inicio
              </Boton>
            </>
          }
        />
      </Marco>
    );
  }
  const { verificacion: leida, rifador, reglas } = datos.datos;
  const v = leida && variante === 'videollamada-agendada' ? { ...leida, videollamada: AGENDADA } : leida;
  if (!v) {
    return (
      <Marco paso={3}>
        <EstadoCentrado
          icono="cedula"
          titulo="Aún no has enviado tu verificación"
          texto="Son cuatro pasos y tarda unos 3 minutos. Ten a mano tu cédula original."
          acciones={
            <Boton variante="compra" href="/identidad" comoEnlace={Link}>
              Verificar mi identidad
            </Boton>
          }
        />
      </Marco>
    );
  }
  const forzada = VARIANTES[variante];
  const estado = forzada ?? v.estado;
  if (estado === 'Aprobada') return <Aprobada v={v} rifador={rifador} />;
  if (estado === 'Rechazada') return <Rechazada v={v} motivo={motivo} />;
  return <EnRevision key={variante} v={v} video={estado === 'videollamada' || (!forzada && Boolean(v.videollamada) && v.videollamada?.estado !== 'resuelta')} rifador={rifador} real={!forzada} reglas={reglas} />;
}
