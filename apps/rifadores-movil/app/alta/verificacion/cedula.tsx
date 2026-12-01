/**
 * R3.1 / R3.2 · Cédula: frente o reverso. Antes de capturar → cámara con guía y captura
 * automática simulada → error (un motivo a la vez) o «Se lee bien». La lectura es simulada.
 * `?cara=` frente (por defecto) · reverso
 * `?variante=` antes (por defecto) · capturando · detectada · error · lista · no-coincide
 * `?motivo=` borrosa (por defecto en error) · esquinas · reflejo · oscura · cara · no-cedula
 */
import type { CameraView } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, BotonIcono, Cifra, Icono, Pantalla, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, esquina, espacio } from "@/tema";
import { subirCaraDesdeFotos } from "@/flujos/f4/acciones";
import { tomarFoto, useHayCamara, VistaCamara } from "@/flujos/f4/camara";
import { Enlace, EsquinasGuia, IlustracionCedula, ListaIconos } from "@/flujos/f4/componentes";
import { cambiarAlta, marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";
import { usePerfilAlta } from "@/flujos/f4/perfil";

type Fase = "antes" | "capturando" | "detectada" | "error" | "lista";
type Cara = "frente" | "reverso";

function motivos(cara: Cara): Record<string, string> {
  return {
    borrosa: "La foto quedó borrosa. Apoya los codos o acércate a una ventana.",
    esquinas: "No vemos las cuatro esquinas. Aleja un poco el celular.",
    reflejo: "Hay un reflejo sobre los datos. Inclina un poco la cédula.",
    oscura: "Está muy oscura. Busca más luz.",
    cara: cara === "frente" ? "Esta es la cara de atrás. Voltea la cédula." : "Esta es la cara del frente. Voltea la cédula.",
    "no-cedula": "No reconocemos una cédula colombiana. Usa la cédula original.",
  };
}

export default function Cedula() {
  const p = useLocalSearchParams<{ cara?: string; variante?: string; motivo?: string }>();
  const cara: Cara = p.cara === "reverso" ? "reverso" : "frente";
  const inicial: Fase =
    p.variante === "capturando" || p.variante === "detectada" || p.variante === "error" || p.variante === "lista"
      ? p.variante
      : p.variante === "no-coincide"
        ? "lista"
        : "antes";
  const [fase, setFase] = useState<Fase>(inicial);
  const [motivo, setMotivo] = useState(p.motivo ?? "borrosa");
  const camara = usePermiso("camara");
  const alta = useAlta();
  const frente = cara === "frente";
  const titulo = frente ? "Cédula: frente" : "Cédula: reverso";
  const subtitulo = frente ? "1 de 4" : "2 de 4";

  const empezar = () => {
    if (camara.estado === "concedido") setFase("capturando");
    else router.push(`/alta/verificacion/permiso?destino=${cara}${camara.estado === "negado" ? "&variante=negado" : ""}`);
  };

  const subir = async () => {
    if (await subirCaraDesdeFotos(cara)) setFase("lista");
  };

  const alCapturar = (uri: string | null) => {
    if (uri) cambiarAlta((e) => ({ fotos: { ...e.fotos, [cara]: uri } }));
    // Lectura simulada: con `?motivo=` se ve el error; si no, la foto se lee bien.
    if (p.motivo) {
      setMotivo(p.motivo);
      marcarPaso(cara, "error");
      setFase("error");
    } else setFase("lista");
  };

  if (fase === "capturando" || fase === "detectada") {
    return (
      <Captura
        cara={cara}
        detectadaFija={inicial === "detectada" && fase === "detectada"}
        inicial={fase}
        onCerrar={volverAlResumen}
        onCapturar={alCapturar}
      />
    );
  }

  const cabecera = { cerrar: volverAlResumen, titulo, subtitulo };
  const foto = alta.fotos[cara];

  if (fase === "error") {
    return (
      <Pantalla
        cabecera={cabecera}
        accion={
          <>
            <Boton texto="Tomar otra vez" bloque onPress={empezar} />
            <Boton texto="Subir desde Fotos" variante="secundario" bloque onPress={() => void subir()} />
          </>
        }
      >
        <ErrorVibra />
        <Previa foto={foto} error />
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h3">Toma la foto otra vez</Texto>
          <View style={estilos.motivo} accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <View style={{ paddingTop: 2 }}>
              <Icono nombre="error-circulo" tamano={20} color={claro.error} />
            </View>
            <Texto tono="error" style={{ flex: 1 }}>
              {motivos(cara)[motivo] ?? motivos(cara).borrosa}
            </Texto>
          </View>
        </View>
      </Pantalla>
    );
  }

  if (fase === "lista") {
    return (
      <Pantalla
        cabecera={cabecera}
        accion={
          <>
            <Boton
              texto="Usar esta foto"
              bloque
              onPress={() => {
                marcarPaso(cara, "lista");
                volverAlResumen();
              }}
            />
            <Boton texto="Tomar otra" variante="secundario" bloque onPress={empezar} />
          </>
        }
      >
        <Previa foto={foto} lista />
        <Leida frente={frente} noCoincide={p.variante === "no-coincide"} />
      </Pantalla>
    );
  }

  return (
    <Pantalla
      cabecera={cabecera}
      accion={
        <>
          <Boton texto="Tomar foto" icono="camara" bloque onPress={empezar} />
          <Boton texto="Subir desde Fotos" variante="secundario" bloque onPress={() => void subir()} />
        </>
      }
    >
      <View style={estilos.ilustracion} importantForAccessibility="no-hide-descendants">
        <View style={{ padding: 10 }}>
          <EsquinasGuia colorBase={color.tinta} />
          <IlustracionCedula ancho={240} />
        </View>
      </View>
      <View style={{ gap: espacio[4] }}>
        <Texto nivel="h3">{frente ? "Toma la foto del frente" : "Ahora el reverso"}</Texto>
        <ListaIconos
          tamano={20}
          items={[
            { icono: "cedula", texto: "Usa la cédula original, no una fotocopia ni una foto de otra pantalla." },
            { icono: "imagen", texto: "Ponla sobre una superficie oscura y lisa." },
            { icono: "ojo", texto: "Que se vean las cuatro esquinas, sin reflejos." },
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Sirven la cédula amarilla con hologramas y la cédula digital.
        </Texto>
      </View>
      {camara.dialogo}
    </Pantalla>
  );
}

function ErrorVibra() {
  useEffect(() => {
    Vibration.vibrate([0, 30, 60, 30]);
  }, []);
  return null;
}

function Previa({ foto, error, lista }: { foto?: string; error?: boolean; lista?: boolean }) {
  return (
    <View style={[estilos.previa, error && { borderWidth: 2, borderColor: claro.error }]}>
      {foto ? (
        <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Foto de tu cédula" />
      ) : (
        <View style={estilos.previaCentro} accessible accessibilityRole="image" accessibilityLabel="Foto de tu cédula">
          <IlustracionCedula ancho={300} borrosa={error} />
        </View>
      )}
      {lista ? (
        <View style={estilos.check}>
          <Icono nombre="check-circulo" tamano={24} color={claro.textoVerde} etiqueta="Lista" />
        </View>
      ) : null}
    </View>
  );
}

function Leida({ frente, noCoincide }: { frente: boolean; noCoincide: boolean }) {
  const { perfil } = usePerfilAlta();
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="h3">Se lee bien</Texto>
      {frente ? (
        noCoincide ? (
          <>
            <Texto tono="error">
              El número de esta cédula no coincide con el que escribiste en el registro: <Cifra>{perfil.cedula}</Cifra>. Revisa cuál es el
              correcto.
            </Texto>
            <Enlace texto="Corregir el registro" onPress={() => router.push("/alta/registro")} />
          </>
        ) : (
          <Texto tono="secundario">
            Leímos: {perfil.persona} · C.C. <Cifra>{perfil.cedula}</Cifra>
          </Texto>
        )
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- Captura

const VENTANA = { ancho: 310, alto: 196 };

function Captura({
  cara,
  inicial,
  detectadaFija,
  onCerrar,
  onCapturar,
}: {
  cara: Cara;
  inicial: "capturando" | "detectada";
  detectadaFija: boolean;
  onCerrar: () => void;
  onCapturar: (uri: string | null) => void;
}) {
  const zona = useSafeAreaInsets();
  const hayCamara = useHayCamara();
  const camara = usePermiso("camara");
  const [fallo, setFallo] = useState(false);
  const [viendo, setViendo] = useState(false);
  const real = Boolean(hayCamara) && camara.estado === "concedido" && !fallo;
  /** Fondo simulado mientras no haya imagen de la cámara (p. ej. web sin cámara o permiso del navegador negado). */
  const simulada = !real || !viendo;
  const ref = useRef<CameraView>(null);
  const [detectada, setDetectada] = useState(inicial === "detectada");
  const [linterna, setLinterna] = useState(false);
  const [capturando, setCapturando] = useState(false);

  const capturar = useCallback(async () => {
    if (capturando) return;
    setCapturando(true);
    Vibration.vibrate(20);
    const uri = real && viendo ? await tomarFoto(ref) : null;
    onCapturar(uri);
  }, [capturando, real, viendo, onCapturar]);

  // Detección y captura automática simuladas: busca, «Quieto, ya casi…», captura.
  useEffect(() => {
    if (detectadaFija) return;
    const t1 = setTimeout(() => setDetectada(true), 1800);
    const t2 = setTimeout(() => void capturar(), 3200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detectadaFija]);

  return (
    <Pantalla cabecera={false} sobreTinta fija>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: color.tinta }}>
        <VistaCamara real={real} facing="back" linterna={linterna} camaraRef={ref} onError={() => setFallo(true)} onLista={() => setViendo(true)} />
        {simulada ? (
          <View style={estilos.superficie} importantForAccessibility="no-hide-descendants">
            <View style={{ transform: [{ rotate: detectada ? "0deg" : "-4deg" }, { scale: detectada ? 1 : 0.92 }] }}>
              <IlustracionCedula ancho={VENTANA.ancho - 24} sobreTinta />
            </View>
          </View>
        ) : null}
        {/* Máscara negra al 60 % con la ventana de proporción de cédula. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={[estilos.mascara, { flex: 1 }]} />
          <View style={{ flexDirection: "row", height: VENTANA.alto }}>
            <View style={[estilos.mascara, { flex: 1 }]} />
            <View style={{ width: VENTANA.ancho, height: VENTANA.alto, borderRadius: 12 }}>
              <EsquinasGuia detectada={detectada} />
            </View>
            <View style={[estilos.mascara, { flex: 1 }]} />
          </View>
          <View style={[estilos.mascara, { flex: 1 }]} />
        </View>
        <View style={[estilos.arriba, { top: espacio[2] }]}>
          <BotonIcono icono="cerrar" etiqueta="Cerrar" sobreTinta onPress={onCerrar} />
          {real ? (
            <BotonIcono icono="linterna" etiqueta={linterna ? "Apagar la linterna" : "Encender la linterna"} sobreTinta onPress={() => setLinterna((v) => !v)} />
          ) : null}
        </View>
        <View style={estilos.textos} pointerEvents="none">
          <Texto nivel="cuerpoFuerte" tono="sobreTinta" centrado style={{ marginBottom: VENTANA.alto + 56 }}>
            {cara === "frente" ? "Encuadra el frente de tu cédula" : "Encuadra el reverso de tu cédula"}
          </Texto>
        </View>
        <View style={estilos.textos} pointerEvents="none">
          <Texto tono="sobreTinta" centrado style={{ marginTop: VENTANA.alto + 56 }} accessibilityLiveRegion="polite">
            {detectada ? "Quieto, ya casi…" : "Buscando las cuatro esquinas…"}
          </Texto>
        </View>
        <View style={[estilos.abajo, { bottom: espacio[6] + zona.bottom }]}>
          <Pressable
            onPress={() => void capturar()}
            accessibilityRole="button"
            accessibilityLabel="Tomar foto"
            style={({ pressed }) => [estilos.obturador, pressed && { opacity: 0.7 }]}
          >
            <View style={estilos.obturadorCentro} />
          </Pressable>
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  ilustracion: { height: 200, alignItems: "center", justifyContent: "center" },
  motivo: { flexDirection: "row", gap: espacio[2], alignItems: "flex-start" },
  previa: { ...esquina.m, overflow: "hidden", aspectRatio: 1.58, width: "100%", backgroundColor: claro.superficie2 },
  previaCentro: { flex: 1, alignItems: "center", justifyContent: "center" },
  check: { position: "absolute", left: espacio[3], bottom: espacio[3], backgroundColor: color.papel, borderRadius: 12 },
  superficie: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: color.neutro[900] },
  mascara: { backgroundColor: "rgba(0,0,0,0.6)" },
  arriba: { position: "absolute", left: espacio[2], right: espacio[2], flexDirection: "row", justifyContent: "space-between" },
  textos: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", paddingHorizontal: espacio[5] },
  abajo: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  obturador: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: color.papel, alignItems: "center", justifyContent: "center" },
  obturadorCentro: { width: 58, height: 58, borderRadius: 29, backgroundColor: color.papel },
});
