'use client';

/** C18 · Intereses: la rejilla de losas con su dibujo, igual en Perfil, en el primer ingreso y en las píldoras de un perfil. */
import type { Categoria } from '@clover/datos-compradores';
import type { NombreCategoria } from '@clover/tokens/categorias';
import { Ilustracion, TarjetaInteres } from '@clover/ui-web';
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

export const elegidos = (n: number) => `${n} ${n === 1 ? 'elegido' : 'elegidos'}`;

export function RejillaIntereses({ valor, alCambiar, deshabilitada }: { valor: Categoria[]; alCambiar: (v: Categoria[]) => void; deshabilitada?: boolean }) {
  const catalogo = useConsulta((r) => r.catalogoCategorias(), []);
  if (catalogo.estado === 'cargando') return <RejillaCargando />;
  if (catalogo.estado === 'error') {
    return <ErrorCarga titulo="No pudimos cargar las categorías" texto="Revisa tu conexión e inténtalo de nuevo." alReintentar={catalogo.recargar} />;
  }
  return (
    <div className="cw-p-intereses" role="group" aria-label="Categorías de premios">
      {catalogo.datos.grupos.map((g) => {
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

export function RejillaCargando() {
  return (
    <Cargando etiqueta="Cargando las categorías">
      <div className="cw-p-intereses">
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
