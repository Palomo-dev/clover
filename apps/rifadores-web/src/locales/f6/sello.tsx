'use client';

/**
 * TR3 · Sello de los boletos de la rifa (amplía R14). Diseño aprobado `diseno/sorteo/` (mesas TR3a normal y TR3b con
 * sellos demorados) y `docs/coljuegos/PLAN-transparencia.md` §1.2. Un solo registro público por ahora (decisión del
 * usuario). Ruta `/rifas/[id]/sello`; `?estado=demorados` muestra la mesa TR3b con sus datos de ejemplo.
 * Todo sale de `obtenerSello` y `reporteSellos`; sin datos del sello (la API para cuentas que no son la sembrada), un
 * estado vacío honesto.
 */
import Link from 'next/link';
import { useId, type CSSProperties } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, type Rifa, type SelloBoletos } from '@clover/datos-rifadores';
import { SELLO_MOTO_DEMORADOS } from '@clover/datos-rifadores/ejemplo';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AvisoBreve, copiarTexto, FranjaLegal, migasRifa, useAvisoBreve, useRifaId } from './comunes';

const TITULO = 'Sello de tus boletos';

/** «Mis rifas / Moto Yamaha MT-03 2027 / Sello». */
function migasSello(rifa: Rifa): string {
  return `${migasRifa(rifa)} / Sello`;
}

/** `30/11/2026 · 23:58`. */
function fechaYHora(instante: string): string {
  return `${formatearFecha(instante)} · ${formatearHora(instante)}`;
}

/** Descarga un texto como archivo con un enlace temporal. Devuelve si se pudo. */
export function descargarTexto(nombre: string, texto: string, tipo = 'text/csv;charset=utf-8'): boolean {
  try {
    const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  } catch {
    return false;
  }
}

export function SelloRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<{ rifa: Rifa; sello: SelloBoletos | null }>(async (r) => {
    const [rifa, sello] = await Promise.all([r.obtenerRifa(id), r.obtenerSello(id)]);
    return { rifa, sello };
  }, [id]);

  if (variante === 'error' || datos.estado === 'error') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo={TITULO}>
        <ErrorCarga titulo="No pudimos cargar el sello de tus boletos." texto="Revisa tu conexión." reintentar={datos.recargar} />
      </MarcoEscritorio>
    );
  }
  if (variante === 'cargando' || datos.estado === 'cargando') {
    return (
      <MarcoEscritorio activo="rifas" migas="Mis rifas" titulo={TITULO}>
        <Cargando texto="Cargando el sello…" />
      </MarcoEscritorio>
    );
  }
  const { rifa } = datos.datos;
  const sello = variante === 'demorados' ? SELLO_MOTO_DEMORADOS : datos.datos.sello;
  return (
    <MarcoEscritorio activo="rifas" migas={migasSello(rifa)} titulo={TITULO} sinContenido>
      <FranjaLegal rifa={rifa} />
      <main className="w6-contenido r6-contenido r6-tr-contenido">
        <Link className="w6-m-atras r6-movil r6-tr-atras" href={`/rifas/${encodeURIComponent(rifa.id)}`}>
          <Icono nombre="atras" tamano={20} />
          Volver a la rifa
        </Link>
        {sello ? <Sello rifa={rifa} sello={sello} /> : <SinSello rifa={rifa} />}
      </main>
    </MarcoEscritorio>
  );
}

function SinSello({ rifa }: { rifa: Rifa }) {
  return (
    <div className="r6-tr r6-tr--lectura">
      <section className="w6-tarjeta w-pila-2" aria-label={TITULO} role="status">
        <p className="cl-rotulo">{rifa.titulo}</p>
        <h2 className="w6-h3">Todavía no hay datos del sello</h2>
        <p>Cada boleto que vendes queda con un sello público que prueba que no se alteró. Cuando Clover tenga el sello de los boletos de esta rifa, aquí verás cuántos están sellados.</p>
      </section>
    </div>
  );
}

