/** Por dónde se llega a un regalo: el aviso que cae sobre Boletos (tablero RegaloAviso) y los de una rifa. */
import { diaMes, hora } from "@clover/datos-compradores";
import { Vidrio } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { anotarEnLista, leerLista } from "@/datos/preferencias";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useIdioma } from "@/idiomas";
import { BotonIcono, Fila, Grupo, Logo, Seccion, Texto } from "@/locales";
import { color, espacio, esquina } from "@/tema";
import { enFrase, nombreCorto, pegarPesos, regaloPorAvisar, regalosPorVenir } from "./textos";

/** Los que ya se le mostraron en este teléfono. */
const VISTOS = "regalos-vistos";

/** Solo por un regalo que le salió, que todavía espera sus datos y que no ha visto. */
export function RegaloAviso() {
  const { sesion } = useApp();
  const { top } = useSafeAreaInsets();
  const [cerrado, setCerrado] = useState(false);
  const c = useCarga(async (r) => (sesion ? regaloPorAvisar(await r.regalos().catch(() => []), leerLista(VISTOS), new Date()) : null), [sesion?.id]);
  const g = c.estado === "listo" ? c.datos : null;
  if (!g || cerrado) return null;
  const listo = () => {
    anotarEnLista(VISTOS, g.id);
    setCerrado(true);
  };
  const texto = pegarPesos(`Un ${enFrase(g.mio?.que ?? g.que)} de ${nombreCorto(g.rifador)}`);
  return (
    <View accessibilityLiveRegion="polite" style={{ position: "absolute", top: top + espacio[2], left: 12, right: 12, zIndex: 10 }}>
      <Vidrio modo="claro" forma="dock" style={[{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3], paddingLeft: 14, paddingRight: espacio[1] }, esquina.tarjeta]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Te salió un regalo. ${texto}. Ver el regalo`}
          onPress={() => {
            listo();
            router.push(`/regalos/${encodeURIComponent(g.id)}`);
          }}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[3] }}
        >
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: color.estructura }}>
            <Logo nombre="simbolo_negativo_sinfondo" ancho={26} />
          </View>
          <View style={{ flex: 1 }}>
            <Texto nivel="h3">Te salió un regalo</Texto>
            <Texto nivel="pie">{texto}</Texto>
          </View>
        </Pressable>
        <BotonIcono icono="cerrar" etiqueta="Cerrar aviso" onPress={listo} />
      </Vidrio>
    </View>
  );
}

/** Los regalos que vienen en una rifa. Solo los ve quien ya compró: sin regalos, o si no cargan, no se ve nada. */
export function RegalosDeLaRifa({ rifaId, titulo = "Regalos de esta rifa" }: { rifaId: string; titulo?: string }) {
  const { t } = useIdioma();
  const { sesion } = useApp();
  const c = useCarga((r) => (sesion ? r.regalosDeRifa(rifaId).catch(() => []) : Promise.resolve([])), [rifaId, sesion?.id]);
  const vienen = c.estado === "listo" ? regalosPorVenir(c.datos, new Date()) : [];
  if (!vienen.length) return null;
  return (
    <Seccion titulo={t(titulo)}>
      <Grupo>
        {vienen.map((g, i) => (
          <Fila
            key={g.id}
            icono="regalo"
            titulo={pegarPesos(g.que)}
            detalle={t(`Se elige el ${t(diaMes(g.eligeEn))} · ${hora(g.eligeEn)} entre quienes ya compraron`)}
            linea={i < vienen.length - 1}
            onPress={() => router.push(`/regalos/${encodeURIComponent(g.id)}`)}
          />
        ))}
      </Grupo>
    </Seccion>
  );
}
