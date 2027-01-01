'use client';

/**
 * TC5 · Página pública del sorteo (tableros SorteoPublico y SorteoPublicoT): el enlace único de la rifa, sin sesión.
 * En vivo se suscribe al sorteo y, cuando cambia de estado, vuelve a leer la página pública (cancela al salir).
 * Revisión: `?estado=antes|en_vivo|numero_recibido|senal_caida|resultado|sin_vender`.
 */
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { fecha, fechaHora, horaConSegundos, miles, pesos, type PaginaPublicaSorteo, type SorteoRifa } from '@clover/datos-compradores';
import { BotonIcono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { obtenerRepositorio } from '@/datos/proveedor';
import { Icono, Marco, Pagina } from '@/locales';
import { Cargando, Columnas, Encabezado, Esqueleto, EstadoErrorCarga, EstadoSinConexion, Tarjeta } from '@/locales/kit';
import { useMedia, useSinRed } from '@/locales/f1/comun';
import { Filas, Franja, useAviso } from '@/locales/f2/comunes';
import { EnlaceDato, useEstadoRevision } from '@/locales/sorteo/comun';
import {
  AnuncioSorteo,
  ESCENARIOS,
  Marcador,
  MarcadorEnVivo,
  PasosSorteo,
  RedesSorteo,
  TusBoletos,
  VideoSorteo,
  useCompartirSorteo,
  useNivelSorteo,
} from '@/locales/sorteo/sorteo';
import { SorteoCelular } from '@/locales/sorteo/sorteo-celular';

export default function PaginaPublica() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const simular = useEstadoRevision(ESCENARIOS);
  const opciones = simular ? { simular } : undefined;
  const consulta = useConsulta((repo) => repo.paginaPublicaSorteo(rifaId, opciones), [rifaId, simular]);
  const { mostrar, aviso } = useAviso();
  const [vivo, setVivo] = useState<PaginaPublicaSorteo | null>(null);
  const pagina = vivo ?? (consulta.estado === 'listo' ? consulta.datos : null);
  const { compartir, dialogo } = useCompartirSorteo(pagina);
  const sinRed = useSinRed();
  const movil = useMedia('(max-width:767px)');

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

  if (movil)
    return (
      <SorteoCelular
        lectura={{ estado: consulta.estado, recargar: consulta.recargar }}
        sorteo={pagina}
        rifaId={rifaId}
        publica={pagina}
        alCompartir={() => void compartir()}
        alAviso={(t) => mostrar(t, 'info')}
        encima={
          <>
            {dialogo}
            {aviso}
          </>
        }
      />
    );

  return (
    <Marco
      activa={null}
      pie
      celular={{ titulo: 'El sorteo', acciones: pagina ? <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> : undefined }}
    >
      {pagina ? (
        <Pagina className="cw-sorteo cw-sorteo--publico">
          <Contenido pagina={pagina} alAviso={(t) => mostrar(t, 'info')} alCompartir={() => void compartir()} />
        </Pagina>
      ) : consulta.estado === 'error' ? (
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={recargar} /> : <EstadoErrorCarga titulo="No pudimos abrir el sorteo" alReintentar={recargar} />}
        </Pagina>
      ) : (
        <Pagina className="cw-sorteo cw-sorteo--publico">
          <Cargando etiqueta="Cargando el sorteo">
            <div className="cw-sorteo__esqueleto">
              <Esqueleto ancho={420} alto={44} />
              <div className="cw-columnas">
                <div>
                  <Esqueleto alto={440} />
                  <Esqueleto alto={128} />
                </div>
                <div>
                  <Esqueleto alto={260} />
                  <Esqueleto alto={300} />
                </div>
              </div>
            </div>
          </Cargando>
        </Pagina>
      )}
      {dialogo}
      {aviso}
    </Marco>
  );
}

/** Lo que cambia en vivo: el momento, el estado, la señal y el número. */
function firmaDe(s: SorteoRifa): string {
  return `${s.momento}|${s.estado ?? ''}|${s.transmision?.estado ?? ''}|${s.numeroAleatorio?.ultimasCifras ?? ''}|${s.recordatorio?.activo ?? ''}`;
}

