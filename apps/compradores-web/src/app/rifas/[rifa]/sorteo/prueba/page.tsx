'use client';

/**
 * TC3 · La prueba del sorteo (tableros PruebaSorteo y PruebaTecnica): el número, cómo salió y los datos para
 * comprobarlo. Antes del número dice cuándo se publica. Revisión: `?estado=resultado|sin_vender|…` y `?dialogo=tecnicos`.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { fecha, fechaHora, hora, horaConSegundos, huellaCorta, huellaEnGrupos, miles, type SorteoRifa } from '@clover/datos-compradores';
import { BotonIcono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import { Cargando, Encabezado, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion, Tarjeta } from '@/locales/kit';
import { useMedia, useSinRed } from '@/locales/f1/comun';
import { Filas, Historia, useAviso } from '@/locales/f2/comunes';
import { EnlaceDato, useEstadoRevision } from '@/locales/sorteo/comun';
import { DialogoDetallesTecnicos, ESCENARIOS, NumeroAzar, descargarPrueba, useCompartirSorteo, useConEstado } from '@/locales/sorteo/sorteo';
import { PruebaCelular } from '@/locales/sorteo/sorteo-celular';

export default function PaginaPrueba() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const router = useRouter();
  const sinRed = useSinRed();
  const simular = useEstadoRevision(ESCENARIOS);
  const consulta = useConsulta((repo) => repo.sorteo(rifaId, simular ? { simular } : undefined), [rifaId, simular]);
  const { mostrar, aviso } = useAviso();
  const sorteo = consulta.estado === 'listo' ? consulta.datos : null;
  const { compartir, dialogo } = useCompartirSorteo(sorteo);
  const mios = Boolean(sorteo?.tusBoletos.length);
  const movil = useMedia('(max-width:767px)');

  if (movil)
    return (
      <PruebaCelular
        lectura={{ estado: consulta.estado, recargar: consulta.recargar }}
        sorteo={sorteo}
        rifaId={rifaId}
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
      activa={mios ? 'boletos' : 'rifas'}
      pie
      celular={{
        titulo: 'La prueba',
        atras: () => (window.history.length > 1 ? router.back() : router.push('/rifas')),
        acciones: sorteo?.resultado ? <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> : undefined,
      }}
    >
      {consulta.estado === 'error' ? (
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga titulo="No pudimos cargar la prueba del sorteo" alReintentar={consulta.recargar} />}
        </Pagina>
      ) : (
        <Pagina className="cw-prueba-sorteo">
          <Migas
            pasos={[
              mios ? { texto: 'Boletos', href: '/boletos' } : { texto: 'Rifas', href: '/rifas' },
              { texto: 'Resultado', href: `/rifas/${encodeURIComponent(rifaId)}/sorteo` },
              { texto: 'La prueba' },
            ]}
          />
          {sorteo ? (
            <Prueba sorteo={sorteo} alAviso={(t) => mostrar(t, 'info')} alCompartir={() => void compartir()} />
          ) : (
            <Cargando etiqueta="Cargando la prueba del sorteo">
              <div className="cw-sorteo__esqueleto">
                <Esqueleto ancho={420} alto={44} />
                <div className="cw-prueba-sorteo__columnas">
                  <div>
                    <Esqueleto alto={340} />
                    <Esqueleto alto={260} />
                  </div>
                  <div>
                    <Esqueleto alto={420} />
                  </div>
                </div>
              </div>
            </Cargando>
          )}
        </Pagina>
      )}
      {dialogo}
      {aviso}
    </Marco>
  );
}

function Prueba({ sorteo, alAviso, alCompartir }: { sorteo: SorteoRifa; alAviso: (t: string) => void; alCompartir: () => void }) {
  const params = useSearchParams();
  const conEstado = useConEstado();
  const [tecnicos, setTecnicos] = useState(params.get('dialogo') === 'tecnicos');
  const r = sorteo.resultado;
  const n = r?.numeroAleatorio ?? sorteo.numeroAleatorio;
  const base = `/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`;

  if (!r || !n) {
    return (
      <EstadoCentrado
        icono="verificado"
        titulo="La prueba se publica cuando salga el número"
        texto={`El número se pide el ${fecha(sorteo.horaAutorizada)} a las ${hora(sorteo.horaAutorizada)}, en vivo. Apenas llegue, aquí verás el número, su prueba y el boleto ganador.`}
        acciones={
          <Link className="cl-btn" href={conEstado(base)}>
            {sorteo.momento === 'en_vivo' ? 'Ver el sorteo en vivo' : 'Ver el sorteo'}
          </Link>
        }
      />
    );
  }

  const fuente = n.fuente;
  const lista = sorteo.listaSellada;
  const auditoria = sorteo.detallesTecnicos?.auditoria;
  return (
    <>
      <Encabezado
        titulo={r.vendido ? 'Así salió el número ganador' : 'Así salió el número de este intento'}
        apoyo={`${sorteo.rifa.nombre} · ${fecha(sorteo.horaAutorizada)}`}
        acciones={
          <>
            <button type="button" className="cl-btn cl-btn--secundario cw-solo-escritorio" onClick={alCompartir}>
              <Icono nombre="compartir" />
              Compartir
            </button>
            <button type="button" className="cl-btn" onClick={() => descargarPrueba(sorteo)}>
              <Icono nombre="descargar" />
              Descargar la prueba
            </button>
          </>
        }
      />
      <div className="cw-prueba-sorteo__columnas">
        <div>
          <section className="cw-prueba-sorteo__numero cl-bloque--pino">
            <h2>{r.vendido ? 'Número ganador' : 'Número sorteado, sin vender'}</h2>
            <p className="cw-prueba-sorteo__grande">{r.numero}</p>
            <hr />
            <h2>Número al azar</h2>
            <NumeroAzar valor={n.valor} cifras={n.cifras} />
            <details>
              <summary>Ver el número completo</summary>
              <NumeroAzar valor={n.valor} cifras={n.cifras} completo />
            </details>
          </section>
          <Tarjeta className="cw-sorteo__pasos">
            <h2>Paso a paso</h2>
            <Historia
              etiqueta="Cómo salió el número"
              pasos={[
                { titulo: 'La lista se cerró antes', texto: lista ? `${fecha(lista.cerradaEn)} · ${horaConSegundos(lista.cerradaEn)} · ${miles(lista.vendidos)} boletos` : '', estado: 'hecho' },
                { titulo: 'Se pidió el número', texto: horaConSegundos(n.solicitadoEn), estado: 'hecho' },
                { titulo: 'El número llegó de afuera', texto: horaConSegundos(n.recibidoEn), estado: 'hecho' },
                r.vendido
                  ? { titulo: `Gana el boleto ${r.numero}`, texto: [`Últimas ${n.cifras} cifras`, sorteo.pasos.at(-1)?.detalle].filter(Boolean).join(' · '), estado: 'hecho' }
                  : { titulo: 'Sin ganador en este intento', texto: `El ${r.numero} no se vendió.`, estado: 'hecho' },
              ]}
            />
          </Tarjeta>
        </div>
        <Tarjeta className="cw-prueba-sorteo__datos">
          <h2>Datos para comprobarlo</h2>
          <Filas
            datos={[
              fuente.transaccion && [
                'Transacción',
                <span key="t" title={fuente.transaccion}>
                  {huellaCorta(fuente.transaccion)}
                </span>,
              ],
              ['Fecha y hora', `${fecha(n.recibidoEn)} · ${horaConSegundos(n.recibidoEn)}`],
              ['Servicio de azar', fuente.servicio],
              ['Red pública', fuente.red],
              lista && ['Boletos en la lista', miles(lista.vendidos)],
              auditoria && ['Contrato auditado por', [auditoria.firma, auditoria.fecha].filter(Boolean).join(' · ')],
            ]}
          />
          {lista && (
            <>
              <h3>Huella de la lista</h3>
              <p className="cw-huella-2026" title={`Sellada el ${fechaHora(lista.cerradaEn)}`}>
                {huellaEnGrupos(lista.huella)}
              </p>
            </>
          )}
          <div className="cw-prueba-sorteo__botones">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setTecnicos(true)}>
              Detalles técnicos
            </button>
            <EnlaceDato url={sorteo.transmision?.grabacion?.enlace} className="cl-btn cl-btn--secundario" alNoDisponible={alAviso}>
              <Icono nombre="reproducir" />
              Ver la grabación
            </EnlaceDato>
          </div>
          <EnlaceDato url={fuente.enlaceExplorador} className="cw-enlace" alNoDisponible={alAviso} siempre>
            Ver en el registro público
          </EnlaceDato>
        </Tarjeta>
      </div>
      <DialogoDetallesTecnicos abierto={tecnicos} alCerrar={() => setTecnicos(false)} sorteo={sorteo} alAviso={alAviso} />
    </>
  );
}
