/** Preguntas frecuentes, desde Historial → Soporte. Las escribe el servidor con los plazos y porcentajes vigentes. */
import { Preguntas } from "@clover/ui-movil";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Esqueleto } from "@/flujos/f7/comun";
import { Boton, ErrorCarga, Pantalla, Seccion, Tarjeta, TituloGrande } from "@/locales";
import { abrir } from "@/pantallas/historial/datos";
import { espacio } from "@/tema";

export default function PreguntasFrecuentes() {
  const carga = useCarga((r) => r.preguntasFrecuentes());
  return (
    <Pantalla cabecera={{}}>
      <TituloGrande>Preguntas frecuentes</TituloGrande>
      {carga.estado === "error" ? (
        <ErrorCarga onReintentar={carga.reintentar} />
      ) : carga.estado === "cargando" ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando" style={{ gap: espacio[5] }}>
          <Esqueleto alto={260} />
          <Esqueleto alto={200} />
        </View>
      ) : (
        <>
          {carga.datos.map((s) => (
            <Seccion key={s.titulo} titulo={s.titulo}>
              <Tarjeta style={{ paddingVertical: 4 }}>
                <Preguntas preguntas={s.preguntas} />
              </Tarjeta>
            </Seccion>
          ))}
          <Boton texto="Escribir a Soporte" variante="secundario" bloque onPress={() => abrir("escribir")} />
        </>
      )}
    </Pantalla>
  );
}
