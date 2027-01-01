'use client';

/**
 * C16 · Cuenta y soporte (`/perfil/cuenta`): tus datos, notificaciones, ayuda, legal y cerrar sesión.
 * Reclamos en `reclamos.tsx`; términos y eliminar la cuenta en `cuenta-paginas.tsx`. Tablero «Cuenta».
 * Notificaciones: permiso del navegador (Notification) sin pantalla previa.
 * Revisión: `?permiso=sin_pedir|negado`, `?dialogo=cerrar|eliminar`.
 *
 * Con la API:
 * - Datos sueltos (nombre, alias, ciudad) con `actualizarCuenta`; el nombre no cambia con boletos emitidos
 *   (`datos_nominativos`).
 * - Correo y celular con código enviado al dato nuevo: `pedirCambioContacto` → código → `confirmarCambioContacto`
 *   (`destino_en_uso`, `codigo_invalido`).
 * - Interruptores con `guardarNotificaciones` («Resultados» y «Premios y entregas» siempre activos).
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useState } from 'react';
import { ErrorDatos, tipoContacto, type Comprador, type PreferenciasNotificacion, PERIODO, diaSinAno, pesos, rangoPausas } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { pegarPesos } from '@/locales/cuenta2026/regalo-piezas';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Campo, CodigoVerificacion, Entrada } from '@clover/ui-web';
import { useIngresoCelular } from '@/datos/ingreso-celular';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono } from '@/locales';
import { Dialogo, Encabezado } from '@/locales/kit';
import { FilaRegistro } from '@/locales/registro/fila';
import { CuentaCelular } from '../cuenta-celular/cuenta';
import { segunPantalla } from '../cuenta-celular/piezas';
import { Franja, useAviso } from './comunes';
import { ConCuenta, FilaAjuste, MarcoCuenta, SeccionCuenta, useDatosCuenta, type DatosDeCuenta } from './cuenta-marco';

type Permiso = 'concedido' | 'sin_pedir' | 'negado';

const AVISOS: { clave: keyof PreferenciasNotificacion; icono: NombreIcono; titulo: string; detalle?: string; fijo?: boolean }[] = [
  { clave: 'resultados', icono: 'notificaciones', titulo: 'Resultados de mis boletos', detalle: 'Siempre activo: te avisamos si ganas o no', fijo: true },
  { clave: 'pasosPremio', icono: 'premio', titulo: 'Premios y entregas', detalle: 'Siempre activo, para que no pierdas tu premio', fijo: true },
  { clave: 'recordatorios', icono: 'fecha', titulo: 'Recordatorio el día del sorteo' },
  { clave: 'mensajes', icono: 'mensajes', titulo: 'Mensajes nuevos' },
  { clave: 'canales', icono: 'rifas', titulo: 'Rifas nuevas de quienes sigo' },
  { clave: 'novedades', icono: 'guardar', titulo: 'Rifas nuevas según tus intereses' },
  { clave: 'correo', icono: 'correo', titulo: 'Recibirlas también por correo' },
];

function permisoNavegador(): Permiso {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'negado';
  const p = window.Notification.permission;
  return p === 'granted' ? 'concedido' : p === 'denied' ? 'negado' : 'sin_pedir';
}

/** En celular, la pantalla de la app. */
export const CuentaYSoporte = segunPantalla(CuentaCelular, CuentaEscritorio);

function CuentaEscritorio() {
  const consulta = useDatosCuenta();
  return (
    <MarcoCuenta activa="cuenta" titulo="Cuenta y soporte" atras="/perfil">
      <Encabezado titulo="Cuenta y soporte" />
      <ConCuenta consulta={consulta}>{(datos) => <Contenido datos={datos} />}</ConCuenta>
    </MarcoCuenta>
  );
}

