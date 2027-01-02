/**
 * Componentes locales pequeños que usan todas las pantallas.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { anchoAvance, porcentaje, textoPorcentaje } from '@clover/datos-compradores';
import { iconos, type NombreIcono as NombreIconoSistema } from '@clover/tokens/iconos';
import { Icono as IconoSistema, TextoApp } from '@clover/ui-web';

export type NombreIcono = string;

/** Ícono del sistema (los de `@clover/tokens`). Decorativo salvo que lleve `etiqueta`. En pantallas nuevas sirve igual el de ui-web. */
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
  if (nombre in iconos) {
    return (
      <IconoSistema
        nombre={nombre as NombreIconoSistema}
        tamano={tam === 40 ? 24 : (tam ?? 24)}
        {...(etiqueta ? { etiqueta } : {})}
        {...(className || tam === 40 ? { className: [tam === 40 ? 'cl-icono--40' : '', className ?? ''].filter(Boolean).join(' ') } : {})}
      />
    );
  }
  // Nombres que solo están en el sprite viejo.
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
  return <p className={['cl-responsable', className ?? ''].filter(Boolean).join(' ')}>
      <TextoApp>{TEXTO_RESPONSABLE}</TextoApp></p>;
}

export function Progreso({ vendidos, total, compacto }: { vendidos: number; total: number; compacto?: boolean }) {
  const miles = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <div className="cl-progreso">
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={porcentaje(vendidos, total)}
        aria-label={`${miles(vendidos)} de ${miles(total)} boletos vendidos`}
      >
        <span style={{ ['--valor' as string]: `${anchoAvance(vendidos, total)}%` }} />
      </div>
      {!compacto && (
        <div className="cl-progreso__texto">
          <span>
            <b>{miles(vendidos)}</b> de {miles(total)} vendidos
          </span>
          <span>{textoPorcentaje(vendidos, total)}</span>
        </div>
      )}
    </div>
  );
}

/** Migas de pan, desde 768 px: «Rifas › Moto Yamaha MT-03 2027». La última es la página actual. */
export function Migas({ pasos }: { pasos: { texto: string; href?: string }[] }) {
  return (
    <nav className="cw-migas cw-solo-escritorio" aria-label="Ruta">
      {pasos.map((p, i) => {
        const ultima = i === pasos.length - 1;
        return (
          <span className="cw-migas__paso" key={p.texto}>
            {i > 0 && <Icono nombre="adelante" tam={16} />}
            {p.href && !ultima ? <Link href={p.href}>{p.texto}</Link> : <span aria-current={ultima ? 'page' : undefined}>{p.texto}</span>}
          </span>
        );
      })}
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
