/**
 * Estados de pantalla (base.md §7): esqueleto con la retícula, vacío en la columna de contenido
 * y error en la zona que falló. La navegación sigue usable.
 */
import type { ReactNode } from 'react';
import { Icono } from './basicos';

export function Esqueleto({ ancho = '100%', alto = 12, className }: { ancho?: string | number; alto?: number; className?: string }) {
  return <span className={`cl-esqueleto${className ? ` ${className}` : ''}`} style={{ width: ancho, height: alto }} aria-hidden="true" />;
}

/** Zona que está cargando: anuncia «Cargando» a lectores de pantalla y pinta los esqueletos. */
export function Cargando({ children, etiqueta = 'Cargando' }: { children: ReactNode; etiqueta?: string }) {
  return (
    <div aria-busy="true">
      <span className="cl-oculto" role="status">
        {etiqueta}
      </span>
      {children}
    </div>
  );
}

export function Vacio({
  icono,
  titulo,
  texto,
  acciones,
}: {
  icono?: string;
  titulo: string;
  texto?: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    <div className="cl-estado">
      {icono && (
        <span className="cl-icono-caja">
          <Icono nombre={icono} />
        </span>
      )}
      <h2 className="cl-estado__titulo">{titulo}</h2>
      {texto && <p className="cl-estado__texto">{texto}</p>}
      {acciones && <div className="cl-grupo-botones">{acciones}</div>}
    </div>
  );
}

export function ErrorCarga({
  titulo,
  texto,
  alReintentar,
}: {
  titulo: string;
  texto?: string;
  alReintentar: () => void;
}) {
  return (
    <div className="cl-estado" role="alert">
      <span className="cl-icono-caja">
        <Icono nombre="alerta" />
      </span>
      <h2 className="cl-estado__titulo">{titulo}</h2>
      {texto && <p className="cl-estado__texto">{texto}</p>}
      <div className="cl-grupo-botones">
        <button type="button" className="cl-btn cl-btn--secundario" onClick={alReintentar}>
          Reintentar
        </button>
      </div>
    </div>
  );
}
