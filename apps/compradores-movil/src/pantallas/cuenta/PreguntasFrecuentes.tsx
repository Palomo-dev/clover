/** Preguntas frecuentes. Las escribe el servidor con los plazos y porcentajes vigentes. */
import { Preguntas } from "@clover/ui-movil";
import { router } from "expo-router";
import { useCarga } from "@/datos/repositorio";
import { Boton, Seccion, Tarjeta, TituloGrande } from "@/locales";
import { Esperando, MarcoCuenta, NoCargo } from "./piezas";

export default function PreguntasFrecuentes() {
  const carga = useCarga((r) => r.preguntasFrecuentes());
  if (carga.estado === "error")
    return (
      <MarcoCuenta respaldo="/perfil/cuenta">
        <NoCargo titulo="No pudimos cargar las preguntas" onReintentar={carga.reintentar} />
      </MarcoCuenta>
    );
  return (
    <MarcoCuenta respaldo="/perfil/cuenta" testID="preguntas-frecuentes">
      <TituloGrande>Preguntas frecuentes</TituloGrande>
      {carga.estado === "cargando" ? (
        <Esperando etiqueta="Cargando las preguntas" altos={[260, 200, 200]} />
      ) : (
        <>
          {carga.datos.map((s) => (
            <Seccion key={s.titulo} titulo={s.titulo}>
              <Tarjeta style={{ paddingVertical: 4 }}>
                <Preguntas preguntas={s.preguntas} />
              </Tarjeta>
            </Seccion>
          ))}
          <Boton bloque variante="secundario" icono="asistente" onPress={() => router.push("/asistente")}>
            Preguntarle al Asistente
          </Boton>
        </>
      )}
    </MarcoCuenta>
  );
}
