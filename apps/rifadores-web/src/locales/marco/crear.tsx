'use client';

/**
 * «¿Qué quieres crear?»: una rifa, un regalo o un video. Lo abre el botón Crear del menú y de las barras.
 * Con un borrador guardado, ofrece seguirlo; sin cupo en el mes, avisa y deja preparar el borrador.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatearCantidad, formatearFecha, type BorradorRifa } from '@clover/datos-rifadores';
import { Boton, Icono, TextoApp } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '../kit/dialogo';
import { MiniaturaPremio } from '../kit/miniatura';
import { avanceDeBorrador, PASOS } from '@/locales/f5/pasos';
import type { DatosMenu } from './navegacion';
import { PortadaPremio } from '@/locales/kit/miniatura';

export const RUTAS_CREAR = PASOS.map((p) => p.ruta);

/**
 * Ruta del paso en que quedó el borrador. `sigue` le dice al asistente que la persona ya eligió aquí,
 * para que no le vuelva a preguntar por el borrador o por el cupo.
 */
export const rutaDeBorrador = (b: BorradorRifa) => avanceDeBorrador(b).ruta;

export function DialogoCrear({ abierto, alCerrar, cupo }: { abierto: boolean; alCerrar: () => void; cupo?: DatosMenu['cupo'] | undefined }) {
  // Se monta al abrir, para leer el borrador y el cupo de ese momento.
  return abierto ? <Crear alCerrar={alCerrar} cupoFijo={cupo} /> : null;
}

