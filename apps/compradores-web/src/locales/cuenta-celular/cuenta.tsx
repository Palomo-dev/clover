'use client';

/**
 * Cuenta y soporte en celular (pantalla C16 de la app): tus datos, notificaciones, idioma, control, ayuda, legal y
 * salir. El alias y la ciudad de la cuenta se cambian en Editar perfil, como en la app.
 * Lo propio de la web: el permiso es el del navegador, y eliminar la cuenta también se abre con su enlace.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorDatos, PERIODO, cantidad, diaSinAno, fecha, nombreIdioma, nombrePais, pesos, premioRecibido, rangoPausas, type Comprador, type EstadoRegistro, type PreferenciasNotificacion } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Campo, CodigoVerificacion, Entrada } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useIngresoCelular } from '@/datos/ingreso-celular';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { useIdiomaApp, usePaisApp } from '@/idiomas';
import { avisarAlLlegar } from '@/locales';
import { useLugar } from '../compra2026/ciudad';
import { DialogoLugar } from '../compra2026/lugar';
import { useDatosCuenta, type DatosDeCuenta } from '../f2/cuenta-marco';
import { navegarCompleto } from '../f2/piezas';
import { avisar } from '../f3/comunes';
import { AvisoLinea, Boton, Confirma, Enlace, Esperando, Fila, FilaInterruptor, Grupo, Hoja, MarcoApp, NoCargo, Seccion } from './piezas';

type Permiso = 'concedido' | 'sin_pedir' | 'negado';

const INTERRUPTORES: { clave: keyof PreferenciasNotificacion; icono: NombreIcono; texto: string; fijo?: boolean }[] = [
  { clave: 'resultados', icono: 'ganador', texto: 'Resultados de mis boletos', fijo: true },
  { clave: 'pasosPremio', icono: 'premio', texto: 'Premios y entregas', fijo: true },
  { clave: 'recordatorios', icono: 'fecha', texto: 'Recordatorio el día del sorteo' },
  { clave: 'mensajes', icono: 'mensajes', texto: 'Mensajes' },
  { clave: 'canales', icono: 'notificaciones', texto: 'Rifas nuevas de quienes sigo' },
  { clave: 'novedades', icono: 'guardar', texto: 'Rifas nuevas según tus intereses' },
  { clave: 'correo', icono: 'correo', texto: 'Recibirlas también por correo' },
];

function permisoNavegador(): Permiso {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'negado';
  const p = window.Notification.permission;
  return p === 'granted' ? 'concedido' : p === 'denied' ? 'negado' : 'sin_pedir';
}

export function detalleRegistro(r: EstadoRegistro | null): string | undefined {
  if (!r) return undefined;
  if (!r.completo) return 'Complétalos antes de tu primera compra';
  if (r.requiereConfirmacion) return 'Confirma si siguen iguales';
  return r.confirmadoEn ? `Actualizados el ${fecha(r.confirmadoEn)}` : 'Completos';
}

/** Por qué todavía no se puede eliminar la cuenta; `null` si no hay nada pendiente. */
export function motivoParaNoEliminar({ boletos, premios }: Pick<DatosDeCuenta, 'boletos' | 'premios'>): string | null {
  const activos = boletos.filter((b) => b.boleto.estado === 'en_venta' || b.boleto.estado === 'sorteo_pendiente').length;
  const porReclamar = premios.filter((r) => !premioRecibido(r)).length;
  const partes = [
    activos > 0 ? `${cantidad(activos, 'boleto')} con sorteo pendiente` : null,
    porReclamar > 0 ? (porReclamar === 1 ? 'un premio por reclamar' : `${porReclamar} premios por reclamar`) : null,
  ].filter(Boolean);
  return partes.length ? `Tienes ${partes.join(' y ')}. Tus boletos están a tu nombre y necesitamos tu cuenta para avisarte y entregarte lo que ganes.` : null;
}

/** `eliminar`: la página `/perfil/cuenta/eliminar`, que en la app es un diálogo de esta misma pantalla. */
export function CuentaCelular({ eliminar }: { eliminar?: boolean }) {
  const consulta = useDatosCuenta();
  return (
    <MarcoApp titulo="Cuenta y soporte" atras="/perfil" pestanas pie className="cc-pagina--holgada">
      {consulta.estado === 'listo' ? (
        <Contenido datos={consulta.datos} {...(eliminar ? { eliminar } : {})} />
      ) : consulta.estado === 'error' ? (
        <NoCargo titulo="No pudimos cargar tu cuenta" texto="Intenta de nuevo en un momento." alReintentar={consulta.recargar} />
      ) : (
        <Esperando etiqueta="Cargando tu cuenta" altos={[48, 48, 48, 48, 48, 48, 48, 48]} />
      )}
    </MarcoApp>
  );
}

