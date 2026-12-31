/** Los papeles de un premio del combo (`?premio=`). Variantes: apto, carro. */
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { deEse, falloDePapel, type PremioCombo } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Boton, Cargando, Pantalla, Texto, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { useSembrar } from "@/flujos/f5/variante";
import { comboEjemplo } from "@/flujos/combo/ejemplo";
import { usePapeles, type PruebaParaMandar } from "@/flujos/combo/papeles";
import { MiniPremio } from "@/flujos/combo/piezas";

const volver = () => (router.canGoBack() ? router.back() : router.replace("/crear-rifa/evidencias"));

export default function PapelesDelPremio() {
  const p = useLocalSearchParams<{ premio?: string; variante?: string }>();
  const { borrador, hoy } = useBorrador();
  const rifador = useCarga((r) => r.obtenerRifador(), []);
  useSembrar(p.variante, ({ ejemplo }) => ejemplo(comboEjemplo()));
  if (!borrador || (p.variante && !borrador.combo) || rifador.estado === "cargando") {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Cargando />
      </Pantalla>
    );
  }
  const id = p.premio ?? (p.variante === "carro" ? "PR-CARRO" : "PR-APTO");
  const premio = borrador.combo?.premios.find((x) => x.id === id);
  if (!premio) {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Vacio icono="premio" titulo="No encontramos ese premio" texto="Puede que ya no esté en el combo." accion={<Boton bloque texto="Ver los papeles" onPress={() => router.replace("/crear-rifa/evidencias")} />} />
      </Pantalla>
    );
  }
  return <Papeles key={premio.id} premio={premio} titular={rifador.datos?.nombre ?? "tu empresa"} hoy={hoy} />;
}

function Papeles({ premio, titular, hoy }: { premio: PremioCombo; titular: string; hoy: string }) {
  const { borrador, enCombo, guardando } = useBorrador();
  const mandar = async (prueba: PruebaParaMandar) => {
    let causa: unknown;
    const texto = await enCombo((r, id) =>
      r.guardarPruebaPremio(id, premio.id, prueba).catch((e: unknown) => {
        causa = e;
        throw e;
      }),
    );
    return texto === null ? null : falloDePapel(causa, texto);
  };
  const { tarjetas, guardar } = usePapeles({ rifaId: borrador?.id ?? "", premio, titular, hoy, mandar });
  return (
    <Pantalla cabecera={{ atras: volver }} accion={<Boton bloque texto="Guardar" cargando={guardando} deshabilitado={!premio.puedeEditar} onPress={() => void guardar().then((bien) => bien && volver())} />}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <MiniPremio premio={premio} lado={64} />
        <Texto nivel="h1" accessibilityRole="header" style={{ flex: 1, marginBottom: espacio[1] }}>
          Papeles {deEse(premio)}
        </Texto>
      </View>
      {tarjetas}
    </Pantalla>
  );
}
