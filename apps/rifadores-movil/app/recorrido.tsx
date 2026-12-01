/**
 * Recorrido de pantallas (solo en ensayo): cada estado dibujado de R1 a R28 con su ruta,
 * para revisar la app contra las mesas del diseño. Se entra desde Perfil.
 */
import { Redirect, router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { configuracion } from "@/datos/repositorio";
import { RECORRIDO_F4 } from "@/flujos/f4/recorrido";
import { RECORRIDO_F5 } from "@/flujos/f5/recorrido";
import { RECORRIDO_F6 } from "@/flujos/f6/recorrido";
import { RECORRIDO_F7 } from "@/flujos/f7/recorrido";
import { Campo, Chip, Fila, Lista, Pantalla, Seccion, Texto } from "@/locales";
import { espacio } from "@/tema";

const FLUJOS = [
  { id: "f4", nombre: "Flujo 4 · Alta", estados: RECORRIDO_F4 },
  { id: "f5", nombre: "Flujo 5 · Crear rifa", estados: RECORRIDO_F5 },
  { id: "f6", nombre: "Flujo 6 · Vender y cerrar", estados: RECORRIDO_F6 },
  { id: "f7", nombre: "Flujo 7 · Videos, mensajes y asistente", estados: RECORRIDO_F7 },
] as const;

export default function Recorrido() {
  const [flujo, setFlujo] = useState<(typeof FLUJOS)[number]["id"]>("f4");
  const [buscar, setBuscar] = useState("");
  const actual = FLUJOS.find((f) => f.id === flujo) ?? FLUJOS[0];
  const filtrados = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    const fuente = q ? FLUJOS.flatMap((f) => f.estados) : actual.estados;
    return q ? fuente.filter((e) => `${e.codigo} ${e.nombre}`.toLowerCase().includes(q)) : fuente;
  }, [actual, buscar]);

  if (!configuracion.ensayo) return <Redirect href="/perfil" />;

  return (
    <Pantalla cabecera={{ titulo: "Recorrido de pantallas" }}>
      <Texto tono="secundario">
        Cada estado dibujado en el diseño, con su ruta. Solo existe en el entorno de ensayo.
      </Texto>
      <Campo etiqueta="Buscar por código o nombre" value={buscar} onChangeText={setBuscar} placeholder="R8, sorteo, permiso…" autoCapitalize="none" />
      {!buscar ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
          {FLUJOS.map((f) => (
            <Chip key={f.id} texto={f.nombre.split(" · ")[0] ?? f.nombre} cuenta={f.estados.length} activo={f.id === flujo} onPress={() => setFlujo(f.id)} />
          ))}
        </View>
      ) : null}
      <Seccion titulo={buscar ? `${filtrados.length} resultados` : actual.nombre}>
        <Lista>
          {filtrados.map((e, i) => (
            <Fila key={`${e.ruta}-${i}`} titulo={`${e.codigo} · ${e.nombre}`} detalle={e.ruta} onPress={() => router.push(e.ruta as never)} />
          ))}
        </Lista>
      </Seccion>
    </Pantalla>
  );
}