type Encima = null | 'sesion' | 'lugar' | 'celular' | 'correo' | 'eliminar' | { bloqueada: string };

function Contenido({ datos, eliminar }: { datos: DatosDeCuenta; eliminar?: boolean }) {
  const { salir, refrescar } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const { cuenta } = datos;
  const { control } = useControl();
  const { ciudad } = useLugar();
  const idioma = useIdiomaApp();
  const pais = usePaisApp();
  const conCelular = useIngresoCelular();
  const registro = useConsulta((r) => r.estadoRegistro().catch(() => null), []);
  // La persona como quedó después del último cambio.
  const [c, setPersona] = useState<Comprador>(cuenta.comprador);
  const alEliminar = (): Encima => {
    const motivo = motivoParaNoEliminar(datos);
    return motivo ? { bloqueada: motivo } : 'eliminar';
  };
  const pedido = params.get('dialogo');
  const [encima, setEncima] = useState<Encima>(() => (eliminar || pedido === 'eliminar' ? alEliminar() : pedido === 'cerrar' ? 'sesion' : null));
  const [saliendo, setSaliendo] = useState(false);
  const cerrar = () => {
    setEncima(null);
    if (eliminar) router.replace('/perfil/cuenta');
  };
  const detalle = registro.estado === 'listo' ? detalleRegistro(registro.datos) : undefined;
  const reclamos = cuenta.reclamos.length;
  const limites = control?.limites ?? [];

  return (
    <>
      <Seccion titulo="Tus datos">
        <Grupo>
          <Fila icono="perfil" titulo={`${c.nombre} ${c.apellido}`.trim()} detalle={`C.C. terminada en ${c.documentoTerminaEn}`} />
          {conCelular && (
            <Fila
              icono="celular"
              titulo="Celular"
              detalle={c.celular || (c.celularPorConfirmar ? `${c.celularPorConfirmar} · Por confirmar` : 'Sin agregar')}
              derecha={
                <Enlace etiqueta="Cambiar celular" alTocar={() => setEncima('celular')}>
                  {c.celular ? 'Cambiar' : c.celularPorConfirmar ? 'Confirmar' : 'Agregar'}
                </Enlace>
              }
            />
          )}
          <Fila
            icono="correo"
            titulo="Correo"
            detalle={c.correo || 'Sin agregar'}
            derecha={
              <Enlace etiqueta="Cambiar correo" alTocar={() => setEncima('correo')}>
                {c.correo ? 'Cambiar' : 'Agregar'}
              </Enlace>
            }
          />
          <Fila icono="documento" titulo="Datos de registro" {...(detalle ? { detalle } : {})} href="/perfil/registro" />
        </Grupo>
        <p className="cc-pie cc-suave">Tu documento no se cambia porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.</p>
      </Seccion>

      <Notificaciones inicial={cuenta.notificaciones} forzado={params.get('permiso')} />

      <Seccion titulo="Idioma y país">
        <Grupo>
          <Fila icono="ubicacion" titulo={nombreIdioma(idioma)} detalle={pais === 'CO' ? 'Colombia · pesos colombianos' : nombrePais(pais)} href="/perfil/idioma" />
          <Fila icono="ubicacion" titulo={ciudad ? `${ciudad.nombre}, ${ciudad.departamento}` : 'Elige tu ciudad'} detalle="Donde ves rifas" alTocar={() => setEncima('lugar')} hoja />
        </Grupo>
      </Seccion>

      <Seccion titulo="Tu control">
        <Grupo>
          <Fila icono="reloj" titulo="Límites de gasto" detalle={limites.length ? limites.map((l) => `${pesos(l.valor, l.moneda)} por ${PERIODO[l.periodo].nombre}`).join(' · ') : 'Por día, semana o mes'} href="/perfil/control" />
          <Fila
            icono="pausa"
            titulo={control?.estado === 'pausa' ? 'Estás en pausa' : 'Tomar una pausa'}
            detalle={control?.pausa ? `Hasta el ${diaSinAno(control.pausa.hasta)}` : control ? rangoPausas(control.opciones) : 'De 24 horas a 30 días'}
            href={control && control.estado !== 'libre' ? '/perfil/control' : '/perfil/control?abrir=pausa'}
          />
          <Fila icono="bloquear" titulo="Autoexclusión" detalle={control?.estado === 'autoexclusion' ? 'Activa' : '6 meses o más'} href={control?.estado === 'autoexclusion' ? '/perfil/control' : '/perfil/control/autoexclusion'} />
        </Grupo>
      </Seccion>

      <Seccion titulo="Ayuda" id="ayuda">
        <Grupo>
          <Fila icono="asistente" titulo="Preguntarle al Asistente" detalle="Responde a cualquier hora" href="/mensajes/asistente" />
          <Fila icono="preguntar" titulo="Preguntas frecuentes" href="/perfil/cuenta/preguntas" />
          <Fila icono="reportar" titulo="Abrir un reclamo" detalle="Pagos, boletos, premios o rifadores" href="/perfil/cuenta/reclamo" />
          <Fila icono="documento" titulo="Mis reclamos" detalle={reclamos ? `${reclamos} en total` : 'No tienes reclamos'} href="/perfil/cuenta/reclamos" />
          <Fila icono="qr" titulo="Verificar un boleto" href="/verificar" />
        </Grupo>
      </Seccion>

      <Seccion titulo="Legal">
        <Grupo>
          <Fila icono="documento" titulo="Términos y condiciones" href="/perfil/cuenta/terminos" />
          <Fila icono="candado" titulo="Tratamiento de datos" documento={{ ejemplo: '/ejemplo/tratamiento-de-datos.pdf', api: '/legales/politica-datos.pdf' }} id="datos" />
          <Fila icono="autorizacion" titulo="Autorizaciones que diste" documento={{ ejemplo: '/ejemplo/autorizaciones.pdf', api: '/cuenta/autorizaciones.pdf' }} />
          <Fila icono="ojo" titulo="Privacidad de tu perfil" href="/perfil/privacidad" />
        </Grupo>
      </Seccion>

      <div className="cc-salida">
        <Boton variante="secundario" icono="salir" alTocar={() => setEncima('sesion')}>
          Cerrar sesión
        </Boton>
        <Enlace centrado peligro alTocar={() => setEncima(alEliminar())}>
          Eliminar mi cuenta
        </Enlace>
      </div>

      <DialogoLugar abierto={encima === 'lugar'} alCerrar={cerrar} />
      {(encima === 'celular' || encima === 'correo') && (
        <HojaContacto
          cual={encima}
          porConfirmar={c.celularPorConfirmar ?? ''}
          alCerrar={cerrar}
          alListo={(nueva) => {
            setPersona(nueva);
            cerrar();
            avisar('Guardamos el cambio.');
            // La cabecera y el perfil leen la sesión: se actualiza con el dato nuevo.
            void refrescar();
          }}
        />
      )}
      {encima === 'sesion' && (
        <Confirma
          titulo="¿Cerrar sesión?"
          texto="Tus boletos siguen a tu nombre. Para verlos, vuelves a ingresar con tu celular o tu correo."
          alCerrar={cerrar}
          confirmar={{
            texto: 'Cerrar sesión',
            cargando: saliendo,
            alTocar: () => {
              setSaliendo(true);
              void salir().then(() => router.push('/descubrir'));
            },
          }}
          cancelar={{ texto: 'Cancelar' }}
        />
      )}
      {encima !== null && typeof encima === 'object' && (
        <Confirma titulo="Todavía no puedes eliminar tu cuenta" texto={encima.bloqueada} alCerrar={cerrar} confirmar={{ texto: 'Entendido', alTocar: cerrar }} cancelar={{ texto: 'Abrir un reclamo', href: '/perfil/cuenta/reclamo?tipo=cuenta' }} />
      )}
      {encima === 'eliminar' && <Eliminar alCerrar={cerrar} alBloquear={(bloqueada) => setEncima({ bloqueada })} />}
    </>
  );
}

