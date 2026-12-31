/** R21 · A quién le mostramos tu video. Tablero VideosComo. */
import { View } from "react-native";
import { Bloque, Fila, Grupo, Pantalla, Texto, TituloGrande, type NombreIcono } from "@/locales";
import { espacio } from "@/tema";
import { Traducida } from "@/idiomas";

const CRITERIOS: { icono: NombreIcono; titulo: string; detalle: string }[] = [
  { icono: "ojo", titulo: "A quien le interesan premios así", detalle: "Por lo que ve, guarda y comparte" },
  { icono: "ubicacion", titulo: "A quien puede comprar", detalle: "Según dónde se vende tu rifa" },
  { icono: "reloj", titulo: "Más, si tu rifa cierra pronto", detalle: "Sin mensajes de presión" },
  { icono: "notificaciones", titulo: "También si es nueva", detalle: "Le damos una oportunidad para que la conozcan" },
];
const AYUDAN = ["Muestra el premio en el primer segundo.", "Di la fecha y el precio.", "Responde las preguntas."];

export default function ComoSeMuestran() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}

function Contenido() {
  return (
    <Pantalla>
      <TituloGrande detalle="Es igual para todos. Nadie paga por salir primero.">A quién le mostramos tu video</TituloGrande>
      <Grupo>
        {CRITERIOS.map((c) => (
          <Fila key={c.titulo} icono={c.icono} titulo={c.titulo} detalle={c.detalle} />
        ))}
      </Grupo>
      <Bloque tono="pino" style={{ gap: espacio[2] }}>
        <Texto nivel="h2">Tres cosas que ayudan</Texto>
        <View>
          {AYUDAN.map((a, i) => (
            <Texto key={a} nivel="cuerpoFuerte" tono="verde">
              {`${i + 1}. ${a}`}
            </Texto>
          ))}
        </View>
      </Bloque>
    </Pantalla>
  );
}
