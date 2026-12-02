'use client';

/**
 * C16 · Cuenta y soporte (`/perfil/cuenta` y `/perfil/cuenta/reclamo`). Vive en el layout de la ruta para que
 * el diálogo «Abrir un reclamo» se abra sobre la página sin volver a cargarla.
 * Notificaciones: permiso del navegador (Notification) sin pantalla previa (base §9).
 * Revisión: `?permiso=sin_pedir|negado`, `?dialogo=cerrar|eliminar`, `?tipo=entrega&boleto=b-0058`.
 *
 * Con la API:
 * - Datos sueltos (nombre, alias, ciudad) con `actualizarCuenta`; el nombre no cambia con boletos emitidos
 *   (`datos_nominativos`).
 * - Correo y celular con código enviado al dato nuevo: `pedirCambioContacto` → código → `confirmarCambioContacto`
 *   (`destino_en_uso`, `codigo_invalido`).
 * - Interruptores con `guardarNotificaciones` («Resultados» y «Pasos del premio» siempre activos).
 * - Eliminar la cuenta con `eliminarCuenta` (`cuenta_con_boletos`, `cuenta_con_rifas`): si se puede, cierra la
 *   sesión y vuelve al inicio con «Tu cuenta fue eliminada.».
 * - Los reclamos de soporte siguen con los datos de ejemplo (el contrato aún no los tiene).
 *
 * Textos que no están en comp/f2 C16 van marcados `[pendiente de comp/]`.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import {
  ErrorDatos,
  fecha,
  tipoContacto,
  type BoletoConRifa,
  type Comprador,
  type Cuenta,
  type PreferenciasNotificacion,
  type Reclamo,
  type ReclamoCuenta,
} from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Cargando, Esqueleto, Icono, Marco, Pagina, avisarAlLlegar } from '@/locales';
import { Modal } from './modal';
import { Aviso, ErrorZona, navegarCompleto, useAvisoBreve, useRequiereSesion } from './piezas';
import { ZonaCarga, errorDeArchivo } from './carga';
import { FilaRegistro } from '@/locales/registro/fila';

type Permiso = 'concedido' | 'sin_pedir' | 'negado';

const TIPOS = ['Pago o cobro', 'Mi boleto', 'Sorteo o resultado', 'Entrega del premio', 'Mi cuenta', 'Otro'] as const;
const TIPO_POR_CLAVE: Record<string, (typeof TIPOS)[number]> = {
  pago: 'Pago o cobro',
  boleto: 'Mi boleto',
  sorteo: 'Sorteo o resultado',
  entrega: 'Entrega del premio',
  cuenta: 'Mi cuenta',
  otro: 'Otro',
};

const INTERRUPTORES: { clave: keyof PreferenciasNotificacion; titulo: string; ayuda?: string; fijo?: boolean }[] = [
  { clave: 'resultados', titulo: 'Resultados de mis sorteos', ayuda: 'Siempre te avisamos si ganas o no.', fijo: true },
  { clave: 'recordatorios', titulo: 'Recordatorio el día del sorteo' },
  { clave: 'pasosPremio', titulo: 'Pasos para reclamar un premio', ayuda: 'Necesarios para que no pierdas tu premio.', fijo: true },
  { clave: 'mensajes', titulo: 'Mensajes nuevos' },
  { clave: 'canales', titulo: 'Novedades de rifadores que sigues' },
  { clave: 'novedades', titulo: 'Rifas nuevas según tus intereses' },
  { clave: 'correo', titulo: 'Recibirlas también por correo' },
];

interface Datos {
  cuenta: Cuenta;
  boletos: BoletoConRifa[];
  reclamos: Reclamo[];
}

function permisoNavegador(): Permiso {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'negado';
  const p = window.Notification.permission;
  return p === 'granted' ? 'concedido' : p === 'denied' ? 'negado' : 'sin_pedir';
}

export function CuentaYSoporte() {
  const conSesion = useRequiereSesion();
  const consulta = useConsulta<Datos>(
    async (repo) => {
      const [cuenta, boletos] = await Promise.all([repo.cuenta(), repo.boletos()]);
      const reclamos = await Promise.all(
        boletos.filter((b) => b.boleto.estado === 'ganador').map((b) => repo.reclamo(b.boleto.id).catch(() => null)),
      );
      return { cuenta, boletos, reclamos: reclamos.filter((r): r is Reclamo => r !== null) };
    },
    [],
    { activa: conSesion },
  );

  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Cuenta y soporte', atras: '/perfil' }}>
      <Pagina className="cw-f2-c16">
        <div className="cw-reticula">
          <nav className="cw-c3 cw-subnav cw-f2-subnav cw-fija" aria-label="Ajustes">
            <Link href="/perfil">Mi perfil</Link>
            <Link href="/perfil/privacidad">Privacidad</Link>
            <Link href="/perfil/intereses">Intereses</Link>
            <Link href="/perfil/cuenta" aria-current="page">
              Cuenta y soporte
            </Link>
          </nav>
          <div className="cw-f2-ajustes">
            <h1 className="cl-h1">Cuenta y soporte</h1>
            {consulta.estado === 'listo' ? (
              <Contenido datos={consulta.datos} alRecargar={consulta.recargar} />
            ) : consulta.estado === 'error' ? (
              <div style={{ marginTop: 48 }}>
                <ErrorZona titulo="No pudimos cargar tu cuenta" texto="Intenta de nuevo en un momento." alReintentar={consulta.recargar} />
              </div>
            ) : (
              <Cargando etiqueta="Cargando tu cuenta">
                {[6, 8, 4].map((n, s) => (
                  <div className="cw-f2-seccion" key={s} aria-hidden="true">
                    <Esqueleto ancho={160} alto={20} />
                    <div className="cl-lista">
                      {Array.from({ length: n }, (_, i) => (
                        <div className="cl-lista__fila" key={i} style={{ minHeight: 56 }}>
                          <Esqueleto ancho={140 + ((i * 37) % 120)} alto={14} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </Cargando>
            )}
          </div>
        </div>
      </Pagina>
    </Marco>
  );
}

function Contenido({ datos, alRecargar }: { datos: Datos; alRecargar: () => void }) {
  const repo = useRepositorio();
  const { salir, refrescar } = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const { mostrar, aviso } = useAvisoBreve();
  const { cuenta, boletos, reclamos } = datos;

  const [prefs, setPrefs] = useState(cuenta.notificaciones);
  const [errorPrefs, setErrorPrefs] = useState(false);
  const [permiso, setPermiso] = useState<Permiso | null>(null);
  const [editar, setEditar] = useState<null | CampoCuenta>(null);
  // La persona como quedó después del último cambio (la API devuelve la cuenta actualizada).
  const [c, setPersona] = useState<Comprador>(cuenta.comprador);
  const valores: Record<CampoCuenta, string> = {
    nombre: `${c.nombre} ${c.apellido}`.trim(),
    alias: c.alias,
    correo: c.correo,
    celular: c.celular,
    ciudad: c.ciudad,
  };
  const [detalle, setDetalle] = useState<ReclamoCuenta | null>(null);
  const [confirmar, setConfirmar] = useState<null | 'cerrar' | 'eliminar'>(() => {
    const d = params.get('dialogo');
    return d === 'cerrar' || d === 'eliminar' ? d : null;
  });

  useEffect(() => {
    const forzado = params.get('permiso');
    const t = window.setTimeout(() => setPermiso(forzado === 'sin_pedir' || forzado === 'negado' ? forzado : permisoNavegador()), 0);
    return () => window.clearTimeout(t);
  }, [params]);

  const pedirPermiso = async () => {
    if (!('Notification' in window)) {
      setPermiso('negado');
      return;
    }
    const r = await window.Notification.requestPermission();
    setPermiso(r === 'granted' ? 'concedido' : r === 'denied' ? 'negado' : 'sin_pedir');
  };

  const cambiar = async (clave: keyof PreferenciasNotificacion, valor: boolean) => {
    // «Resultados de mis sorteos» y «Pasos para reclamar un premio» van siempre activas.
    const nuevas = { ...prefs, [clave]: valor, resultados: true, pasosPremio: true };
    setPrefs(nuevas);
    setErrorPrefs(false);
    try {
      await repo.guardarNotificaciones(nuevas);
      mostrar('Guardamos el cambio.');
    } catch {
      setPrefs(prefs);
      setErrorPrefs(true);
    }
  };

  const reclamoAbierto = ruta.endsWith('/reclamo');
  const abrirReclamo = () => router.push('/perfil/cuenta/reclamo');
  const cerrarReclamo = () => router.replace('/perfil/cuenta');

  const pendientes = boletos.filter((b) => b.boleto.estado === 'en_venta' || b.boleto.estado === 'sorteo_pendiente').length;
  const premios = reclamos.filter((r) => r.pasos.declaracion !== 'hecho').length;
  const activos = pendientes > 0 || premios > 0;
  const negado = permiso === 'negado';

  const fila = (clave: CampoCuenta, titulo: string, mono?: boolean) => (
    <button type="button" className="cl-lista__fila cw-f2-fila-boton" onClick={() => setEditar(clave)} aria-label={`${titulo}: ${valores[clave]}. Cambiar`}>
      <span className="cl-lista__texto">
        <b>{titulo}</b>
      </span>
      <span className={`cw-f2-valor${mono ? '' : ' cw-f2-valor--texto'}`}>{valores[clave]}</span>
      <Icono nombre="adelante" tam={20} />
    </button>
  );

  return (
    <>
      <section className="cw-f2-seccion" aria-label="Tus datos">
        <h2 className="cl-h3">Tus datos</h2>
        <div className="cl-lista">
          {fila('nombre', 'Nombre')}
          {fila('alias', 'Alias', true)}
          {fila('correo', 'Correo', true)}
          {fila('celular', 'Celular', true)}
          {fila('ciudad', 'Ciudad')}
          <div className="cl-lista__fila">
            <span className="cl-lista__texto">
              <b>Documento</b>
              <small>Tu documento no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.</small>
            </span>
            <span className="cw-f2-valor cw-f2-valor--texto">
              C.C. terminada en{' '}
              <span className="cl-mono" style={{ fontSize: 14 }}>
                {c.documentoTerminaEn}
              </span>
            </span>
            <Icono nombre="candado" tam={20} />
          </div>
          {/* Registro del jugador (norma de Coljuegos §3.3.2.1): ver y actualizar en /perfil/registro. */}
          <FilaRegistro />
        </div>
      </section>

      <section className="cw-f2-seccion" aria-label="Notificaciones" id="notificaciones">
        <h2 className="cl-h3">Notificaciones</h2>
        {errorPrefs && (
          <Aviso tipo="error">
            {/* [pendiente de comp/] Error al guardar un interruptor: comp/f2 C16 no lo trae. */}
            <p>No pudimos guardar el cambio. Intenta de nuevo.</p>
          </Aviso>
        )}
        {negado && (
          <Aviso>
            <p>Permite las notificaciones en tu navegador.</p>
            <button type="button" className="cl-btn cl-btn--secundario" style={{ marginTop: 12 }} onClick={() => void pedirPermiso()}>
              Intentar de nuevo
            </button>
          </Aviso>
        )}
        <div className="cl-lista">
          {!negado && (
            <div className="cl-lista__fila">
              <span className="cl-lista__texto">
                <b>Notificaciones en este navegador</b>
              </span>
              {permiso === 'sin_pedir' ? (
                <button type="button" className="cl-btn cl-btn--texto" onClick={() => void pedirPermiso()}>
                  Activar
                </button>
              ) : (
                <span className="cw-f2-valor cw-f2-valor--texto">{permiso === 'concedido' ? 'Activadas' : ''}</span>
              )}
            </div>
          )}
          {INTERRUPTORES.map((i) => (
            <label className={`cl-lista__fila${negado && i.clave !== 'correo' ? ' cw-f2-gris' : ''}`} key={i.clave}>
              <span className="cl-lista__texto">
                <b>{i.titulo}</b>
                {i.ayuda && <small>{i.ayuda}</small>}
              </span>
              <input
                className="cl-interruptor"
                type="checkbox"
                role="switch"
                checked={i.fijo ? true : prefs[i.clave]}
                disabled={i.fijo || (negado && i.clave !== 'correo')}
                onChange={(e) => void cambiar(i.clave, e.target.checked)}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="cw-f2-seccion" aria-label="Soporte" id="ayuda">
        <h2 className="cl-h3">Soporte</h2>
        <div>
          <button className="cl-btn cw-f2-btn-220" type="button" onClick={abrirReclamo}>
            Abrir un reclamo
          </button>
        </div>
        <h3 className="cl-cuerpo-fuerte" style={{ marginTop: 8 }}>
          Tus reclamos
        </h3>
        {cuenta.reclamos.length === 0 ? (
          <p className="cl-cuerpo cl-texto-2">No tienes reclamos abiertos ni anteriores.</p>
        ) : (
          <div className="cl-pila">
            {cuenta.reclamos.map((r) => (
              <button className="cw-f2-reclamo" type="button" key={r.id} onClick={() => setDetalle(r)}>
                <small>{r.id}</small>
                <b>{r.tema}</b>
                <span className="cw-f2-reclamo__lado">
                  {r.estado === 'cerrado' ? (
                    <>
                      <span className="cw-f2-ayuda">Resuelto</span>
                      {r.cerradoEn && <span className="cw-f2-ayuda cl-mono">{fecha(r.cerradoEn)}</span>}
                    </>
                  ) : (
                    <>
                      <span className="cl-etiqueta cl-etiqueta--pendiente">{r.estado === 'respondido' ? 'Respondido' : 'En trámite'}</span>
                      {r.respuestaAntesDe && (
                        <span className="cw-f2-ayuda">
                          Respuesta antes del <span className="cl-mono">{fecha(r.respuestaAntesDe)}</span>
                        </span>
                      )}
                    </>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="cl-lista">
          <Link className="cl-lista__fila" href="/mensajes/asistente">
            <span className="cl-lista__texto">
              <b>Preguntas frecuentes</b>
            </span>
            <Icono nombre="adelante" tam={20} />
          </Link>
          <Link className="cl-lista__fila" href="/mensajes/asistente">
            <span className="cl-lista__texto">
              <b>Preguntarle al Asistente de Clover</b>
            </span>
            <span className="cl-etiqueta">
              <Icono nombre="asistente" />
              Inteligencia artificial
            </span>
            <Icono nombre="adelante" tam={20} />
          </Link>
        </div>
      </section>

      <section className="cw-f2-seccion" aria-label="Legal y privacidad">
        <h2 className="cl-h3">Legal y privacidad</h2>
        <div className="cl-lista">
          <a className="cl-lista__fila" href="/ejemplo/terminos.pdf" target="_blank" rel="noopener noreferrer" id="terminos">
            <span className="cl-lista__texto">
              <b>Términos y condiciones</b>
            </span>
            <Icono nombre="adelante" tam={20} />
          </a>
          <a className="cl-lista__fila" href="/ejemplo/tratamiento-de-datos.pdf" target="_blank" rel="noopener noreferrer" id="datos">
            <span className="cl-lista__texto">
              <b>Política de tratamiento de datos</b>
            </span>
            <Icono nombre="adelante" tam={20} />
          </a>
          <a className="cl-lista__fila" href="/ejemplo/autorizaciones.pdf" target="_blank" rel="noopener noreferrer">
            <span className="cl-lista__texto">
              <b>Autorizaciones que diste</b>
            </span>
            <Icono nombre="adelante" tam={20} />
          </a>
          <Link className="cl-lista__fila" href="/perfil/privacidad">
            <span className="cl-lista__texto">
              <b>Privacidad de tu perfil</b>
            </span>
            <Icono nombre="adelante" tam={20} />
          </Link>
        </div>
      </section>

      <div className="cl-grupo-botones" style={{ marginTop: 32, marginLeft: -12 }}>
        <button className="cl-btn cl-btn--texto" type="button" onClick={() => setConfirmar('cerrar')}>
          Cerrar sesión
        </button>
        <button className="cl-btn cl-btn--texto cw-f2-gris-600" type="button" onClick={() => setConfirmar('eliminar')}>
          Eliminar mi cuenta
        </button>
      </div>

      {editar && (
        <EditarDato
          campo={editar}
          persona={c}
          alCerrar={() => setEditar(null)}
          alReclamo={() => {
            setEditar(null);
            abrirReclamo();
          }}
          alGuardar={(nueva) => {
            setPersona(nueva);
            setEditar(null);
            mostrar('Guardamos el cambio.');
            // La cabecera y el perfil leen la sesión: se actualiza con el dato nuevo.
            void refrescar();
          }}
        />
      )}

      <Modal abierto={confirmar === 'cerrar'} alCerrar={() => setConfirmar(null)} idTitulo="titulo-cerrar">
        <h2 className="cl-h2" id="titulo-cerrar">
          ¿Cerrar sesión?
        </h2>
        <p className="cl-cuerpo">Tus boletos siguen a tu nombre. Para volver a verlos, ingresa con tu correo o celular.</p>
        <div className="cw-dialogo__pie">
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setConfirmar(null)}>
            Cancelar
          </button>
          <button
            className="cl-btn"
            type="button"
            onClick={async () => {
              await salir();
              router.push('/descubrir');
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </Modal>

      <Eliminar
        abierto={confirmar === 'eliminar'}
        activos={activos}
        pendientes={pendientes}
        premios={premios}
        alCerrar={() => setConfirmar(null)}
        alReclamo={() => {
          setConfirmar(null);
          abrirReclamo();
        }}
        alEliminar={async () => {
          await repo.eliminarCuenta();
          // La API ya cerró la sesión; aquí se olvida en el navegador y se vuelve al inicio con el aviso.
          avisarAlLlegar('Tu cuenta fue eliminada.');
          await salir().catch(() => undefined);
          // Navegación completa: si no, esta página (que pide sesión) alcanza a mandar a /ingresar.
          navegarCompleto('/descubrir');
        }}
      />

      <DetalleReclamo reclamo={detalle} boletos={boletos} alCerrar={() => setDetalle(null)} />

      <AbrirReclamo
        abierto={reclamoAbierto}
        correo={valores.correo}
        boletos={boletos}
        tipoInicial={TIPO_POR_CLAVE[params.get('tipo') ?? ''] ?? null}
        boletoInicial={params.get('boleto')}
        alCerrar={cerrarReclamo}
        alEnviado={alRecargar}
      />
      {aviso}
    </>
  );
}

type CampoCuenta = 'nombre' | 'alias' | 'correo' | 'celular' | 'ciudad';

const ROTULOS: Record<CampoCuenta, string> = { nombre: 'Nombre', alias: 'Alias', correo: 'Correo', celular: 'Celular', ciudad: 'Ciudad' };

/** Texto del error de la API para C16 (los que comp/f2 no trae van marcados). */
export function textoErrorCuenta(e: unknown, campo?: CampoCuenta): string {
  const codigo = e instanceof ErrorDatos ? e.codigo : null;
  switch (codigo) {
    case 'datos_nominativos':
      // [pendiente de comp/] Adaptado de la ayuda de «Documento» de comp/f2 C16.
      return 'Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.';
    case 'destino_en_uso':
      // [pendiente de comp/] Texto de la API (DESTINO_EN_USO).
      return `Ese ${campo === 'celular' ? 'celular' : 'correo'} ya es de otra cuenta. Usa otro o ingresa con esa cuenta.`;
    case 'codigo_invalido':
      // El de la API dice cuántos intentos quedan («El código no es correcto. Te quedan 2 intentos.»);
      // [pendiente de comp/] el de respaldo, si la API no trae texto.
      return e instanceof ErrorDatos && e.message && e.message !== codigo ? e.message : 'El código no es correcto. Revísalo e intenta de nuevo.';
    case 'demasiadas_consultas':
    case 'desconocido':
      // Validación del dato o espera de la API, con su propio texto.
      return e instanceof ErrorDatos && e.message && e.message !== codigo ? e.message : 'No pudimos guardar el cambio. Intenta de nuevo.';
    case 'sin_conexion':
      // [pendiente de comp/]
      return 'No pudimos guardar el cambio. Revisa tu conexión e intenta de nuevo.';
    default:
      // [pendiente de comp/]
      return 'No pudimos guardar el cambio. Intenta de nuevo.';
  }
}

/**
 * Diálogo para cambiar un dato de «Tus datos». Nombre, alias y ciudad se guardan con `actualizarCuenta`;
 * correo y celular piden un código enviado al dato nuevo (`pedirCambioContacto` → `confirmarCambioContacto`).
 */
function EditarDato({
  campo,
  persona,
  alCerrar,
  alReclamo,
  alGuardar,
}: {
  campo: CampoCuenta;
  persona: Comprador;
  alCerrar: () => void;
  alReclamo: () => void;
  alGuardar: (persona: Comprador) => void;
}) {
  const repo = useRepositorio();
  const id = useId();
  const inicial = campo === 'nombre' ? persona.nombre : persona[campo];
  const [texto, setTexto] = useState(inicial);
  const [apellido, setApellido] = useState(persona.apellido);
  const [codigo, setCodigo] = useState('');
  const [paso, setPaso] = useState<'dato' | 'codigo'>('dato');
  const [error, setError] = useState<{ texto: string; nominativo?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pideCodigo = campo === 'correo' || campo === 'celular';
  const nuevo = texto.trim();
  const sinCambios = campo === 'nombre' ? nuevo === persona.nombre && apellido.trim() === persona.apellido : nuevo === inicial;
  const idError = `${id}-error`;

  const enviar = async () => {
    if (!nuevo || ocupado) return;
    if (sinCambios && paso === 'dato') {
      alCerrar();
      return;
    }
    setError(null);
    setOcupado(true);
    try {
      if (pideCodigo && paso === 'dato') {
        await repo.pedirCambioContacto(nuevo);
        setPaso('codigo');
        return;
      }
      const actualizada = pideCodigo
        ? await repo.confirmarCambioContacto(nuevo, codigo)
        : await repo.actualizarCuenta(campo === 'nombre' ? { nombre: nuevo, apellido: apellido.trim() } : { [campo]: nuevo });
      alGuardar(actualizada);
    } catch (e) {
      // Un código malo se corrige en el mismo paso; lo demás (dato en uso, validación) vuelve al dato.
      if (!(e instanceof ErrorDatos && e.codigo === 'codigo_invalido')) setPaso('dato');
      setError({ texto: textoErrorCuenta(e, campo), nominativo: e instanceof ErrorDatos && e.codigo === 'datos_nominativos' });
    } finally {
      setOcupado(false);
    }
  };

  const errorTexto = error && (
    <p className="cl-campo__error" id={idError} role="alert">
      {error.texto}
    </p>
  );

  return (
    <Modal abierto alCerrar={alCerrar} idTitulo="titulo-editar" como="form" alEnviar={() => void enviar()}>
      <div className="cw-dialogo__cabeza">
        <h2 className="cl-h3" id="titulo-editar">
          {ROTULOS[campo]}
        </h2>
        <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      {paso === 'dato' && campo === 'nombre' ? (
        <>
          {/* Las etiquetas y el límite son los de C5 (comp/f1): nombres y apellidos como en el documento. */}
          <div className={`cl-campo${error ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={`${id}-nombres`}>
              Nombres
            </label>
            <div className="cl-entrada">
              <input id={`${id}-nombres`} value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="given-name" aria-describedby={error ? idError : undefined} />
            </div>
          </div>
          <div className={`cl-campo${error ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={`${id}-apellidos`}>
              Apellidos
            </label>
            <div className="cl-entrada">
              <input id={`${id}-apellidos`} value={apellido} onChange={(e) => setApellido(e.target.value)} autoComplete="family-name" aria-describedby={error ? idError : undefined} />
            </div>
            {errorTexto}
          </div>
          {error?.nominativo && (
            <div>
              <button className="cl-btn cl-btn--texto" type="button" style={{ marginLeft: -12 }} onClick={alReclamo}>
                Abrir un reclamo
              </button>
            </div>
          )}
        </>
      ) : paso === 'dato' ? (
        <div className={`cl-campo${error ? ' is-error' : ''}`}>
          <label className="cl-campo__etiqueta" htmlFor={`${id}-dato`}>
            {ROTULOS[campo]}
          </label>
          <div className={`cl-entrada${campo === 'alias' || pideCodigo ? ' cl-entrada--mono' : ''}`}>
            <input
              id={`${id}-dato`}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              type={campo === 'correo' ? 'email' : campo === 'celular' ? 'tel' : 'text'}
              inputMode={campo === 'celular' ? 'numeric' : undefined}
              autoComplete={campo === 'correo' ? 'email' : campo === 'celular' ? 'tel-national' : 'off'}
              aria-describedby={[pideCodigo ? `${id}-ayuda` : '', error ? idError : ''].filter(Boolean).join(' ') || undefined}
              aria-invalid={error ? true : undefined}
            />
          </div>
          {pideCodigo && (
            <p className="cw-f2-ayuda" id={`${id}-ayuda`}>
              {/* [pendiente de comp/] comp/f2 C16 solo dice que se pide un código enviado al dato nuevo. */}
              Te enviamos un código al {campo === 'correo' ? 'correo' : 'celular'} nuevo para confirmar el cambio.
            </p>
          )}
          {errorTexto}
        </div>
      ) : (
        <>
          {/* Textos del paso de código de C5 (comp/f1), con el dato nuevo debajo. */}
          <p className="cl-cuerpo" style={{ overflowWrap: 'anywhere' }}>
            {tipoContacto(nuevo) === 'celular' ? 'Te enviamos un SMS con un código de 6 cifras.' : 'Te enviamos un correo con un código de 6 cifras.'}
            <br />
            <span className="cl-mono">{nuevo}</span>
          </p>
          <div className={`cl-campo${error ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={`${id}-codigo`}>
              Código de 6 cifras
            </label>
            <div className="cl-entrada cl-entrada--mono">
              <input
                id={`${id}-codigo`}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                aria-describedby={error ? idError : undefined}
                aria-invalid={error ? true : undefined}
              />
            </div>
            {errorTexto}
            <div>
              <button
                className="cl-btn cl-btn--texto"
                type="button"
                style={{ marginLeft: -12 }}
                onClick={() => {
                  setPaso('dato');
                  setCodigo('');
                  setError(null);
                }}
              >
                {/* [pendiente de comp/] */}
                Cambiar el {campo === 'celular' ? 'celular' : 'correo'}
              </button>
            </div>
          </div>
        </>
      )}
      <div className="cw-dialogo__pie">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          Cancelar
        </button>
        <button
          className="cl-btn"
          type="submit"
          disabled={!nuevo || ocupado || (campo === 'nombre' && !apellido.trim()) || (paso === 'codigo' && codigo.length !== 6)}
        >
          {/* [pendiente de comp/] «Enviar código»: el paso del dato nuevo antes del código. */}
          {pideCodigo && paso === 'dato' && !sinCambios ? 'Enviar código' : 'Guardar'}
        </button>
      </div>
    </Modal>
  );
}

/**
 * «Eliminar mi cuenta». Con boletos por sortear o un premio por reclamar (lo que se ve en la cuenta) se avisa antes;
 * si no, se pide escribir ELIMINAR y decide el servidor: `cuenta_con_boletos` (p. ej. una reserva activa) o
 * `cuenta_con_rifas` muestran el aviso de que todavía no se puede.
 */
function Eliminar({
  abierto,
  activos,
  pendientes,
  premios,
  alCerrar,
  alReclamo,
  alEliminar,
}: {
  abierto: boolean;
  activos: boolean;
  pendientes: number;
  premios: number;
  alCerrar: () => void;
  alReclamo: () => void;
  alEliminar: () => Promise<void>;
}) {
  const [texto, setTexto] = useState('');
  const [rechazo, setRechazo] = useState<'cuenta_con_boletos' | 'cuenta_con_rifas' | null>(null);
  const [error, setError] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const cerrar = () => {
    setRechazo(null);
    setError(false);
    setTexto('');
    alCerrar();
  };

  const eliminar = async () => {
    setEliminando(true);
    setError(false);
    try {
      await alEliminar();
    } catch (e) {
      if (e instanceof ErrorDatos && (e.codigo === 'cuenta_con_boletos' || e.codigo === 'cuenta_con_rifas')) setRechazo(e.codigo);
      else setError(true);
    } finally {
      setEliminando(false);
    }
  };

  if (activos || rechazo) {
    const partes = [
      pendientes > 0 ? `${pendientes} ${pendientes === 1 ? 'boleto' : 'boletos'} con sorteo pendiente` : '',
      premios > 0 ? (premios === 1 ? 'un premio por reclamar' : `${premios} premios por reclamar`) : '',
    ].filter(Boolean);
    return (
      <Modal abierto={abierto} alCerrar={cerrar} idTitulo="titulo-eliminar">
        <h2 className="cl-h2" id="titulo-eliminar">
          Todavía no puedes eliminar tu cuenta
        </h2>
        {rechazo === 'cuenta_con_rifas' ? (
          // [pendiente de comp/] Texto de la API (CUENTA_CON_RIFAS): la cuenta también es de rifador.
          <p className="cl-cuerpo">No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte.</p>
        ) : partes.length > 0 ? (
          <p className="cl-cuerpo">
            Tienes {partes.join(' y ')}. Tus boletos están a tu nombre y necesitamos tu cuenta para avisarte y entregarte lo que ganes.
          </p>
        ) : (
          // [pendiente de comp/] Texto de la API (CUENTA_CON_BOLETOS), cuando lo que falta no se ve en la cuenta (una reserva activa).
          <p className="cl-cuerpo">
            No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa.
          </p>
        )}
        <div className="cw-dialogo__pie">
          <button className="cl-btn cl-btn--texto" type="button" onClick={alReclamo}>
            Abrir un reclamo
          </button>
          <button className="cl-btn" type="button" onClick={cerrar}>
            Entendido
          </button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal abierto={abierto} alCerrar={cerrar} idTitulo="titulo-eliminar">
      <h2 className="cl-h2" id="titulo-eliminar">
        ¿Eliminar tu cuenta?
      </h2>
      <p className="cl-cuerpo">
        Borramos tu perfil, tus mensajes y tus preferencias. Guardamos las compras y los boletos el tiempo que exige la ley. No se puede deshacer.
      </p>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="confirmar-eliminar">
          Escribe ELIMINAR para confirmar
        </label>
        <div className="cl-entrada cl-entrada--mono">
          <input id="confirmar-eliminar" value={texto} onChange={(e) => setTexto(e.target.value.toUpperCase())} autoComplete="off" />
        </div>
      </div>
      {error && (
        <Aviso tipo="error">
          {/* [pendiente de comp/] */}
          <p>No pudimos eliminar tu cuenta. Intenta de nuevo en un momento.</p>
        </Aviso>
      )}
      <div className="cw-dialogo__pie">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={cerrar}>
          Cancelar
        </button>
        <button className="cl-btn" type="button" disabled={texto !== 'ELIMINAR' || eliminando} onClick={() => void eliminar()}>
          Eliminar mi cuenta
        </button>
      </div>
    </Modal>
  );
}

function DetalleReclamo({ reclamo, boletos, alCerrar }: { reclamo: ReclamoCuenta | null; boletos: BoletoConRifa[]; alCerrar: () => void }) {
  if (!reclamo) return null;
  return <DetalleAbierto key={reclamo.id} reclamo={reclamo} boletos={boletos} alCerrar={alCerrar} />;
}

function DetalleAbierto({ reclamo, boletos, alCerrar }: { reclamo: ReclamoCuenta; boletos: BoletoConRifa[]; alCerrar: () => void }) {
  const consulta = useConsulta((repo) => repo.reclamoCuenta(reclamo.id), [reclamo.id]);
  const [propios, setPropios] = useState<string[]>([]);
  const [texto, setTexto] = useState('');
  const [cerrado, setCerrado] = useState(false);
  const d = consulta.estado === 'listo' ? consulta.datos : null;
  const abierto = reclamo.estado !== 'cerrado' && !cerrado;
  const rifa = d?.rifaId ? boletos.find((b) => b.rifa.id === d.rifaId) : undefined;
  return (
    <Modal abierto alCerrar={alCerrar} idTitulo="titulo-detalle">
      <div className="cw-dialogo__cabeza">
        <h2 className="cl-h3" id="titulo-detalle">
          {reclamo.id}
        </h2>
        <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <p className="cl-cuerpo-fuerte">{reclamo.tema}</p>
      <dl className="cl-datos">
        {rifa && (
          <div style={{ gridColumn: '1 / -1' }}>
            <dt>Rifa</dt>
            <dd>
              {rifa.rifa.nombre} · <span className="cl-mono">{rifa.boleto.numero}</span>
            </dd>
          </div>
        )}
        <div>
          <dt>Abierto el</dt>
          <dd className="cl-dato">{fecha(reclamo.fecha)}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{abierto ? (reclamo.estado === 'respondido' ? 'Respondido' : 'En trámite') : 'Resuelto'}</dd>
        </div>
        {abierto && reclamo.respuestaAntesDe && (
          <div>
            <dt>Respuesta antes del</dt>
            <dd className="cl-dato">{fecha(reclamo.respuestaAntesDe)}</dd>
          </div>
        )}
        {!abierto && reclamo.cerradoEn && (
          <div>
            <dt>Resuelto el</dt>
            <dd className="cl-dato">{fecha(reclamo.cerradoEn)}</dd>
          </div>
        )}
      </dl>
      {consulta.estado === 'cargando' && (
        <Cargando etiqueta="Cargando el reclamo">
          <Esqueleto ancho="70%" alto={48} />
        </Cargando>
      )}
      {consulta.estado === 'error' && (
        <ErrorZona titulo="No pudimos cargar el reclamo" texto="Intenta de nuevo en un momento." alReintentar={consulta.recargar} />
      )}
      {(d?.mensajes.length || propios.length > 0) && (
        <div className="cw-f2-hilo" aria-live="polite">
          {d?.mensajes.map((m) => (
            <div key={m.id} className={`cl-burbuja ${m.autor === 'yo' ? 'cl-burbuja--propia' : 'cl-burbuja--ajena'}`}>
              {m.autor === 'soporte' && <span className="cl-burbuja__autor">Equipo de soporte de Clover</span>}
              {m.texto}
              <span className="cl-burbuja__hora">{fecha(m.fecha)}</span>
            </div>
          ))}
          {propios.map((m, i) => (
            <div key={`p-${i}`} className="cl-burbuja cl-burbuja--propia">
              {m}
            </div>
          ))}
        </div>
      )}
      {abierto && (
        <>
          <form
            className="cw-f2-escribir"
            onSubmit={(e) => {
              e.preventDefault();
              if (!texto.trim()) return;
              setPropios((m) => [...m, texto.trim()]);
              setTexto('');
            }}
          >
            <label className="cl-oculto" htmlFor="agregar-info">
              Agrega información
            </label>
            <div className="cl-entrada">
              <input id="agregar-info" placeholder="Agrega información" value={texto} onChange={(e) => setTexto(e.target.value)} />
            </div>
            <button className="cl-btn-icono cl-btn-icono--tinta" type="submit" aria-label="Enviar" disabled={!texto.trim()}>
              <Icono nombre="enviar" />
            </button>
          </form>
          <div>
            <button className="cl-btn cl-btn--texto" type="button" style={{ marginLeft: -12 }} onClick={() => setCerrado(true)}>
              Cerrar el reclamo
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function AbrirReclamo({
  abierto,
  correo,
  boletos,
  tipoInicial,
  boletoInicial,
  alCerrar,
  alEnviado,
}: {
  abierto: boolean;
  correo: string;
  boletos: BoletoConRifa[];
  tipoInicial: (typeof TIPOS)[number] | null;
  boletoInicial: string | null;
  alCerrar: () => void;
  alEnviado: () => void;
}) {
  if (!abierto) return null;
  return (
    <FormularioReclamo
      correo={correo}
      boletos={boletos}
      tipoInicial={tipoInicial}
      boletoInicial={boletoInicial}
      alCerrar={alCerrar}
      alEnviado={alEnviado}
    />
  );
}

function FormularioReclamo({
  correo,
  boletos,
  tipoInicial,
  boletoInicial,
  alCerrar,
  alEnviado,
}: {
  correo: string;
  boletos: BoletoConRifa[];
  tipoInicial: (typeof TIPOS)[number] | null;
  boletoInicial: string | null;
  alCerrar: () => void;
  alEnviado: () => void;
}) {
  const repo = useRepositorio();
  const id = useId();
  const [tipo, setTipo] = useState<(typeof TIPOS)[number] | null>(tipoInicial);
  const [boleto, setBoleto] = useState(boletos.some((b) => b.boleto.id === boletoInicial) ? (boletoInicial ?? '') : '');
  const [texto, setTexto] = useState('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [errores, setErrores] = useState<{ tipo?: boolean; texto?: boolean; archivo?: boolean; envio?: boolean }>({});
  const [salir, setSalir] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<{ id: string; antes?: string } | null>(null);

  const valido = Boolean(tipo) && texto.trim().length >= 20;
  const cerrar = () => {
    if (!enviado && (texto.trim() || archivos.length)) setSalir(true);
    else alCerrar();
  };

  const enviar = async () => {
    if (!valido || !tipo) {
      setErrores({ tipo: !tipo, texto: texto.trim().length < 20 });
      return;
    }
    setEnviando(true);
    setErrores({});
    try {
      const elegido = boletos.find((b) => b.boleto.id === boleto);
      const r = await repo.abrirReclamo(tipo, texto.trim(), elegido?.rifa.id);
      const cuenta = await repo.cuenta().catch(() => null);
      const nuevo = cuenta?.reclamos.find((x) => x.id === r.id);
      setEnviado({ id: r.id, antes: nuevo?.respuestaAntesDe });
      alEnviado();
    } catch {
      setErrores({ envio: true });
    } finally {
      setEnviando(false);
    }
  };

  if (salir)
    return (
      <Modal abierto alCerrar={() => setSalir(false)} idTitulo="titulo-salir">
        <h2 className="cl-h2" id="titulo-salir">
          ¿Salir sin enviar?
        </h2>
        <p className="cl-cuerpo">Lo que escribiste se borra.</p>
        <div className="cw-dialogo__pie">
          <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
            Salir
          </button>
          <button className="cl-btn" type="button" onClick={() => setSalir(false)}>
            Seguir escribiendo
          </button>
        </div>
      </Modal>
    );

  if (enviado)
    return (
      <Modal abierto alCerrar={alCerrar} idTitulo="titulo-enviado" velo="cw-f2-velo-40" className="cw-f2-dialogo-form">
        <span className="cl-icono-caja cw-f2-caja-48">
          <Icono nombre="verificado" />
        </span>
        <h2 className="cl-h2" id="titulo-enviado">
          Recibimos tu reclamo
        </h2>
        <p className="cl-cuerpo">
          Tu número es <span className="cl-mono">{enviado.id}</span>. Te respondemos a {correo} en máximo 15 días hábiles
          {enviado.antes && (
            <>
              , antes del <span className="cl-mono">{fecha(enviado.antes)}</span>
            </>
          )}
          .
        </p>
        <div>
          <button className="cl-btn" type="button" onClick={alCerrar}>
            Volver a Cuenta y soporte
          </button>
        </div>
      </Modal>
    );

  return (
    <Modal abierto alCerrar={cerrar} idTitulo="titulo-reclamo" velo="cw-f2-velo-40" className="cw-f2-dialogo-form" como="form" alEnviar={() => void enviar()}>
      <div className="cw-dialogo__cabeza">
        <div className="cl-pila" style={{ gap: 8 }}>
          <h2 className="cl-h2" id="titulo-reclamo">
            Abrir un reclamo
          </h2>
          <p className="cl-cuerpo">Cuéntanos qué pasó. Te respondemos por correo y aquí en máximo 15 días hábiles.</p>
        </div>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={cerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <fieldset className={`cl-campo cw-f2-sin-borde${errores.tipo ? ' is-error' : ''}`} aria-describedby={errores.tipo ? `${id}-tipo` : undefined}>
        <legend className="cl-campo__etiqueta" style={{ marginBottom: 6 }}>
          Tipo de reclamo
        </legend>
        <div className="cl-chips" role="radiogroup" aria-label="Tipo de reclamo">
          {TIPOS.map((t) => (
            <button
              key={t}
              className={`cl-chip${tipo === t ? ' is-activo' : ''}`}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              onClick={() => {
                setTipo(t);
                setErrores((e) => ({ ...e, tipo: false }));
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {errores.tipo && (
          <p className="cl-campo__error" id={`${id}-tipo`}>
            Elige el tipo de reclamo.
          </p>
        )}
      </fieldset>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor={`${id}-rifa`}>
          Rifa relacionada (opcional)
        </label>
        <div className="cl-entrada">
          <select id={`${id}-rifa`} value={boleto} onChange={(e) => setBoleto(e.target.value)}>
            {boletos.map((b) => (
              <option key={b.boleto.id} value={b.boleto.id}>
                {b.rifa.nombre} · {b.boleto.numero}
              </option>
            ))}
            <option value="">Ninguna</option>
          </select>
          <Icono nombre="abajo" tam={20} />
        </div>
      </div>
      <div className={`cl-campo${errores.texto ? ' is-error' : ''}`}>
        <label className="cl-campo__etiqueta" htmlFor={`${id}-texto`}>
          Qué pasó
        </label>
        <div className="cl-entrada">
          <textarea
            id={`${id}-texto`}
            placeholder="Describe el problema con fechas y montos si los tienes."
            maxLength={1000}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              if (errores.texto && e.target.value.trim().length >= 20) setErrores((x) => ({ ...x, texto: false }));
            }}
            onBlur={() => {
              if (texto.trim().length > 0 && texto.trim().length < 20) setErrores((x) => ({ ...x, texto: true, tipo: !tipo }));
            }}
            aria-describedby={`${id}-contador${errores.texto ? ` ${id}-error` : ''}`}
          />
        </div>
        <div className="cw-f2-contador">
          <span>
            {errores.texto && (
              <span className="cl-campo__error" id={`${id}-error`}>
                Cuéntanos un poco más: escribe al menos 20 caracteres.
              </span>
            )}
          </span>
          <span id={`${id}-contador`}>{texto.length.toLocaleString('es-CO')} / 1.000</span>
        </div>
      </div>
      <div className="cl-campo">
        <span className="cl-campo__etiqueta">Adjuntos (opcional)</span>
        {archivos.length < 3 && (
          <ZonaCarga
            titulo="Agregar archivo"
            icono="adjuntar"
            multiple
            ayuda={
              <>
                Hasta 3 archivos · PDF, JPG o PNG · máximo <span className="cl-mono">10 MB</span> cada uno
              </>
            }
            descrita={errores.archivo ? `${id}-archivo` : undefined}
            alElegir={(lista) => {
              const buenos = lista.filter((f) => !errorDeArchivo(f));
              setErrores((x) => ({ ...x, archivo: buenos.length < lista.length }));
              setArchivos((a) => [...a, ...buenos].slice(0, 3));
            }}
          />
        )}
        {errores.archivo && (
          <p className="cl-campo__error" id={`${id}-archivo`}>
            El archivo pesa más de 10 MB.
          </p>
        )}
        {archivos.map((f, i) => (
          <div className="cl-archivo" key={`${f.name}-${i}`}>
            <span className="cl-icono-caja">
              <Icono nombre="documento" />
            </span>
            <p className="cl-archivo__nombre">{f.name}</p>
            <button className="cl-btn-icono" type="button" aria-label={`Quitar ${f.name}`} onClick={() => setArchivos((a) => a.filter((_, j) => j !== i))}>
              <Icono nombre="cerrar" tam={20} />
            </button>
          </div>
        ))}
      </div>
      <dl className="cl-datos cl-datos--una">
        <div>
          <dt>Te respondemos a</dt>
          <dd className="cl-dato">{correo}</dd>
        </div>
      </dl>
      {errores.envio && (
        <Aviso tipo="error">
          <p>No pudimos enviar tu reclamo. Tu texto sigue aquí; intenta de nuevo.</p>
        </Aviso>
      )}
      <div>
        <button className="cl-btn" type="submit" disabled={!valido || enviando}>
          Enviar el reclamo
        </button>
      </div>
    </Modal>
  );
}
