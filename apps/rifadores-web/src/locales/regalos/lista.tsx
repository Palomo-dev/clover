'use client';

/**
 * Regalos de una rifa: el próximo, los anteriores y cuántas rondas quedan.
 * Previas (`?estado=`, solo con el ejemplo): `vacio`, `sin-compradores`, `limite`, `cerradas`, `atrasado`, `cargando`, `error`.
 */
import Link from 'next/link';
import { escenaRegalos, formatearPesos, formatearCantidad, type Conversacion, type RegalosDeRifa, type Rifa, type RondaRegalo } from '@clover/datos-rifadores';
import { Boton, Etiqueta } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { useRifaId } from '@/locales/f6/comunes';
import { Cargando, Columnas, EsqueletoRifa, EstadoCentrado, rutasDeRifa, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { MarcoEsperaApp } from '@/locales/f6/celular/marco-rifa';
import { useVariante } from '@/locales/variante';
import { Caja, ComoFunciona, MarcoRegalos, NotaRegalo, RondasDeLaRifa, rutaRegalo, rutaRegalos } from './comun';
import { ListaRegalosCelular } from './celular/lista';
import { diaYHora, etiquetaRonda, personas, soloDia } from './logica';

interface Datos {
  rifa: Rifa;
  de: RegalosDeRifa;
  conversaciones: Conversacion[];
  cumplidos: { personas: number; total: number; aTiempo: number } | null;
}

export function ListaRegalos() {
  const id = useRifaId();
  const variante = useVariante();
  const carga = useDatos<Datos>(
    async (r) => {
      const [leida, regalos, conversaciones] = await Promise.all([r.obtenerRifa(id), r.obtenerRegalos(id), r.listarConversaciones().catch(() => [])]);
      const de = r.origen === 'ejemplo' ? escenaRegalos(variante, regalos) : regalos;
      const rifa: Rifa = r.origen === 'ejemplo' && variante === 'cerradas' ? { ...leida, estado: 'Ventas cerradas' } : leida;
      // Al cierre, el balance sale de las personas de cada ronda (son 5 como máximo).
      let cumplidos: Datos['cumplidos'] = null;
      if (de.impedimento?.codigo === 'RIFA_NO_EN_VENTA' && de.rondas.length) {
        const detalles = await Promise.all(de.rondas.filter((x) => x.estado !== 'cancelado').map((x) => r.obtenerRegalo(x.codigo)));
        const suma = detalles.map((d) => {
          const hechos = d.ganadores.filter((g) => g.estado === 'cumplido');
          return { personas: hechos.length, total: hechos.length * d.valor, aTiempo: hechos.filter((g) => g.aTiempo).length };
        });
        cumplidos = suma.reduce((a, b) => ({ personas: a.personas + b.personas, total: a.total + b.total, aTiempo: a.aTiempo + b.aTiempo }), { personas: 0, total: 0, aTiempo: 0 });
      }
      return { rifa, de, conversaciones, cumplidos };
    },
    [id, variante],
  );
  const atras = `/rifas/${encodeURIComponent(id)}`;
  const celular = useCelular();

  if (celular && (variante === 'error' || carga.estado === 'error')) return <MarcoEsperaApp seguida id={id} titulo="" cargando="Cargando tus regalos" error="No pudimos cargar tus regalos" texto="Los que programaste siguen en pie." alReintentar={carga.recargar} />;
  if (celular && (variante === 'cargando' || carga.estado !== 'listo')) return <MarcoEsperaApp seguida id={id} titulo="" grande="Regalos" cargando="Cargando tus regalos" />;
  if (celular && carga.estado === 'listo') return <ListaRegalosCelular rifa={carga.datos.rifa} de={carga.datos.de} balance={carga.datos.cumplidos} />;

  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <Marco activo="rifas" celular={{ titulo: 'Regalos', atras }}>
        <Cargando etiqueta="Cargando tus regalos">
          <EsqueletoRifa />
          <div className="rw-g-esq">
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </div>
        </Cargando>
      </Marco>
    );
  }
  if (variante === 'error' || carga.estado === 'error') {
    return (
      <Marco activo="rifas" celular={{ titulo: 'Regalos', atras }}>
        <EstadoCentrado tono="error" icono="sin-red" titulo="No pudimos cargar tus regalos" texto="Los que programaste siguen en pie. Intenta de nuevo." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      </Marco>
    );
  }
  const { rifa, de, conversaciones, cumplidos } = carga.datos;
  const rutas = rutasDeRifa(rifa);
  const codigo = de.impedimento?.codigo;
  const cerradas = codigo === 'RIFA_NO_EN_VENTA';
  const [proximo, siguen, anteriores] = separar(de.rondas);
  const lateral = (
    <div className="rw-g-lado">
      <RondasDeLaRifa de={de} />
      {cerradas ? null : <ComoFunciona />}
      <NotaRegalo />
    </div>
  );
  const nuevo = (
    <Boton variante="compra" icono="mas" href={`${rutaRegalos(rifa.id)}/nuevo`} comoEnlace={Link}>
      Nuevo regalo
    </Boton>
  );

  return (
    <MarcoRegalos rifa={rifa} conversaciones={conversaciones} atras={atras} titulo="Regalos" compartir={!de.puedeCrear && codigo !== 'REGALO_SIN_COMPRADORES'}>
      {de.rondas.length ? (
        <header className="rw-g-cabeza">
          <div>
            <h2>Regalos</h2>
            <p>{cerradas ? 'Las ventas cerraron. Ya no se pueden crear más regalos.' : 'Sorpresas para quienes ya compraron.'}</p>
          </div>
          {de.puedeCrear ? nuevo : null}
        </header>
      ) : null}
      <Columnas ancho={380} lateral={lateral} etiquetaLateral="Rondas y cómo funciona">
        {codigo === 'REGALO_SIN_COMPRADORES' ? (
          <EstadoCentrado
            tono="vacio"
            icono="perfil"
            nivel={2}
            titulo="Primero necesitas compradores"
            texto="Cuando alguien compre, podrás elegir a quién regalarle."
            acciones={
              <Boton variante="compra" href={rutas.compartir} comoEnlace={Link}>
                Compartir la rifa
              </Boton>
            }
          />
        ) : !de.rondas.length ? (
          cerradas ? (
            <EstadoCentrado tono="vacio" icono="regalo" nivel={2} titulo="Esta rifa no tuvo regalos" texto={de.impedimento?.mensaje ?? ''} />
          ) : (
            <section className="rw-g-vacio">
              <div>
                <h2>Regala algo a quienes te compran</h2>
                <p>Dinero, un bono o un producto. Tú decides cuánto y cuándo; el sistema elige al azar.</p>
                {de.puedeCrear ? (
                  <Boton variante="compra" href={`${rutaRegalos(rifa.id)}/nuevo`} comoEnlace={Link}>
                    Crear un regalo
                  </Boton>
                ) : (
                  <p>{de.impedimento?.mensaje}</p>
                )}
              </div>
              <span className="rw-g-vacio__dibujo">
                <Caja nombre="regalo" />
              </span>
            </section>
          )
        ) : (
          <>
            {de.impedimento && !cerradas ? (
              <div className="rw-g-aviso">
                <Caja nombre="regalo" />
                <p>
                  <b>{codigo === 'REGALOS_LIMITE' ? `Ya hiciste las ${de.maximo} rondas de esta rifa` : codigo === 'REGALO_ATRASADO' ? 'Tienes un regalo sin entregar' : 'Por ahora no puedes crear otro'}</b>
                  <span>{codigo === 'REGALOS_LIMITE' ? `En tu próxima rifa puedes hacer otras ${de.maximo}.` : codigo === 'REGALO_ATRASADO' ? 'Cuando subas la prueba, podrás crear otro.' : de.impedimento.mensaje}</span>
                </p>
              </div>
            ) : null}
            {proximo ? (
              <section className="rw-g-proximo">
                <div>
                  <p>{proximo.estado === 'programado' ? 'Próximo regalo' : 'Eligiendo ahora'}</p>
                  <h3>{proximo.que}</h3>
                  <p>
                    {diaYHora(proximo.elegirEn)}
                    {proximo.participan ? ` · Participan ${personas(proximo.participan)}` : ''}
                  </p>
                </div>
                <Boton variante="secundario" href={rutaRegalo(rifa.id, proximo.codigo)} comoEnlace={Link}>
                  Ver detalle
                </Boton>
              </section>
            ) : null}
            <Rondas titulo="Los que siguen" rondas={siguen} rifa={rifa.id} fecha={diaYHora} />
            <Rondas titulo={cerradas ? null : 'Rondas anteriores'} rondas={anteriores} rifa={rifa.id} fecha={soloDia} />
            {cumplidos ? (
              <dl className="rw-g-cifras">
                <div>
                  <dt>Personas</dt>
                  <dd>{formatearCantidad(cumplidos.personas)}</dd>
                  <dd>recibieron algo</dd>
                </div>
                <div>
                  <dt>Entregaste</dt>
                  <dd>{formatearPesos(cumplidos.total)}</dd>
                </div>
                <div>
                  <dt>A tiempo</dt>
                  <dd>
                    {cumplidos.aTiempo} de {cumplidos.personas}
                  </dd>
                </div>
              </dl>
            ) : null}
          </>
        )}
      </Columnas>
    </MarcoRegalos>
  );
}

