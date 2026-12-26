/** Estados de pantalla de `@clover/ui-movil`: cargando, esqueleto, vacío, error y aviso. */
import {
  Aviso as AvisoBase,
  Cargando as CargandoBase,
  Esqueleto as EsqueletoBase,
  EstadoError,
  EstadoVacio,
  type TonoAviso as TonoAvisoBase,
} from "@clover/ui-movil";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, margen } from "../tema";
import { Boton } from "./controles";
import type { NombreIcono } from "./Icono";
import { Texto } from "./Texto";

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: margen }}>
      <CargandoBase texto={texto} />
    </View>
  );
}

/** Marcador de carga: línea hasta 24 de alto; de ahí en adelante, bloque. */
export function Esqueleto({ alto = 16, ancho = "100%", tarjeta, style }: { alto?: number; ancho?: number | `${number}%`; tarjeta?: boolean; style?: StyleProp<ViewStyle> }) {
  if (tarjeta) return <EsqueletoBase forma="tarjeta" style={style} />;
  return <EsqueletoBase forma={alto > 24 ? "bloque" : "linea"} alto={alto} ancho={ancho} style={style} />;
}

export interface PropsEstado {
  icono?: NombreIcono;
  titulo: string;
  texto?: string;
  /** Código técnico corto para soporte («Error 503»). */
  codigo?: string;
  /** Error de la pantalla: caja blanca con ícono negro. */
  error?: boolean;
  accion?: { texto: string; onPress: () => void; variante?: "principal" | "secundario" | "compra" };
  accionSecundaria?: { texto: string; onPress: () => void };
  children?: ReactNode;
}

/** Estado vacío, de error o de resultado: ícono en caja, título, texto y acción. */
export function Estado({ icono = "info", titulo, texto, codigo, error, accion, accionSecundaria, children }: PropsEstado) {
  const botones =
    accion || accionSecundaria || children ? (
      <View style={{ alignItems: "center", gap: espacio[2] }}>
        {children}
        {accion ? (
          <Boton variante={accion.variante ?? "principal"} onPress={accion.onPress}>
            {accion.texto}
          </Boton>
        ) : null}
        {accionSecundaria ? (
          <Boton variante="texto" onPress={accionSecundaria.onPress}>
            {accionSecundaria.texto}
          </Boton>
        ) : null}
      </View>
    ) : undefined;
  if (error || codigo) return <EstadoError icono={icono} titulo={titulo} detalle={texto} codigo={codigo} accion={botones} />;
  return <EstadoVacio icono={icono} titulo={titulo} detalle={texto} accion={botones} />;
}

export function ErrorCarga({ onReintentar, texto }: { onReintentar: () => void; texto?: string }) {
  return (
    <Estado
      error
      icono="alerta"
      titulo="No pudimos cargar esto"
      texto={texto ?? "Revisa tu conexión e inténtalo de nuevo."}
      accion={{ texto: "Reintentar", onPress: onReintentar }}
    />
  );
}

export type TonoAviso = "neutro" | Exclude<TonoAvisoBase, "info">;

export function Aviso({ tono = "neutro", icono, titulo, children, style }: { tono?: TonoAviso; icono?: NombreIcono; titulo?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const esTexto = typeof children === "string" || children === undefined;
  return (
    <AvisoBase
      tono={tono === "neutro" ? "info" : tono}
      icono={icono}
      titulo={titulo}
      style={style}
      accion={esTexto ? undefined : <View style={{ gap: espacio[2] }}>{typeof children === "object" ? children : <Texto>{children}</Texto>}</View>}
    >
      {esTexto ? children : null}
    </AvisoBase>
  );
}
