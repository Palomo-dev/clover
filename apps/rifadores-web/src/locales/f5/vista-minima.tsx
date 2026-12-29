'use client';

/** «Así lo ven quienes te compran»: cómo sale la compra mínima antes de elegir números, con los datos del borrador. */
import Link from 'next/link';
import { buscarTamano, formatearCantidad, formatearPesos } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { Cargando, Columnas, Encabezado, Esqueleto, EstadoCentrado, EstadoErrorCarga, Migas } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { sinCortar } from './comun';
import { useAsistente } from './contexto';
import { VistaPrevia } from './piezas';

export function VistaMinima() {
  const a = useAsistente();
  const b = a.borrador;
  const minimo = b.compraMinima?.cantidad ?? 1;
  const precio = b.precio ?? 0;
  const cifras = (b.boletos && a.reglas ? buscarTamano(b.boletos, a.reglas.tamanos)?.cifras : undefined) ?? 4;
  const elegidos = [424, 427].slice(0, Math.max(1, Math.min(2, minimo - 1))).map((n) => String(n % (b.boletos ?? 1000)).padStart(cifras, '0'));
  const faltan = Math.min(minimo - elegidos.length, 8 - elegidos.length);
  const nombre = b.premio.nombre || 'Tu rifa';
  return (
    <Marco activo="rifas" celular={{ titulo: 'Así lo ven', atras: '/crear/numeros' }}>
      {a.estado === 'error' ? (
        <EstadoErrorCarga alReintentar={a.reintentar} />
      ) : a.estado !== 'listo' ? (
        <Cargando etiqueta="Cargando el borrador">
          <Esqueleto ancho="60%" alto={44} />
          <Esqueleto ancho="100%" alto={220} />
        </Cargando>
      ) : minimo < 2 || !precio ? (
        <EstadoCentrado icono="boleto" nivel={1} titulo="Tu rifa no tiene compra mínima" texto="Quien compre puede llevar 1 boleto." acciones={<Boton comoEnlace={Link} href="/crear/numeros">Volver a la rifa</Boton>} />
      ) : (
        <div className="rw-c rw-mi-vista">
          <div className="rw-solo-escritorio">
            <Migas pasos={[{ texto: 'Mis rifas', href: '/rifas' }, { texto: nombre, href: '/crear/numeros' }, { texto: 'Así lo ven' }]} />
          </div>
          <Encabezado titulo="Así lo ven quienes te compran" apoyo="El mínimo y su total aparecen antes de elegir números." acciones={<Boton comoEnlace={Link} href="/crear/numeros">Volver a la rifa</Boton>} />
          <Columnas ancho={400} etiquetaLateral="Tu rifa" lateral={<VistaPrevia hasta="sorteo" borrador={b} />}>
            <h2 className="rw-mi-vista__titulo">Al elegir números</h2>
            <section className="rw-c-tarjeta" aria-label={`Llevas ${elegidos.length} de ${minimo}`}>
              <p className="rw-mi-vista__cuenta">
                <span>
                  Llevas {elegidos.length} de {formatearCantidad(minimo)}
                </span>
                <b>{sinCortar(formatearPesos(elegidos.length * precio))}</b>
              </p>
              <div className="rw-mi-vista__numeros" aria-hidden="true">
                {elegidos.map((n) => (
                  <b key={n}>{n}</b>
                ))}
                {Array.from({ length: faltan }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
              <p className="rw-c-pequeno">Los puede escoger uno por uno o completar al azar. Hasta tener {formatearCantidad(minimo)} no puede pagar.</p>
            </section>
            <ul className="rw-c-tarjeta rw-c-tarjeta--lista rw-mi-vista__notas">
              <li>
                <span className="cl-icono-caja">
                  <Icono nombre="boleto" />
                </span>
                <span className="rw-c-fila__texto">
                  <b>Si quedan menos de {formatearCantidad(minimo)}</b>
                  <small>Se pueden llevar los que queden</small>
                </span>
              </li>
              <li>
                <span className="cl-icono-caja">
                  <Icono nombre="finanzas" />
                </span>
                <span className="rw-c-fila__texto">
                  <b>El precio no cambia</b>
                  <small>{sinCortar(`Cada boleto vale ${formatearPesos(precio)}, lleven ${formatearCantidad(minimo)} o ${formatearCantidad(minimo * 4)}`)}</small>
                </span>
              </li>
            </ul>
          </Columnas>
        </div>
      )}
    </Marco>
  );
}
