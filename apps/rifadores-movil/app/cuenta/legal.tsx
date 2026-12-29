/** Un texto legal a pantalla completa: `?clave=terminos-rifadores|politica-datos`. Lo abren Soporte y Perfil. */
import type { ClaveDescarga, ClaveTextoLegal } from "@clover/datos-rifadores";
import { useLocalSearchParams } from "expo-router";
import { useBajar } from "@/datos/documentos";
import { useRepositorio } from "@/datos/repositorio";
import { Traducida } from "@/idiomas";
import { Boton, Pantalla, Texto, TituloGrande } from "@/locales";
import { useTextoLegal, VistaTextoLegal } from "@/pantallas/cuenta/legales";

const TITULO: Record<string, string> = { "terminos-rifadores": "Términos para rifadores", "politica-datos": "Tratamiento de datos personales" };
const DESCARGA: Partial<Record<ClaveTextoLegal, ClaveDescarga>> = { "terminos-rifadores": "terminos_rifadores", "politica-datos": "politica_datos" };

function Contenido({ clave }: { clave: ClaveTextoLegal }) {
  const lectura = useTextoLegal(clave);
  const { bajando, fallo, bajar } = useBajar();
  const repo = useRepositorio();
  const pdf = repo.origen === "api" ? DESCARGA[clave] : undefined;
  return (
    <Pantalla cabecera={{}}>
      <TituloGrande>{lectura.carga.estado === "listo" ? lectura.carga.datos.titulo : (TITULO[clave] ?? "Textos legales")}</TituloGrande>
      <VistaTextoLegal lectura={lectura} />
      {pdf && lectura.carga.estado === "listo" ? <Boton texto="Descargar PDF" icono="descargar" variante="secundario" bloque cargando={bajando !== null} onPress={() => void bajar(clave, () => repo.descargarDocumento({ clave: pdf }))} /> : null}
      {fallo ? (
        <Texto nivel="pie" tono="error" accessibilityRole="alert">
          {fallo}
        </Texto>
      ) : null}
    </Pantalla>
  );
}

export default function TextoLegalPantalla() {
  const { clave } = useLocalSearchParams<{ clave?: string }>();
  return (
    <Traducida>
      <Contenido clave={clave === "politica-datos" ? "politica-datos" : "terminos-rifadores"} />
    </Traducida>
  );
}