/* ---------- Notificaciones ---------- */

function Notificaciones({ inicial, forzado }: { inicial: PreferenciasNotificacion; forzado: string | null }) {
  const repo = useRepositorio();
  const [prefs, setPrefs] = useState(inicial);
  const [permiso, setPermiso] = useState<Permiso | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setPermiso(forzado === 'sin_pedir' || forzado === 'negado' ? forzado : permisoNavegador()), 0);
    return () => window.clearTimeout(t);
  }, [forzado]);
  const pedir = async () => {
    if (!('Notification' in window)) return setPermiso('negado');
    const r = await window.Notification.requestPermission();
    setPermiso(r === 'granted' ? 'concedido' : r === 'denied' ? 'negado' : 'sin_pedir');
  };
  const cambiar = async (clave: keyof PreferenciasNotificacion, valor: boolean) => {
    const nuevas = { ...prefs, [clave]: valor, resultados: true, pasosPremio: true };
    setPrefs(nuevas);
    try {
      await repo.guardarNotificaciones(nuevas);
      avisar('Guardamos el cambio.');
    } catch {
      setPrefs(prefs);
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'error');
    }
  };
  const negado = permiso === 'negado';
  return (
    <Seccion titulo="Notificaciones" id="notificaciones">
      {negado && <AvisoLinea accion={<Enlace alTocar={() => void pedir()}>Intentar de nuevo</Enlace>}>Están apagadas en este navegador. Permítelas en sus ajustes: sin ellas no te podemos avisar si ganas.</AvisoLinea>}
      <Grupo>
        {!negado && (
          <Fila
            icono="notificaciones"
            titulo="En este navegador"
            detalle={permiso === 'concedido' ? 'Activadas' : permiso === 'sin_pedir' ? 'Todavía sin activar' : 'Revisando'}
            derecha={
              permiso === 'sin_pedir' ? (
                <Boton compacto variante="secundario" etiqueta="Activar las notificaciones en este navegador" alTocar={() => void pedir()}>
                  Activar
                </Boton>
              ) : null
            }
          />
        )}
        {INTERRUPTORES.map((i) => (
          <FilaInterruptor
            key={i.clave}
            icono={i.icono}
            titulo={i.texto}
            {...(i.fijo ? { detalle: 'Siempre activo' } : {})}
            activo={i.fijo ? true : prefs[i.clave]}
            deshabilitado={Boolean(i.fijo) || (negado && i.clave !== 'correo')}
            alCambiar={(v) => void cambiar(i.clave, v)}
          />
        ))}
      </Grupo>
    </Seccion>
  );
}

