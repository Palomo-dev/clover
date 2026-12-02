'use client';

/**
 * TC5 · Página pública del sorteo (`/sorteos/[rifa]`, el enlace único de la rifa: `sorteos/RF-00231`). Sin sesión:
 * navegación de visitante y pie. En vivo: se suscribe al sorteo y, cuando cambia de estado, vuelve a leer la página
 * pública (cancela al salir). Escritorio (mesa de 1440): el video con el número a la izquierda y «Así va el sorteo» y
 * «La rifa» a la derecha; celular: lo mismo en una columna.
 * El dominio: el recuadro «Variante · dominio» de la mesa es una nota de diseño; la página muestra su enlace.
 * Revisión: `?estado=antes|en_vivo|numero_recibido|senal_caida|resultado|sin_vender`.
 */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { fechaHora, miles, pesos, type PaginaPublicaSorteo, type SorteoRifa } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';
import { Cargando, Esqueleto, Icono, Marco, TEXTO_RESPONSABLE } from '@/locales';
import { ErrorZona, useAvisoBreve } from '@/locales/f2';
import { useEstadoRevision } from '@/locales/sorteo/comun';
import { AnuncioSorteo, ESCENARIOS, PasosSorteo, RedesSorteo, VideoSorteo, useCompartirSorteo } from '@/locales/sorteo/sorteo';

