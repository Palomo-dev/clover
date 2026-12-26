'use client';

/**
 * Perfil: quién eres en Clover y todo lo de tu cuenta en tres grupos. Tableros: Perfil, PerfilPendiente, PerfilCargando y PerfilError.
 * `?estado=`: pendiente, cargando, error.
 */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { formatearCantidad, type Rifador } from '@clover/datos-rifadores';
import { Avatar, Boton, Icono, InsigniaVerificado } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Fila, Filas, plural } from '@/locales/f6/piezas-sorteo';
import { Cargando, Encabezado, EsqueletoLista, EstadoCentrado } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { DialogoCerrarSesion } from '@/locales/marco/cerrar-sesion';
import { useIdiomaApp } from '@/idiomas';
import { useVariante } from '@/locales/variante';
import { mesAnio } from './reglas-perfil';

const contar = (n: number, uno: string, varios: string) => `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;

export function ErrorPerfil({ alReintentar, atras }: { alReintentar: () => void; atras?: string }) {
  return (
    <Marco activo="perfil" celular={{ titulo: 'Perfil', ...(atras ? { atras } : {}) }}>
      <EstadoCentrado
        icono="sin-red"
        titulo="No pudimos cargar tu perfil"
        texto="Los compradores lo siguen viendo igual."
        acciones={<Boton onClick={alReintentar}>Reintentar</Boton>}
      />
    </Marco>
  );
}

export function CargandoPerfil({ atras }: { atras?: string }) {
  return (
    <Marco activo="perfil" celular={{ titulo: 'Perfil', ...(atras ? { atras } : {}) }}>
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
  const Titulo = `h${nivel}` as 'h1' | 'h2' | 'h3';
  const donde = ciudad ?? rifador.ciudad;
  return (
    <div className="rw-identidad">
      <Avatar nombre={nombre || rifador.nombre} tamano={72} rifador decorativo {...(foto ? { imagen: foto } : {})} />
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
    const [videos, grupos, rifas] = await Promise.all([r.listarVideos().catch(() => null), r.listarGrupos().catch(() => null), r.listarRifas().catch(() => null)]);
    const enVenta = rifas?.filter((x) => x.estado === 'En venta') ?? [];
    const automaticas = rifas ? (await Promise.all(enVenta.map((x) => r.obtenerAutomaticas(x.id).catch(() => null)))).filter((x) => x?.activa).length : null;
    return { videos, grupos, automaticas };
  }, []);
  const idioma = useIdiomaApp();
  const pais = useDatos(async (r) => {
    const [paises, region] = await Promise.all([r.listarPaises(), r.obtenerPreferenciasRegion()]);
    return paises.find((p) => p.codigo === region.pais)?.nombre;
  }, []);
  const [saliendo, setSaliendo] = useState(false);
  const cerrar = useCallback(() => setSaliendo(false), []);

  if (variante === 'error' || carga.estado === 'error') return <ErrorPerfil alReintentar={carga.recargar} />;
  if (variante === 'cargando' || carga.estado === 'cargando') return <CargandoPerfil />;

  const pendiente = variante === 'pendiente';
  const rifador: Rifador = pendiente ? { ...carga.datos, verificado: false, rifasRealizadas: 0, premiosEntregados: 0 } : carga.datos;
  const { videos, grupos, automaticas } = apoyo.estado === 'listo' ? (pendiente ? { videos: [], grupos: [], automaticas: 0 } : apoyo.datos) : { videos: null, grupos: null, automaticas: null };
  const enRevision = videos?.filter((v) => v.estado === 'En revisión').length ?? 0;
  const cuenta = rifador.cuentaBancaria;
  const observada = rifador.verificacion?.estado === 'Rechazada';

  return (
    <Marco activo="perfil" celular={{ titulo: 'Perfil' }} capas={<DialogoCerrarSesion abierto={saliendo} alCerrar={cerrar} />}>
      <Encabezado titulo="Perfil" soloEscritorio />
      <section className="rw-tu-perfil" aria-label="Quién eres en Clover">
        <Identidad rifador={rifador} />
        <Boton variante="secundario" href="/perfil/vista" comoEnlace={Link}>
          Ver mi perfil público
        </Boton>
      </section>
      {rifador.verificado ? null : (
        <Filas className="rw-aire-12">
          <Fila
            icono="reloj"
            titulo={observada ? 'Tu verificación necesita un cambio' : 'Verificación pendiente'}
            detalle={observada ? 'Mira qué falta y envíala otra vez' : 'Te respondemos en menos de 1 día hábil'}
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
              detalle={!rifador.verificado ? 'Podrás subirlos cuando te verifiquemos' : videos ? [contar(videos.length, 'video', 'videos'), enRevision ? `${enRevision} en revisión` : ''].filter(Boolean).join(' · ') : undefined}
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
              detalle={automaticas === null ? 'Lo que Clover contesta por ti' : automaticas ? `Encendidas para ${plural(automaticas, 'rifa', 'rifas')}` : 'Sin configurar'}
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
              detalle={rifador.rifasRealizadas ? contar(rifador.rifasRealizadas, 'rifa realizada', 'rifas realizadas') : 'Aún sin rifas'}
              href="/historial"
            />
            <Fila icono="banco" titulo="Datos bancarios" detalle={cuenta ? `${cuenta.banco} · termina en ${cuenta.terminaEn}` : 'Falta tu cuenta'} href="/cuenta/banco" />
            <Fila icono="notificaciones" titulo="Notificaciones" href="/perfil/notificaciones" />
            <Fila icono="ubicacion" titulo="Idioma y país" detalle={[{ es: 'Español', en: 'English', pt: 'Português' }[idioma], pais.estado === 'listo' ? pais.datos : undefined].filter(Boolean).join(' · ')} href="/cuenta/idioma" />
            <Fila icono="info" titulo="Soporte" href="/historial?seccion=soporte" />
          </Filas>
          <Boton className="rw-aire-20" variante="secundario" bloque onClick={() => setSaliendo(true)}>
            Cerrar sesión
          </Boton>
        </section>
      </div>
    </Marco>
  );
}