/* ---------- Cambiar el celular o el correo ---------- */

const ESPERA = 60;

function textoError(e: unknown, cual: 'celular' | 'correo'): string {
  const codigo = e instanceof ErrorDatos ? e.codigo : null;
  const suyo = e instanceof ErrorDatos && e.message && e.message !== codigo ? e.message : null;
  if (codigo === 'destino_en_uso') return `Ese ${cual} ya es de otra cuenta. Usa otro o ingresa con esa cuenta.`;
  if (codigo === 'codigo_invalido') return suyo ?? 'El código no es correcto. Revísalo e intenta de nuevo.';
  if (codigo === 'sin_conexion') return 'No pudimos guardar el cambio. Revisa tu conexión e intenta de nuevo.';
  return suyo ?? 'No pudimos guardar el cambio. Intenta de nuevo.';
}

/** El dato nuevo y el código que le llega a ese dato. */
function HojaContacto({ cual, porConfirmar, alCerrar, alListo }: { cual: 'celular' | 'correo'; porConfirmar: string; alCerrar: () => void; alListo: (persona: Comprador) => void }) {
  const repo = useRepositorio();
  const celular = cual === 'celular';
  const [nuevo, setNuevo] = useState(celular ? porConfirmar : '');
  const [codigo, setCodigo] = useState('');
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const [restante, setRestante] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!enviadoA || restante <= 0) return;
    const t = window.setTimeout(() => setRestante((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [enviadoA, restante]);

  const alDato = () => {
    setEnviadoA(null);
    setCodigo('');
    setError(null);
  };
  const intentar = async (accion: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      // Un código malo se corrige ahí mismo; lo demás vuelve al dato.
      if (e instanceof ErrorDatos && e.codigo === 'codigo_invalido') setCodigo('');
      else if (!(e instanceof ErrorDatos && e.codigo === 'sin_conexion')) alDato();
      setError(textoError(e, cual));
    } finally {
      setOcupado(false);
    }
  };
  const enviar = () =>
    void intentar(async () => {
      const r = await repo.pedirCambioContacto(nuevo.trim());
      setCodigo('');
      setRestante(ESPERA);
      setEnviadoA(r.enviadoA);
    });
  const confirmar = (cifras: string) => void intentar(async () => alListo(await repo.confirmarCambioContacto(nuevo.trim(), cifras)));
  const conError = error ? { error } : {};

  return (
    <Hoja
      titulo={enviadoA ? 'Escribe el código' : celular ? 'Cambia tu celular' : 'Cambia tu correo'}
      alCerrar={alCerrar}
      acciones={
        enviadoA ? (
          <Boton cargando={ocupado} deshabilitado={codigo.length !== 6} alTocar={() => confirmar(codigo)}>
            Confirmar
          </Boton>
        ) : (
          <Boton cargando={ocupado} deshabilitado={!nuevo.trim()} alTocar={enviar}>
            Enviar código
          </Boton>
        )
      }
    >
      {enviadoA ? (
        <div className="cc-codigo">
          <p className="cc-suave">{celular ? `Lo enviamos por SMS al ${enviadoA}.` : `Lo enviamos al correo ${enviadoA}.`}</p>
          <Campo etiqueta="Código de 6 cifras" como="grupo" {...conError}>
            <CodigoVerificacion
              valor={codigo}
              deshabilitado={ocupado}
              alCambiar={(v) => {
                setCodigo(v);
                setError(null);
                if (v.length === 6 && v !== codigo) confirmar(v);
              }}
            />
          </Campo>
          {restante > 0 ? <p className="cc-suave">Reenviar en 00:{String(restante).padStart(2, '0')}</p> : <Enlace alTocar={enviar}>Reenviar código</Enlace>}
          <Enlace alTocar={alDato}>{celular ? 'Cambiar número' : 'Cambiar correo'}</Enlace>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (nuevo.trim()) enviar();
          }}
        >
          <Campo etiqueta={celular ? 'Número nuevo' : 'Correo nuevo'} ayuda="Le enviamos un código para confirmar que es tuyo." {...conError}>
            <Entrada
              {...(celular ? { tipo: 'telefono' as const, prefijo: '+57', placeholder: '300 000 0000', autoComplete: 'tel-national' } : { tipo: 'correo' as const, placeholder: 'nombre@correo.com', autoComplete: 'email' })}
              valor={nuevo}
              alCambiar={(v) => {
                setNuevo(v);
                setError(null);
              }}
            />
          </Campo>
        </form>
      )}
    </Hoja>
  );
}

