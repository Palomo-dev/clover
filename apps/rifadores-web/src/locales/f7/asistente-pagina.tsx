'use client';

/**
 * R27 · `/asistente`: tus conversaciones, el hilo y, desde 1024, de qué rifa está hablando y qué puede hacer.
 * `?c=<id>` abre una conversación guardada.
 * `?estado=videos` abre la del video; `?estado=panel-r10`, el panel sobre las pruebas del premio.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorRepositorio, type CharlaAsistente, type DetalleCharlaAsistente } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { MiniaturaPremio, useCelular, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { PanelAsistente } from '@/locales/panel-asistente';
import { AvatarIA, BarraHilo, diaCorto, ErrorPagina, Trio, useAlFinal } from '@/locales/f7m/comun';
import { hoyIso } from '@/locales/f6/historial/datos';
import { useVariante } from '@/locales/variante';
import {
  ChipsAsistente,
  ContextoAsistente,
  DialogosAsistente,
  InicioAsistente,
  MenuAsistente,
  textoPaso,
  PiezaHilo,
  Redactar,
  hiloDe,
  useConversacion,
  useEscena,
  usePreguntaInicial,
  useSoltarArchivo,
  type Escena,
  type Juego,
} from './asistente';

const inicioBarra = <AvatarIA lado={44} />;

/** Cerrar vuelve a donde se abrió; si se entró directo, a Mensajes. */
function useCerrar() {
  const router = useRouter();
  return () => (window.history.length > 1 ? router.back() : router.push('/mensajes'));
}

