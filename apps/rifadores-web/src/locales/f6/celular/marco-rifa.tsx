'use client';

/** El marco en celular de lo que sale de una rifa: sorteo, entrega, sello y liquidación. La miniatura va en la cabecera y no hay pestañas abajo. */
import type { ReactNode } from 'react';
import type { Rifa } from '@clover/datos-rifadores';
import { useIdioma } from '@clover/ui-web';
import { MiniaturaPremio, rutasDeRifa, type TonoMiniatura } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { MosaicoCombo } from '../../f5/combo-piezas';
import { ErrorApp, LineaApp, SiluetaApp, TarjetaApp, type PasoApp } from './piezas';
import type { PasoLinea } from '../piezas-sorteo';

export function MiniaturaCabecera({ rifa, tono }: { rifa: Pick<Rifa, 'premio' | 'combo'>; tono: TonoMiniatura }) {
  return rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-ec-mosaico" /> : <MiniaturaPremio premio={rifa.premio} tono={tono} className="rw-mini--40" />;
}

export function MarcoRifaApp({ rifa, tono = 'menta', titulo, atras, capas, aire = 14, propio, noche, acciones, children }: { rifa: Pick<Rifa, 'id' | 'titulo' | 'premio' | 'combo'>; /** Sin tono no lleva miniatura. */ tono?: TonoMiniatura | null; /** Vacío: la cabecera va sin título y la página trae el suyo. */ titulo?: string; atras?: string | (() => void); capas?: ReactNode; aire?: 14 | 16 | 20 | 24; /** La página trae su propio título de nivel 1. */ propio?: boolean; /** Página negra: la elección al azar. */ noche?: boolean; /** A la derecha de la cabecera. */ acciones?: ReactNode; children: ReactNode }) {
  const { t } = useIdioma();
  const nombre = titulo === undefined ? rifa.titulo : titulo && t(titulo);
  return (
    <Marco
      activo="rifas"
      sinBarra="celular"
      celular={{ ...(nombre ? { titulo: nombre } : {}), atras: atras ?? rutasDeRifa(rifa).resumen, ...(tono ? { inicio: <MiniaturaCabecera rifa={rifa} tono={tono} /> } : {}), ...(acciones ? { acciones } : {}) }}
      claseContenido={`rwa${aire === 24 ? '' : ` rwa--${aire}`}${noche ? ' rwa-noche' : ''}`}
      capas={capas}
    >
      {nombre && !propio ? <h1 className="cl-solo-lector">{nombre}</h1> : null}
      {children}
    </Marco>
  );
}

/** Cargando o con error: solo la cabecera y su estado. */
export function MarcoEsperaApp({ id, titulo, atras, error, alReintentar, cargando, bloque, filas, seguida, grande, texto }: { id: string; /** Vacío: sin título en la cabecera. */ titulo: string; /** Por defecto, el panel de la rifa. */ atras?: string; /** El título dentro de la página, mientras carga. */ grande?: string; filas?: number; seguida?: boolean; error?: string | undefined; texto?: string; alReintentar?: () => void; cargando: string; bloque?: number }) {
  const { t } = useIdioma();
  return (
    <Marco activo="rifas" sinBarra="celular" celular={{ ...(titulo ? { titulo: t(titulo) } : {}), atras: atras ?? rutasDeRifa({ id }).resumen }} claseContenido="rwa">
      {error && alReintentar ? <ErrorApp nivel={1} titulo={error} {...(texto ? { texto } : {})} alReintentar={alReintentar} /> : (
        <>
          {grande ? <h1 className="rwa-h1">{t(grande)}</h1> : null}
          <SiluetaApp etiqueta={cargando} {...(bloque ? { bloque } : {})} {...(filas ? { filas } : {})} {...(seguida ? { seguida } : {})} />
        </>
      )}
    </Marco>
  );
}

/** Los pasos de la web con la letra de la app: las fechas y horas van más pequeñas que los textos. */
export const aPasosApp = (pasos: readonly PasoLinea[], iguales = false): PasoApp[] =>
  pasos.map(({ titulo, detalle, estado }) => ({ titulo, estado, ...(detalle ? (!iguales && /^(Hoy\b|\d{2}[/:]\d{2}|huella )/.test(detalle) ? { fecha: detalle } : { texto: detalle }) : {}) }));

export function PasosApp({ pasos, iguales }: { pasos: readonly PasoLinea[]; /** Las fechas, del mismo tamaño que los textos. */ iguales?: boolean }) {
  return (
    <TarjetaApp>
      <LineaApp pasos={aPasosApp(pasos, iguales)} />
    </TarjetaApp>
  );
}
