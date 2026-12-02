'use client';

/**
 * R4 · Estado de la verificación (diseno/rweb/src/R4-1440*.html). Lee `obtenerVerificacion`.
 * `?estado=revision|rechazada|videollamada` pinta esas variantes con las fechas de la verificación del repositorio.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { formatearFecha, sumarDias, type EstadoVerificacion, type ReglasRifa, type Rifador, type Verificacion } from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEntrada } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { BarraAlta, BotonBarra, MarcaAlta, fechaHora, sumarMinutos } from './comun';
import { InsigniaVerificado } from '@clover/ui-web';

/** Catálogo de motivos de rechazo de rifa/f4.md §R4 (mismo texto del panel A3). */
export const MOTIVOS = [
  {
    clave: /reverso/i,
    motivo: 'El reverso de la cédula quedó cortado: no se ven los números de la parte de abajo.',
    pasos: ['Pon la cédula sobre una superficie oscura.', 'Aleja un poco el celular hasta ver las cuatro esquinas.', 'Toma de nuevo solo el reverso.'],
    boton: 'Corregir la foto del reverso',
    ruta: '/identidad?paso=reverso',
  },
  {
    clave: /frente|borrosa/i,
    motivo: 'La foto del frente está borrosa y no se leen tus datos.',
    pasos: ['Toma de nuevo el frente con buena luz y el celular quieto.'],
    boton: 'Corregir la foto del frente',
    ruta: '/identidad?paso=frente',
  },
  {
    clave: /selfie/i,
    motivo: 'La selfie no coincide con la foto de tu cédula.',
    pasos: ['Repite la selfie mirando de frente, sin gafas ni gorra. Si cambiaste mucho de aspecto, pide videollamada.'],
    boton: 'Repetir la selfie',
    ruta: '/identidad?paso=selfie',
  },
  {
    clave: /c[aá]mara de comercio|representante/i,
    motivo: 'El nombre de la cédula no coincide con el representante legal del certificado de Cámara de Comercio.',
    pasos: ['Revisa que el certificado sea el más reciente o que se verifique la persona que figura como representante legal.'],
    boton: 'Revisar mis datos',
    ruta: '/registro',
  },
  {
    clave: /vencida|reportada/i,
    motivo: 'La cédula está vencida o reportada.',
    pasos: ['Verifícate con tu cédula vigente. Si crees que es un error, escríbenos.'],
    boton: 'Hablar con soporte',
    ruta: '/historial?seccion=soporte',
  },
] as const;

export function motivoDe(texto?: string) {
  return MOTIVOS.find((m) => texto && m.clave.test(texto)) ?? MOTIVOS[0];
}

type Variante = EstadoVerificacion | 'videollamada';

function Hito({ estado, titulo, fecha, sans }: { estado: 'hecho' | 'actual' | 'pendiente' | 'observacion'; titulo: string; fecha: string; sans?: boolean }) {
  return (
    <li className={`cl-paso is-${estado}`} {...(estado === 'actual' || estado === 'observacion' ? { 'aria-current': 'step' as const } : {})}>
      <span className="cl-paso__marca">
        {estado === 'hecho' ? <Icono nombre="check" tamano={16} /> : estado === 'observacion' ? <Icono nombre="alerta" tamano={16} /> : estado === 'actual' ? '2' : '3'}
      </span>
      <div>
        <p className="cl-paso__titulo">{titulo}</p>
        <p className="cl-paso__fecha" style={sans ? { fontFamily: 'var(--cl-tipografia-familia-sans)' } : undefined}>
          {fecha}
        </p>
      </div>
    </li>
  );
}

function Filas({ items }: { items: { icono: string; texto: ReactNode }[] }) {
  return (
    <ul className="w4-filas">
      {items.map((f, i) => (
        <li key={i}>
          {f.icono === 'insignia' ? <InsigniaVerificado tamano={20} decorativo /> : <Icono nombre={f.icono} tamano={20} />}
          <span>{f.texto}</span>
        </li>
      ))}
    </ul>
  );
}

