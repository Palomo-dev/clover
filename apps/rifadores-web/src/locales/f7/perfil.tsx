'use client';

/**
 * R19 · Perfil público (diseno/rweb/f7.md §R19). Formulario a la izquierda y la vista previa
 * de 390 a la derecha, en vivo. La insignia y las cifras las pone Clover: no se editan.
 * El nombre tampoco: sale de la verificación de identidad. La API (`PATCH /rifador/perfil-publico`)
 * edita descripción, ciudad y foto, y rechaza teléfonos y enlaces con un mensaje que se muestra bajo el campo.
 */
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { formatearCantidad, type Rifador } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AvisoBreve, DialogoConfirmar, useSalirSinGuardar, type DatosAviso } from './comun';
import { ConCifras, iniciales } from './texto';
import { MAX_DESCRIPCION, erroresDescripcion } from './logica';
import { InsigniaVerificado } from '@clover/ui-web';

/** Descripción editada de la mesa principal y la de la mesa de errores (diseno/rifa/f7.md, R19). */
const DESCRIPCION_EDITADA =
  'Concesionario de motos en Cali desde 2009. Rifamos motos nuevas, con factura a nuestro nombre, y las entregamos matriculadas en nuestra sede.';
const DESCRIPCION_CON_ERRORES = `${DESCRIPCION_EDITADA} Si tienes dudas sobre una rifa, escríbenos o llámanos al 300 000 0000. Atendemos de lunes a sábados en la sede de Cali y te mostramos las motos que tenemos en exhibición.`;

/** Campo bajo el que va el error de la API: la ciudad si el mensaje la nombra; si no, la descripción. */
type CampoError = 'descripcion' | 'ciudad';
function campoDelError(mensaje: string): CampoError {
  return /ciudad/i.test(mensaje) ? 'ciudad' : 'descripcion';
}