function Rondas({ titulo, rondas, rifa, fecha }: { titulo: string | null; rondas: readonly RondaRegalo[]; rifa: string; fecha: (iso: string) => string }) {
  if (!rondas.length) return null;
  return (
    <section>
      {titulo ? <h2 className="rw-g-t2 rw-g-t2--aire">{titulo}</h2> : null}
      <ul className="rw-g-rondas">
        {rondas.map((r, i) => {
          const e = etiquetaRonda(r);
          return (
            <li key={`${r.codigo}-${i}`}>
              <Link href={rutaRegalo(rifa, r.codigo)}>
                <Caja nombre="regalo" />
                <span>
                  <b>{r.nombre}</b>
                  <small>
                    {r.que} · {fecha(r.elegirEn)}
                  </small>
                </span>
                <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
                <i aria-hidden="true">Ver</i>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** El primero que viene (programado o eligiéndose), los que le siguen, y los de antes, del más nuevo al más viejo. */
export function separar(rondas: readonly RondaRegalo[]): [RondaRegalo | null, RondaRegalo[], RondaRegalo[]] {
  const vivas = rondas.filter((r) => r.estado === 'programado' || r.estado === 'cerrado' || r.estado === 'solicitado').sort((a, b) => Date.parse(a.elegirEn) - Date.parse(b.elegirEn));
  return [vivas[0] ?? null, vivas.slice(1), rondas.filter((r) => !vivas.includes(r))];
}
