"use client";
import { useState, type HTMLAttributes } from "react";
import { fotoEnAncho } from "@clover/tokens/fotos";
import { cx } from "../utilidades/cx";
import { iniciales as sacarIniciales } from "../utilidades/formato";

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  /** Nombre de la persona o la empresa. Da las iniciales y el nombre accesible. */
  nombre: string;
  /** 32 (cl-avatar--s), 40 (por defecto) o 72 (cl-avatar--l). */
  tamano?: 32 | 40 | 72;
  /** Rifadores y empresas (cl-avatar--rifador): Esquina Ganadora en Pino. Las personas van en círculo Menta. */
  rifador?: boolean;
  /** Foto. Sin ella, las iniciales. */
  imagen?: string;
  /** Iniciales propias. Por defecto salen del nombre («Motos del Valle S.A.S.» → «MV»). */
  iniciales?: string;
  /** Si el nombre ya está escrito al lado, el avatar es decorativo. */
  decorativo?: boolean;
}

/** Avatar con iniciales o foto (cl-avatar): círculo Menta para las personas y Esquina Ganadora en Pino para los rifadores. */
export function Avatar({ nombre, tamano = 40, rifador, imagen, iniciales, decorativo, className, ...resto }: AvatarProps) {
  // Las iniciales están debajo hasta que la foto carga: si tarda o falla, nunca queda un hueco.
  const [rota, setRota] = useState<string>();
  const [lista, setLista] = useState<string>();
  return (
    <span
      className={cx("cl-avatar", tamano === 32 && "cl-avatar--s", tamano === 72 && "cl-avatar--l", rifador && "cl-avatar--rifador", className)}
      role={decorativo ? undefined : "img"}
      aria-label={decorativo ? undefined : nombre}
      aria-hidden={decorativo || undefined}
      {...resto}
    >
      {imagen && imagen === lista && imagen !== rota ? null : (iniciales ?? sacarIniciales(nombre))}
      {imagen && imagen !== rota ? (
        <img className="cl-avatar__imagen" loading="lazy" decoding="async" src={fotoEnAncho(imagen, tamano * 3)} alt="" onLoad={() => setLista(imagen)} onError={() => setRota(imagen)} />
      ) : null}
    </span>
  );
}
