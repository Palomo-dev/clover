/** «Papeles de cada premio»: qué premio está listo y a cuál le falta. */
import { router } from "expo-router";
import { } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { conArticulo, papelesListos, resumenPapeles } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { Boton, Etiqueta, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Encabezado, MarcoPaso } from "@/flujos/f5/componentes";
import { PremiosConEstado } from "./piezas";

export function EvidenciasCombo({ desde }: { desde?: string }) {
  const { borrador, cambiar, guardar } = useBorrador();
  const premios = borrador?.combo?.premios ?? [];
  const listos = premios.filter(papelesListos).length;
  const falta = premios.find((p) => !papelesListos(p));
  const abrir = (id: string) => router.push({ pathname: "/crear-rifa/papeles", params: { premio: id } });
  const seguir = () => {
    cambiar({ paso: Math.max(borrador?.paso ?? 1, 5) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/poliza");
  };
  return (
    <MarcoPaso paso="evidencias" barra={falta ? <Boton bloque texto={`Completar ${conArticulo(falta)}`} onPress={() => abrir(falta.id)} /> : <Boton bloque variante="compra" texto={desde === "resumen" ? "Volver al resumen" : "Siguiente"} onPress={seguir} />}>
      <Encabezado titulo={"Papeles de\ncada premio"} bajada="Los revisamos uno por uno." />
      <VistaConEtiqueta style={{ flexDirection: "row", alignItems: "baseline", gap: espacio[2] }} accessible accessibilityLabel={`${listos} de ${premios.length} premios con todo listo`} accessibilityLiveRegion="polite">
        <Texto nivel="h1" accessibilityRole="text">
          {listos} de {premios.length}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          premios con todo listo
        </Texto>
      </VistaConEtiqueta>
      <PremiosConEstado
        premios={premios}
        detalle={resumenPapeles}
        onPremio={(p) => abrir(p.id)}
        etiqueta={(p) => (papelesListos(p) ? <Etiqueta tipo="exito" icono="check" texto="Listo" /> : <Etiqueta tipo="activa" icono="reloj" texto={`${p.pruebas.filter((x) => x.lista).length} de ${p.pruebas.length}`} />)}
      />
    </MarcoPaso>
  );
}
