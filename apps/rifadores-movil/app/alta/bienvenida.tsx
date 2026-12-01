/**
 * R1 · Bienvenida y requisitos. Abre en negativo (cabecera negra con la firma) y las seis
 * reglas suben en una hoja blanca. Cifras desde `repo.obtenerReglas()`.
 * `?variante=` arriba (por defecto) · reglas · ejemplo · lectura · sin-conexion
 * `?modo=lectura` (desde «Repasa las seis reglas» en R6): sin cabecera negra, sin «Ten a mano» ni franja.
 */
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { configuracion, useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, BandaEnsayo, BarraAccion, Boton, Cargando, Cifra, ErrorCarga, Icono, Logo, Pantalla, Texto } from "@/locales";
import { color, espacio, margen } from "@/tema";
import { Enlace, HojaDocumento, PieConEnlace } from "@/flujos/f4/componentes";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { EjemploMoto, ListaReglas, TenAMano } from "@/flujos/f4/reglas";

export default function Bienvenida() {
  const { variante, modo } = useLocalSearchParams<{ variante?: string; modo?: string }>();
  const lectura = modo === "lectura" || variante === "lectura";
  const reglas = useCarga((r) => r.obtenerReglas());
  const [documento, setDocumento] = useState(false);

  const hoja =
    reglas.estado === "cargando" ? (
      <Cargando texto="Cargando las reglas…" />
    ) : reglas.estado === "error" ? (
      <ErrorCarga onReintentar={reglas.reintentar} />
    ) : (
      <>
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h2">Seis reglas para cada rifa</Texto>
          <Texto tono="secundario">Son de la ley de juegos de suerte y azar. Te las mostramos todas antes de que pagues algo.</Texto>
        </View>
        <ListaReglas reglas={reglas.datos} />
        <EjemploMoto reglas={reglas.datos} />
        {lectura ? null : <TenAMano />}
        <View style={{ gap: espacio[1] }}>
          <Enlace texto="Lee las reglas completas" onPress={() => setDocumento(true)} />
          <Texto nivel="pie" tono="secundario">
            Solo mayores de <Cifra>18</Cifra> años pueden crear rifas o comprar boletos.
          </Texto>
        </View>
      </>
    );

  const docu = <HojaDocumento titulo="Términos para rifadores" visible={documento} onCerrar={() => setDocumento(false)} />;

  if (lectura) {
    return (
      <Pantalla cabecera={{ titulo: "Reglas de una rifa" }} contenidoStyle={{ gap: espacio[5] }}>
        <StatusBar style="dark" />
        {hoja}
        {docu}
      </Pantalla>
    );
  }
  return <Portada variante={variante} hoja={hoja} docu={docu} />;
}

function Portada({ variante, hoja, docu }: { variante?: string; hoja: ReactNode; docu: ReactNode }) {
  const zona = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { setAltaHecha } = useApp();
  const scroll = useRef<ScrollViewInstance>(null);
  const [cubierta, setCubierta] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const altoPortada = Math.max(400, Math.round(height * 0.55) - zona.top);
  const desplazado = useRef(false);

  const crearCuenta = () => {
    if (variante === "sin-conexion") return setSinConexion(true);
    router.push("/alta/registro");
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.papel }}>
      <StatusBar style={cubierta ? "dark" : "light"} />
      <View style={{ paddingTop: zona.top, backgroundColor: cubierta ? color.papel : color.tinta }}>
        {configuracion.ensayo ? <BandaEnsayo /> : null}
      </View>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        scrollEventThrottle={32}
        onScroll={(e) => setCubierta(e.nativeEvent.contentOffset.y > altoPortada - 24)}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View style={estilos.velo} />
        <View style={[estilos.portada, { height: altoPortada }]}>
          <Logo negativo ancho={128} />
          <Texto nivel="rotulo" style={{ color: color.neutro[300], marginTop: espacio[2] }}>
            PARA RIFADORES
          </Texto>
          <Texto nivel="h1" tono="sobreTinta" centrado>
            {"Rifas legales.\nReglas claras."}
          </Texto>
          <Texto centrado style={{ color: color.neutro[300] }}>
            Antes de empezar, conoce lo que pide la ley en Colombia. Estas reglas te protegen a ti y a quienes te compran.
          </Texto>
          <Texto nivel="pie" centrado style={{ color: color.neutro[400] }}>
            Creas la cuenta una vez. Después, cada rifa la revisamos contigo antes de publicarla.
          </Texto>
          <View style={estilos.desliza}>
            <Icono nombre="abajo" tamano={20} color={color.papel} />
            <Texto nivel="pie" style={{ color: color.neutro[400] }}>
              Desliza para ver las reglas
            </Texto>
          </View>
        </View>
        <View
          style={estilos.hoja}
          onLayout={(e) => {
            if (desplazado.current || (variante !== "reglas" && variante !== "ejemplo")) return;
            desplazado.current = true;
            const y = e.nativeEvent.layout.y + (variante === "ejemplo" ? 1250 : 520);
            setTimeout(() => scroll.current?.scrollTo({ y, animated: false }), 400);
          }}
        >
          {hoja}
        </View>
      </ScrollView>
      {sinConexion ? (
        <View style={{ paddingHorizontal: margen, paddingBottom: espacio[3], backgroundColor: color.papel }} accessibilityLiveRegion="polite">
          <Aviso tipo="alerta" texto="No tienes conexión. Revisa tus datos o tu wifi e inténtalo de nuevo." />
        </View>
      ) : null}
      <BarraAccion inferior={zona.bottom}>
        <Boton texto="Crear cuenta" bloque onPress={crearCuenta} />
        <PieConEnlace
          antes="¿Ya tienes cuenta?"
          enlace="Ingresar"
          onPress={() => {
            // Ingreso (pantalla compartida, fuera de este flujo): en el ejemplo entra directo a Inicio.
            setAltaHecha(true);
            reiniciarPila("/inicio");
          }}
        />
      </BarraAccion>
      {docu}
    </View>
  );
}

const estilos = StyleSheet.create({
  velo: { position: "absolute", top: -1000, left: 0, right: 0, height: 1000, backgroundColor: color.tinta },
  portada: {
    backgroundColor: color.tinta,
    alignItems: "center",
    gap: espacio[3],
    paddingTop: espacio[2],
    paddingHorizontal: espacio[5],
    paddingBottom: 48,
  },
  desliza: { marginTop: "auto", alignItems: "center", gap: 2 },
  hoja: {
    flexGrow: 1,
    marginTop: -24,
    backgroundColor: color.papel,
    borderTopLeftRadius: 24,
    paddingHorizontal: margen,
    paddingTop: espacio[5],
    paddingBottom: espacio[6],
    gap: espacio[5],
  },
});