function Sello({ rifa, sello }: { rifa: Rifa; sello: SelloBoletos }) {
  const repo = useRepositorio();
  const [aviso, avisar] = useAvisoBreve();
  const idDemorados = useId();
  const demorados = sello.demorados > 0;
  const porcentaje = sello.vendidos ? Math.floor((sello.sellados * 100) / sello.vendidos) : 0;

  const compartirVerificador = async () => {
    avisar((await copiarTexto(sello.verificador)) ? 'Enlace copiado' : 'No pudimos copiar el enlace');
  };
  const descargar = async () => {
    try {
      const csv = await repo.reporteSellos(rifa.id);
      if (!descargarTexto(`sellos-${rifa.id}.csv`, csv)) avisar('No pudimos descargar el reporte');
    } catch {
      avisar('No pudimos descargar el reporte');
    }
  };

  return (
    <div className="r6-tr">
      <div className="r6-tr__principal">
        {demorados ? (
          <>
            <p className="cl-rotulo">{rifa.titulo}</p>
            <div className="cl-aviso cl-aviso--tinta" role="status">
              <Icono nombre="alerta" />
              <div>
                <p className="cl-cuerpo-fuerte">
                  {formatearCantidad(sello.demorados)} {sello.demorados === 1 ? 'boleto con sello demorado' : 'boletos con sello demorado'}
                </p>
                <p className="cl-pie">El registro público no respondió. Clover los reintenta solo; tus compradores y sus boletos no se afectan.</p>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="w-pila-1">
              <p className="cl-rotulo">{rifa.titulo}</p>
              <h2 className="cl-h2">Tus {formatearCantidad(sello.vendidos)} boletos vendidos tienen huella</h2>
            </div>
            <p className="cl-cuerpo">Cada boleto que vendes queda con un sello público que prueba que no se alteró. No tienes que hacer nada: Clover lo hace solo.</p>
            <div className="cl-progreso">
              <div
                className="cl-progreso__barra"
                role="progressbar"
                aria-label="Boletos sellados"
                aria-valuemin={0}
                aria-valuemax={sello.vendidos}
                aria-valuenow={sello.sellados}
                aria-valuetext={`${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)} boletos sellados`}
              >
                <span style={{ '--valor': `${porcentaje}%` } as CSSProperties} />
              </div>
              <div className="cl-progreso__texto" aria-hidden="true">
                <span>
                  <b>{formatearCantidad(sello.sellados)}</b> sellados
                </span>
                <span>de {formatearCantidad(sello.vendidos)}</span>
              </div>
            </div>
          </>
        )}
        <dl className="r6-datos">
          <div>
            <dt>Sellados</dt>
            <dd className="cl-dato">{formatearCantidad(sello.sellados)}</dd>
          </div>
          <div>
            <dt>{demorados ? 'Sellando' : 'Sellando (normal, unas horas)'}</dt>
            <dd className="cl-dato">{formatearCantidad(sello.sellando)}</dd>
          </div>
          <div>
            <dt>Con sello demorado</dt>
            <dd className="cl-dato">{formatearCantidad(sello.demorados)}</dd>
          </div>
          {!demorados && sello.ultimoSello ? (
            <div>
              <dt>Último sello</dt>
              <dd className="cl-dato">{fechaYHora(sello.ultimoSello)}</dd>
            </div>
          ) : null}
        </dl>
        {demorados ? (
          <>
            <section className="r6-seccion" aria-labelledby={idDemorados}>
              <h3 className="cl-h3" id={idDemorados}>
                Demorados
              </h3>
              <ul className="cl-lista r6-lista" aria-labelledby={idDemorados}>
                {sello.listaDemorados.map((b) => (
                  <li className="cl-lista__fila" key={b.numero}>
                    <span className="r6-numero-boleto">
                      <span className="cl-oculto">Boleto </span>
                      {b.numero}
                    </span>
                    <div className="cl-lista__texto">
                      <p className="cl-cuerpo-fuerte">
                        Intento {b.intento} de {b.intentos}
                      </p>
                      <p className="cl-pie cl-texto-2">El próximo a las {formatearHora(b.proximo)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <p className="cl-pie cl-texto-2">
              Si en {formatearCantidad(sello.horasRevision)} horas siguen sin sello, los revisa el equipo de Clover y te avisamos. El sorteo no se mueve por esto.
            </p>
          </>
        ) : null}
      </div>
      <div className="r6-tr__lateral">
        <section className="r6-seccion r6-tr__tarjeta" aria-label="Para tus compradores">
          <h3 className="cl-h3">Para tus compradores</h3>
          <p className="cl-cuerpo">Cualquiera puede comprobar un boleto en el verificador público, con el código, el QR o el PDF.</p>
          <div className="r6-botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void compartirVerificador()}>
              <Icono nombre="compartir" tamano={20} />
              Compartir el verificador
            </button>
          </div>
          <p className="w6-pie">
            Se copia el enlace <span className="w6-mono">{sello.verificador}</span> para que lo pegues donde quieras.
          </p>
        </section>
        <button className="cl-btn cl-btn--texto r6-descarga" type="button" onClick={() => void descargar()}>
          <Icono nombre="descargar" tamano={20} />
          Descargar el reporte de sellos (CSV)
        </button>
      </div>
      <AvisoBreve texto={aviso} />
    </div>
  );
}

/** Acceso corto al sello desde R14: «634 de 640 sellados» y el enlace a `/rifas/[id]/sello`. */
export function AccesoSello({ rifaId, sello, movil }: { rifaId: string; sello: SelloBoletos | null; movil?: boolean }) {
  const resumen = sello
    ? sello.demorados > 0
      ? `${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)} sellados · ${formatearCantidad(sello.demorados)} demorados`
      : `${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)} sellados`
    : 'Todavía no hay datos del sello';
  const ruta = `/rifas/${encodeURIComponent(rifaId)}/sello`;
  if (movil) {
    return (
      <Link className="w6-m-fila r6-acceso-sello" href={ruta}>
        <span>{TITULO}</span>
        <span className="w6-dato r6-acceso-sello__dato">{resumen}</span>
        <Icono nombre="adelante" tamano={20} className="w6-empuje" />
      </Link>
    );
  }
  return (
    <Link className="w6-garantia r6-acceso-sello" href={ruta}>
      <span className="cl-icono-caja">
        <Icono nombre="check-circulo" />
      </span>
      <div>
        <p>{TITULO}</p>
        <small className="w6-mono">{resumen}</small>
      </div>
      <Icono nombre="adelante" tamano={20} className="r6-acceso-sello__flecha" />
    </Link>
  );
}
