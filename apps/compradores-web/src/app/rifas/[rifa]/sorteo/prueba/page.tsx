'use client';

/**
 * TC3b · La prueba del sorteo (`/rifas/[rifa]/sorteo/prueba`): el número ganador, paso a paso, el número al azar con
 * las cifras que cuentan y los datos para comprobarlo. TC3c · Detalles técnicos en hoja (celular) o diálogo
 * (escritorio), también con `?dialogo=tecnicos`. Antes del número dice cuándo se publica.
 * Revisión: `?estado=resultado|sin_vender|…`.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { fecha, hora, horaConSegundos, huellaCorta, type SorteoRifa } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Esqueleto, Icono, Marco, Migas, Pagina } from '@/locales';
import { ErrorZona, useAvisoBreve } from '@/locales/f2';
import { EnlaceDato, useEstadoRevision } from '@/locales/sorteo/comun';
import {
  DialogoDetallesTecnicos,
  ESCENARIOS,
  NumeroAzar,
  NumeroDestacado,
  PasosSorteo,
  useCompartirSorteo,
  useConEstado,
} from '@/locales/sorteo/sorteo';

export default function PaginaPrueba() {
  const { rifa: rifaId } = useParams<{ rifa: string }>();
  const router = useRouter();
  const simular = useEstadoRevision(ESCENARIOS);
  const consulta = useConsulta((repo) => repo.sorteo(rifaId, simular ? { simular } : undefined), [rifaId, simular]);
  const { mostrar, aviso } = useAvisoBreve();
  const sorteo = consulta.estado === 'listo' ? consulta.datos : null;
  const compartir = useCompartirSorteo(sorteo, mostrar);

  return (
    <Marco
      activa={sorteo?.tusBoletos.length ? 'boletos' : 'rifas'}
      celular={{
        titulo: 'La prueba del sorteo',
        atras: () => (window.history.length > 1 ? router.back() : router.push('/rifas')),
        acciones: sorteo?.resultado ? (
          <button type="button" className="cl-btn-icono" aria-label="Compartir" onClick={() => void compartir()}>
            <Icono nombre="compartir" />
          </button>
        ) : undefined,
      }}
    >
      <Pagina className="cw-s-pagina">
        <Migas
          pasos={[
            { texto: 'Rifas', href: '/rifas' },
            { texto: sorteo?.rifa.nombre ?? 'La rifa', href: `/rifas/${encodeURIComponent(rifaId)}/sorteo` },
            { texto: 'La prueba del sorteo' },
          ]}
        />
        {sorteo ? (
          <Prueba sorteo={sorteo} alAviso={mostrar} />
        ) : consulta.estado === 'error' ? (
          <div className="cw-s-error">
            <ErrorZona titulo="No pudimos cargar la prueba del sorteo" texto="Revisa tu conexión e intenta de nuevo." alReintentar={consulta.recargar} />
          </div>
        ) : (
          <Cargando etiqueta="Cargando la prueba del sorteo">
            <div className="cw-s-una cl-pila cl-pila--5" aria-hidden="true">
              <Esqueleto ancho={280} alto={40} />
              <Esqueleto ancho="100%" alto={140} />
              <Esqueleto ancho="100%" alto={240} />
            </div>
          </Cargando>
        )}
      </Pagina>
      {aviso}
    </Marco>
  );
}

function Prueba({ sorteo, alAviso }: { sorteo: SorteoRifa; alAviso: (t: string) => void }) {
  const params = useSearchParams();
  const conEstado = useConEstado();
  const [tecnicos, setTecnicos] = useState(params.get('dialogo') === 'tecnicos');
  const r = sorteo.resultado;
  const n = r?.numeroAleatorio ?? sorteo.numeroAleatorio;
  const base = `/rifas/${encodeURIComponent(sorteo.rifa.id)}/sorteo`;

  if (!r || !n) {
    return (
      <div className="cl-estado" role="status">
        <span className="cl-icono-caja">
          <Icono nombre="verificado" />
        </span>
        <h1 className="cl-estado__titulo">La prueba se publica cuando salga el número</h1>
        <p className="cl-estado__texto">
          El número se pide el {fecha(sorteo.horaAutorizada)} a las {hora(sorteo.horaAutorizada)}, en vivo. Apenas llegue, aquí verás el número, su prueba y el boleto
          ganador.
        </p>
        <Link className="cl-btn cl-btn--secundario" href={conEstado(base)}>
          {sorteo.momento === 'en_vivo' ? 'Ver el sorteo en vivo' : 'Ver el sorteo'}
        </Link>
      </div>
    );
  }

  const fuente = n.fuente;
  const lista = sorteo.listaSellada;
  return (
    <div className="cw-s-una c2-secciones">
      <div className="cl-pila" style={{ gap: 4 }}>
        <p className="cl-rotulo">
          {sorteo.rifa.nombre} · {fecha(sorteo.horaAutorizada)}
        </p>
        <h1 className="cl-h2">{r.vendido ? 'Así salió el número ganador' : 'Así salió el número de este intento'}</h1>
      </div>

      <NumeroDestacado rotulo={r.vendido ? 'Número ganador' : 'Número sorteado'} numero={r.numero}>
        <span className="c2-meta">{r.vendido ? 'Boleto vendido · gana' : 'Boleto sin vender · no hay ganador'}</span>
      </NumeroDestacado>

      <section className="c2-seccion" aria-labelledby="paso-a-paso">
        <h2 className="cl-h3" id="paso-a-paso">
          Paso a paso
        </h2>
        <PasosSorteo sorteo={sorteo} conFecha />
      </section>

      <section className="c2-seccion" aria-labelledby="numero-azar">
        <h2 className="cl-h3" id="numero-azar">
          El número al azar
        </h2>
        <NumeroAzar valor={n.valor} cifras={n.cifras} />
        <div className="s-formula">
          <div className="s-formula__fila">
            <span>Últimas {n.cifras} cifras</span>
            <span>{n.ultimasCifras}</span>
          </div>
          <div className="s-formula__fila">
            <span>¿Se vendió el {n.ultimasCifras}?</span>
            <span>{r.vendido ? 'Sí' : 'No'}</span>
          </div>
          <div className="s-formula__fila s-formula__resultado">
            <span>{r.vendido ? 'Boleto ganador' : 'Resultado'}</span>
            <span>{r.vendido ? `N.º ${r.numero}` : 'Sin ganador'}</span>
          </div>
        </div>
      </section>

      <section className="c2-seccion" aria-labelledby="para-comprobar">
        <h2 className="cl-h3" id="para-comprobar">
          Datos para comprobarlo
        </h2>
        <dl className="c2-datos">
          {fuente.transaccion && (
            <div>
              <dt>Transacción</dt>
              <dd className="cl-dato" title={fuente.transaccion}>
                {huellaCorta(fuente.transaccion)}
              </dd>
            </div>
          )}
          <div>
            <dt>Fecha y hora</dt>
            <dd className="cl-dato">
              {fecha(n.recibidoEn)} · {horaConSegundos(n.recibidoEn)}
            </dd>
          </div>
          <div>
            <dt>Red pública</dt>
            <dd>{fuente.red}</dd>
          </div>
          <div>
            <dt>Servicio de azar</dt>
            <dd>{fuente.servicio}</dd>
          </div>
          {lista && (
            <div>
              <dt>Lista sellada</dt>
              <dd className="cl-dato" title={lista.huella}>
                {huellaCorta(lista.huella)}
              </dd>
            </div>
          )}
          {sorteo.detallesTecnicos && (
            <div>
              <dt>Contrato auditado por</dt>
              <dd>
                {sorteo.detallesTecnicos.auditoria.firma} · <span className="cl-dato">{sorteo.detallesTecnicos.auditoria.fecha}</span>
              </dd>
            </div>
          )}
        </dl>
        <div className="cl-grupo-botones cl-grupo-botones--apilado">
          <EnlaceDato url={fuente.enlaceExplorador} className="cl-btn cl-btn--secundario cl-btn--bloque" alEnsayo={alAviso} siempre>
            <Icono nombre="enlace" />
            Ver en el explorador de bloques
          </EnlaceDato>
          <EnlaceDato url={sorteo.transmision?.grabacion?.enlace} className="cl-btn cl-btn--secundario cl-btn--bloque" alEnsayo={alAviso}>
            <Icono nombre="reproducir" />
            Ver la grabación del sorteo
          </EnlaceDato>
          <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={() => setTecnicos(true)}>
            Detalles técnicos
          </button>
        </div>
      </section>
      <DialogoDetallesTecnicos abierto={tecnicos} alCerrar={() => setTecnicos(false)} sorteo={sorteo} alAviso={alAviso} />
    </div>
  );
}
