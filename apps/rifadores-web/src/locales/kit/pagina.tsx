/**
 * Piezas de página. Todas van dentro de <Marco><Pagina>…</Pagina></Marco>.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icono, TextoApp } from '@clover/ui-web';

const unir = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/**
 * Título de la página (el único h1), con su apoyo y las acciones a la derecha. En celular las acciones bajan.
 *
 *   <Encabezado titulo="Mis rifas" acciones={<Boton variante="compra">Crear rifa</Boton>} />
 */
export function Encabezado({
  titulo,
  apoyo,
  acciones,
  soloEscritorio,
  className,
}: {
  titulo: ReactNode;
  apoyo?: ReactNode;
  acciones?: ReactNode;
  /** En celular el título ya va en la cabecera (`celular={{ titulo }}` de Marco): aquí se esconde y no se repite el h1. */
  soloEscritorio?: boolean;
  className?: string;
}) {
  return (
    <div className={unir('rw-encabezado', soloEscritorio && 'rw-solo-escritorio', className)}>
      <div className="rw-encabezado__texto">
        <h1><TextoApp>{titulo}</TextoApp></h1>
        {apoyo && <p><TextoApp>{apoyo}</TextoApp></p>}
      </div>
      {acciones && <div className="rw-encabezado__acciones">{acciones}</div>}
    </div>
  );
}

/**
 * Contenido y lateral que se queda fijo al bajar (desde 1024). En tableta y celular, el lateral baja al final,
 * o sube al principio con `lateralPrimero`.
 *
 *   <Columnas lateral={<TarjetaResumen />} ancho={380}>…</Columnas>
 */
export function Columnas({
  children,
  lateral,
  ancho = 380,
  lado = 'derecha',
  etiquetaLateral,
  lateralPrimero,
  className,
}: {
  children: ReactNode;
  lateral: ReactNode;
  /** 380 en casi todos los tableros; 320, 424 y 560 en los que lo piden. */
  ancho?: 320 | 380 | 400 | 424 | 560;
  lado?: 'derecha' | 'izquierda';
  /** Nombre del lateral para lectores de pantalla: «Tu cupo». */
  etiquetaLateral?: string;
  lateralPrimero?: boolean;
  className?: string;
}) {
  const aside = (
    <aside className="rw-columnas__lateral" aria-label={etiquetaLateral}>
      <div className="rw-columnas__fijo">{lateral}</div>
    </aside>
  );
  return (
    <div className={unir('rw-columnas', `rw-columnas--${ancho}`, lado === 'izquierda' && 'rw-columnas--izquierda', className)}>
      {(lado === 'izquierda' || lateralPrimero) && aside}
      <div className="rw-columnas__contenido">{children}</div>
      {lado === 'derecha' && !lateralPrimero && aside}
    </div>
  );
}

/**
 * Tarjeta blanca de esquina recta. Con varias `Seccion` adentro, una línea las separa.
 *
 *   <Tarjeta>
 *     <Seccion titulo="Datos del sorteo" accion={<a className="cl-enlace" href="…">Ver todo</a>}>…</Seccion>
 *     <Seccion titulo="Entrega">…</Seccion>
 *   </Tarjeta>
 */
export function Tarjeta({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={unir('rw-tarjeta', className)}>{children}</div>;
}

export function Seccion({ titulo, apoyo, accion, children, nivel = 2, id }: { titulo?: ReactNode; apoyo?: ReactNode; accion?: ReactNode; children?: ReactNode; nivel?: 2 | 3; id?: string }) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  return (
    <section className="rw-seccion-t" id={id}>
      {(titulo || accion) && (
        <div className="rw-seccion-t__cabeza">
          <div>
            {titulo && <Titulo>{titulo}</Titulo>}
            {apoyo && <p>{apoyo}</p>}
          </div>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Ruta de la página, encima del título. El último paso no lleva `href`.
 *
 *   <Migas pasos={[{ texto: 'Mis rifas', href: '/rifas' }, { texto: rifa.titulo }]} />
 */
export function Migas({ pasos, className }: { pasos: { texto: string; href?: string }[]; className?: string }) {
  return (
    <nav className={className ? `rw-migas ${className}` : 'rw-migas'} aria-label="Ruta">
      {pasos.map((p, i) => (
        <span className="rw-migas__paso" key={p.texto}>
          {i > 0 && <Icono nombre="adelante" tamano={16} />}
          {p.href ? <Link href={p.href}><TextoApp>{p.texto}</TextoApp></Link> : <span aria-current="page"><TextoApp>{p.texto}</TextoApp></span>}
        </span>
      ))}
    </nav>
  );
}
