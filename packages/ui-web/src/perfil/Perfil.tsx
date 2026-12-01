import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Verificado } from "../rifa/Verificado";
import { Avatar } from "./Avatar";

export interface CifraPerfil {
  /** Número o texto ya formateado: 3480 → «3.480». */
  valor: number | string;
  etiqueta: string;
}

export interface PerfilProps extends HTMLAttributes<HTMLElement> {
  nombre: string;
  /** Alias en mono: «@motosdelvalle · Cali», «laura.r». */
  usuario?: string;
  /** Insignia de verificado. Texto: «Rifador verificado» (tarjeta) o «Verificado» (fila). */
  verificado?: boolean | string;
  /** Párrafo de apoyo: «Sigue 8 rifadores. Prefiere tecnología y motos.» */
  detalle?: string;
  /** Avatar propio. Por defecto el de iniciales. */
  avatar?: ReactNode;
  /** Rifador o empresa: avatar con esquina ganadora. */
  rifador?: boolean;
  /** Tres cifras en mono, sin abreviar. */
  cifras?: readonly CifraPerfil[];
  /** Botones (tarjeta: abajo, en dos columnas; fila: a la derecha). */
  acciones?: ReactNode;
  /** «tarjeta» (cl-perfil) o «fila» (cl-perfil--fila, para listas). */
  variante?: "tarjeta" | "fila";
  nivelTitulo?: 2 | 3;
}

/** Tarjeta de perfil (cl-perfil). La insignia de verificado la pone el sistema. */
export function Perfil({
  nombre,
  usuario,
  verificado,
  detalle,
  avatar,
  rifador,
  cifras,
  acciones,
  variante = "tarjeta",
  nivelTitulo = 3,
  className,
  ...resto
}: PerfilProps) {
  const textoVerificado = typeof verificado === "string" ? verificado : rifador ? "Rifador verificado" : "Verificado";
  if (variante === "fila") {
    return (
      <div className={cx("cl-perfil cl-perfil--fila", className)} {...resto}>
        {avatar ?? <Avatar nombre={nombre} rifador={rifador} decorativo />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="cl-cuerpo-fuerte" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {nombre}
          </p>
          {verificado && <Verificado etiqueta={typeof verificado === "string" ? verificado : "Verificado"} />}
          {usuario && !verificado && <span className="cl-perfil__alias">{usuario}</span>}
        </div>
        {acciones}
      </div>
    );
  }
  const Titulo = nivelTitulo === 2 ? "h2" : "h3";
  return (
    <article className={cx("cl-perfil", className)} {...resto}>
      <div className="cl-perfil__cabeza">
        {avatar ?? <Avatar nombre={nombre} tamano={72} rifador={rifador} decorativo />}
        <div className="cl-pila" style={{ gap: 4, minWidth: 0 }}>
          <Titulo className="cl-perfil__nombre">{nombre}</Titulo>
          {verificado && <Verificado etiqueta={textoVerificado} />}
          {usuario && <span className="cl-perfil__alias">{usuario}</span>}
        </div>
      </div>
      {detalle && <p className="cl-texto-2">{detalle}</p>}
      {cifras && cifras.length > 0 && (
        <div className="cl-perfil__cifras">
          {cifras.map((c) => (
            <div key={c.etiqueta}>
              <b>{typeof c.valor === "number" ? formatearEntero(c.valor) : c.valor}</b>
              <span>{c.etiqueta}</span>
            </div>
          ))}
        </div>
      )}
      {acciones && <div className="cl-grupo-botones">{acciones}</div>}
    </article>
  );
}