function Estado({ v, variante, rifador, real, reglas }: { v: Verificacion; variante: Variante; rifador: Rifador; real: boolean; reglas: ReglasRifa }) {
  const router = useRouter();
  const [avisarCorreo, setAvisarCorreo] = useState(false);
  const [permiso, setPermiso] = useState(false);
  const enRevision = variante === 'En revisión manual' || variante === 'videollamada';

  // Permiso de notificaciones: 600 ms después, solo si el navegador no ha preguntado y la revisión es real.
  useEffect(() => {
    if (!real || !enRevision || typeof Notification === 'undefined' || Notification.permission !== 'default') return undefined;
    const t = setTimeout(() => setPermiso(true), 600);
    return () => clearTimeout(t);
  }, [real, enRevision]);

  async function activar() {
    setPermiso(false);
    try {
      const r = await Notification.requestPermission();
      if (r !== 'granted') setAvisarCorreo(true);
    } catch {
      setAvisarCorreo(true);
    }
  }

  const juridica = rifador.tipoPersona === 'juridica';
  const enviada = fechaHora(v.enviada);
  const resuelta = fechaHora(v.resuelta ?? v.enviada);
  const motivo = motivoDe(v.motivo);

  let caja: ReactNode;
  let etiqueta: ReactNode;
  let titulo: ReactNode;
  let cuerpo: string;
  let hitos: ReactNode;
  let bloque: ReactNode;
  let accion: ReactNode;

  if (variante === 'Aprobada') {
    caja = (
      <span className="w4-estado-caja r4-caja-insignia">
        <InsigniaVerificado tamano={40} decorativo />
      </span>
    );
    etiqueta = (
      <span className="cl-etiqueta cl-etiqueta--exito">
        <Icono nombre="check" tamano={16} />
        Aprobada
      </span>
    );
    titulo = <h2 className="cl-h1 w4-estado__titulo">Identidad verificada</h2>;
    cuerpo = juridica ? `${rifador.representante?.nombre ?? ''} quedó verificado como representante legal de ${rifador.nombre}` : 'Ya eres un rifador verificado.';
    if (juridica && !cuerpo.endsWith('.')) cuerpo += '.';
    hitos = (
      <>
        <Hito estado="hecho" titulo="Enviada" fecha={enviada} />
        <Hito estado="hecho" titulo="Revisada" fecha={resuelta} />
        <Hito estado="hecho" titulo="Aprobada" fecha={resuelta} />
      </>
    );
    bloque = (
      <div>
        <h3 className="cl-h3">Qué sigue</h3>
        <Filas
          items={[
            { icono: 'banco', texto: 'Registra la cuenta donde te enviamos el dinero.' },
            { icono: 'insignia', texto: 'Tu perfil muestra la insignia de rifador verificado. La pone Clover; no se edita.' },
          ]}
        />
      </div>
    );
    accion = (
      <div className="w4-accion" style={{ marginTop: 32 }}>
        <button className="cl-btn" type="button" onClick={() => router.push('/banco')}>
          Continuar
        </button>
      </div>
    );
  } else if (enRevision) {
    const video = variante === 'videollamada';
    // La fecha límite la calcula la API (días hábiles, festivos y hora límite de los parámetros). Solo la
    // fuente de ejemplo, que no la trae, la arma con los mismos parámetros (sin escribir plazos a mano).
    const estimada = v.respuestaEstimada?.en;
    const dias = video ? reglas.verificacionVideollamadaDiasHabiles : reglas.verificacionDiasHabiles;
    const limite = estimada
      ? `${formatearFecha(estimada.slice(0, 10))} · ${estimada.slice(11, 16)}`
      : dias !== undefined
        ? `${formatearFecha(sumarDias(v.enviada.slice(0, 10), dias))}${reglas.verificacionHoraLimite ? ` · ${reglas.verificacionHoraLimite}` : ''}`
        : '—';
    caja = (
      <span className="cl-icono-caja w4-estado-caja">
        <Icono nombre="reloj" />
      </span>
    );
    etiqueta = (
      <span className="cl-etiqueta cl-etiqueta--pendiente">
        <Icono nombre="reloj" tamano={16} />
        En revisión manual
      </span>
    );
    titulo = <h2 className="cl-h2 w4-estado__titulo">Estamos revisando tus datos</h2>;
    cuerpo = video
      ? `Elegiste verificarte por videollamada. Te escribimos a ${rifador.correo} para agendarla.`
      : 'Una persona de nuestro equipo está mirando tus fotos. Pasa cuando la revisión automática no alcanza a confirmar algo, no significa que haya un problema.';
    hitos = (
      <>
        <Hito estado="hecho" titulo="Enviada" fecha={enviada} />
        <Hito estado="actual" titulo="En revisión manual" fecha={`Desde ${fechaHora(sumarMinutos(v.enviada, 1))}`} />
        <Hito estado="pendiente" titulo="Respuesta" fecha="Pendiente" sans />
      </>
    );
    bloque = (
      <div>
        <div className="w4-tiempo">
          <p className="w4-rotulo">RESPUESTA A MÁS TARDAR</p>
          <p className="w4-dato20">{limite}</p>
          <p className="w4-pie cl-texto-2">
            {video ? (
              reglas.verificacionVideollamadaDiasHabiles !== undefined ? (
                <>
                  Hasta <span className="w4-n">{reglas.verificacionVideollamadaDiasHabiles}</span> días hábiles.
                </>
              ) : (
                v.respuestaEstimada?.pie ?? null
              )
            ) : v.respuestaEstimada?.pie ? (
              v.respuestaEstimada.pie
            ) : (
              <>
                Normalmente es en menos de <span className="w4-n">1</span> día hábil. Te avisamos por correo y aquí.
              </>
            )}
          </p>
        </div>
        <h3 className="cl-h3" style={{ marginTop: 24 }}>
          Mientras tanto
        </h3>
        <Filas
          items={[
            { icono: 'banco', texto: 'Puedes registrar tu cuenta bancaria y preparar tu primera rifa como borrador.' },
            { icono: 'info', texto: 'Para enviar una rifa a revisión necesitas la verificación aprobada.' },
            ...(avisarCorreo ? [{ icono: 'correo', texto: `Te avisaremos por correo a ${rifador.correo}.` }] : []),
          ]}
        />
      </div>
    );
    accion = (
      <div className="w4-accion" style={{ marginTop: 32 }}>
        <button className="cl-btn" type="button" onClick={() => router.push('/banco')}>
          Continuar
        </button>
        <Link className="w4-enlace" href="/inicio">
          Ir al inicio
        </Link>
      </div>
    );
  } else {
    caja = (
      <span className="cl-icono-caja w4-estado-caja">
        <Icono nombre="error-circulo" />
      </span>
    );
    etiqueta = (
      <span className="cl-etiqueta cl-etiqueta--alerta">
        <Icono nombre="error-circulo" tamano={16} />
        Rechazada
      </span>
    );
    titulo = <h2 className="cl-h2 w4-estado__titulo">Falta corregir una foto</h2>;
    cuerpo = 'Lo demás quedó bien. Solo tienes que repetir lo que te indicamos.';
    hitos = (
      <>
        <Hito estado="hecho" titulo="Enviada" fecha={enviada} />
        <Hito estado="hecho" titulo="Revisada" fecha={resuelta} />
        <Hito estado="observacion" titulo="Rechazada" fecha={resuelta} />
      </>
    );
    bloque = (
      <div>
        <div className="w4-motivo">
          <p className="w4-rotulo">MOTIVO</p>
          <p className="cl-cuerpo-fuerte">{motivo.motivo}</p>
          <span className="w4-mini" role="img" aria-label="Miniatura de la foto rechazada" />
        </div>
        <h3 className="cl-h3" style={{ marginTop: 24 }}>
          Cómo corregirlo
        </h3>
        <ol className="w4-numerada">
          {motivo.pasos.map((p, i) => (
            <li key={p}>
              <span className="w4-n">{i + 1}.</span>
              <span>{p}</span>
            </li>
          ))}
        </ol>
      </div>
    );
    accion = (
      <div className="w4-acc-estado">
        <button className="cl-btn" type="button" style={{ width: 380 }} onClick={() => router.push(motivo.ruta)}>
          {motivo.boton}
        </button>
        <p className="w4-pie cl-texto-2">
          Puedes corregir y reenviar las veces que necesites.
          <br />
          <Link className="w4-enlace" href="/historial?seccion=soporte" style={{ fontSize: 12 }}>
            ¿Crees que es un error? Escríbenos
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="w4-estado r4-estado">
      {caja}
      {etiqueta}
      {titulo}
      <p className="cl-cuerpo cl-texto-2 w4-estado__cuerpo">{cuerpo}</p>
      <div className="w4-estado__cols r4-estado-cols">
        <ol className="cl-pasos w4-hitos" aria-label="Línea de tiempo de la verificación">
          {hitos}
        </ol>
        {bloque}
      </div>
      {accion}
      {permiso ? (
        <Dialogo etiqueta="¿Te avisamos cuando tengamos respuesta?" alCerrar={() => setPermiso(false)} className="w4-dialogo">
          <span className="cl-icono-caja">
            <Icono nombre="notificaciones" tamano={32} />
          </span>
          <h2 className="cl-h3">¿Te avisamos cuando tengamos respuesta?</h2>
          <p className="cl-cuerpo">Activa las notificaciones y te contamos apenas revisemos tu identidad. Después te avisamos de ventas, preguntas y del sorteo de tus rifas.</p>
          <p className="w4-pie cl-texto-2">Puedes cambiarlo cuando quieras en Perfil, Notificaciones.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setPermiso(false)}>
              Ahora no
            </button>
            <button className="cl-btn" type="button" data-foco-inicial onClick={() => void activar()}>
              Activar notificaciones
            </button>
          </div>
        </Dialogo>
      ) : null}
    </div>
  );
}

