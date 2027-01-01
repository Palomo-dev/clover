'use client';

/**
 * R4 · Estado de la verificación. Lee `obtenerVerificacion`.
 * Si pidió la videollamada, `v.videollamada` dice si ya tiene hora y, mientras está agendada, el enlace para entrar.
 * `?estado=revision|rechazada|videollamada|videollamada-agendada|aprobada` pinta esas variantes con las fechas de la verificación del
 * repositorio; `?estado=rechazada&motivo=frente|reverso|selfie|representante|vencida` elige el motivo.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { formatearFecha, sumarDias, type EstadoVerificacion as EstadoDeVerificacion, type ReglasRifa, type Rifador, type Verificacion } from '@clover/datos-rifadores';
import { Bloque, Boton, ElementoLista, Etiqueta, CifraMonumental, InsigniaVerificado, Lista, Pasos, type PasoDato } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado, useCelular } from '@/locales/kit';
import { EnlaceSalida, MarcoPasos, PASOS_ALTA } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { plazoCorto } from './alta-celular';
import { fechaHora, sumarMinutos } from './comun';
import { AccionesAlta, CargandoAlta, CedulaDibujada, EnlaceAlta, PedirAvisos, Silueta, TituloAlta } from './piezas-alta';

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
    enCelular: ['Sácala del estuche', 'Ponla sobre una mesa, sin flash', 'Toma la foto con el celular quieto'],
    boton: 'Repetir el frente',
    ruta: '/identidad?paso=frente',
  },
  {
    id: 'selfie',
    clave: /selfie/i,
    titulo: 'La selfie no coincide',
    motivo: 'La cara no se parece a la de la cédula. Suele pasar por poca luz.',
    pasos: ['Pon la luz de frente', 'Quítate gafas y gorra', 'Si cambiaste mucho de aspecto, pide la videollamada'],
    enCelular: ['Pon la luz de frente', 'Quítate gafas y gorra', 'Sigue las cuatro instrucciones'],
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
  const router = useRouter();
  return (
    <MarcoPasos
      className="rw-alta rw-alta-estado"
      celular={{ titulo: '' }}
      atras={{ etiqueta: 'Ir al inicio', alPresionar: () => router.push('/inicio') }}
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

// ---------------------------------------------------------------- En celular, como la app

/** El estado en celular: la línea de tiempo va antes de los botones, que quedan pegados abajo. */
function EstadoCelular({ v, rifador, reglas, estado, motivo, real, avisos: enAvisos }: { v: Verificacion; rifador: Rifador; reglas: ReglasRifa; estado: Variante; motivo: string | null; real: boolean; avisos: boolean }) {
  const [ofrecer, setOfrecer] = useState(enAvisos);
  const [permiso, setPermiso] = useState<NotificationPermission>(() => (typeof Notification === 'undefined' ? 'denied' : Notification.permission));
  const esperando = estado !== 'Aprobada' && estado !== 'Rechazada';

  // Mientras espera se ofrece una vez, y solo si el navegador aún no ha preguntado.
  useEffect(() => {
    if (!real || !esperando || typeof Notification === 'undefined' || Notification.permission !== 'default') return undefined;
    const t = setTimeout(() => setOfrecer(true), 600);
    return () => clearTimeout(t);
  }, [real, esperando]);

  async function activar() {
    try {
      setPermiso(await Notification.requestPermission());
    } catch {
      setPermiso('denied');
    }
    setOfrecer(false);
  }

  const natural = rifador.tipoPersona !== 'juridica';
  const contacto = rifador.correo || rifador.celular;
  const conCuenta = real && Boolean(rifador.cuentaBancaria);
  const enviada = fechaHora(v.enviada);
  const revisada = fechaHora(v.resuelta ?? v.enviada);

  let pasos: PasoDato[];
  let contenido: ReactNode;
  let acciones: ReactNode;

  if (estado === 'Aprobada') {
    const minutos = real && v.resuelta ? Math.round((Date.parse(v.resuelta) - Date.parse(v.enviada)) / 60000) : null;
    /** La aprobó la revisión automática. */
    const sola = minutos !== null && minutos >= 0 && minutos <= 60;
    const titular = `${rifador.representante?.nombre ?? rifador.nombre}, por ${rifador.nombre.replace(/\.$/, '')}.`;
    pasos = [
      { titulo: 'Datos enviados', fecha: enviada, estado: 'hecho' },
      sola ? { titulo: 'Comparamos tu cara con la cédula', estado: 'hecho' } : { titulo: 'Revisados por Clover', fecha: revisada, estado: 'hecho' },
      { titulo: sola ? 'Identidad verificada' : 'Aprobada', fecha: revisada, estado: 'hecho' },
    ];
    contenido = (
      <>
        <Bloque tono="trebol" className="rw-verif">
          <InsigniaVerificado tamano={40} tono="pino" decorativo />
          {sola ? (
            <h1>
              {minutos === 0 ? 'Listo en' : `Listo en ${minutos}`} <br />
              {minutos === 0 ? 'un momento' : minutos === 1 ? 'minuto' : 'minutos'}
            </h1>
          ) : (
            <h1>
              Identidad <br />
              verificada
            </h1>
          )}
          <p>
            {sola
              ? natural
                ? 'Tu cédula y tu selfie coinciden.'
                : 'Tu cédula, tu selfie y el certificado coinciden.'
              : natural
                ? 'Tu cuenta de rifador ya está verificada. Tu perfil muestra la insignia.'
                : `${titular} Tu perfil ya muestra la insignia.`}
          </p>
        </Bloque>
        <Siguiente
          titulo="Qué sigue"
          filas={[
            ...(conCuenta ? [] : [{ icono: 'banco' as const, titulo: 'Registra tu cuenta bancaria', detalle: 'Ahí te desembolsamos', href: '/banco' }]),
            { icono: 'regalo', titulo: 'Crea tu primera rifa', detalle: 'El premio lo verificamos en cada rifa', href: '/crear/premio' },
          ]}
        />
      </>
    );
    acciones = (
      <Boton iconoFinal="adelante" href={conCuenta ? '/crear/premio' : '/banco'} comoEnlace={Link}>
        {conCuenta ? 'Crear mi rifa' : 'Registrar mi cuenta'}
      </Boton>
    );
  } else if (estado === 'Rechazada') {
    const pedido = MOTIVOS.find((x) => x.id === motivo) ?? MOTIVOS.find((x) => v.motivo && x.clave.test(v.motivo));
    // Rechazada por algo que no está en la lista: se dice con las palabras de quien revisó.
    const m = pedido ?? (v.motivo ? { id: 'otro', titulo: 'Hay que corregir algo', motivo: v.motivo, pasos: ['Toma de nuevo las fotos con buena luz', 'Revisa que se lean todos los datos'], boton: 'Verificar de nuevo', ruta: '/identidad' } : MOTIVOS[0]);
    const cerrada = v.puedeReintentar === false;
    pasos = [
      { titulo: 'Datos enviados', fecha: enviada, estado: 'hecho' },
      { titulo: 'Revisados por Clover', fecha: revisada, estado: 'hecho' },
      { titulo: 'Hay que corregir algo', fecha: revisada, estado: 'observacion' },
    ];
    contenido = (
      <>
        <Etiqueta tono="alerta">Hay que corregir algo</Etiqueta>
        <TituloAlta apoyo={m.motivo}>{m.titulo}</TituloAlta>
        {m.id === 'selfie' || m.id === 'frente' || m.id === 'reverso' ? (
          <div className={`rw-dibujo rw-dibujo--gris${m.id === 'reverso' ? ' is-cortado' : ''}`} role="img" aria-label={m.id === 'selfie' ? 'Tu selfie' : 'La foto de tu cédula que hay que repetir'}>
            {m.id === 'selfie' ? <Silueta fina /> : <CedulaDibujada reverso={m.id === 'reverso'} borrosa={m.id === 'frente'} />}
          </div>
        ) : null}
        <h2 className="rw-al-seccion">Cómo corregirlo</h2>
        <ol className="rw-lista-corta">
          {('enCelular' in m ? m.enCelular : m.pasos).map((p, i) => (
            <li key={p}>
              <b aria-hidden="true">{i + 1}</b>
              <span>{p}</span>
            </li>
          ))}
        </ol>
        <p className="rw-al-pie">{cerrada ? 'Para seguir, habla con una persona de Clover.' : `${real ? '' : 'Lo demás quedó bien. '}Puedes corregir y reenviar las veces que necesites.`}</p>
        <EnlaceAlta href="/historial?seccion=soporte">¿Crees que es un error? Escríbenos</EnlaceAlta>
      </>
    );
    acciones = (
      <Boton variante="compra" href={cerrada ? '/historial?seccion=soporte' : m.ruta} comoEnlace={Link}>
        {cerrada ? 'Hablar con soporte' : m.boton}
      </Boton>
    );
  } else {
    const video = estado === 'videollamada';
    const llamada = video ? v.videollamada : undefined;
    const agendada = llamada?.estado === 'agendada' ? llamada.agendadaPara : undefined;
    const enlace = agendada ? enlaceSeguro(llamada?.enlace) : undefined;
    const dias = reglas.verificacionVideollamadaDiasHabiles;
    const sinFecha = reglas.verificacionDiasHabiles;
    const limite = v.respuestaEstimada?.en ?? (sinFecha === undefined ? undefined : `${sumarDias(v.enviada.slice(0, 10), sinFecha)}T${reglas.verificacionHoraLimite ?? '18:00'}:00-05:00`);
    pasos = video
      ? [
          { titulo: 'Videollamada pedida', fecha: enviada, estado: 'hecho' },
          agendada ? { titulo: 'Videollamada agendada', fecha: fechaHora(agendada), estado: 'actual' } : { titulo: 'Por agendar', detalle: rifador.correo ? 'Revisa tu correo' : 'Revisa tus mensajes', estado: 'actual' },
          { titulo: 'Respuesta', estado: 'pendiente' },
        ]
      : [
          { titulo: 'Datos enviados', fecha: enviada, estado: 'hecho' },
          { titulo: 'En revisión', detalle: 'Una persona de Clover los mira', estado: 'actual' },
          { titulo: 'Respuesta', estado: 'pendiente' },
        ];
    const cifra = agendada
      ? { etiqueta: 'Tu videollamada es el', valor: plazoCorto(agendada), detalle: 'Dura unos 10 minutos' }
      : video
        ? { etiqueta: 'Videollamada por agendar', valor: dias === undefined ? 'Pronto' : `${dias} días hábiles`, detalle: llamada ? `Como máximo, hasta el ${fechaHora(llamada.agendarAntesDe)}` : 'Como máximo' }
        : { etiqueta: 'Estamos revisando tus datos', valor: limite ? plazoCorto(limite) : '—', detalle: 'Respuesta a más tardar' };
    contenido = (
      <>
        <h1 className="cl-solo-lector">{cifra.etiqueta}</h1>
        <Bloque tono="menta" className="rw-verif">
          <CifraMonumental tono="verde" {...cifra} />
        </Bloque>
        <p className="rw-al-texto">
          {agendada
            ? `Ten a mano tu cédula original y busca un lugar con luz. ${enlace ? 'Entra a la hora acordada con el botón de abajo.' : `El enlace te llega a ${contacto}.`}`
            : video
              ? `Te escribimos a ${contacto} para acordar la hora.`
              : `${v.respuestaEstimada?.pie || `Normalmente es en menos de 1 día hábil. Te avisamos aquí y por ${rifador.correo ? 'correo' : 'SMS'}.`} Para enviar una rifa a revisión necesitas esta respuesta.`}
        </p>
        <Siguiente
          titulo="Mientras tanto"
          filas={[
            ...(conCuenta ? [] : [{ icono: 'banco' as const, titulo: 'Registra tu cuenta bancaria', href: '/banco' }]),
            { icono: 'regalo', titulo: 'Prepara el borrador de tu rifa', href: '/crear/premio' },
            permiso === 'granted'
              ? { icono: 'notificaciones', titulo: 'Te avisamos la respuesta', detalle: 'Con una notificación' }
              : permiso === 'denied'
                ? { icono: 'correo', titulo: 'Te avisamos la respuesta', detalle: `A ${contacto}` }
                : {
                    icono: 'notificaciones',
                    titulo: 'Te avisamos la respuesta',
                    detalle: 'Activa las notificaciones',
                    final: (
                      <EnlaceAlta alPresionar={() => setOfrecer(true)} etiqueta="Activar las notificaciones">
                        Activar
                      </EnlaceAlta>
                    ),
                  },
          ]}
        />
      </>
    );
    acciones = (
      <div className="rw-alta-dos">
        <Boton variante="secundario" href="/inicio" comoEnlace={Link}>
          Ir al inicio
        </Boton>
        {enlace ? (
          <Boton variante="compra" icono="video" href={enlace} target="_blank" rel="noopener noreferrer" aria-label="Entrar a la videollamada">
            Entrar
          </Boton>
        ) : (
          <Boton variante="compra" href={conCuenta ? '/crear/premio' : '/banco'} comoEnlace={Link}>
            Continuar
          </Boton>
        )}
      </div>
    );
  }

  return (
    <Marco paso={estado === 'Aprobada' ? 4 : 3} capas={<PedirAvisos abierto={ofrecer} alSeguir={() => void activar()} alCerrar={() => setOfrecer(false)} />}>
      {contenido}
      <h2 className="rw-al-seccion">Tu verificación</h2>
      <Pasos className="rw-al-pasos" pasos={pasos} aria-label="Línea de tiempo de la verificación" />
      <AccionesAlta>{acciones}</AccionesAlta>
    </Marco>
  );
}

