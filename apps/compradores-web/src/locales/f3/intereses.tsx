'use client';

/** C18 · Intereses: la rejilla de losas con su dibujo, igual en Perfil, en el primer ingreso y en las píldoras de un perfil. */
import { CATEGORIAS, type Categoria } from '@clover/datos-compradores';
import type { NombreCategoria } from '@clover/tokens/categorias';
import { Icono, Ilustracion, TarjetaInteres } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Cargando, ErrorCarga } from '@/locales';

/** Dibujo y nombre corto de cada grupo de la lista única. Un grupo nuevo del servidor se ve con su nombre. */
const DIBUJO: Partial<Record<string, [NombreCategoria, string?]>> = {
  Motos: ['motos'],
  Carros: ['carros'],
  Tecnología: ['tecnologia'],
  Hogar: ['hogar'],
  Electrodomésticos: ['electrodomesticos'],
  Viajes: ['viajes'],
  'Deportes y bicicletas': ['deportes', 'Deportes y bicis'],
  Videojuegos: ['videojuegos'],
  'Instrumentos musicales': ['musica', 'Música'],
  Herramientas: ['herramientas'],
  Vivienda: ['hogar'],
};

/** El dibujo de una categoría, si lo tiene. */
export const dibujoDe = (nombre: string): NombreCategoria | undefined => DIBUJO[nombre]?.[0];

const DE_SUBCATEGORIA = [
  [/celular|comput|televis/i, 'tecnologia'],
  [/hogar|mueble/i, 'hogar'],
  [/biciclet|deporte/i, 'deportes'],
] as const;

/** El servidor aprende por subcategoría («Celulares»), que usa el dibujo de su grupo. */
export const dibujoDeGusto = (nombre: string): NombreCategoria | undefined => dibujoDe(nombre) ?? DE_SUBCATEGORIA.find(([es]) => es.test(nombre))?.[1];

export function DibujoGusto({ nombre, tamano = 48 }: { nombre: string; tamano?: 24 | 28 | 32 | 36 | 40 | 48 | 56 }) {
  const c = dibujoDeGusto(nombre);
  return c ? <Ilustracion categoria={c} tamano={tamano} /> : <Icono nombre="premio" tamano={tamano < 32 ? 24 : 32} />;
}

export const elegidos = (n: number) => `${n} ${n === 1 ? 'elegido' : 'elegidos'}`;

const LOSAS = 'cw-p-intereses';
/** El orden de la app; un grupo nuevo del servidor va al final. */
const puesto = (nombre: string): number => {
  const i = (CATEGORIAS as readonly string[]).indexOf(nombre);
  return i < 0 ? CATEGORIAS.length : i;
};
export const enOrden = <T extends { nombre: string }>(grupos: readonly T[]): T[] => [...grupos].sort((a, b) => puesto(a.nombre) - puesto(b.nombre));

/** `clase`: la de las losas; en celular son las de la app. */
export function RejillaIntereses({ valor, alCambiar, deshabilitada, clase = LOSAS }: { valor: Categoria[]; alCambiar: (v: Categoria[]) => void; deshabilitada?: boolean; clase?: string }) {
  const catalogo = useConsulta((r) => r.catalogoCategorias(), []);
  if (catalogo.estado === 'cargando') return <RejillaCargando clase={clase} />;
  if (catalogo.estado === 'error') {
    return <ErrorCarga titulo="No pudimos cargar las categorías" texto="Revisa tu conexión e inténtalo de nuevo." alReintentar={catalogo.recargar} />;
  }
  const grupos = clase === LOSAS ? catalogo.datos.grupos : enOrden(catalogo.datos.grupos);
  return (
    <div className={clase} role="group" aria-label="Categorías de premios">
      {grupos.map((g) => {
        const c = g.nombre as Categoria;
        const [categoria, corto] = DIBUJO[c] ?? ['tecnologia' as const];
        const si = valor.includes(c);
        return (
          <TarjetaInteres
            key={c}
            categoria={categoria}
            texto={corto ?? c}
            elegida={si}
            disabled={deshabilitada}
            {...((corto ?? c).length > 13 ? { className: 'es-largo' } : {})}
            alAlternar={() => alCambiar(si ? valor.filter((x) => x !== c) : [...valor, c])}
          />
        );
      })}
    </div>
  );
}

export function RejillaCargando({ clase = 'cw-p-intereses' }: { clase?: string }) {
  return (
    <Cargando etiqueta="Cargando las categorías">
      <div className={clase}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="cl-esqueleto" />
        ))}
      </div>
    </Cargando>
  );
}

/** Píldoras de solo lectura con el dibujo de cada interés. */
export function PildorasIntereses({ intereses }: { intereses: Categoria[] }) {
  return (
    <ul className="cw-p-pildoras">
      {intereses.map((c) => {
        const d = DIBUJO[c];
        return (
          <li key={c}>
            {d && <Ilustracion categoria={d[0]} tamano={24} />}
            {d?.[1] ?? c}
          </li>
        );
      })}
    </ul>
  );
}