export default function PaginaPublica() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const simular = useEstadoRevision(ESCENARIOS);
  const opciones = simular ? { simular } : undefined;
  const consulta = useConsulta((repo) => repo.paginaPublicaSorteo(rifaId, opciones), [rifaId, simular]);
  const { mostrar, aviso } = useAvisoBreve();
  const [vivo, setVivo] = useState<PaginaPublicaSorteo | null>(null);
  const pagina = vivo ?? (consulta.estado === 'listo' ? consulta.datos : null);
  const compartir = useCompartirSorteo(pagina, mostrar);

  // En vivo: cada cambio de estado del sorteo vuelve a leer la página pública (los pasos cortos y el enlace).
  const recargar = consulta.recargar;
  const actual = useRef<PaginaPublicaSorteo | null>(null);
  useEffect(() => {
    actual.current = pagina;
  });
  const listo = consulta.estado === 'listo';
  useEffect(() => {
    if (!listo) return;
    let vigente = true;
    const cancelar = obtenerRepositorio().suscribirSorteo(
      rifaId,
      (s) => {
        if (actual.current && firmaDe(s) === firmaDe(actual.current)) return;
        obtenerRepositorio()
          .paginaPublicaSorteo(rifaId, opciones)
          .then(
            (p) => vigente && setVivo(p),
            () => undefined,
          );
      },
      undefined,
      opciones,
    );
    return () => {
      vigente = false;
      cancelar();
    };
    // `opciones` se deriva de `simular`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rifaId, simular, listo]);

  return (
    <Marco activa={null} pie>
      <div className="cw-pagina cw-s-publica">
        <div className="cw-contenedor">
          {pagina ? (
            <Contenido pagina={pagina} alAviso={mostrar} alCompartir={() => void compartir()} />
          ) : consulta.estado === 'error' ? (
            <div className="cw-s-error">
              <ErrorZona titulo="No pudimos abrir el sorteo" texto="Revisa tu conexión e intenta de nuevo." alReintentar={recargar} />
            </div>
          ) : (
            <Cargando etiqueta="Cargando el sorteo">
              <div className="cw-s-dos" aria-hidden="true">
                <Esqueleto ancho="100%" alto={420} />
                <Esqueleto ancho="100%" alto={420} />
              </div>
            </Cargando>
          )}
        </div>
      </div>
      {pagina && (
        <div className="cw-s-pie-publico">
          <div className="cw-contenedor">
            <span>{TEXTO_RESPONSABLE}</span>
            <span>{pagina.pie}</span>
          </div>
        </div>
      )}
      {aviso}
    </Marco>
  );
}

/** Lo que cambia en vivo: el momento, el estado, la señal y el número. */
function firmaDe(s: SorteoRifa): string {
  return `${s.momento}|${s.estado ?? ''}|${s.transmision?.estado ?? ''}|${s.numeroAleatorio?.ultimasCifras ?? ''}|${s.recordatorio?.activo ?? ''}`;
}

function Contenido({ pagina, alAviso, alCompartir }: { pagina: PaginaPublicaSorteo; alAviso: (t: string) => void; alCompartir: () => void }) {
  const { comprador } = useSesion();
  const r = pagina.rifa;
  const vendidos = pagina.listaSellada?.vendidos ?? r.vendidos;
  const enlace = pagina.enlace.replace(/^https?:\/\//, '');
  return (
    <>
      <AnuncioSorteo sorteo={pagina} />
      <p className="c2-meta cw-s-enlace-unico">
        {enlace} <span className="cl-texto-2">· enlace único de esta rifa</span>
      </p>
      <div className="cw-s-dos cw-s-dos--publica">
        <div className="cl-pila cl-pila--5 cw-s-col">
          {pagina.tipo === 'numero_aleatorio' ? (
            <VideoSorteo sorteo={pagina} publica />
          ) : (
            pagina.conLoteria && (
              <div className="s-gris cl-pila" style={{ gap: 8 }}>
                <p className="cl-cuerpo-fuerte">{pagina.conLoteria.titulo}</p>
                <p className="cl-cuerpo">{pagina.conLoteria.explicacion}</p>
              </div>
            )
          )}
          {pagina.transmision?.estado === 'reconectando' && pagina.transmision.corte && (
            <div className="cl-aviso cl-aviso--tinta" role="status">
              <Icono nombre="info" />
              <div>
                <p className="cl-cuerpo-fuerte">{pagina.transmision.corte.titulo}</p>
                <p className="cl-pie">{pagina.transmision.corte.texto}</p>
              </div>
            </div>
          )}
          <div className="cw-s-encabezado cw-s-encabezado--publica">
            <div className="cl-pila" style={{ gap: 4 }}>
              <h1 className="cl-h2">Sorteo de la {r.nombre}</h1>
              <p className="c2-meta">
                {[fechaHora(pagina.horaAutorizada), r.ciudad, r.rifador].filter(Boolean).join(' · ')}
              </p>
            </div>
            <RedesSorteo
              sorteo={pagina}
              alAviso={alAviso}
              extra={
                <button type="button" className="s-red cw-s-red-boton" onClick={alCompartir}>
                  <Icono nombre="compartir" />
                  Compartir
                </button>
              }
            />
          </div>
        </div>
        <aside className="cl-pila cl-pila--4 cw-s-lado-publico" aria-label="El sorteo y la rifa">
          <div className="s-caja">
            <h2 className="cl-h3">Así va el sorteo</h2>
            <PasosSorteo sorteo={pagina} />
          </div>
          <div className="s-caja">
            <h2 className="cl-h3">La rifa</h2>
            <dl className="c2-datos">
              <div>
                <dt>Boletos</dt>
                <dd className="cl-dato">{miles(r.cantidadBoletos)}</dd>
              </div>
              {vendidos !== undefined && (
                <div>
                  <dt>Vendidos</dt>
                  <dd className="cl-dato">{miles(vendidos)}</dd>
                </div>
              )}
              <div>
                <dt>Valor del boleto</dt>
                <dd className="cl-dato">{pesos(r.precioBoleto)}</dd>
              </div>
              <div>
                <dt>Premio</dt>
                <dd className="cl-dato">{pesos(r.valorPremio)}</dd>
              </div>
              <div>
                <dt>Autorización</dt>
                <dd className="cl-dato">{r.autorizacion}</dd>
              </div>
            </dl>
            {comprador ? (
              pagina.tusBoletos.length > 0 ? (
                <p className="cl-pie cl-texto-2">
                  {pagina.tusBoletos.length > 1 ? 'Tus boletos' : 'Tu boleto'}: <span className="cl-dato">{pagina.tusBoletos.join(', ')}</span>.
                </p>
              ) : (
                <p className="cl-pie cl-texto-2">Las ventas cerraron el {fechaHora(r.cierreVentas)}.</p>
              )
            ) : (
              <p className="cl-pie cl-texto-2">
                Las ventas cerraron el {fechaHora(r.cierreVentas)}.{' '}
                <Link href={`/ingresar?volver=${encodeURIComponent(`/sorteos/${r.codigo ?? r.id}`)}`}>Ingresa</Link> para ver tus boletos.
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