/* ---------- Eliminar la cuenta ---------- */

function Eliminar({ alCerrar, alBloquear }: { alCerrar: () => void; alBloquear: (motivo: string) => void }) {
  const repo = useRepositorio();
  const { salir } = useSesion();
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const eliminar = async () => {
    if (eliminando) return;
    if (texto.trim() !== 'ELIMINAR') return setError('Escribe ELIMINAR para confirmar.');
    setEliminando(true);
    try {
      await repo.eliminarCuenta();
      // La API ya cerró la sesión; aquí se olvida en el navegador y se vuelve al inicio con el aviso.
      avisarAlLlegar('Tu cuenta fue eliminada.');
      await salir().catch(() => undefined);
      navegarCompleto('/descubrir');
    } catch (e) {
      const codigo = e instanceof ErrorDatos ? e.codigo : null;
      if (codigo === 'cuenta_con_rifas') alBloquear('No puedes eliminar tu cuenta mientras tengas rifas en curso.');
      else if (codigo === 'cuenta_con_boletos') alBloquear('No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa.');
      else setError('No pudimos eliminar tu cuenta. Intenta de nuevo en un momento.');
    } finally {
      setEliminando(false);
    }
  };
  return (
    <Confirma
      titulo="¿Eliminar tu cuenta?"
      texto="Borramos tu perfil, tus mensajes y tus preferencias. Guardamos las compras y los boletos el tiempo que exige la ley. No se puede deshacer."
      alCerrar={alCerrar}
      confirmar={{ texto: 'Eliminar mi cuenta', peligro: true, cargando: eliminando, alTocar: () => void eliminar() }}
      cancelar={{ texto: 'Cancelar' }}
    >
      <Campo etiqueta="Escribe ELIMINAR para confirmar" {...(error ? { error } : {})}>
        <Entrada
          valor={texto}
          alCambiar={(v) => {
            setTexto(v);
            setError(null);
          }}
          autoComplete="off"
          autoCapitalize="characters"
        />
      </Campo>
    </Confirma>
  );
}
