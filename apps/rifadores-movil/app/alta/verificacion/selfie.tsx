/**
 * R3.4 · Selfie con prueba de vida: antes → captura con óvalo, anillo de progreso por tramos e
 * instrucciones en secuencia → lista o error. La prueba de vida es simulada.
 * `?variante=` antes (por defecto) · capturando · error · lista
 * `?paso=1..4` fija la instrucción en «capturando» · `?motivo=` vivo · caras · tapada · oscuro · `?intentos=3`
 */
import type { CameraView } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import Svg, { Ellipse } from "react-native-svg";
import { Aviso, Boton, Icono, Pantalla, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, espacio } from "@/tema";
import { pedirVideollamada } from "@/flujos/f4/acciones";
import { tomarFoto, useHayCamara, VistaCamara } from "@/flujos/f4/camara";
import { Enlace, HojaVideollamada, ListaIconos } from "@/flujos/f4/componentes";
import { cambiarAlta, marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";

type Fase = "antes" | "capturando" | "error" | "lista";

const INSTRUCCIONES = [
  "Pon tu cara dentro del óvalo",
  "Gira despacio la cabeza a la derecha",
  "Ahora a la izquierda",
  "Mira de frente y parpadea",
];

const MOTIVOS: Record<string, string> = {
  vivo: "No pudimos confirmar que es una persona en vivo. Busca más luz y sigue las instrucciones despacio.",
  caras: "Vemos más de una cara. Haz la selfie solo.",
  tapada: "Tu cara está tapada. Quítate gafas, gorra o tapabocas.",
  oscuro: "Está muy oscuro. Ponte frente a una ventana o una lámpara.",
};

export default function Selfie() {
  const p = useLocalSearchParams<{ variante?: string; paso?: string; motivo?: string; intentos?: string }>();
  const inicial: Fase = p.variante === "capturando" || p.variante === "error" || p.variante === "lista" ? p.variante : "antes";
  const [fase, setFase] = useState<Fase>(inicial);
  const [fallidos, setFallidos] = useState(Number(p.intentos) || (inicial === "error" ? 1 : 0));
  const [hoja, setHoja] = useState(false);
  const camara = usePermiso("camara");
  const { fotos } = useAlta();
  const cabecera = { cerrar: volverAlResumen, titulo: "Selfie", subtitulo: "4 de 4" };

  const empezar = () => {
    if (camara.estado === "concedido") setFase("capturando");
    else router.push(`/alta/verificacion/permiso?destino=selfie${camara.estado === "negado" ? "&variante=negado" : ""}`);
  };

  if (fase === "capturando") {
    return (
      <Captura
        pasoFijo={Number(p.paso) || undefined}
        onCerrar={volverAlResumen}
        onTerminar={(uri) => {
          if (uri) cambiarAlta((e) => ({ fotos: { ...e.fotos, selfie: uri } }));
          // Prueba de vida simulada: con `?motivo=` falla; si no, queda lista.
          if (p.motivo) {
            setFallidos((n) => n + 1);
            setFase("error");
          } else setFase("lista");
        }}
      />
    );
  }

  if (fase === "lista") {
    return (
      <Pantalla
        cabecera={cabecera}
        accion={
          <Boton
            texto="Seguir"
            bloque
            onPress={() => {
              marcarPaso("selfie", "lista");
              volverAlResumen();
            }}
          />
        }
      >
        <View style={estilos.centro}>
          <View>
            <Ovalo ancho={200} alto={260}>
              {fotos.selfie ? (
                <Image source={{ uri: fotos.selfie }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Tu selfie" />
              ) : null}
            </Ovalo>
            <View style={estilos.check}>
              <Icono nombre="check-circulo" tamano={24} color={claro.textoVerde} etiqueta="Lista" />
            </View>
          </View>
          <Texto nivel="h3" centrado>
            Listo, ya tenemos tu selfie
          </Texto>
        </View>
      </Pantalla>
    );
  }

  const error = fase === "error";
  return (
    <Pantalla
      cabecera={cabecera}
      accion={
        <>
          {error ? (
            <View accessibilityLiveRegion="assertive" style={{ gap: espacio[2] }}>
              <Aviso tipo="error" texto={MOTIVOS[p.motivo ?? "vivo"] ?? MOTIVOS.vivo} />
              {fallidos >= 3 ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1], flexWrap: "wrap" }}>
                  <Texto>¿Sigue sin funcionar?</Texto>
                  <Enlace texto="Verifícate por videollamada" onPress={() => setHoja(true)} />
                </View>
              ) : null}
            </View>
          ) : null}
          <Boton texto={error ? "Intentar otra vez" : "Empezar"} bloque onPress={empezar} />
        </>
      }
    >
      <View style={{ alignItems: "center", paddingVertical: espacio[2] }}>
        <Ovalo ancho={150} alto={196} />
      </View>
      <Texto nivel="h3">Ahora, una selfie en vivo</Texto>
      <ListaIconos
        tamano={20}
        items={[
          { icono: "perfil", texto: "Quítate gafas oscuras, gorra y tapabocas." },
          { icono: "info", texto: "Busca luz de frente, no detrás de ti." },
          { icono: "prueba-vida", texto: "Te pediremos mover la cabeza despacio." },
        ]}
      />
      <HojaVideollamada visible={hoja} onCerrar={() => setHoja(false)} onPedir={pedirVideollamada} />
    </Pantalla>
  );
}

