import { View } from "react-native";
import { espacio, temas } from "@clover/tokens";
import { tamanosInsignia } from "@clover/tokens/insignia";
import { Cabecera, ElementoLista, Garantias, InsigniaVerificado, Lista, Texto, Verificado } from "@clover/ui-movil";
import { EnNegativo, Estado, Seccion } from "./comun";

function Tamanos() {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[5] }}>
      {tamanosInsignia.map((t) => (
        <View key={t} style={{ alignItems: "center", gap: espacio[2] }}>
          <InsigniaVerificado tamano={t} />
          <Texto nivel="pie" mono tono="secundario">
            {String(t)}
          </Texto>
        </View>
      ))}
    </View>
  );
}

/** Insignia de rifador verificado: sello ondulado (decisión del usuario del 01/12/2026). */
export function Insignia() {
  return (
    <Seccion
      titulo="Insignia de verificado"
      detalle="Sello ondulado en Verde Trébol con el chulo en negro, a dos colores fijos. Reemplaza al escudo del manual (decisión del usuario del 01/12/2026). A 16 usa una variante afinada."
    >
      <Estado nombre="Sobre blanco">
        <Tamanos />
      </Estado>
      <Estado nombre="Sobre superficie hundida">
        <View style={{ padding: espacio[4], backgroundColor: temas.claro.superficieHundida }}>
          <Tamanos />
        </View>
      </Estado>
      <Estado nombre="En negativo">
        <EnNegativo>
          <Tamanos />
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
            <Texto nivel="cuerpo-fuerte">Motos del Valle S.A.S.</Texto>
            <Verificado etiqueta="" />
          </View>
        </EnNegativo>
      </Estado>
      <Estado nombre="Con texto (decorativa)">
        <Verificado etiqueta="Rifador verificado" />
      </Estado>
      <Estado nombre="Cabecera del chat">
        <Cabecera titulo="Motos del Valle S.A.S." subtitulo="Rifador verificado" verificado alVolver={() => undefined} />
      </Estado>
      <Estado nombre="Lista de mensajes">
        <Lista>
          <ElementoLista titulo="Motos del Valle S.A.S." detalle="¿Ya tienes tus números?" verificado onPress={() => undefined} />
          <ElementoLista titulo="Laura Restrepo" detalle="Gracias, ya pagué" onPress={() => undefined} />
        </Lista>
      </Estado>
      <Estado nombre="Garantías: solo cambia la fila del rifador">
        <Garantias
          items={[
            { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S. · identidad y RUT" },
            { clave: "premio", titulo: "Premio verificado", detalle: "Factura a su nombre · nuevo" },
            { clave: "autorizacion", titulo: "Autorización", detalle: "Res. 1234 de 2026" },
          ]}
        />
      </Estado>
    </Seccion>
  );
}
