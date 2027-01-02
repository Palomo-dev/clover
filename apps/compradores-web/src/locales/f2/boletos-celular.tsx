'use client';

/**
 * C9 · Boletos en celular, con el orden y las piezas de la app: el título con su botón para verificar, los filtros, el
 * premio por reclamar en Trébol y una sola tarjeta por sección, con una fila por rifa y sus números debajo.
 */
import Link from 'next/link';
import { useState } from 'react';
import { avancePremio, cantidad, fecha, miles, numeroBoleto, type BoletoConRifa, type Reclamo } from '@clover/datos-compradores';
import { CifraMonumental, Etiqueta, Icono, useIdioma } from '@clover/ui-web';
import { BannerExcluido } from '@/locales/control/en-compra';
import { FotoRifa } from '@/locales/kit/rifa';
import { Columna, EnlaceCelular, EstadoCelular, FichaChica, MensajeCelular, Seccion, TituloGrande } from './celular';
import { textoCuenta } from './formato';
import { useCuenta } from './piezas';

export type FiltroBoletos = 'todos' | 'por_sortear' | 'sorteados';
export interface GrupoBoletos {
  rifaId: string;
  items: BoletoConRifa[];
  seccion: 'accion' | 'proximos' | 'realizados';
  reclamo?: Reclamo;
}

const FILTROS: readonly [FiltroBoletos, string][] = [
  ['todos', 'Todos'],
  ['por_sortear', 'Por sortear'],
  ['sorteados', 'Sorteados'],
];
/** Con más boletos que estos en una rifa, el resto se abre con «+4 más». */
const A_LA_VISTA = 6;

export function BoletosCelular({
  estado,
  grupos,
  total,
  filtro,
  alFiltrar,
  alReintentar,
  excluida,
  pedido,
}: {
  estado: 'cargando' | 'listo' | 'error';
  grupos: GrupoBoletos[];
  total: number;
  filtro: FiltroBoletos;
  alFiltrar: (f: FiltroBoletos) => void;
  alReintentar: () => void;
  excluida: boolean;
  /** El boleto con el que se llegó, desde la compra. */
  pedido: string | null;
}) {
  const { t } = useIdioma();
  const vacio = estado === 'listo' && grupos.length === 0;
  const visibles = grupos.filter((g) => (filtro === 'todos' ? true : filtro === 'por_sortear' ? g.seccion === 'proximos' : g.seccion !== 'proximos'));
  return (
    <Columna corta>
      <TituloGrande
        {...(estado === 'listo' && !vacio ? { detalle: `${cantidad(grupos.length, 'rifa')} · ${cantidad(total, 'boleto')}` } : {})}
        derecha={
          <Link className="cl-btn-icono cl-btn-icono--relleno cb-redondo" href="/verificar" aria-label={t('Verificar un boleto')}>
            <Icono nombre="qr" />
          </Link>
        }
      >
        Boletos
      </TituloGrande>
      <BannerExcluido />
      {estado === 'error' ? (
        <EstadoCelular
          error
          icono="alerta"
          titulo="No pudimos cargar tus boletos"
          texto="Revisa tu conexión e intenta de nuevo. Tus boletos siguen registrados a tu nombre."
          acciones={
            <button type="button" className="cl-btn" onClick={alReintentar}>
              {t('Intentar de nuevo')}
            </button>
          }
        />
      ) : vacio ? (
        <MensajeCelular
          icono="boleto"
          titulo="Aún no tienes boletos"
          nivel={2}
          texto={excluida ? 'Los que tengas en juego aparecen aquí, con su resultado.' : 'Cuando compres uno, aparece aquí con su número, la fecha del sorteo y el resultado.'}
          acciones={
            !excluida && (
              <>
                <Link className="cl-btn" href="/descubrir">
                  {t('Descubrir rifas')}
                </Link>
                <Link className="cl-btn cl-btn--secundario" href="/rifas">
                  {t('Ver el catálogo')}
                </Link>
              </>
            )
          }
        />
      ) : (
        <>
          <div className="cb-chips" role="group" aria-label={t('Filtrar boletos')}>
            {FILTROS.map(([id, texto]) => (
              <button key={id} className="cl-chip" type="button" aria-pressed={filtro === id} onClick={() => alFiltrar(id)}>
                {t(texto)}
              </button>
            ))}
          </div>
          {estado === 'cargando' ? (
            <div className="cb-carga" role="status" aria-label={t('Cargando tus boletos')}>
              <span className="cl-esqueleto" style={{ height: 220 }} />
              <span className="cl-esqueleto" style={{ height: 180 }} />
            </div>
          ) : visibles.length === 0 ? (
            <EstadoCelular
              icono="boleto"
              titulo={filtro === 'por_sortear' ? 'No tienes boletos por sortear' : 'Todavía no se ha sorteado ninguna'}
              acciones={
                <button type="button" className="cl-btn cl-btn--texto" onClick={() => alFiltrar('todos')}>
                  {t('Ver todos')}
                </button>
              }
            />
          ) : (
            <>
              {visibles
                .filter((g) => g.seccion === 'accion')
                .map((g) => (
                  <Ganado key={g.rifaId} grupo={g} />
                ))}
              {(['proximos', 'realizados'] as const).map((s) => {
                const suyos = visibles.filter((g) => g.seccion === s);
                if (!suyos.length) return null;
                return (
                  <Seccion key={s} id={`boletos-${s}`} titulo={s === 'proximos' ? 'Próximos sorteos' : 'Ya se jugaron'}>
                    <ul className="ca-grupo">
                      {suyos.map((g) => (
                        <FilaRifa key={g.rifaId} grupo={g} pedido={pedido} />
                      ))}
                    </ul>
                  </Seccion>
                );
              })}
            </>
          )}
        </>
      )}
    </Columna>
  );
}