function Crear({ alCerrar, cupoFijo }: { alCerrar: () => void; cupoFijo: DatosMenu['cupo'] | undefined }) {
  const datos = useDatos(async (r) => {
    const [borrador, inicio] = await Promise.all([r.obtenerBorrador(), r.obtenerInicio()]);
    return { borrador, cupo: inicio.cupo };
  }, []);
  const router = useRouter();
  const repo = useRepositorio();
  const [vista, setVista] = useState<'elegir' | 'sin-cupo' | 'otra' | 'regalo'>('elegir');
  const [borrando, setBorrando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const borrador: BorradorRifa | null = datos.estado === 'listo' ? datos.datos.borrador : null;
  const cupo = cupoFijo ?? (datos.estado === 'listo' ? datos.datos.cupo : null);
  const nombre = borrador?.premio.nombre?.trim() || 'tu rifa';

  const ir = (ruta: string) => {
    alCerrar();
    router.push(ruta);
  };

  if (vista === 'sin-cupo' && cupo) {
    return (
      <Dialogo
        key="sin-cupo"
        abierto
        alCerrar={alCerrar}
        titulo={`Ya creaste ${cupo.maximo} ${cupo.maximo === 1 ? 'rifa' : 'rifas'} en ${cupo.mes}`}
        pie={
          <>
            <Boton variante="secundario" onClick={alCerrar}>
              Entendido
            </Boton>
            <Boton variante="compra" onClick={() => ir(borrador ? rutaDeBorrador(borrador) : '/crear/premio?sigue=1')}>
              Preparar un borrador
            </Boton>
          </>
        }
      >
        <p>{cupo.proximaFecha ? `Podrás enviar otra desde el ${formatearFecha(cupo.proximaFecha)}. ` : ''}Mientras tanto, déjala lista como borrador.</p>
      </Dialogo>
    );
  }

  if (vista === 'otra' && borrador) {
    return (
      <Dialogo
        key="otra"
        abierto
        alCerrar={alCerrar}
        titulo="¿Empezar otra rifa?"
        pie={
          <>
            <Boton variante="secundario" onClick={() => ir(rutaDeBorrador(borrador))}>
              Seguir con el borrador
            </Boton>
            <Boton
              variante="destructivo"
              cargando={borrando}
              onClick={async () => {
                setBorrando(true);
                setFallo(false);
                try {
                  await repo.descartarBorrador();
                  ir('/crear/premio?sigue=1');
                } catch {
                  setBorrando(false);
                  setFallo(true);
                }
              }}
            >
              Borrar y empezar
            </Boton>
          </>
        }
      >
        <p>Se borra el borrador de «{nombre}». No se puede recuperar.</p>
        {fallo ? (
          <p className="rw-crear__fallo" role="alert">
            <Icono nombre="alerta" tamano={20} />
            No pudimos borrar el borrador. Intenta de nuevo.
          </p>
        ) : null}
      </Dialogo>
    );
  }

  if (vista === 'regalo') return <EnCualRifa alCerrar={alCerrar} />;

  const elegirRifa = () => {
    if (cupo && cupo.usadas >= cupo.maximo) setVista('sin-cupo');
    else if (borrador) setVista('otra');
    else ir('/crear/premio?sigue=1');
  };

  return (
    <Dialogo key="elegir" abierto alCerrar={alCerrar} titulo="¿Qué quieres crear?" ancho={600}>
      {borrador ? (
        <div className="rw-crear__borrador">
          <span className="rw-crear__foto">
            <PortadaPremio premio={borrador.premio} ancho={320} proporcion="1:1" tamanoIcono={24} />
          </span>
          <div>
            <b>{borrador.premio.nombre?.trim() || 'Tu rifa sin nombre'}</b>
            <p>
              Quedó en el paso {avanceDeBorrador(borrador).numero} de {avanceDeBorrador(borrador).total}
            </p>
          </div>
          <Boton onClick={() => ir(rutaDeBorrador(borrador))}>Seguir con el borrador</Boton>
        </div>
      ) : null}
      {datos.estado === 'error' ? (
        <div className="rw-crear__error" role="alert">
          <Icono nombre="sin-red" tamano={24} />
          <div>
            <b>No pudimos revisar tu cupo</b>
            <p>Intenta de nuevo para crear una rifa.</p>
          </div>
          <Boton compacto onClick={datos.recargar}>
            Reintentar
          </Boton>
        </div>
      ) : null}
      <div className="rw-crear__opciones">
        {datos.estado === 'error' ? null : (
          <button type="button" className="rw-crear__opcion rw-crear__opcion--rifa" onClick={elegirRifa} disabled={datos.estado === 'cargando'}>
            <Dibujo icono="rifas" />
            <b><TextoApp>{borrador ? 'Otra rifa' : 'Una rifa'}</TextoApp></b>
            <span><TextoApp>Clover revisa el premio antes de publicarla.</TextoApp></span>
          </button>
        )}
        <button type="button" className="rw-crear__opcion" onClick={() => setVista('regalo')}>
          <Dibujo icono="regalo" />
          <b><TextoApp>Un regalo</TextoApp></b>
          <span><TextoApp>Para quienes ya compraron en una de tus rifas.</TextoApp></span>
        </button>
        <Link className="rw-crear__opcion" href="/videos/nuevo" onClick={alCerrar}>
          <Dibujo icono="video" />
          <b><TextoApp>Un video</TextoApp></b>
          <span><TextoApp>Muestra tu premio en Descubrir.</TextoApp></span>
        </Link>
      </div>
    </Dialogo>
  );
}

/** Las rifas donde cabe un regalo: en venta y con compradores. */
function EnCualRifa({ alCerrar }: { alCerrar: () => void }) {
  const datos = useDatos(async (r) => {
    const enVenta = (await r.listarRifas()).filter((x) => x.estado === 'En venta' && x.vendidos > 0);
    return Promise.all(enVenta.map(async (rifa) => ({ rifa, de: await r.obtenerRegalos(rifa.id) })));
  }, []);
  const filas = datos.estado === 'listo' ? datos.datos.filter(({ de }) => de.participan > 0) : [];
  return (
    <Dialogo key="regalo" abierto alCerrar={alCerrar} titulo="¿En cuál rifa?">
      <p className="rw-crear__apoyo">Solo salen las que están en venta y ya tienen compradores.</p>
      {datos.estado === 'cargando' ? (
        <div className="rw-crear__rifas" role="status" aria-label="Cargando tus rifas">
          <span className="cl-esqueleto" />
          <span className="cl-esqueleto" />
        </div>
      ) : datos.estado === 'error' ? (
        <div className="rw-crear__error" role="alert">
          <Icono nombre="sin-red" tamano={24} />
          <div>
            <b>No pudimos cargar tus rifas</b>
            <p>Revisa tu conexión.</p>
          </div>
          <Boton compacto onClick={datos.recargar}>
            Reintentar
          </Boton>
        </div>
      ) : filas.length ? (
        <ul className="rw-crear__rifas">
          {filas.map(({ rifa, de }) => (
            <li key={rifa.id}>
              <Link href={`/rifas/${encodeURIComponent(rifa.id)}/regalos${de.puedeCrear ? '/nuevo' : ''}`} onClick={alCerrar}>
                <MiniaturaPremio premio={rifa.premio} tono="menta" />
                <span>
                  <b>{rifa.titulo}</b>
                  <small>
                    {formatearCantidad(de.participan)} {de.participan === 1 ? 'comprador' : 'compradores'} · {de.usadas} de {de.maximo} rondas
                  </small>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rw-crear__apoyo">Todavía no tienes una rifa en venta con compradores.</p>
      )}
    </Dialogo>
  );
}

function Dibujo({ icono }: { icono: NombreIcono }) {
  return (
    <span className="rw-crear__icono">
      <Icono nombre={icono} tamano={32} />
    </span>
  );
}