export function PantallaAsistente() {
  const variante = useVariante();
  const id = useSearchParams().get('c');
  const cerrar = useCerrar();
  const [nueva, setNueva] = useState(0);
  const escena = useEscena();
  const charla = useDatos((r): Promise<DetalleCharlaAsistente | null> => (id ? r.obtenerCharlaAsistente(id).catch((e: unknown) => (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado' ? null : Promise.reject(e))) : Promise.resolve(null)), [id]);
  if (variante === 'panel-r10') return <PanelSobrePruebas />;
  if (escena.estado === 'listo' && charla.estado === 'listo' && variante !== 'cargando') return <Asistente key={`${variante}-${charla.datos?.id ?? ''}-${nueva}`} e={escena.datos} variante={variante} charla={charla.datos} perdida={Boolean(id) && !charla.datos} alNueva={() => setNueva((n) => n + 1)} />;
  return (
    <Marco activo="asistente" sinContenido>
      <Trio
        className="rw-ia"
        panel="centro"
        etiquetaLista="Conversaciones"
        lista={<h2 className="rw-ia-lista__titulo">Conversaciones</h2>}
        etiquetaCentro="Asistente de Clover"
        centro={
          <>
            <BarraHilo cierra alVolver={cerrar} etiquetaVolver="Cerrar el asistente" inicio={inicioBarra} titulo="Asistente de Clover" apoyo="Inteligencia artificial" />
            {escena.estado === 'error' || charla.estado === 'error' ? (
              <ErrorPagina
                nivel={2}
                titulo="No pudimos abrir el asistente"
                texto="Revisa tu conexión y vuelve a intentar."
                escritorio="Tus rifas están bien. Vuelve a intentar."
                alReintentar={() => {
                  if (escena.estado === 'error') escena.recargar();
                  else if (charla.estado === 'error') charla.recargar();
                }}
              />
            ) : (
              <div className="rw-m-bloques" role="status">
                <span className="cl-solo-lector">Cargando el asistente…</span>
                <i className="cl-esqueleto" />
                <i className="cl-esqueleto" />
                <i className="cl-esqueleto" />
              </div>
            )}
          </>
        }
      />
    </Marco>
  );
}

function Asistente({ e, variante, charla, perdida, alNueva }: { e: Escena; variante: string; charla: DetalleCharlaAsistente | null; perdida: boolean; alNueva: () => void }) {
  const router = useRouter();
  const cerrar = useCerrar();
  // La que está abierta se queda guardada: solo se empieza otra.
  const empezar = () => {
    if (charla || variante) router.push('/asistente');
    alNueva();
  };
  const lista = useDatos((r) => r.listarCharlasAsistente(), []);
  const { datos: charlas } = useUltimos(lista);
  const juego: Juego = variante === 'videos' && e.rifa ? 'video' : 'crear';
  const c = useConversacion(e, perdida ? [{ k: 'texto', texto: 'Esa conversación ya no existe. Aquí puedes empezar otra.' }] : hiloDe(variante, e), { juego, alNueva: empezar, alCambiar: lista.recargar, ...(charla ? { charla, alBorrar: () => router.replace('/asistente') } : {}) });
  usePreguntaInicial(variante, e, c);
  const soltar = useSoltarArchivo(c);
  const hilo = useAlFinal(c.items.length * 2 - (c.items.some((x) => x.k === 'espera' || x.k === 'leyendo') ? 1 : 0), useCelular() ? '.rw-ia-piezas > .cl-burbuja--propia' : '.rw-ia-piezas > *');

  return (
    <Marco activo="asistente" sinContenido capas={<DialogosAsistente c={c} />}>
      <Trio
        className="rw-ia"
        panel="centro"
        etiquetaLista="Conversaciones"
        lista={
          <Conversaciones
            charlas={charlas}
            falla={lista.estado === 'error'}
            alReintentar={lista.recargar}
            actual={charla?.id ?? null}
            alEmpezar={empezar}
          />
        }
        etiquetaCentro="Conversación con el asistente"
        centro={
          <>
            <BarraHilo cierra alVolver={cerrar} etiquetaVolver="Cerrar el asistente" nivel={2} inicio={inicioBarra} titulo="Asistente de Clover" apoyo="Inteligencia artificial" acciones={<MenuAsistente c={c} />} />
            <div className={`rw-m-hilo rw-ia-hilo${soltar.soltando ? ' is-soltando' : ''}`} ref={hilo} tabIndex={0} role="region" aria-label="Mensajes con el asistente" {...soltar.props}>
              <ContextoAsistente e={e} juego={juego} />
              {c.items.length ? (
                <div className="rw-ia-piezas" aria-live="polite">
                  <h1 className="cl-solo-lector">Asistente de Clover</h1>
                  {c.items.map((it) => (
                    <PiezaHilo key={it.id} item={it} e={e} c={c} />
                  ))}
                </div>
              ) : (
                <InicioAsistente e={e} c={c} />
              )}
              {soltar.soltando ? <p className="rw-ia-soltar">Suelta el archivo para que el asistente lo lea</p> : null}
            </div>
            <ChipsAsistente e={e} c={c} />
            <Redactar c={c} />
          </>
        }
        etiquetaLado="Qué está viendo el asistente"
        lado={
          <div className="rw-ia-lado">
            {e.general ? null : (
              <>
                <h2>Estoy viendo</h2>
                <Link className="rw-ia-viendo" href={e.creando ? '/crear' : `/rifas/${e.rifa?.id ?? ''}`}>
                  <MiniaturaPremio premio={e.premio} tono="pino" className="rw-ia-viendo__foto" />
                  <b>{e.titulo}</b>
                  <span>{e.creando ? `Crear rifa · paso ${textoPaso(e.paso, e.conPoliza)}` : (e.rifa?.estado ?? '')}</span>
                </Link>
              </>
            )}
            <h2>Qué puedo hacer</h2>
            <ul>
              <li>Decirte qué falta</li>
              <li>Leer tu factura y llenar datos</li>
              <li>Escribir la descripción</li>
              <li>Hacer el guion de un video</li>
              <li>Revisar un texto antes de enviarlo</li>
            </ul>
            <button type="button" className="rw-m-enlace" onClick={() => c.setDialogo('como')}>
              Cómo funciona
            </button>
          </div>
        }
      />
      {c.avisos}
    </Marco>
  );
}

/** Tus conversaciones, la última primero. */
function Conversaciones({ charlas, falla, alReintentar, actual, alEmpezar }: { charlas: readonly CharlaAsistente[] | null; falla: boolean; alReintentar: () => void; actual: string | null; alEmpezar: () => void }) {
  return (
    <>
      <h2 className="rw-ia-lista__titulo">Conversaciones</h2>
      {charlas?.length ? (
        <ul className="rw-m-lista">
          {charlas.map((f) => (
            <li key={f.id}>
              <Link href={`/asistente?c=${encodeURIComponent(f.id)}`} {...(f.id === actual ? { 'aria-current': 'page' as const } : {})}>
                <span>
                  <b>{f.titulo}</b>
                  {f.actividad ? <small>{diaCorto(f.actividad.slice(0, 10), hoyIso())}</small> : null}
                </span>
                <Icono nombre="adelante" tamano={20} />
              </Link>
            </li>
          ))}
        </ul>
      ) : charlas ? (
        <p className="rw-m-apoyo">Aquí quedan tus conversaciones.</p>
      ) : falla ? (
        <p className="rw-m-apoyo" role="alert">
          No pudimos cargarlas.{' '}
          <button type="button" className="rw-m-enlace" onClick={alReintentar}>
            Reintentar
          </button>
        </p>
      ) : (
        <div role="status">
          <span className="cl-solo-lector">Cargando tus conversaciones…</span>
          <i className="cl-esqueleto" />
        </div>
      )}
      <Boton compacto variante="secundario" icono="mas" onClick={alEmpezar}>
        Nueva conversación
      </Boton>
    </>
  );
}

/** El panel como se abre desde las pruebas del premio, con lo que falta. */
function PanelSobrePruebas() {
  const router = useRouter();
  return (
    <Marco activo="crear" titulo="Pruebas del premio" apoyo="Con estos documentos verificamos que el premio es nuevo y es tuyo." capas={<PanelAsistente alCerrar={() => router.push('/crear/evidencias')} ruta="/crear/evidencias" />}>
      {null}
    </Marco>
  );
}
