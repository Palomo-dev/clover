'use client';

/**
 * Perfil: quién eres en Clover y todo lo de tu cuenta en tres grupos. Tableros: Perfil, PerfilPendiente, PerfilCargando y PerfilError.
 * `?estado=`: pendiente, cargando, error.
 */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { formatearCantidad, type Rifador } from '@clover/datos-rifadores';
import { Avatar, Boton, Icono, InsigniaVerificado } from '@clover/ui-web';
import { useMiFoto } from '@/datos/foto-propia';
import { useDatos } from '@/datos/proveedor';
import { Fila, Filas, plural } from '@/locales/f6/piezas-sorteo';
import { Cargando, Encabezado, EsqueletoLista, EstadoCentrado, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { DialogoCerrarSesion } from '@/locales/marco/cerrar-sesion';
import { useIdiomaApp } from '@/idiomas';
import { useVariante } from '@/locales/variante';
import { mesAnio } from './reglas-perfil';

const contar = (n: number, uno: string, varios: string) => `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;

export function ErrorPerfil({ alReintentar, atras }: { alReintentar: () => void; atras?: string }) {
  const celular = useCelular();
  return (
    <Marco activo="perfil" claseContenido="rw-cta" {...(atras ? { celular: { atras }, sinBarra: 'celular' as const } : {})}>
      {celular ? <Encabezado titulo={atras ? 'Tu perfil público' : 'Perfil'} /> : null}
      <EstadoCentrado
        nivel={celular ? 2 : 1}
        {...(celular ? { tono: 'error' as const } : {})}
        icono="sin-red"
        titulo="No pudimos cargar tu perfil"
        texto={celular ? (atras ? 'Los compradores lo siguen viendo igual. Revisa tu conexión y vuelve a intentar.' : 'Revisa tu conexión e intenta de nuevo.') : 'Los compradores lo siguen viendo igual.'}
        acciones={<Boton onClick={alReintentar}>Reintentar</Boton>}
      />
    </Marco>
  );
}

export function CargandoPerfil({ atras }: { atras?: string }) {
  const celular = useCelular();
  if (celular && atras)
    return (
      <Marco activo="perfil" claseContenido="rw-cta" celular={{ atras }} sinBarra="celular">
        <Encabezado titulo="Tu perfil público" apoyo="Es lo que ven los compradores antes de confiar en ti." />
        <Cargando etiqueta="Cargando tu perfil">
          <div className="rw-esq-publico">
            {[52, 84, 56, 140, 56].map((alto, i) => (
              <i key={i} className="cl-esqueleto" style={{ height: alto, ...(alto === 84 ? { width: 84 } : {}) }} />
            ))}
          </div>
        </Cargando>
      </Marco>
    );
  return (
    <Marco activo="perfil" claseContenido="rw-cta" {...(atras ? { celular: { atras } } : {})}>
      <Encabezado titulo={atras ? 'Tu perfil público' : 'Perfil'} className="rw-solo-celular" />
      <Cargando etiqueta="Cargando tu perfil">
        <span className="cl-esqueleto rw-esq-perfil" />
        <div className="rw-tres">
          <EsqueletoLista filas={2} />
          <EsqueletoLista filas={2} />
          <EsqueletoLista filas={4} />
        </div>
      </Cargando>
    </Marco>
  );
}

/** Nombre, insignia, ciudad y antigüedad. La insignia la pone Clover. */
export function Identidad({ rifador, nombre, ciudad, foto, conEstado = true, nivel = 2 }: { rifador: Rifador; nombre?: string; ciudad?: string; foto?: string | undefined; conEstado?: boolean; nivel?: 1 | 2 | 3 }) {
  const guardada = useMiFoto(foto === undefined ? rifador : null);
  const imagen = foto ?? guardada;
  const Titulo = `h${nivel}` as 'h1' | 'h2' | 'h3';
  const donde = ciudad ?? rifador.ciudad;
  return (
    <div className="rw-identidad">
      <Avatar nombre={nombre || rifador.nombre} tamano={72} rifador decorativo {...(imagen ? { imagen } : {})} />
      <div>
        <Titulo>{nombre || rifador.nombre}</Titulo>
        {!conEstado ? null : rifador.verificado ? (
          <p className="rw-identidad__estado">
            <InsigniaVerificado tamano={16} decorativo />
            Rifador verificado
          </p>
        ) : (
          <p className="rw-identidad__estado">
            <Icono nombre="reloj" tamano={16} />
            Verificación en curso
          </p>
        )}
        <p>
          {donde ? `${donde} · ` : ''}En Clover desde {mesAnio(rifador.enCloverDesde)}
        </p>
      </div>
    </div>
  );
}

export function PantallaPerfil() {
  const variante = useVariante();
  const carga = useDatos((r) => r.obtenerRifador(), []);
  // Los detalles de las filas son de apoyo: si fallan, la fila sale sin ellos.
  const apoyo = useDatos(async (r) => {
    const [videos, grupos, automaticas] = await Promise.all([r.listarVideos().catch(() => null), r.listarGrupos().catch(() => null), r.contarAutomaticas().catch(() => null)]);
    return { videos, grupos, automaticas };
  }, []);
  const idioma = useIdiomaApp();
  const pais = useDatos(async (r) => {
    const [paises, region] = await Promise.all([r.listarPaises(), r.obtenerPreferenciasRegion()]);
    return paises.find((p) => p.codigo === region.pais)?.nombre;
  }, []);
  const [saliendo, setSaliendo] = useState(false);
  const celular = useCelular();
  const cerrar = useCallback(() => setSaliendo(false), []);

  if (variante === 'error' || carga.estado === 'error') return <ErrorPerfil alReintentar={carga.recargar} />;
  const cargando = variante === 'cargando' || carga.estado === 'cargando';
  if (cargando && !celular) return <CargandoPerfil />;

  const pendiente = variante === 'pendiente';
  // En el celular, mientras carga, las filas ya se pueden tocar: faltan quién eres y los detalles.
  const datos = carga.estado === 'listo' && !cargando ? carga.datos : ({ verificado: true } as Rifador);
  const rifador: Rifador = pendiente ? { ...datos, verificado: false, rifasRealizadas: 0, premiosEntregados: 0 } : datos;
  const { videos, grupos, automaticas } = apoyo.estado === 'listo' ? (pendiente ? { videos: [], grupos: [], automaticas: 0 } : apoyo.datos) : { videos: null, grupos: null, automaticas: null };
  const enRevision = videos?.filter((v) => v.estado === 'En revisión').length ?? 0;
  const cuenta = rifador.cuentaBancaria;
  const verificacion = rifador.verificacion?.estado;
  const observada = verificacion === 'Rechazada';

  return (
    <Marco activo="perfil" claseContenido="rw-cta rw-cta--perfil" capas={<DialogoCerrarSesion abierto={saliendo} alCerrar={cerrar} />}>
      <Encabezado titulo="Perfil" />
      <section className="rw-tu-perfil" aria-label="Quién eres en Clover">
        {cargando ? (
          <div className="rw-esq-identidad" role="status">
            <span className="cl-solo-lector">Cargando tu perfil</span>
            <i className="cl-esqueleto" />
            <div>
              <i className="cl-esqueleto" />
              <i className="cl-esqueleto" />
            </div>
          </div>
        ) : (
          <Identidad rifador={rifador} conEstado={!celular || rifador.verificado} />
        )}
        {/* Como en la app: mientras no estés verificado, aquí va tu verificación. */}
        {celular && !rifador.verificado ? null : (
          <Boton variante="secundario" href="/perfil/vista" comoEnlace={Link}>
            Ver mi perfil público
          </Boton>
        )}
      </section>
      {rifador.verificado ? null : (
        <Filas className="rw-aire-12">
          <Fila
            icono="reloj"
            titulo={observada && !celular ? 'Tu verificación necesita un cambio' : 'Verificación pendiente'}
            detalle={
              celular
                ? observada
                  ? 'Hay algo por corregir'
                  : verificacion === 'En revisión manual'
                    ? 'Te avisamos apenas haya respuesta'
                    : 'Mira qué te falta'
                : observada
                  ? 'Mira qué falta y envíala otra vez'
                  : 'Te respondemos en menos de 1 día hábil'
            }
            href="/identidad/estado"
          />
        </Filas>
      )}
      <div className="rw-tres">
        <section aria-label="Tu perfil">
          <h2 className="rw-h2">Tu perfil</h2>
          <Filas>
            <Fila icono="perfil" titulo="Perfil público" detalle="Foto, nombre y descripción" href="/perfil/publico" />
            <Fila
              icono="video"
              titulo="Mis videos"
              detalle={!rifador.verificado && !(celular && videos?.length) ? 'Podrás subirlos cuando te verifiquemos' : videos ? [contar(videos.length, 'video', 'videos'), enRevision ? `${enRevision} en revisión` : ''].filter(Boolean).join(' · ') : undefined}
              href="/videos"
            />
          </Filas>
        </section>
        <section aria-label="Atención">
          <h2 className="rw-h2">Atención</h2>
          <Filas>
            <Fila
              icono="automatica"
              titulo="Respuestas automáticas"
              detalle={automaticas === null ? (celular ? undefined : 'Lo que Clover contesta por ti') : automaticas ? `Encendidas para ${plural(automaticas, 'rifa', 'rifas')}` : 'Sin configurar'}
              href="/respuestas-automaticas"
            />
            <Fila icono="usuarios" titulo="Grupos" detalle={grupos ? (grupos.length ? contar(grupos.length, 'grupo', 'grupos') : 'Crea el primero') : undefined} href="/mensajes/grupos" />
          </Filas>
        </section>
        <section aria-label="Tu cuenta">
          <h2 className="rw-h2">Tu cuenta</h2>
          <Filas>
            <Fila
              icono="historial"
              titulo="Historial y documentos"
              detalle={rifador.rifasRealizadas ? contar(rifador.rifasRealizadas, 'rifa realizada', 'rifas realizadas') : cargando ? undefined : 'Aún sin rifas terminadas'}
              href="/historial"
            />
            <Fila icono="banco" titulo="Datos bancarios" detalle={cuenta ? `${cuenta.banco} · termina en ${cuenta.terminaEn}` : celular ? undefined : 'Falta tu cuenta'} href="/cuenta/banco" />
            {/* En el celular no hay menú de avatar: a Pagos se llega desde aquí. */}
            {celular ? <Fila icono="finanzas" titulo="Pagos" detalle="Tu plata de cada rifa" href="/pagos" /> : null}
            <Fila icono="notificaciones" titulo="Notificaciones" href="/perfil/notificaciones" />
            <Fila icono="ubicacion" titulo="Idioma y país" detalle={[{ es: 'Español', en: 'English', pt: 'Português' }[idioma], pais.estado === 'listo' ? pais.datos : undefined].filter(Boolean).join(' · ')} href="/cuenta/idioma" />
            <Fila icono="info" titulo="Soporte" href="/historial?seccion=soporte" />
          </Filas>
          <Boton className="rw-aire-20 rw-cta__salir" variante="secundario" bloque onClick={() => setSaliendo(true)}>
            Cerrar sesión
          </Boton>
        </section>
      </div>
    </Marco>
  );
}