const VARIANTES: Record<string, Variante> = { revision: 'En revisión manual', rechazada: 'Rechazada', videollamada: 'videollamada', aprobada: 'Aprobada' };

export function EstadoVerificacion() {
  const router = useRouter();
  const variante = useVariante();
  const datos = useDatos(async (r) => {
    const [verificacion, rifador, reglas] = await Promise.all([r.obtenerVerificacion(), r.obtenerRifador(), r.obtenerReglas()]);
    return { verificacion, rifador, reglas };
  }, []);

  const forzada = VARIANTES[variante];
  const estado: Variante | null = datos.estado === 'listo' ? (forzada ?? datos.datos.verificacion?.estado ?? null) : null;
  const marca = <MarcaAlta paso={2} estados={estado === 'Aprobada' ? ['hecho', 'hecho', 'pendiente'] : ['hecho', 'actual', 'pendiente']} />;

  let contenido: ReactNode;
  if (datos.estado === 'cargando') contenido = <Cargando texto="Cargando el estado de tu verificación…" filas={3} />;
  else if (datos.estado === 'error' || !datos.datos.verificacion || !estado) {
    contenido = <ErrorCarga titulo="No pudimos traer el estado de tu verificación." texto="" reintentar={datos.recargar} />;
  } else {
    contenido = <Estado key={variante} v={datos.datos.verificacion} variante={estado} rifador={datos.datos.rifador} real={!forzada} reglas={datos.datos.reglas} />;
  }

  return (
    <MarcoEntrada marca={marca} claseTrabajo="w4-trabajo r4-trabajo">
      <BarraAlta titulo="Verificación" izquierda={<BotonBarra icono="cerrar" etiqueta="Ir al inicio" alPulsar={() => router.push('/inicio')} />} />
      <header className="w-cabecera-movil r4-movil r4-cabecera-alta">
        <BotonBarra icono="cerrar" etiqueta="Ir al inicio" alPulsar={() => router.push('/inicio')} />
        <p className="w4-barra__titulo">Verificación</p>
      </header>
      <div className="w4-cuerpo w4-cuerpo--ancho w4-cuerpo--centro">{contenido}</div>
    </MarcoEntrada>
  );
}