function mesAnio(ym: string): string {
  return `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
}

export function PantallaPerfil() {
  const variante = useVariante();
  const carga = useDatos((r) => r.obtenerRifador(), []);
  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="perfil" migas="Perfil" titulo="Perfil público">
        <Cargando texto="Cargando tu perfil…" filas={5} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'error' || carga.estado === 'error') {
    return (
      <MarcoEscritorio activo="perfil" migas="Perfil" titulo="Perfil público">
        <ErrorCarga titulo="No pudimos cargar tu perfil." reintentar={carga.recargar} />
      </MarcoEscritorio>
    );
  }
  return <FormularioPerfil rifador={carga.datos} variante={variante} />;
}

function FormularioPerfil({ rifador, variante }: { rifador: Rifador; variante: string }) {
  const repo = useRepositorio();
  const videos = useDatos((r) => r.listarVideos(), []);
  const [base, setBase] = useState({ descripcion: rifador.descripcion, ciudad: rifador.ciudad });
  // El nombre no se edita: sale de la verificación de identidad.
  const nombre = rifador.nombre;
  const [descripcion, setDescripcion] = useState(
    variante === 'editando' ? DESCRIPCION_EDITADA : variante === 'errores' ? DESCRIPCION_CON_ERRORES : rifador.descripcion,
  );
  const [ciudad, setCiudad] = useState(rifador.ciudad);
  /** Error que devolvió la API al guardar (teléfonos, enlaces…), con el campo donde se muestra. */
  const [errorApi, setErrorApi] = useState<{ campo: CampoError; texto: string } | null>(null);
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [dialogo, setDialogo] = useState<'insignia' | 'completa' | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [subida, setSubida] = useState<number | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [soltando, setSoltando] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  const errDescripcion = erroresDescripcion(descripcion);
  const conCambios = descripcion !== base.descripcion || ciudad !== base.ciudad;
  const puedeGuardar = conCambios && errDescripcion.length === 0 && !guardando;
  const errApiDescripcion = errorApi?.campo === 'descripcion' ? errorApi.texto : null;
  const errApiCiudad = errorApi?.campo === 'ciudad' ? errorApi.texto : null;
  const salir = useSalirSinGuardar(conCambios);

  const guardar = async () => {
    if (!puedeGuardar) return;
    setGuardando(true);
    setErrorApi(null);
    try {
      await repo.actualizarPerfil({ descripcion, ciudad });
      setBase({ descripcion, ciudad });
      setAviso({ texto: 'Guardamos tu perfil.' });
    } catch (e) {
      const texto = e instanceof Error && e.message ? e.message : 'No pudimos guardar tu perfil. Intenta de nuevo.';
      setErrorApi({ campo: campoDelError(texto), texto });
    } finally {
      setGuardando(false);
    }
  };

  const elegirFoto = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type) || f.size > 10 * 1024 * 1024) {
      setErrorFoto('JPG o PNG hasta 10 MB');
      return;
    }
    setErrorFoto(null);
    setFoto(URL.createObjectURL(f));
    setSubida(0);
  };

  // Subida de la foto simulada (el archivo no sale del navegador).
  useEffect(() => {
    if (subida === null) return;
    if (subida >= 100) {
      const t = setTimeout(() => setSubida(null), 300);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setSubida((s) => (s === null ? null : Math.min(100, s + 8))), 120);
    return () => clearTimeout(t);
  }, [subida]);

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setSoltando(false);
    elegirFoto(e.dataTransfer.files[0]);
  };

  const cerrarAviso = useCallback(() => setAviso(null), []);
  const publicados = videos.estado === 'listo' ? videos.datos.filter((v) => v.estado === 'Publicado').length : 0;
  const vista = (
    <VistaPerfil rifador={rifador} nombre={nombre} descripcion={descripcion} ciudad={ciudad} foto={foto} videos={publicados} />
  );

  return (
    <MarcoEscritorio
      activo="perfil"
      migas="Perfil"
      titulo="Perfil público"
      claseContenido="w7-contenido w7-r19"
      acciones={
        <button className="cl-btn" type="button" disabled={!puedeGuardar} onClick={() => void guardar()}>
          Guardar
        </button>
      }
      capas={
        <>
          {dialogo === 'insignia' ? (
            <Dialogo etiqueta="Cómo se gana la insignia" alCerrar={() => setDialogo(null)}>
              <h2 className="cl-h3">Cómo se gana la insignia</h2>
              <p>
                La insignia de rifador verificado aparece cuando Clover aprueba tu identidad, tus datos bancarios y, si eres empresa, tu certificado de
                existencia. Si alguno vence o se rechaza, la insignia se quita hasta que lo actualices.
              </p>
              <div className="w-dialogo__botones">
                <button className="cl-btn" type="button" onClick={() => setDialogo(null)}>
                  Entendido
                </button>
              </div>
            </Dialogo>
          ) : null}
          {dialogo === 'completa' ? (
            <Dialogo etiqueta="Vista previa · Así te ven los compradores" alCerrar={() => setDialogo(null)} ancho={430} className="r7-completa">
              <div className="r7-completa__banda">
                <span>Vista previa · Así te ven los compradores</span>
                <button className="cl-btn-icono" type="button" aria-label="Cerrar la vista previa" onClick={() => setDialogo(null)}>
                  <Icono nombre="cerrar" tamano={20} />
                </button>
              </div>
              <div className="r7-completa__cuerpo">{vista}</div>
            </Dialogo>
          ) : null}
          {salir.destino ? (
            <DialogoConfirmar
              titulo="¿Salir sin guardar?"
              cancelar="Seguir editando"
              confirmar="Salir sin guardar"
              principalCancela
              alCerrar={salir.quedarse}
              alConfirmar={salir.salir}
            >
              <p>Perderás los cambios en tu perfil.</p>
            </DialogoConfirmar>
          ) : null}
        </>
      }
    >
      <div className="w7-col w7-pila-6">
        <p className="w7-ayuda">Esto es lo que ven los compradores cuando entran a tu perfil desde un video, una rifa o un chat.</p>
        <div className="w7-foto">
          <div
            className={`r7-foto${soltando ? ' is-soltando' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setSoltando(true);
            }}
            onDragLeave={() => setSoltando(false)}
            onDrop={soltar}
          >
            <Avatar foto={foto} nombre={nombre} clase="cl-avatar--l w7-av96" />
            {subida !== null ? (
              <span className="r7-anillo" style={{ ['--valor' as string]: `${subida}%` }} aria-hidden="true" />
            ) : null}
            {soltando ? <span className="r7-foto__soltar">Suelta la imagen aquí</span> : null}
          </div>
          <div className="w7-pila-1">
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => archivo.current?.click()}>
              Cambiar foto
            </button>
            <input
              ref={archivo}
              className="cl-oculto"
              type="file"
              accept="image/jpeg,image/png"
              aria-label="Cambiar foto"
              tabIndex={-1}
              onChange={(e) => elegirFoto(e.target.files?.[0])}
            />
            <p className="w7-pie">Usa tu logo o una foto tuya. Sin dinero, sin menores y sin datos de contacto.</p>
            {errorFoto ? (
              <p className="cl-campo__error" role="alert">
                <Icono nombre="error-circulo" tamano={16} />
                {errorFoto}
              </p>
            ) : (
              <p className="w7-pie">JPG o PNG hasta 10 MB</p>
            )}
            {subida !== null ? (
              <p className="w7-pie" aria-live="polite">
                Subiendo foto… <span className="w7-mono">{subida}</span> %
              </p>
            ) : null}
          </div>
        </div>

        <div className="cl-campo">
          <span className="w7-campo-cabeza">
            <label className="cl-campo__etiqueta" htmlFor="r19-nombre">
              Nombre público
            </label>
            <Icono nombre="candado" tamano={16} etiqueta="No editable" />
          </span>
          <span className="cl-entrada">
            <input id="r19-nombre" value={nombre} readOnly aria-describedby="r19-nombre-ayuda" />
          </span>
          <span className="cl-campo__ayuda" id="r19-nombre-ayuda">
            Tu nombre sale de tu verificación de identidad.
          </span>
        </div>

        <div className={`cl-campo${errDescripcion.length || errApiDescripcion ? ' is-error' : ''}`}>
          <span className="w7-campo-cabeza">
            <label className="cl-campo__etiqueta" htmlFor="r19-descripcion">
              Descripción
            </label>
            <span className={`w7-contador${descripcion.length > MAX_DESCRIPCION ? ' is-error' : ''}`} aria-hidden="true">
              {descripcion.length} / {MAX_DESCRIPCION}
            </span>
          </span>
          <span className="cl-entrada w7-area">
            <textarea
              id="r19-descripcion"
              style={{ height: errDescripcion.length ? 136 : 112 }}
              value={descripcion}
              onChange={(e) => {
                setDescripcion(e.target.value);
                if (errApiDescripcion) setErrorApi(null);
              }}
              aria-invalid={errDescripcion.length || errApiDescripcion ? true : undefined}
              aria-describedby="r19-descripcion-ayuda"
            />
          </span>
          <span id="r19-descripcion-ayuda" className="r7-pila-errores">
            {errDescripcion.length || errApiDescripcion ? (
              <>
                {errDescripcion.map((e) => (
                  <span key={e} className="cl-campo__error">
                    <Icono nombre="error-circulo" tamano={16} />
                    {e}
                  </span>
                ))}
                {errApiDescripcion ? (
                  <span className="cl-campo__error" role="alert">
                    <Icono nombre="error-circulo" tamano={16} />
                    {errApiDescripcion}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="cl-campo__ayuda">Cuenta quién eres y cómo entregas tus premios. No pongas teléfonos, enlaces ni promesas de ganar.</span>
            )}
          </span>
        </div>

        <div className={`cl-campo${errApiCiudad ? ' is-error' : ''}`} style={{ width: 296, maxWidth: '100%' }}>
          <label className="cl-campo__etiqueta" htmlFor="r19-ciudad">
            Ciudad
          </label>
          <span className="cl-entrada">
            <input
              id="r19-ciudad"
              value={ciudad}
              onChange={(e) => {
                setCiudad(e.target.value);
                if (errApiCiudad) setErrorApi(null);
              }}
              aria-invalid={errApiCiudad ? true : undefined}
              aria-describedby="r19-ciudad-ayuda"
            />
          </span>
          {errApiCiudad ? (
            <span className="cl-campo__error" id="r19-ciudad-ayuda" role="alert">
              <Icono nombre="error-circulo" tamano={16} />
              {errApiCiudad}
            </span>
          ) : (
            <span className="cl-campo__ayuda" id="r19-ciudad-ayuda">
              Se muestra junto a tu nombre.
            </span>
          )}
        </div>

        <section className="w7-lopone" aria-label="Lo pone Clover">
          <div className="w7-separa">
            <h2 className="cl-h3">Lo pone Clover</h2>
            <Icono nombre="candado" tamano={20} etiqueta="No editable" />
          </div>
          <div className="w7-pila-2">
            <div className="w7-separa">
              <span className="w7-fila w7-fuerte">
                <InsigniaVerificado tamano={24} decorativo />
                Insignia de rifador verificado
              </span>
              {rifador.verificado ? (
                <span className="cl-etiqueta cl-etiqueta--activa">Activa</span>
              ) : (
                <span className="cl-etiqueta cl-etiqueta--pendiente">Inactiva</span>
              )}
            </div>
            {rifador.verificado ? (
              <p className="w7-pie">
                Clover la pone cuando apruebas la verificación de identidad y la quita si la verificación deja de estar vigente. No la puedes editar ni
                quitar desde aquí.
              </p>
            ) : (
              <>
                <p className="w7-pie">Tu verificación necesita una actualización. La insignia vuelve cuando Clover la apruebe.</p>
                <Link className="w7-enlace" href="/identidad/estado">
                  Actualizar verificación
                </Link>
              </>
            )}
          </div>
          <div>
            <div className="w7-dato-fila">
              <span>Rifas realizadas</span>
              <span>{formatearCantidad(rifador.rifasRealizadas)}</span>
            </div>
            <div className="w7-dato-fila">
              <span>Premios entregados</span>
              <span>{formatearCantidad(rifador.premiosEntregados)}</span>
            </div>
            <div className="w7-dato-fila">
              <span>En Clover desde</span>
              <span>{mesAnio(rifador.enCloverDesde)}</span>
            </div>
          </div>
          <p className="w7-pie">Estas cifras las calcula Clover con tus rifas cerradas y tus actas de entrega.</p>
          <button className="w7-enlace r7-enlace-boton" type="button" onClick={() => setDialogo('insignia')}>
            Cómo se gana la insignia
          </button>
        </section>
      </div>

      <div className="w7-col w7-pila-3">
        <h2 className="cl-h3">Así te ven los compradores</h2>
        <div className="w7-marco390" aria-label="Vista previa del perfil" role="region">
          {vista}
        </div>
        <p className="w7-pie">Vista previa. Los botones no funcionan aquí.</p>
        <button className="w7-enlace r7-enlace-boton" type="button" onClick={() => setDialogo('completa')}>
          Ver a pantalla completa
        </button>
      </div>
      <AvisoBreve aviso={aviso} alCerrar={cerrarAviso} estilo={{ left: 'auto', right: 32, transform: 'none' }} />
    </MarcoEscritorio>
  );
}

