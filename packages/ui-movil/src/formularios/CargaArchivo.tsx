import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Boton } from "../base/Boton";
import { BotonIcono } from "../base/BotonIcono";
import { CajaIcono } from "../base/CajaIcono";
import { Giro } from "../base/Giro";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

export type EstadoCarga = "vacio" | "cargando" | "listo" | "error";

export interface CargaArchivoProps {
  /** Qué se pide: «Sube la cédula por ambas caras». */
  titulo: string;
  /** Formatos y peso: «JPG o PDF, máximo 10 MB». */
  ayuda?: string;
  estado?: EstadoCarga;
  nombreArchivo?: string;
  alElegir: () => void;
  /** Ícono del documento (cedula, factura, poliza…). */
  icono?: NombreIcono;
  /** Texto e ícono del botón. */
  textoAccion?: string;
  iconoAccion?: NombreIcono;
  /** «1,2 MB · subido 28/11/2026» cuando está listo. */
  detalleArchivo?: string;
  /** Qué falló, en el estado `error`. */
  error?: string;
  /** Quita el archivo ya subido. */
  alEliminar?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Carga de archivos (equivale a cl-carga y, ya subido, a cl-archivo). */
export function CargaArchivo({
  titulo,
  ayuda,
  estado = "vacio",
  nombreArchivo,
  alElegir,
  icono = "cedula",
  textoAccion = "Tomar foto",
  iconoAccion = "camara",
  detalleArchivo,
  error,
  alEliminar,
  style,
  testID,
}: CargaArchivoProps) {
  const tema = useTema();

  if (estado === "listo") {
    return (
      <View testID={testID} style={[estilos.archivo, esquina.m, { borderColor: tema.linea }, style]}>
        <CajaIcono icono={icono} />
        <View style={{ flex: 1, minWidth: 0 }} accessible accessibilityLabel={`${titulo}. Archivo listo: ${nombreArchivo ?? ""}`}>
          <Texto nivel="cuerpo-fuerte" numberOfLines={1} ellipsizeMode="middle">
            {nombreArchivo}
          </Texto>
          {detalleArchivo ? (
            <Texto nivel="pie" tono="secundario">
              {detalleArchivo}
            </Texto>
          ) : null}
        </View>
        {alEliminar ? (
          <BotonIcono icono="eliminar" etiqueta={`Eliminar ${nombreArchivo ?? "archivo"}`} onPress={alEliminar} />
        ) : null}
      </View>
    );
  }

  const conError = estado === "error";
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={[
        estilos.carga,
        esquina.m,
        { borderColor: conError ? tema.error : tema.lineaControl, backgroundColor: tema.superficie },
        style,
      ]}
    >
      {estado === "cargando" ? <Giro tamano={32} /> : <Icono nombre={icono} tamano={32} color={tema.texto2} />}
      <Texto nivel="cuerpo-fuerte" centrado>
        {estado === "cargando" ? `Subiendo ${nombreArchivo ?? "el archivo"}` : titulo}
      </Texto>
      {ayuda && estado !== "cargando" ? (
        <Texto nivel="pie" tono="secundario" centrado>
          {ayuda}
        </Texto>
      ) : null}
      {conError && error ? (
        <View style={estilos.error} role="alert">
          <Icono nombre="alerta" tamano={16} color={tema.error} />
          <Texto nivel="pie" tono="error">
            {error}
          </Texto>
        </View>
      ) : null}
      {estado !== "cargando" ? (
        <Boton variante="secundario" icono={conError ? "subir" : iconoAccion} onPress={alElegir} style={{ alignSelf: "center" }}>
          {conError ? "Intentar de nuevo" : textoAccion}
        </Boton>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  carga: {
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[2],
    minHeight: 136,
    paddingVertical: espacio[5],
    paddingHorizontal: espacio[4],
    borderWidth: 1,
    borderStyle: "dashed",
  },
  archivo: { flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], borderWidth: 1 },
  error: { flexDirection: "row", alignItems: "center", gap: 6 },
});