/** Óvalo guía con la silueta (o lo que se ponga dentro, recortado). */
function Ovalo({ ancho, alto, children }: { ancho: number; alto: number; children?: ReactNode }) {
  const escala = ancho / 48 / 1.15;
  return (
    <View style={{ width: ancho, height: alto }} importantForAccessibility={children ? "auto" : "no-hide-descendants"}>
      <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill}>
        <Ellipse cx={ancho / 2} cy={alto / 2} rx={ancho / 2 - 1} ry={alto / 2 - 1} fill={color.neutro[100]} stroke={color.neutro[300]} strokeWidth={2} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "flex-end", overflow: "hidden", borderRadius: ancho / 2 }]}>
        <View style={{ transform: [{ scale: escala }], marginBottom: (48 * escala - 48) / 2 - alto * 0.08 }}>
          <Icono nombre="perfil" tamano={48} color={color.neutro[400]} />
        </View>
        {children ? <View style={StyleSheet.absoluteFill}>{children}</View> : null}
      </View>
    </View>
  );
}

const ANILLO = { ancho: 280, alto: 360 };

function Captura({ pasoFijo, onCerrar, onTerminar }: { pasoFijo?: number; onCerrar: () => void; onTerminar: (uri: string | null) => void }) {
  const hayCamara = useHayCamara();
  const camara = usePermiso("camara");
  const [fallo, setFallo] = useState(false);
  const [viendo, setViendo] = useState(false);
  const real = Boolean(hayCamara) && camara.estado === "concedido" && !fallo;
  /** Fondo simulado mientras no haya imagen de la cámara (p. ej. web sin cámara o permiso del navegador negado). */
  const simulada = !real || !viendo;
  const ref = useRef<CameraView>(null);
  const [paso, setPaso] = useState(pasoFijo ?? 1);
  const procesando = paso > 4;
  const terminar = useRef(onTerminar);
  useEffect(() => {
    terminar.current = onTerminar;
  });

  // Instrucciones en secuencia (simuladas): cada tramo llena una parte del anillo.
  useEffect(() => {
    if (pasoFijo) return;
    if (paso <= 4) {
      const t = setTimeout(() => setPaso((n) => n + 1), 2200);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      void (real && viendo ? tomarFoto(ref) : Promise.resolve(null)).then((uri) => terminar.current(uri));
    }, 1200);
    return () => clearTimeout(t);
  }, [paso, pasoFijo, real, viendo]);

  const rx = ANILLO.ancho / 2 - 2;
  const ry = ANILLO.alto / 2 - 2;
  // Perímetro aproximado de la elipse (Ramanujan).
  const perimetro = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
  const lleno = (procesando ? 1 : (paso - 1) / 4) * perimetro;
  const guia = { ancho: ANILLO.ancho - 20, alto: ANILLO.alto - 20 };

  return (
    <Pantalla cabecera={{ cerrar: onCerrar, titulo: "Selfie", subtitulo: "4 de 4" }} fija>
      <View style={estilos.captura}>
        <Texto nivel="h3" centrado accessibilityLiveRegion="polite" style={{ minHeight: 50 }}>
          {procesando ? "Listo, procesando…" : INSTRUCCIONES[paso - 1]}
        </Texto>
        <View style={{ width: ANILLO.ancho, height: ANILLO.alto }} importantForAccessibility="no-hide-descendants">
          <View style={[estilos.guia, { left: 10, top: 10, width: guia.ancho, height: guia.alto, borderRadius: Platform.OS === "web" ? ("50%" as unknown as number) : guia.ancho / 2 }]}>
            <VistaCamara real={real} facing="front" camaraRef={ref} fondo={color.neutro[100]} onError={() => setFallo(true)} onLista={() => setViendo(true)} />
            {simulada ? (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "flex-end" }]}>
                <View style={{ transform: [{ scale: 4.2 }], marginBottom: 40 }}>
                  <Icono nombre="perfil" tamano={48} color={color.neutro[400]} />
                </View>
              </View>
            ) : null}
          </View>
          <Svg width={ANILLO.ancho} height={ANILLO.alto} style={StyleSheet.absoluteFill}>
            <Ellipse cx={ANILLO.ancho / 2} cy={ANILLO.alto / 2} rx={rx} ry={ry} fill="none" stroke={color.neutro[200]} strokeWidth={4} />
            <Ellipse
              cx={ANILLO.ancho / 2}
              cy={ANILLO.alto / 2}
              rx={rx}
              ry={ry}
              fill="none"
              stroke={color.verdeTrebol}
              strokeWidth={4}
              strokeDasharray={`${lleno} ${Math.max(0.01, perimetro - lleno)}`}
              strokeDashoffset={perimetro * 0.25}
              strokeOpacity={lleno > 0 ? 1 : 0}
            />
          </Svg>
        </View>
        <Texto nivel="pie" mono tono="secundario">
          {procesando ? " " : `Paso ${paso} de 4`}
        </Texto>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  centro: { alignItems: "center", gap: espacio[5], paddingTop: espacio[5] },
  check: { position: "absolute", left: 8, bottom: 16, backgroundColor: color.papel, borderRadius: 12 },
  captura: { flex: 1, alignItems: "center", justifyContent: "center", gap: espacio[4], paddingHorizontal: espacio[5], backgroundColor: color.papel },
  guia: {
    position: "absolute",
    overflow: "hidden",
    borderWidth: 2,
    borderColor: color.neutro[300],
    backgroundColor: color.neutro[100],
    alignItems: "center",
    justifyContent: "flex-end",
  },
});
