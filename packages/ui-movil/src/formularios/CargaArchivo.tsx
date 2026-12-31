import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { esquina, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Boton } from "../base/Boton";
import { BotonIcono } from "../base/BotonIcono";
import { CajaIcono } from "../base/CajaIcono";
import { Giro } from "../base/Giro";
import { Texto } from "../base/Texto";
import { ProveedorTema, useNombreTema, useTema } from "../base/tema";
import { useColorAlerta } from "./control";
import { MensajeError } from "./MensajeError";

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
  const nombreTema = useNombreTema();
  const colorAlerta = useColorAlerta();

  if (estado === "listo") {
    return (
      <View testID={testID} style={[estilos.archivo, esquina.chica, { borderColor: tema.borde, backgroundColor: tema.superficieElevada }, style]}>
        <CajaIcono icono={icono} tono="verde" />
        <VistaConEtiqueta style={{ flex: 1, minWidth: 0 }} accessible accessibilityLabel={`${titulo}. Archivo listo: ${nombreArchivo ?? ""}`}>
          <Texto nivel="cuerpo-fuerte">
            {nombreArchivo}
          </Texto>
          {detalleArchivo ? (
            <Texto nivel="compacto" tono="secundario">
              {detalleArchivo}
            </Texto>
          ) : null}
        </VistaConEtiqueta>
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
        esquina.tarjeta,
        { borderColor: conError ? colorAlerta : tema.borde, backgroundColor: tema.superficieHundida },
        style,
      ]}
    >
      {estado === "cargando" ? <Giro tamano={32} /> : <CajaIcono icono={icono} tono="verde" />}
      <Texto nivel="cuerpo-fuerte" centrado>
        {estado === "cargando" ? `Subiendo ${nombreArchivo ?? "el archivo"}` : titulo}
      </Texto>
      {ayuda && estado !== "cargando" ? (
        <Texto nivel="compacto" tono="secundario" centrado>
          {ayuda}
        </Texto>
      ) : null}
      {conError && error ? (
        <MensajeError role="alert">{error}</MensajeError>
      ) : null}
      {estado !== "cargando" ? (
        // Sobre el área hundida el botón gris no se vería: aquí su relleno es el de las tarjetas.
        <ProveedorTema nombre={nombreTema} ajuste={{ superficieHundida: tema.superficieElevada, borde: tema.superficie }}>
          <Boton variante="secundario" icono={conError ? "subir" : iconoAccion} onPress={alElegir} style={estilos.boton}>
            {conError ? "Intentar de nuevo" : textoAccion}
          </Boton>
        </ProveedorTema>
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
  boton: { alignSelf: "center", marginTop: espacio[2] },
});
