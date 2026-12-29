'use client';

/** Preguntas frecuentes, desde Historial → Soporte. Las escribe el servidor con los plazos y porcentajes vigentes. */
import Link from 'next/link';
import { Boton, Preguntas } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Encabezado, EsqueletoLista, EstadoErrorCarga, Migas } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { rutaVista } from './historial/datos';

export function PaginaPreguntas() {
  const pedido = useDatos((r) => r.preguntasFrecuentes(), []);
  return (
    <Marco activo="historial" celular={{ titulo: 'Preguntas frecuentes', atras: rutaVista('soporte') }}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Ayuda', href: rutaVista('soporte') }, { texto: 'Preguntas frecuentes' }]} />
      </div>
      <Encabezado titulo="Preguntas frecuentes" />
      {pedido.estado === 'error' ? (
        <EstadoErrorCarga titulo="No pudimos cargar las preguntas" alReintentar={pedido.recargar} />
      ) : pedido.estado === 'cargando' ? (
        <EsqueletoLista />
      ) : (
        <div className="rw-preguntas">
          {pedido.datos.map((s) => (
            <section key={s.titulo} aria-label={s.titulo}>
              <h2 className="rw-his-titulo">{s.titulo}</h2>
              <Preguntas className="rw-tarjeta rw-his-menu" preguntas={s.preguntas} />
            </section>
          ))}
          <div>
            <Boton variante="secundario" href={rutaVista('escribir')} comoEnlace={Link}>
              Escribir a Soporte
            </Boton>
          </div>
        </div>
      )}
    </Marco>
  );
}
