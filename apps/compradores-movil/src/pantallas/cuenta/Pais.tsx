/** Un país donde todavía no se vende (tableros PaisSin y PaisAviso). */
import { nombrePais } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Traducida } from "@/idiomas";
import { Centrado, MarcoCuenta } from "./piezas";
import { cambiarDePais, useAvisarPais } from "./region";

function Contenido() {
  const { pais: codigo } = useLocalSearchParams<{ pais: string }>();
  const { terminarPrimerIngreso } = useApp();
  const pais = (codigo ?? "").toUpperCase();
  const nombre = nombrePais(pais);
  const { avisado, ocupado, pedir, quitar } = useAvisarPais(pais);
  const abiertos = useCarga((r) => r.paises(), []);
  const seVende = abiertos.estado === "listo" && abiertos.datos.some((p) => p.codigo === pais && p.disponible);
  const mirar = () => {
    terminarPrimerIngreso();
    router.replace("/descubrir");
  };
  return (
    <MarcoCuenta centrada respaldo="/idioma-pais" testID="pais">
      {seVende ? (
        <Centrado icono="ubicacion" titulo={`Clover ya está en ${nombre}`} texto="Puedes comprar boletos de las rifas que se venden allá." acciones={[{ texto: "Ver rifas", onPress: () => router.replace("/rifas") }]} />
      ) : avisado ? (
        <Centrado
          icono="check"
          tono="trebol"
          titulo="Listo, te avisamos"
          texto={`Te escribimos una sola vez, cuando puedas comprar boletos en ${nombre}.`}
          acciones={[
            { texto: "Ir a Descubrir", onPress: mirar },
            { texto: "Cambiar de país", onPress: cambiarDePais },
            { texto: "Ya no me avisen", variante: "texto", cargando: ocupado, onPress: () => void quitar() },
          ]}
        />
      ) : (
        <Centrado
          icono="ubicacion"
          titulo={`Todavía no estamos en ${nombre}`}
          texto="Puedes ver los videos y seguir a los rifadores. Para comprar boletos tienes que esperar a que abramos allá."
          acciones={[
            { texto: "Avísame cuando abran", cargando: ocupado, onPress: () => void pedir() },
            { texto: "Mirar sin comprar", onPress: mirar },
          ]}
        />
      )}
    </MarcoCuenta>
  );
}

export default function PantallaPais() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}
