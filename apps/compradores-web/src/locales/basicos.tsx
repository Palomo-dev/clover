/**
 * Componentes locales pequeños. Usan las clases cl- de clover.css (copia local del diseño).
 * Cuando @clover/ui-web tenga su equivalente listo, se cambia aquí y no en cada pantalla.
 */
import type { ReactNode } from 'react';

export type NombreIcono = string;

/** Ícono de línea del sprite oficial (`public/iconos.svg`). Decorativo salvo que lleve `etiqueta`. */
export function Icono({
  nombre,
  tam,
  etiqueta,
  className,
}: {
  nombre: NombreIcono;
  tam?: 16 | 20 | 24 | 32 | 40 | 48;
  etiqueta?: string;
  className?: string;
}) {
  const clases = ['cl-icono', tam && tam !== 24 ? `cl-icono--${tam}` : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <svg className={clases} aria-hidden={etiqueta ? undefined : true} role={etiqueta ? 'img' : undefined} aria-label={etiqueta}>
      <use href={`/iconos.svg#cl-i-${nombre}`} />
    </svg>
  );
}

/** Firma de Clover. Nunca se redibuja: son los SVG maestros de `diseno/marca/logo`. */
export function Firma({ negativo, simbolo, className, ancho }: { negativo?: boolean; simbolo?: boolean; className?: string; ancho?: number }) {
  const archivo = `${simbolo ? 'clover_simbolo' : 'clover_horizontal'}_${negativo ? 'negativo' : 'positivo'}_sinfondo.svg`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/marca/${archivo}`} alt={simbolo ? '' : 'Clover'} className={className} width={ancho} />
  );
}

export const TEXTO_RESPONSABLE = 'Juega con responsabilidad · +18 · Aplican condiciones';

/** Línea de juego responsable: va en toda pantalla donde se compra. */
export function Responsable({ className }: { className?: string }) {
  return <p className={['cl-responsable', className ?? ''].filter(Boolean).join(' ')}>{TEXTO_RESPONSABLE}</p>;
}

/** Banda de ensayo, a todo el ancho y fija arriba. */
export function BandaEnsayo() {
  return (
    <div className="cl-banda-ensayo" role="status">
      <b>ENSAYO</b>
      <span>Entorno de ensayo · Ninguna compra es real</span>
    </div>
  );
}

export function Progreso({ vendidos, total, compacto }: { vendidos: number; total: number; compacto?: boolean }) {
  const pct = total > 0 ? Math.floor((vendidos / total) * 100) : 0;
  const miles = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <div className="cl-progreso">
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`${miles(vendidos)} de ${miles(total)} boletos vendidos`}
      >
        <span style={{ ['--valor' as string]: `${pct}%` }} />
      </div>
      {!compacto && (
        <div className="cl-progreso__texto">
          <span>
            <b>{miles(vendidos)}</b> de {miles(total)} vendidos
          </span>
          <span>{pct} %</span>
        </div>
      )}
    </div>
  );
}

/** Migas de pan de escritorio: «Rifas / Motos / Moto Yamaha MT-03 2027». */
export function Migas({ pasos }: { pasos: { texto: string; href?: string }[] }) {
  return (
    <nav className="cw-migas cw-solo-escritorio" aria-label="Migas">
      {pasos.map((p, i) =>
        p.href && i < pasos.length - 1 ? (
          <a key={p.texto} href={p.href}>
            {p.texto}
          </a>
        ) : (
          <span key={p.texto} aria-current={i === pasos.length - 1 ? 'page' : undefined}>
            {p.texto}
          </span>
        ),
      )}
    </nav>
  );
}

/** Contenedor de página web: 1200 px con el relleno de base.md. */
export function Pagina({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={['cw-pagina', className ?? ''].filter(Boolean).join(' ')}>
      <div className="cw-contenedor">{children}</div>
    </div>
  );
}