function Contenido({ datos }: { datos: DatosDeCuenta }) {
  const { salir, refrescar } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const { mostrar, aviso } = useAviso();
  const { cuenta } = datos;
  const { control } = useControl();
  const [editar, setEditar] = useState<null | CampoCuenta>(null);
  // La persona como quedó después del último cambio (la API devuelve la cuenta actualizada).
  const [c, setPersona] = useState<Comprador>(cuenta.comprador);
  const pedido = params.get('dialogo');
  const [cerrando, setCerrando] = useState(pedido === 'cerrar');
  const cerrarEdicion = useCallback(() => setEditar(null), []);
  const quedarse = useCallback(() => setCerrando(false), []);
  const reclamos = cuenta.reclamos.length;
  const conCelular = useIngresoCelular();
  // Donde vive, según su registro: se propone mientras no elija otra ciudad para su cuenta.
  const registro = useConsulta((r) => r.estadoRegistro().catch(() => null), []);
  const ciudadRegistro = registro.estado === 'listo' ? (registro.datos?.datos?.municipio?.nombre ?? '') : '';

  useEffect(() => {
    // El enlace de antes abría un diálogo; ahora es una página.
    if (pedido === 'eliminar') router.replace('/perfil/cuenta/eliminar');
  }, [pedido, router]);

  const dato = (clave: CampoCuenta, icono: NombreIcono, titulo: string, valor: string, porConfirmar?: string) => {
    const dice = valor || (porConfirmar ? `${porConfirmar} · Por confirmar` : '');
    const accion = valor ? 'Cambiar' : porConfirmar ? 'Confirmar' : 'Elegir';
    return (
      <FilaAjuste
        icono={icono}
        titulo={titulo}
        detalle={dice || 'Sin elegir'}
        nombre={`${ROTULOS[clave]}: ${dice || 'sin elegir'}. ${accion}`}
        alPulsar={() => setEditar(clave)}
        final={<span className="cw-ajuste__cambiar">{accion}</span>}
      />
    );
  };

  return (
    <>
      <div className="cw-cuenta__columnas">
        <div>
          <SeccionCuenta titulo="Tus datos" nota="Tu documento no se cambia porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.">
            <div className="cw-ajustes-lista">
              <FilaAjuste
                icono="perfil"
                titulo={`${c.nombre} ${c.apellido}`.trim()}
                detalle={
                  <>
                    C.C. terminada en {c.documentoTerminaEn}
                    <Icono nombre="candado" tam={16} />
                  </>
                }
                nombre={`Nombre: ${`${c.nombre} ${c.apellido}`.trim()}. Cambiar. Documento terminado en ${c.documentoTerminaEn}, no se puede cambiar`}
                alPulsar={() => setEditar('nombre')}
                final={<span className="cw-ajuste__cambiar">Cambiar</span>}
              />
              {dato('alias', 'etiqueta', 'Alias', c.alias)}
              {conCelular ? dato('celular', 'celular', 'Celular', c.celular, c.celularPorConfirmar) : null}
              {dato('correo', 'correo', 'Correo', c.correo)}
              {dato('ciudad', 'ubicacion', 'Ciudad', c.ciudad || ciudadRegistro)}
              <FilaRegistro />
            </div>
          </SeccionCuenta>
          <Notificaciones inicial={cuenta.notificaciones} forzado={params.get('permiso')} alGuardar={() => mostrar('Guardamos el cambio.')} />
        </div>

        <div>
          <SeccionCuenta titulo="Tu control">
            <div className="cw-ajustes-lista">
              <FilaAjuste
                icono="reloj"
                titulo="Límites de gasto"
                detalle={control?.limites.length ? pegarPesos(control.limites.map((l) => `${pesos(l.valor, l.moneda)} por ${PERIODO[l.periodo].nombre}`).join(' · ')) : 'Por día, semana o mes'}
                href="/perfil/control"
              />
              <FilaAjuste
                icono="pausa"
                titulo={control?.estado === 'pausa' ? 'Estás en pausa' : 'Tomar una pausa'}
                detalle={control?.pausa ? `Hasta el ${diaSinAno(control.pausa.hasta)}` : control ? rangoPausas(control.opciones) : 'De 24 horas a 30 días'}
                href={control && control.estado !== 'libre' ? '/perfil/control' : '/perfil/control?abrir=pausa'}
              />
              <FilaAjuste
                icono="bloquear"
                titulo="Autoexclusión"
                detalle={control?.estado === 'autoexclusion' ? 'Activa' : '6 meses o más'}
                href={control?.estado === 'autoexclusion' ? '/perfil/control' : '/perfil/control/autoexclusion'}
              />
            </div>
          </SeccionCuenta>

          <SeccionCuenta titulo="Ayuda" id="ayuda">
            <div className="cw-ajustes-lista">
              <FilaAjuste icono="asistente" titulo="Preguntarle al Asistente" detalle="Inteligencia artificial, a cualquier hora" href="/mensajes/asistente" />
              <FilaAjuste icono="preguntar" titulo="Preguntas frecuentes" href="/perfil/cuenta/preguntas" />
              <FilaAjuste icono="reportar" titulo="Abrir un reclamo" detalle="Pagos, boletos, premios o rifadores" href="/perfil/cuenta/reclamo" />
              <FilaAjuste icono="documento" titulo="Mis reclamos" detalle={reclamos ? `${reclamos} en total` : 'No tienes reclamos'} href="/perfil/cuenta/reclamos" />
              <FilaAjuste icono="verificado" titulo="Verificar un boleto" href="/verificar" />
            </div>
          </SeccionCuenta>

          <SeccionCuenta titulo="Legal">
            <div className="cw-ajustes-lista">
              <FilaAjuste icono="documento" titulo="Términos y condiciones" href="/perfil/cuenta/terminos" id="terminos" />
              <FilaAjuste icono="candado" titulo="Tratamiento de datos" href="/ejemplo/tratamiento-de-datos.pdf" externo documento="/legales/politica-datos.pdf" id="datos" />
              <FilaAjuste icono="autorizacion" titulo="Autorizaciones que diste" href="/ejemplo/autorizaciones.pdf" externo documento="/cuenta/autorizaciones.pdf" />
              <FilaAjuste icono="ojo" titulo="Privacidad de tu perfil" href="/perfil/privacidad" />
            </div>
          </SeccionCuenta>

          <div className="cw-cuenta__salida">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setCerrando(true)}>
              <Icono nombre="salir" />
              Cerrar sesión
            </button>
            <Link className="cw-enlace" href="/perfil/cuenta/eliminar">
              Eliminar mi cuenta
            </Link>
          </div>
        </div>
      </div>

      {editar && (
        <EditarDato
          campo={editar}
          persona={c}
          ciudadRegistro={ciudadRegistro}
          alCerrar={cerrarEdicion}
          alGuardar={(nueva) => {
            setPersona(nueva);
            setEditar(null);
            mostrar('Guardamos el cambio.');
            // La cabecera y el perfil leen la sesión: se actualiza con el dato nuevo.
            void refrescar();
          }}
        />
      )}

      <Dialogo
        abierto={cerrando}
        alCerrar={quedarse}
        titulo="¿Cerrar sesión?"
        className="cw-dialogo--480"
        pie={
          <>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={quedarse}>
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
          </>
        }
      >
        <p>Tus boletos siguen a tu nombre. Para verlos, vuelves a ingresar con tu celular o tu correo.</p>
      </Dialogo>
      {aviso}
    </>
  );
}

