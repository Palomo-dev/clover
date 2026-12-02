'use client';

/**
 * TC3a · Cómo se elige al ganador (`/rifas/[rifa]/sorteo/como`), en una rifa con número aleatorio: los tres pasos,
 * un ejemplo, qué pasa si el número cae en un boleto sin vender y por qué no usa la lotería. Se sortea entre todos los
 * números emitidos (norma p. 36): el recuadro «Variante · norma» del diseño es una nota de la mesa, no de la pantalla.
 * Los detalles técnicos (TC3c) abren en hoja o diálogo. Revisión: `?estado=` como en `/rifas/[rifa]/sorteo`.
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { fechaHora, miles, type SorteoRifa } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Esqueleto, Icono, Marco, Migas, Pagina } from '@/locales';
import { ErrorZona, useAvisoBreve } from '@/locales/f2';
import { IconoS, useEstadoRevision } from '@/locales/sorteo/comun';
import { BotonRecordar, DialogoDetallesTecnicos, ESCENARIOS, useConEstado } from '@/locales/sorteo/sorteo';

export default function PaginaComoSeElige() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const router = useRouter();
  const simular = useEstadoRevision(ESCENARIOS);
  const consulta = useConsulta((repo) => repo.sorteo(rifaId, simular ? { simular } : undefined), [rifaId, simular]);
  const { mostrar, aviso } = useAvisoBreve();

  return (
    <Marco activa="rifas" celular={{ titulo: 'Cómo se elige al ganador', atras: () => (window.history.length > 1 ? router.back() : router.push('/rifas')) }}>
      <Pagina className="cw-s-pagina">
        <Migas
          pasos={[
            { texto: 'Rifas', href: '/rifas' },
            { texto: consulta.estado === 'listo' ? consulta.datos.rifa.nombre : 'La rifa', href: `/rifas/${encodeURIComponent(rifaId)}/sorteo` },
            { texto: 'Cómo se elige al ganador' },
          ]}
        />
        {consulta.estado === 'listo' ? (
          <Contenido sorteo={consulta.datos} alAviso={mostrar} />
        ) : consulta.estado === 'error' ? (
          <div className="cw-s-error">
            <ErrorZona titulo="No pudimos cargar el sorteo" texto="Revisa tu conexión e intenta de nuevo." alReintentar={consulta.recargar} />
          </div>
        ) : (
          <Cargando etiqueta="Cargando cómo se elige al ganador">
            <div className="cw-s-una cl-pila cl-pila--5" aria-hidden="true">
              <Esqueleto ancho="100%" alto={64} />
              <Esqueleto ancho={320} alto={32} />
              <Esqueleto ancho="100%" alto={280} />
            </div>
          </Cargando>
        )}
      </Pagina>
      {aviso}
    </Marco>
  );
}

const ICONOS_PASO = ['candado', 'en-vivo', 'balota'] as const;

function Contenido({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (t: string) => void }) {
  const [tecnicos, setTecnicos] = useState(false);
  const conEstado = useConEstado();
  const c = sorteo.comoSeElige;
  if (sorteo.tipo !== 'numero_aleatorio' || !c) {
    return (
      <div className="cl-estado" role="status">
        <span className="cl-icono-caja">
          <Icono nombre="sorteo" />
        </span>
        <h1 className="cl-estado__titulo">{sorteo.conLoteria?.titulo ?? 'Esta rifa se sortea con la lotería'}</h1>
        <p className="cl-estado__texto">{sorteo.conLoteria?.explicacion}</p>
        <Link className="cl-btn cl-btn--secundario" href={conEstado(`/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`)}>
          Ver el sorteo
        </Link>
      </div>
    );
  }
  return (
    <div className="cw-s-una c2-secciones">
      <h1 className="cl-h1 cw-solo-escritorio">Cómo se elige al ganador</h1>
      <div className="cw-s-rifa-fila">
        <span className="cl-icono-caja cl-icono-caja--tinta">
          <Icono nombre="azar" />
        </span>
        <div style={{ minWidth: 0 }}>
          <p className="cl-cuerpo-fuerte">{sorteo.rifa.nombre}</p>
          <p className="c2-meta">
            <b>{miles(sorteo.rifa.cantidadBoletos)}</b> boletos · sorteo <b>{fechaHora(sorteo.horaAutorizada)}</b>
          </p>
        </div>
      </div>

      <div className="cl-pila" style={{ gap: 8 }}>
        <h2 className="cl-h2">{c.titulo}</h2>
        <p className="cl-cuerpo">{c.explicacion}</p>
      </div>

      <ol className="s-pasos-v cw-s-pasos-v" aria-label="Los tres pasos">
        {c.pasos.map((p, i) => {
          const icono = ICONOS_PASO[i] ?? 'balota';
          return (
            <li key={p.titulo} className="s-paso-h">
              <span className="cl-icono-caja" aria-hidden="true">
                {icono === 'en-vivo' ? <IconoS nombre="en-vivo" /> : <Icono nombre={icono} />}
              </span>
              <p className="s-paso-h__titulo">
                {i + 1} · {p.titulo}
              </p>
              <p className="s-paso-h__texto">{p.detalle}</p>
            </li>
          );
        })}
      </ol>

      <section className="c2-seccion" aria-labelledby="ejemplo">
        <h2 className="cl-h3" id="ejemplo">
          Un ejemplo
        </h2>
        <div className="s-formula">
          <div className="s-formula__fila">
            <span>Número al azar</span>
            <span>
              {c.ejemplo.numeroAleatorio.endsWith(c.ejemplo.ultimasCifras) ? (
                <>
                  {c.ejemplo.numeroAleatorio.slice(0, -c.ejemplo.ultimasCifras.length)}
                  <b className="cw-s-resalte">{c.ejemplo.ultimasCifras}</b>
                </>
              ) : (
                c.ejemplo.numeroAleatorio
              )}
            </span>
          </div>
          <div className="s-formula__fila">
            <span>Últimas {sorteo.rifa.cifras} cifras</span>
            <span>{c.ejemplo.ultimasCifras}</span>
          </div>
          <div className="s-formula__fila s-formula__resultado">
            <span>Boleto ganador</span>
            <span>N.º {c.ejemplo.boletoGanador}</span>
          </div>
        </div>
        <p className="cl-pie cl-texto-2">{c.ejemplo.nota}</p>
      </section>

      <section className="c2-seccion" aria-labelledby="sin-vender">
        <h2 className="cl-h3" id="sin-vender">
          {c.sinVender.titulo}
        </h2>
        <p className="cl-cuerpo">{c.sinVender.texto}</p>
      </section>

      {c.porQueNoLoteria && (
        <section className="c2-seccion" aria-labelledby="por-que">
          <h2 className="cl-h3" id="por-que">
            {c.porQueNoLoteria.titulo}
          </h2>
          <p className="cl-cuerpo">{c.porQueNoLoteria.texto}</p>
        </section>
      )}

      <div className="cl-grupo-botones cl-grupo-botones--apilado cw-s-botones">
        <BotonRecordar sorteo={sorteo} texto="Avisarme antes del sorteo" className="cl-btn cl-btn--secundario cl-btn--bloque" />
        {sorteo.momento !== 'antes' && (
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={conEstado(`/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`)}>
            <IconoS nombre="en-vivo" />
            {sorteo.momento === 'en_vivo' ? 'Ver el sorteo en vivo' : 'Ver el resultado'}
          </Link>
        )}
        <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={() => setTecnicos(true)}>
          Ver los detalles técnicos
        </button>
      </div>
      <DialogoDetallesTecnicos abierto={tecnicos} alCerrar={() => setTecnicos(false)} sorteo={sorteo} alAviso={alAviso} />
    </div>
  );
}