/** El premio por reclamar: lo único de la pantalla que tiene plazo. */
function Ganado({ grupo }: { grupo: GrupoBoletos }) {
  const { t } = useIdioma();
  const ganador = grupo.items.find((i) => i.boleto.estado === 'ganador');
  if (!ganador) return null;
  const { boleto, rifa } = ganador;
  const { reclamo } = grupo;
  const avance = avancePremio(reclamo);
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const plazo = !reclamo ? null : avance === 'por_reclamar' ? `Reclama antes del ${fecha(reclamo.plazo)}` : reclamo.combo ? `Vas en ${reclamo.combo.entregados} de ${reclamo.combo.total}` : 'Ya te lo entregaron';
  const combo = Boolean(reclamo?.combo ?? rifa.esCombo);
  return (
    <article className="cl-bloque cl-bloque--trebol cb-ganado">
      <Link href={`/boletos/${boleto.id}`} aria-label={t(`${rifa.nombre}, ganador, boleto ${numero}`)}>
        <span className="cb-ganado__plazo">
          <Etiqueta tono="ganador" icono="ganador">
            {t('Ganador')}
          </Etiqueta>
          {plazo && <b>{t(plazo)}</b>}
        </span>
        <CifraMonumental valor={numero} tamano="numero" />
        <strong>{rifa.nombre}</strong>
        {/* Los otros números de esta rifa no se ven aquí: sin decirlo, el total de arriba no cuadra. */}
        {grupo.items.length > 1 && <small>{t(`Jugaste con ${miles(grupo.items.length)} boletos`)}</small>}
      </Link>
      <Link className="cl-btn cl-btn--bloque" href={`/boletos/${boleto.id}/premio`}>
        {t(avance === 'por_reclamar' ? (combo ? 'Reclamar mis premios' : 'Reclamar mi premio') : combo ? 'Ver mis premios' : 'Ver mi premio')}
      </Link>
    </article>
  );
}

/** Una rifa con sus números. La fila abre el primer boleto; cada número, el suyo. */
function FilaRifa({ grupo, pedido }: { grupo: GrupoBoletos; pedido: string | null }) {
  const { t } = useIdioma();
  const [todos, setTodos] = useState(() => grupo.items.findIndex((i) => i.boleto.id === pedido) >= A_LA_VISTA);
  const cuenta = useCuenta(grupo.items[0]?.rifa.fechaSorteo);
  const primero = grupo.items[0];
  if (!primero) return null;
  const { rifa } = primero;
  const num = (n: string) => numeroBoleto(n, rifa.cifras);
  const gano = grupo.items.find((i) => i.boleto.estado === 'ganador');
  const perdio = grupo.items.every((i) => i.boleto.estado === 'no_ganador');
  const loteria = rifa.loteria || 'Número aleatorio';
  const detalle = gano
    ? `Ganaste · ${loteria}`
    : rifa.resultado
      ? `Ganó el ${num(rifa.resultado.numeroGanador)} · ${loteria}`
      : perdio
        ? `Esta vez no ganaste · ${loteria}`
        : `${cuenta ? textoCuenta(cuenta) : `Sorteo ${fecha(rifa.fechaSorteo)}`} · ${loteria}`;
  // Lo que lee un lector de pantalla no cambia cada segundo.
  const dicho = !gano && !rifa.resultado && !perdio && cuenta?.tipo === 'horas' ? `Sorteo ${fecha(rifa.fechaSorteo)}` : detalle;
  const ocultos = todos ? 0 : grupo.items.length - A_LA_VISTA;
  return (
    <li className="cb-rifa">
      <Link href={`/boletos/${primero.boleto.id}`} aria-label={t(`${rifa.nombre}, ${dicho}, ${grupo.items.length === 1 ? 'boleto' : 'boletos'} ${grupo.items.map((i) => num(i.boleto.numero)).join(', ')}`)}>
        <span className="cb-rifa__foto">
          <FotoRifa rifa={rifa} chica />
        </span>
        <span className="cb-rifa__texto">
          <b>{rifa.nombre}</b>
          <small>{t(detalle)}</small>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </Link>
      <div className="cb-rifa__numeros">
        {(todos ? grupo.items : grupo.items.slice(0, A_LA_VISTA)).map(({ boleto }) => (
          <FichaChica
            key={boleto.id}
            numero={num(boleto.numero)}
            tono={boleto.estado === 'ganador' ? 'ganador' : boleto.estado === 'no_ganador' ? 'apagado' : 'normal'}
            href={`/boletos/${boleto.id}`}
            actual={boleto.id === pedido}
          />
        ))}
        {ocultos > 0 && (
          <button type="button" className="cb-rifa__mas" onClick={() => setTodos(true)} aria-label={t(`Ver ${ocultos} ${ocultos === 1 ? 'boleto' : 'boletos'} más`)}>
            +{ocultos} {t('más')}
          </button>
        )}
        {rifa.resultado && (
          <span className="cb-rifa__resultado">
            <EnlaceCelular href={`/boletos/${(gano ?? primero).boleto.id}/resultado`} etiqueta={`Ver el resultado de ${rifa.nombre}`}>
              Ver resultado
            </EnlaceCelular>
          </span>
        )}
      </div>
    </li>
  );
}