function Notificaciones({ inicial, forzado, alGuardar }: { inicial: PreferenciasNotificacion; forzado: string | null; alGuardar: () => void }) {
  const repo = useRepositorio();
  const [prefs, setPrefs] = useState(inicial);
  const [error, setError] = useState(false);
  const [permiso, setPermiso] = useState<Permiso | null>(null);
  const base = useId();

  useEffect(() => {
    const t = window.setTimeout(() => setPermiso(forzado === 'sin_pedir' || forzado === 'negado' ? forzado : permisoNavegador()), 0);
    return () => window.clearTimeout(t);
  }, [forzado]);

  const pedir = async () => {
    if (!('Notification' in window)) {
      setPermiso('negado');
      return;
    }
    const r = await window.Notification.requestPermission();
    setPermiso(r === 'granted' ? 'concedido' : r === 'denied' ? 'negado' : 'sin_pedir');
  };

  const cambiar = async (clave: keyof PreferenciasNotificacion, valor: boolean) => {
    // «Resultados de mis boletos» y «Premios y entregas» van siempre activas.
    const nuevas = { ...prefs, [clave]: valor, resultados: true, pasosPremio: true };
    setPrefs(nuevas);
    setError(false);
    try {
      await repo.guardarNotificaciones(nuevas);
      alGuardar();
    } catch {
      setPrefs(prefs);
      setError(true);
    }
  };

  const negado = permiso === 'negado';

  return (
    <SeccionCuenta titulo="Notificaciones" id="notificaciones">
      {negado && (
        <Franja
          icono="sin-notificaciones"
          tono="ambar"
          accion={
            <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => void pedir()}>
              Intentar de nuevo
            </button>
          }
        >
          <p>Están apagadas en este navegador. Permítelas en sus ajustes para saber si ganas.</p>
        </Franja>
      )}
      {error && (
        <Franja icono="alerta" tono="ambar">
          <p>No pudimos guardar el cambio. Intenta de nuevo.</p>
        </Franja>
      )}
      <div className="cw-ajustes-lista">
        {!negado && (
          <FilaAjuste
            icono="tablero"
            titulo="En este navegador"
            detalle={permiso === 'concedido' ? 'Activadas' : permiso === 'sin_pedir' ? 'Todavía sin activar' : 'Revisando'}
            final={
              permiso === 'sin_pedir' ? (
                <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => void pedir()} aria-label="Activar las notificaciones en este navegador">
                  Activar
                </button>
              ) : undefined
            }
          />
        )}
        {AVISOS.map((a) => {
          const apagado = negado && a.clave !== 'correo';
          if (a.fijo) return <FilaAjuste key={a.clave} icono={a.icono} titulo={a.titulo} detalle={a.detalle} final={<Icono nombre="candado" tam={20} />} />;
          return (
            <FilaAjuste
              key={a.clave}
              icono={a.icono}
              titulo={
                <label htmlFor={`${base}-${a.clave}`} className="cw-ajuste__etiqueta">
                  {a.titulo}
                </label>
              }
              final={
                <input
                  id={`${base}-${a.clave}`}
                  className="cl-interruptor"
                  type="checkbox"
                  role="switch"
                  checked={prefs[a.clave]}
                  disabled={apagado}
                  onChange={(e) => void cambiar(a.clave, e.target.checked)}
                />
              }
            />
          );
        })}
      </div>
    </SeccionCuenta>
  );
}