function Avatar({ foto, nombre, clase }: { foto: string | null; nombre: string; clase: string }) {
  return (
    <span
      className={`cl-avatar cl-avatar--rifador ${clase}`}
      aria-hidden="true"
      style={foto ? { backgroundImage: `url(${foto})`, backgroundSize: 'cover', backgroundPosition: 'center', color: 'transparent' } : undefined}
    >
      {iniciales(nombre)}
    </span>
  );
}

/** Vista previa de perfil: la cabecera de C19 con los valores del formulario, sin acciones. */
function VistaPerfil({
  rifador,
  nombre,
  descripcion,
  ciudad,
  foto,
  videos,
}: {
  rifador: Rifador;
  nombre: string;
  descripcion: string;
  ciudad: string;
  foto: string | null;
  videos: number;
}): ReactNode {
  return (
    <div className="w7-c19" inert>
      <div className="w7-c19__cabeza">
        <Avatar foto={foto} nombre={nombre} clase="w7-av64" />
        <div className="w7-pila-1" style={{ minWidth: 0 }}>
          <p className="cl-h3">{nombre}</p>
          {rifador.verificado ? (
            <span className="w7-verificado">
              <InsigniaVerificado tamano={16} decorativo />
              Rifador verificado
            </span>
          ) : null}
        </div>
      </div>
      <p className="w7-pie">
        {ciudad} · En Clover desde <span className="w7-mono">{mesAnio(rifador.enCloverDesde)}</span>
      </p>
      <div className="w7-c19__cifras">
        <div>
          {/* `null`: la capa social aún no existe en la API. Se muestra «—», nunca 0. */}
          {rifador.seguidores === null ? (
            <b role="img" aria-label="Seguidores: sin dato">
              —
            </b>
          ) : (
            <b>{formatearCantidad(rifador.seguidores)}</b>
          )}
          <span className="w7-pie" aria-hidden={rifador.seguidores === null ? true : undefined}>
            seguidores
          </span>
        </div>
        <div>
          <b>{formatearCantidad(rifador.rifasRealizadas)}</b>
          <span className="w7-pie">rifas realizadas</span>
        </div>
        <div>
          <b>{formatearCantidad(rifador.premiosEntregados)}</b>
          <span className="w7-pie">premios entregados</span>
        </div>
      </div>
      <div>
        <p className="w7-c19__desc">
          <ConCifras texto={descripcion} />
        </p>
        <span className="w7-enlace" style={{ fontSize: 12, lineHeight: '17px' }}>
          Ver más
        </span>
      </div>
      <div className="cl-grupo-botones" style={{ flexWrap: 'nowrap' }}>
        <button className="cl-btn" type="button" style={{ flex: 1 }}>
          <Icono nombre="seguir" tamano={20} />
          Seguir
        </button>
        <button className="cl-btn cl-btn--secundario" type="button" style={{ flex: 1 }}>
          <Icono nombre="mensajes" tamano={20} />
          Escribirle
        </button>
      </div>
      <nav className="cl-pestanas" role="tablist" aria-label="Secciones del perfil">
        <button type="button" role="tab" aria-selected="true">
          Videos
        </button>
        <button type="button" role="tab" aria-selected="false">
          Rifas activas
        </button>
        <button type="button" role="tab" aria-selected="false">
          Rifas pasadas
        </button>
        <button type="button" role="tab" aria-selected="false">
          Premios entregados
        </button>
      </nav>
      <div className="w7-c19__videos">
        {Array.from({ length: videos }, (_, i) => (
          <span key={i}>
            <Icono nombre="reproducir" tamano={20} />
          </span>
        ))}
      </div>
    </div>
  );
}