function Contenido({ pagina, alAviso, alCompartir }: { pagina: PaginaPublicaSorteo; alAviso: (t: string) => void; alCompartir: () => void }) {
  const r = pagina.rifa;
  const nivel = useNivelSorteo(r.id);
  const vendidos = pagina.listaSellada?.vendidos ?? r.vendidos;
  const res = pagina.resultado;
  const termino = pagina.momento !== 'antes' && pagina.momento !== 'en_vivo';
  return (
    <>
      <AnuncioSorteo sorteo={pagina} />
      <Encabezado
        titulo={`Sorteo: ${r.nombre}`}
        apoyo={[`${fechaHora(pagina.horaAutorizada)}, hora de Colombia`, r.rifador, r.ciudad].filter(Boolean).join(' · ')}
        acciones={
          <button type="button" className="cl-btn cl-btn--secundario cw-solo-escritorio" onClick={alCompartir}>
            <Icono nombre="compartir" />
            Compartir
          </button>
        }
      />
      <Columnas
        className="cw-sorteo__columnas"
        etiquetaLateral="El sorteo y la rifa"
        lateral={
          <>
            <Tarjeta className="cw-sorteo__pasos">
              <h2>{termino ? 'Así fue el sorteo' : 'Así va el sorteo'}</h2>
              <PasosSorteo sorteo={pagina} />
            </Tarjeta>
            <Tarjeta className="cw-sorteo__rifa">
              <h2>La rifa</h2>
              <Filas
                datos={[
                  ['Boletos', miles(r.cantidadBoletos)],
                  vendidos !== undefined && ['Vendidos', miles(vendidos)],
                  ['Valor del boleto', pesos(r.precioBoleto, r.moneda)],
                  ['Premio', pesos(r.valorPremio, r.moneda)],
                  ['Cierre de ventas', fechaHora(r.cierreVentas)],
                  ['Autorización', nivel === 'cinco' && r.autorizacion ? r.autorizacion : 'Todavía no tiene'],
                ]}
              />
            </Tarjeta>
            <TusBoletos sorteo={pagina} />
          </>
        }
      >
        {pagina.tipo === 'numero_aleatorio' ? (
          <>
            <VideoSorteo sorteo={pagina} nivel={nivel} publica alAviso={alAviso} />
            {res ? (
              <Marcador
                tono={res.vendido ? 'negro' : 'menta'}
                titulo={res.vendido ? 'Ganó el boleto' : 'Número sorteado'}
                detalle={res.vendido ? `${fecha(res.numeroAleatorio.recibidoEn)} · ${horaConSegundos(res.numeroAleatorio.recibidoEn)}` : 'Boleto sin vender. Se fija una nueva fecha.'}
                grande
              >
                {res.numero}
              </Marcador>
            ) : (
              <MarcadorEnVivo sorteo={pagina} />
            )}
          </>
        ) : (
          pagina.conLoteria && (
            <div className="cw-loteria cl-bloque--pino">
              <h2>{pagina.conLoteria.titulo}</h2>
              <p>{pagina.conLoteria.explicacion}</p>
              <EnlaceDato url={pagina.conLoteria.enlaceResultados.url} className="cl-btn cl-btn--compra" alNoDisponible={alAviso}>
                <Icono nombre="enlace" />
                {pagina.conLoteria.enlaceResultados.texto}
              </EnlaceDato>
            </div>
          )
        )}
        {pagina.falla && (
          <Franja icono="info" tono="ambar" className="cw-sorteo__falla">
            {pagina.falla}
          </Franja>
        )}
        <RedesSorteo sorteo={pagina} alAviso={alAviso} className="cw-sorteo__sueltas" />
        <p className="cw-apoyo cw-sorteo__nota">
          Enlace de este sorteo: <b>{pagina.enlace.replace(/^https?:\/\//, '')}</b>. {pagina.pie}
        </p>
      </Columnas>
    </>
  );
}