/* ------------------------------------------------------------------------- */
/* Cambiar un dato                                                           */
/* ------------------------------------------------------------------------- */

type CampoCuenta = 'nombre' | 'alias' | 'correo' | 'celular' | 'ciudad';

const ROTULOS: Record<CampoCuenta, string> = { nombre: 'Nombre', alias: 'Alias', correo: 'Correo', celular: 'Celular', ciudad: 'Ciudad' };

/** Texto del error de la API para C16. */
export function textoErrorCuenta(e: unknown, campo?: CampoCuenta): string {
  const codigo = e instanceof ErrorDatos ? e.codigo : null;
  const suyo = e instanceof ErrorDatos && e.message && e.message !== codigo ? e.message : null;
  switch (codigo) {
    case 'datos_nominativos':
      return 'Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.';
    case 'destino_en_uso':
      return `Ese ${campo === 'celular' ? 'celular' : 'correo'} ya es de otra cuenta. Usa otro o ingresa con esa cuenta.`;
    case 'codigo_invalido':
      // El de la API dice cuántos intentos quedan («El código no es correcto. Te quedan 2 intentos.»).
      return suyo ?? 'El código no es correcto. Revísalo e intenta de nuevo.';
    case 'demasiadas_consultas':
    case 'desconocido':
      // Validación del dato o espera de la API, con su propio texto.
      return suyo ?? 'No pudimos guardar el cambio. Intenta de nuevo.';
    case 'sin_conexion':
      return 'No pudimos guardar el cambio. Revisa tu conexión e intenta de nuevo.';
    default:
      return 'No pudimos guardar el cambio. Intenta de nuevo.';
  }
}

const ESPERA_REENVIO = 60;

/**
 * Diálogo para cambiar un dato de «Tus datos». Nombre, alias y ciudad se guardan con `actualizarCuenta`;
 * correo y celular piden un código enviado al dato nuevo (`pedirCambioContacto` → `confirmarCambioContacto`).
 */
