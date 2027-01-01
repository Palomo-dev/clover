'use client';

/**
 * TC3 · Cómo se elige al ganador (tablero ComoSeElige), en una rifa que se sortea con un número al azar. Se sortea
 * entre todos los números emitidos. Revisión: `?estado=` como en `/rifas/[rifa]/sorteo`.
 */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { fechaHora, miles, type SorteoRifa } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import { Cargando, Encabezado, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion, Tarjeta } from '@/locales/kit';
import { useMedia, useSinRed } from '@/locales/f1/comun';
import { Cuadro, useAviso } from '@/locales/f2/comunes';
import { useEstadoRevision } from '@/locales/sorteo/comun';
import { BotonRecordar, DialogoDetallesTecnicos, ESCENARIOS, useConEstado } from '@/locales/sorteo/sorteo';
import { ComoCelular } from '@/locales/sorteo/sorteo-celular';

export default function PaginaComoSeElige() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const router = useRouter();
  const sinRed = useSinRed();
  const simular = useEstadoRevision(ESCENARIOS);
  const consulta = useConsulta((repo) => repo.sorteo(rifaId, simular ? { simular } : undefined), [rifaId, simular]);
  const { mostrar, aviso } = useAviso();
  const mios = consulta.estado === 'listo' && consulta.datos.tusBoletos.length > 0;
  const movil = useMedia('(max-width:767px)');

  if (movil)
    return (
      <>
        <ComoCelular lectura={{ estado: consulta.estado, recargar: consulta.recargar }} sorteo={consulta.estado === 'listo' ? consulta.datos : null} rifaId={rifaId} alAviso={(t) => mostrar(t, 'info')} />
        {aviso}
      </>
    );

  return (
    <Marco activa={mios ? 'boletos' : 'rifas'} pie celular={{ titulo: 'Cómo se elige', atras: () => (window.history.length > 1 ? router.back() : router.push('/rifas')) }}>
      {consulta.estado === 'error' ? (
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga titulo="No pudimos cargar el sorteo" alReintentar={consulta.recargar} />}
        </Pagina>
      ) : (
        <Pagina className="cw-como">
          <Migas
            pasos={[
              mios ? { texto: 'Boletos', href: '/boletos' } : { texto: 'Rifas', href: '/rifas' },
              { texto: 'Sorteo', href: `/rifas/${encodeURIComponent(rifaId)}/sorteo` },
              { texto: 'Cómo se elige' },
            ]}
          />
          {consulta.estado === 'listo' ? (
            <Contenido sorteo={consulta.datos} alAviso={(t) => mostrar(t, 'info')} />
          ) : (
            <Cargando etiqueta="Cargando cómo se elige al ganador">
              <div className="cw-como__esqueleto">
                <Esqueleto ancho={420} alto={44} />
                <div className="cw-como__pasos">
                  <Esqueleto alto={210} />
                  <Esqueleto alto={210} />
                  <Esqueleto alto={210} />
                </div>
                <div className="cw-como__pareja">
                  <Esqueleto alto={200} />
                  <Esqueleto alto={200} />
                </div>
              </div>
            </Cargando>
          )}
        </Pagina>
      )}
      {aviso}
    </Marco>
  );
}

function Contenido({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (t: string) => void }) {
  const [tecnicos, setTecnicos] = useState(false);
  const conEstado = useConEstado();
  const c = sorteo.comoSeElige;
  const irAlSorteo = conEstado(`/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`);
  if (sorteo.tipo !== 'numero_aleatorio' || !c) {
    return (
      <EstadoCentrado
        icono="sorteo"
        titulo={sorteo.conLoteria?.titulo ?? 'Esta rifa se sortea con la lotería'}
        {...(sorteo.conLoteria ? { texto: sorteo.conLoteria.explicacion } : {})}
        acciones={
          <Link className="cl-btn" href={irAlSorteo}>
            Ver el sorteo
          </Link>
        }
      />
    );
  }
  // Las que cuentan en esta rifa, no las del boleto: con 100 boletos son 2, aunque se escriba 0034.
  const cifras = c.ejemplo.ultimasCifras.length;
  const pasos = [
    { icono: 'candado', titulo: 'Se cierra la lista', texto: `El ${fechaHora(sorteo.rifa.cierreVentas)} sellamos la lista de boletos vendidos. Desde ahí nadie agrega ni quita uno.` },
    { icono: 'azar', titulo: 'El número sale en vivo', texto: `El ${fechaHora(sorteo.horaAutorizada)} el sistema pide el número solo. Llega con una prueba que nadie puede imitar.` },
    { icono: 'check', titulo: 'Cuentan las últimas cifras', texto: `Las ${cifras} últimas cifras dan el boleto ganador, igual que con una lotería.` },
  ] as const;
  const { numeroAleatorio, ultimasCifras, boletoGanador } = c.ejemplo;
  return (
    <>
      <Encabezado
        className="cw-como__cabeza"
        titulo={c.titulo}
        apoyo="El ganador sale de un número al azar que llega de afuera, en vivo. Nadie lo conoce antes y nadie lo puede cambiar después: ni Clover ni el rifador."
      />
      <p className="cw-apoyo cw-como__rifa">
        {sorteo.rifa.nombre} · {miles(sorteo.rifa.cantidadBoletos)} boletos · sorteo {fechaHora(sorteo.horaAutorizada)}
      </p>
      <ol className="cw-como__pasos" aria-label="Los tres pasos">
        {pasos.map((p, i) => (
          <li key={p.titulo} className="cw-tarjeta">
            <Cuadro icono={p.icono} />
            <h2>
              {i + 1}. {p.titulo}
            </h2>
            <p>{p.texto}</p>
          </li>
        ))}
      </ol>
      <div className="cw-como__pareja">
        <section className="cw-como__ejemplo cl-bloque--pino">
          <h2>Un ejemplo</h2>
          <p className="cw-azar">
            {numeroAleatorio.endsWith(ultimasCifras) ? numeroAleatorio.slice(0, -ultimasCifras.length).trimEnd() : `${numeroAleatorio} `}
            <b>{ultimasCifras}</b>
          </p>
          <p>
            Termina en {ultimasCifras}: gana el boleto {boletoGanador}. El número real se conoce solo en el sorteo.
          </p>
        </section>
        <div className="cw-como__lado">
          <Tarjeta>
            <h2>¿Y si ese boleto no se vendió?</h2>
            <p>No hay ganador en ese intento. Se fija una nueva fecha, te avisamos y tu boleto sigue participando.</p>
          </Tarjeta>
          {c.porQueNoLoteria && (
            <Tarjeta>
              <h2>{c.porQueNoLoteria.titulo}</h2>
              <p>{c.porQueNoLoteria.texto}</p>
            </Tarjeta>
          )}
        </div>
      </div>
      <div className="cw-como__acciones">
        {sorteo.momento === 'antes' ? (
          <BotonRecordar sorteo={sorteo} texto="Avisarme antes del sorteo" className="cl-btn cl-btn--compra" />
        ) : (
          <Link className="cl-btn cl-btn--compra" href={irAlSorteo}>
            {sorteo.momento === 'en_vivo' ? 'Ver el sorteo en vivo' : 'Ver el resultado'}
            <Icono nombre="adelante" />
          </Link>
        )}
        <button type="button" className="cw-enlace" onClick={() => setTecnicos(true)}>
          Ver los detalles técnicos
        </button>
      </div>
      <DialogoDetallesTecnicos abierto={tecnicos} alCerrar={() => setTecnicos(false)} sorteo={sorteo} alAviso={alAviso} />
    </>
  );
}
