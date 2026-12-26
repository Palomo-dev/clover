'use client';

/** Regalos · lo que comparten la lista y el detalle: el marco con la cabecera de la rifa, las tarjetas laterales y el reloj. */
import type { ReactNode } from 'react';
import type { Conversacion, InstanteISO, RegalosDeRifa, RepositorioRifadores, Rifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import Link from 'next/link';
import { HORA_ESCENA } from '@/locales/f6/datos-locales';
import { rutaConversacion } from '@/locales/f6/comunes';
import { CabeceraRifa, etapaDeRifa, rutasDeRifa } from '@/locales/kit';
import { Marco, type PropsMarco } from '@/locales/marcos';
import { soloDia } from './logica';

/** El momento de la pantalla: con el ejemplo, la escena; con la API, el reloj en hora de Colombia. */
export async function ahoraDe(r: RepositorioRifadores): Promise<InstanteISO> {
  if (r.origen === 'ejemplo') return `${(await r.obtenerSesion())?.hoy ?? '2026-11-30'}T${HORA_ESCENA}:00-05:00`;
  return `${new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 19)}-05:00`;
}

export const rutaRegalos = (rifaId: string) => `/rifas/${encodeURIComponent(rifaId)}/regalos`;
export const rutaRegalo = (rifaId: string, codigo: string) => `${rutaRegalos(rifaId)}/${encodeURIComponent(codigo)}`;

export const canalDe = (conversaciones: readonly Conversacion[], rifaId: string) => conversaciones.find((c) => c.tipo === 'canal' && c.rifaId === rifaId);

export function MarcoRegalos({
  rifa,
  conversaciones,
  atras,
  titulo,
  compartir = true,
  children,
  ...resto
}: {
  rifa: Rifa;
  conversaciones: readonly Conversacion[];
  /** Adónde vuelve la flecha del celular. */
  atras: string;
  titulo: string;
  /** `false` cuando la página ya tiene su propia acción principal: «Compartir» pasa a segundo plano. */
  compartir?: boolean;
  children: ReactNode;
} & Partial<PropsMarco>) {
  const rutas = rutasDeRifa(rifa, rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id));
  return (
    <Marco activo="rifas" celular={{ titulo, atras }} {...resto}>
      <CabeceraRifa
        rifa={rifa}
        activa="regalos"
        canal={rutas.canal}
        acciones={
          etapaDeRifa(rifa.estado) === 'venta' ? (
            <Boton variante={compartir ? 'compra' : 'secundario'} icono="compartir" href={rutas.compartir} comoEnlace={Link}>
              Compartir
            </Boton>
          ) : undefined
        }
      />
      {children}
    </Marco>
  );
}

export function RondasDeLaRifa({ de }: { de: Pick<RegalosDeRifa, 'usadas' | 'maximo' | 'antesDe'> }) {
  return (
    <div className="rw-g-cupo">
      <p>
        <b>Rondas de esta rifa</b>
        <strong>
          {de.usadas} de {de.maximo}
        </strong>
      </p>
      <span className="rw-g-cupo__barra" aria-hidden="true">
        {Array.from({ length: de.maximo }, (_, i) => (
          <i key={i} className={i < de.usadas ? 'is-usada' : undefined} />
        ))}
      </span>
      {de.antesDe ? <small>Puedes hacer rondas hasta que cierren las ventas, el {soloDia(de.antesDe)}.</small> : null}
    </div>
  );
}

/** Línea de pasos: lo hecho en trébol, el actual en negro. */
export function LineaPasos({ pasos, hechos, sinActual }: { pasos: readonly { titulo: string; apoyo?: string }[]; hechos: number; sinActual?: boolean }) {
  return (
    <ol className="rw-g-pasos">
      {pasos.map((p, i) => {
        const actual = i === hechos && !sinActual;
        return (
          <li key={p.titulo} className={i < hechos ? 'is-hecho' : actual ? 'is-actual' : undefined} aria-current={actual ? 'step' : undefined}>
            <i aria-hidden="true">{i < hechos ? <Icono nombre="check" tamano={16} /> : null}</i>
            <span>
              <b>{p.titulo}</b>
              {p.apoyo ? <small>{p.apoyo}</small> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export const Caja = ({ nombre }: { nombre: NombreIcono }) => (
  <span className="cl-icono-caja">
    <Icono nombre={nombre} tamano={24} />
  </span>
);

const PASOS: readonly { icono: NombreIcono; titulo: string; apoyo: string }[] = [
  { icono: 'perfil', titulo: 'Una oportunidad por persona', apoyo: 'No importa cuántos boletos tenga' },
  { icono: 'azar', titulo: 'Elige el sistema, no tú', apoyo: 'Queda una prueba que cualquiera revisa' },
  { icono: 'camara', titulo: 'Subes la prueba en 3 días', apoyo: 'Foto, video o comprobante' },
];

export function ComoFunciona() {
  return (
    <section>
      <h2 className="rw-g-t2">Cómo funciona</h2>
      <ul className="rw-g-filas">
        {PASOS.map((p) => (
          <li key={p.titulo}>
            <Caja nombre={p.icono} />
            <span>
              <b>{p.titulo}</b>
              <small>{p.apoyo}</small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NotaRegalo() {
  return <p className="rw-g-nota">Un regalo no es el premio de la rifa ni lo reemplaza. Lo pagas tú, directo a quien gane. Clover no recibe ni guarda esa plata.</p>;
}

/** Datos en renglones: etiqueta a la izquierda, valor a la derecha. */
export function Renglones({ filas }: { filas: readonly { etiqueta: string; valor: ReactNode; grande?: boolean }[] }) {
  return (
    <dl className="rw-g-renglones">
      {filas.map((f) => (
        <div key={f.etiqueta}>
          <dt>{f.etiqueta}</dt>
          <dd className={f.grande ? 'is-grande' : undefined}>{f.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Fallo({ children }: { children: ReactNode }) {
  return (
    <p className="rw-error" role="alert">
      <Icono nombre="alerta" tamano={16} />
      {children}
    </p>
  );
}

export const mensajeDe = (e: unknown, respaldo: string) => (e instanceof Error && e.message ? e.message : respaldo);