function EditarDato({ campo, persona, ciudadRegistro, alCerrar, alGuardar }: { campo: CampoCuenta; persona: Comprador; ciudadRegistro: string; alCerrar: () => void; alGuardar: (persona: Comprador) => void }) {
  const repo = useRepositorio();
  const idFormulario = useId();
  const pideCodigo = campo === 'correo' || campo === 'celular';
  const actual = campo === 'nombre' ? persona.nombre : persona[campo];
  const propuesto = campo === 'celular' ? (persona.celularPorConfirmar ?? '') : campo === 'ciudad' ? ciudadRegistro : '';
  const [texto, setTexto] = useState((pideCodigo ? '' : actual) || propuesto);
  const [apellido, setApellido] = useState(persona.apellido);
  const [codigo, setCodigo] = useState('');
  const [paso, setPaso] = useState<'dato' | 'codigo'>('dato');
  const [reenviar, setReenviar] = useState(ESPERA_REENVIO);
  const [error, setError] = useState<{ texto: string; nominativo?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const nuevo = texto.trim();
  const sinCambios = campo === 'nombre' ? nuevo === persona.nombre && apellido.trim() === persona.apellido : nuevo === actual;

  useEffect(() => {
    if (paso !== 'codigo' || reenviar <= 0) return;
    const t = window.setTimeout(() => setReenviar((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [paso, reenviar]);

  const pedirCodigo = async () => {
    await repo.pedirCambioContacto(nuevo);
    setCodigo('');
    setReenviar(ESPERA_REENVIO);
    setPaso('codigo');
  };

  const intentar = async (accion: () => Promise<void>) => {
    if (ocupado) return;
    setError(null);
    setOcupado(true);
    try {
      await accion();
    } catch (e) {
      // Un código malo se corrige en el mismo paso; lo demás (dato en uso, validación) vuelve al dato.
      if (e instanceof ErrorDatos && e.codigo === 'codigo_invalido') setCodigo('');
      else setPaso('dato');
      setError({ texto: textoErrorCuenta(e, campo), nominativo: e instanceof ErrorDatos && e.codigo === 'datos_nominativos' });
    } finally {
      setOcupado(false);
    }
  };

  const enviar = () => {
    if (!nuevo) return;
    if (sinCambios && paso === 'dato') {
      alCerrar();
      return;
    }
    void intentar(async () => {
      if (pideCodigo && paso === 'dato') return pedirCodigo();
      alGuardar(
        pideCodigo
          ? await repo.confirmarCambioContacto(nuevo, codigo)
          : await repo.actualizarCuenta(campo === 'nombre' ? { nombre: nuevo, apellido: apellido.trim() } : { [campo]: nuevo }),
      );
    });
  };

  const enCodigo = paso === 'codigo';
  const cual = campo === 'celular' ? 'número' : 'correo';
  const conError = error ? { error: error.texto } : {};
  const reloj = `${String(Math.floor(reenviar / 60)).padStart(2, '0')}:${String(reenviar % 60).padStart(2, '0')}`;

  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={enCodigo ? 'Escribe el código' : `Cambia tu ${ROTULOS[campo].toLowerCase()}`}
      className="cw-dialogo--480"
      pie={
        <>
          {enCodigo ? (
            <button
              className="cl-btn cl-btn--secundario"
              type="button"
              onClick={() => {
                setPaso('dato');
                setCodigo('');
                setError(null);
              }}
            >
              Cambiar {cual}
            </button>
          ) : (
            <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
              Cancelar
            </button>
          )}
          <button
            className="cl-btn"
            type="submit"
            form={idFormulario}
            disabled={!nuevo || ocupado || (campo === 'nombre' && !apellido.trim()) || (enCodigo && codigo.length !== 6)}
          >
            {enCodigo ? 'Confirmar' : pideCodigo ? 'Enviar código' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id={idFormulario}
        className="cw-cuenta__editar"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        {enCodigo ? (
          <>
            <p>
              {tipoContacto(nuevo) === 'celular' ? 'Lo enviamos por SMS al ' : 'Lo enviamos al correo '}
              <b>{nuevo}</b>.
            </p>
            <Campo etiqueta="Código de 6 cifras" como="grupo" className="cw-cuenta__codigo" {...conError}>
              <CodigoVerificacion valor={codigo} alCambiar={setCodigo} deshabilitado={ocupado} />
            </Campo>
            {reenviar > 0 ? (
              <p className="cw-apoyo">Reenviar en {reloj}</p>
            ) : (
              <button className="cw-enlace" type="button" disabled={ocupado} onClick={() => void intentar(pedirCodigo)}>
                Reenviar el código
              </button>
            )}
          </>
        ) : campo === 'nombre' ? (
          <>
            <Campo etiqueta="Nombres">
              <Entrada valor={texto} alCambiar={setTexto} autoComplete="given-name" error={Boolean(error)} />
            </Campo>
            <Campo etiqueta="Apellidos" {...conError}>
              <Entrada valor={apellido} alCambiar={setApellido} autoComplete="family-name" />
            </Campo>
            {error?.nominativo && (
              <Link className="cw-enlace" href="/perfil/cuenta/reclamo?tipo=cuenta">
                Abrir un reclamo
              </Link>
            )}
          </>
        ) : pideCodigo ? (
          <>
            <p>Enviamos un código al {cual} nuevo para confirmar que es tuyo.</p>
            <Campo etiqueta={campo === 'celular' ? 'Número nuevo' : 'Correo nuevo'} {...conError}>
              {campo === 'celular' ? (
                <Entrada tipo="telefono" prefijo="+57" placeholder="300 000 0000" autoComplete="tel-national" mono valor={texto} alCambiar={setTexto} />
              ) : (
                <Entrada tipo="correo" placeholder="nombre@correo.com" autoComplete="email" valor={texto} alCambiar={setTexto} />
              )}
            </Campo>
          </>
        ) : (
          <Campo etiqueta={ROTULOS[campo]} {...conError}>
            <Entrada valor={texto} alCambiar={setTexto} autoComplete="off" />
          </Campo>
        )}
      </form>
    </Dialogo>
  );
}
