/**
 * Barra de pestañas nativa: Inicio · Mis rifas · Crear · Mensajes · Perfil.
 * Crear no navega: abre la hoja «¿Qué quieres crear?». La pestaña activa va en negro (no verde).
 */
import { Tabs, type BottomTabBarProps } from "expo-router/tabs";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Icono, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, medida } from "@/tema";

const PESTANAS: Record<string, { titulo: string; icono: NombreIcono }> = {
  inicio: { titulo: "Inicio", icono: "inicio" },
  "mis-rifas": { titulo: "Mis rifas", icono: "mis-rifas" },
  crear: { titulo: "Crear", icono: "crear" },
  mensajes: { titulo: "Mensajes", icono: "mensajes" },
  perfil: { titulo: "Perfil", icono: "perfil" },
};

function BarraPestanas({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const zona = useSafeAreaInsets();
  const { abrirHojaCrear } = useApp();
  const inicio = useCarga((r) => r.obtenerInicio());
  const sinLeer = inicio.estado === "listo" ? inicio.datos.mensajesSinLeer : 0;
  return (
    <View style={[estilos.barra, { paddingBottom: zona.bottom }]} accessibilityRole="tablist">
      {state.routes.map((ruta, i) => {
        const p = PESTANAS[ruta.name];
        if (!p) return null;
        const activa = state.index === i;
        const esCrear = ruta.name === "crear";
        const aviso = ruta.name === "mensajes" && sinLeer && sinLeer > 0 ? sinLeer : 0;
        return (
          <Pressable
            key={ruta.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={aviso ? `${p.titulo}, ${aviso} sin leer` : p.titulo}
            onPress={() => {
              if (esCrear) return abrirHojaCrear();
              const e = emitter.emit({ type: "tabPress", target: ruta.key, canPreventDefault: true });
              if (!activa && !e.defaultPrevented) navigateToTab(ruta.key);
            }}
            style={estilos.pestana}
          >
            <View>
              {esCrear ? (
                <View style={estilos.crear}>
                  <Icono nombre="mas" tamano={20} color={color.papel} />
                </View>
              ) : (
                <Icono nombre={p.icono} tamano={24} color={activa ? color.tinta : claro.texto2} />
              )}
              {aviso ? (
                <View style={estilos.aviso}>
                  <Texto nivel="pie" mono style={{ color: color.papel, fontSize: 11, lineHeight: 14 }}>
                    {aviso}
                  </Texto>
                </View>
              ) : null}
            </View>
            <Texto nivel="pie" style={{ color: activa ? color.tinta : claro.texto2, fontWeight: activa ? "600" : "500" }}>
              {p.titulo}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function LayoutPestanas() {
  return (
    <Tabs tabBar={(props) => <BarraPestanas {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="inicio" />
      <Tabs.Screen name="mis-rifas" />
      <Tabs.Screen name="crear" />
      <Tabs.Screen name="mensajes" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: "row", backgroundColor: color.papel, borderTopWidth: 1, borderTopColor: claro.linea },
  pestana: { flex: 1, height: medida.tabbarAlto, alignItems: "center", justifyContent: "center", gap: 2 },
  crear: { ...esquina.s, width: 40, height: 28, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center" },
  aviso: {
    position: "absolute",
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: color.tinta,
    borderWidth: 2,
    borderColor: color.papel,
    alignItems: "center",
    justifyContent: "center",
  },
});