/** Variante para ver la videollamada con hora. */
const AGENDADA: NonNullable<Verificacion['videollamada']> = { estado: 'agendada', agendarAntesDe: '2026-12-03T17:00:00-05:00', agendadaPara: '2026-12-02T15:30:00-05:00', enlace: 'https://videollamada.invalid/clover' };

const VARIANTES: Record<string, Variante> = { revision: 'En revisión manual', rechazada: 'Rechazada', videollamada: 'videollamada', 'videollamada-agendada': 'videollamada', aprobada: 'Aprobada', notificaciones: 'En revisión manual' };

export function EstadoVerificacion() {
  const variante = useVariante();
  const motivo = useSearchParams().get('motivo');
  const celular = useCelular();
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
          icono={celular ? 'alerta' : 'sin-red'}
          titulo={celular ? <>No pudimos <br />cargar tu estado</> : 'No pudimos cargar tu estado'}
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
          icono={celular ? 'perfil' : 'cedula'}
          titulo={celular ? <>Aún no verificas <br />tu identidad</> : 'Aún no has enviado tu verificación'}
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
  const video = estado === 'videollamada' || (!forzada && Boolean(v.videollamada) && v.videollamada?.estado !== 'resuelta');
  if (celular) {
    const cual = video && estado !== 'Aprobada' && estado !== 'Rechazada' ? 'videollamada' : estado;
    return <EstadoCelular key={variante} v={v} rifador={rifador} reglas={reglas} estado={cual} motivo={motivo} real={!forzada} avisos={variante === 'notificaciones'} />;
  }
  if (estado === 'Aprobada') return <Aprobada v={v} rifador={rifador} />;
  if (estado === 'Rechazada') return <Rechazada v={v} motivo={motivo} />;
  return <EnRevision key={variante} v={v} video={video} rifador={rifador} real={!forzada} reglas={reglas} />;
}
