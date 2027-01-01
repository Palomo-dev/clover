'use client';

/** `/mensajes/[id]/perfil`: lo que el rifador sabe de quien le escribe. Su alias y lo que compró; nada de contacto. */
import Link from 'next/link';
import { ErrorRepositorio, formatearFecha, formatearPesos, type FichaComprador } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Cargando, EstadoCentrado, EsqueletoEncabezado, EsqueletoLista, Migas, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { Av, Caja, ErrorPagina, plural } from './comun';
import { listaDeBoletos } from './conversacion';

/** Las que ya terminaron van juntas en una sola fila. */
const TERMINADAS = new Set(['premio_entregado', 'liquidada', 'cancelada']);

const lista = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** «03/2026», sin el día. */
const mes = (instante: string) => formatearFecha(instante).slice(3);

export function PantallaPerfilComprador({ id }: { id: string }) {
  const variante = useVariante();
  const celular = useCelular();
  const carga = useDatos(async (r): Promise<FichaComprador | null> => {
    try {
      return await r.obtenerFichaComprador(id);
    } catch (e) {
      // Un bloqueo o una conversación que no es con quien compra: no hay ficha, pero no es una falla.
      if (e instanceof ErrorRepositorio && (e.codigoApi === 'PERFIL_NO_DISPONIBLE' || e.codigo === 'no-encontrado')) return null;
      throw e;
    }
  }, [id]);
  const d = carga.estado === 'listo' && carga.datos ? (variante === 'sin-compras' ? { ...carga.datos, compras: [], teSigueDesde: null, primeraCompra: null } : carga.datos) : null;
  const chat = `/mensajes/${id}`;
  const vivas = d?.compras.filter((c) => !TERMINADAS.has(c.estado)) ?? [];
  const pasadas = d?.compras.filter((c) => TERMINADAS.has(c.estado)) ?? [];
  return (
    <Marco activo="mensajes" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: chat }}>
      {carga.estado === 'cargando' ? (
        <Cargando etiqueta="Cargando el perfil">
          {celular ? null : <EsqueletoEncabezado />}
          <EsqueletoLista filas={3} />
        </Cargando>
      ) : carga.estado === 'error' ? (
        <ErrorPagina {...(celular ? { titulo: 'No pudimos cargar el perfil', texto: 'Vuelve a intentar.' } : {})} alReintentar={carga.recargar} />
      ) : !d ? (
        <EstadoCentrado
          {...(celular ? { icono: 'perfil' as const } : {})}
          titulo="No puedes ver este perfil"
          texto="La conversación ya no existe o hay un bloqueo entre los dos."
          acciones={
            <Boton href="/mensajes" comoEnlace={Link}>
              Volver a Mensajes
            </Boton>
          }
        />
      ) : (
        <>
          <div className="rw-solo-escritorio">
            <Migas pasos={[{ texto: 'Mensajes', href: '/mensajes' }, { texto: d.alias }]} />
          </div>
          <div className="rw-m-perfil">
            <div>
              <div className="rw-m-perfil__quien">
                <Av alias={d.alias} foto={d.foto} lado={76} />
                <div>
                  <h1>{d.alias}</h1>
                  <p className="rw-at-desde">En Clover desde {d.enCloverDesde}</p>
                </div>
              </div>
              <Boton icono="mensajes" href={chat} comoEnlace={Link}>
                Escribirle
              </Boton>
            </div>
            <section aria-labelledby="rw-contigo">
              <h2 id="rw-contigo">Contigo</h2>
              {d.compras.length || d.teSigueDesde ? (
                <ul className="rw-m-lista">
                  {vivas.map((c) => (
                    <li key={c.rifaId}>
                      <Link href={`/rifas/${c.rifaId}?pestana=compradores`}>
                        <Caja icono="boleto" lado={44} />
                        <span>
                          <b>
                            {plural(c.boletos, 'boleto', 'boletos')} de {c.titulo}
                          </b>
                          <small>
                            {celular ? listaDeBoletos(c.numeros, c.cifras, c.boletos).replaceAll('N.º ', '') : `${listaDeBoletos(c.numeros, c.cifras, c.boletos)} · pagó ${formatearPesos(c.pagado)}`}
                          </small>
                        </span>
                        <Icono nombre="adelante" tamano={20} />
                      </Link>
                    </li>
                  ))}
                  {pasadas.length ? (
                    <li>
                      <div>
                        <Caja icono="rifas" lado={44} />
                        <span>
                          <b>{plural(pasadas.length, 'rifa anterior', 'rifas anteriores')}</b>
                          <small>{lista(pasadas.map((c) => c.titulo))}</small>
                        </span>
                      </div>
                    </li>
                  ) : null}
                  {d.primeraCompra && !celular ? (
                    <li>
                      <div>
                        <Caja icono="fecha" lado={44} />
                        <span>
                          <b>Te compró por primera vez el {formatearFecha(d.primeraCompra)}</b>
                        </span>
                      </div>
                    </li>
                  ) : null}
                  {d.teSigueDesde ? (
                    <li>
                      <div>
                        <Caja icono="seguir" lado={44} />
                        <span>
                          <b>Te sigue desde {mes(d.teSigueDesde)}</b>
                        </span>
                      </div>
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className="rw-m-apoyo">Todavía no te ha comprado boletos.</p>
              )}
              <p className="rw-m-apoyo">Ves su alias, no su nombre ni su teléfono. Solo conocerás los datos de quien gane, para entregarle el premio.</p>
            </section>
          </div>
        </>
      )}
    </Marco>
  );
}
