/** «Compartir una rifa»: elegir cuál desde el chat o el grupo. */
import { type Rifa } from "@clover/datos-compradores";
import { Buscador } from "@clover/ui-movil";
import { useState } from "react";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Esqueleto, Estado, Fila, Hoja } from "@/locales";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { NoCargo } from "@/pantallas/cuenta/piezas";
import { esquina, espacio } from "@/tema";
import { lineaRifa } from "./tarjetas";

const A_LA_VISTA = 6;

function Contenido({ onElegir }: { onElegir: (r: Rifa) => void }) {
  const [busqueda, setBusqueda] = useState("");
  const c = useCarga((r) => r.rifas(), []);
  if (c.estado === "cargando")
    return (
      <View style={{ gap: espacio[3] }} accessibilityRole="progressbar" accessibilityLabel="Cargando las rifas">
        <Esqueleto alto={72} />
        <Esqueleto alto={72} />
      </View>
    );
  if (c.estado === "error") return <NoCargo titulo="No cargaron las rifas" onReintentar={c.reintentar} />;
  const q = busqueda.trim().toLowerCase();
  const lista = c.datos.filter((r) => !q || r.nombre.toLowerCase().includes(q)).slice(0, A_LA_VISTA);
  return (
    <>
      <Buscador valor={busqueda} alCambiar={setBusqueda} etiqueta="Busca una rifa" ayuda="Busca una rifa" />
      {lista.length === 0 ? (
        <Estado icono="rifas" titulo={q ? "No encontramos esa rifa" : "Ahora no hay rifas en venta"} />
      ) : (
        <View>
          {lista.map((r, i) => (
            <Fila
              key={r.id}
              izquierda={<FotoRifa rifa={r} proporcion="1:1" style={[{ width: 48 }, esquina.chica]} />}
              titulo={r.nombre}
              detalle={lineaRifa(r)}
              etiqueta={`Compartir ${r.nombre}. ${lineaRifa(r)}`}
              sinFlecha
              linea={i < lista.length - 1}
              onPress={() => onElegir(r)}
            />
          ))}
        </View>
      )}
    </>
  );
}

export function HojaElegirRifa({ visible, onCerrar, onElegir }: { visible: boolean; onCerrar: () => void; onElegir: (r: Rifa) => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Compartir una rifa">
      {visible ? (
        <Contenido
          onElegir={(r) => {
            onCerrar();
            onElegir(r);
          }}
        />
      ) : null}
    </Hoja>
  );
}
