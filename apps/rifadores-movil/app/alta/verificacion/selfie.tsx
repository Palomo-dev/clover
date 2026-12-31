/**
 * R3.4 · Selfie con prueba de vida: antes → captura en negro con óvalo, anillo de progreso por tramos e
 * instrucciones en secuencia → lista o error. Con el servidor, él manda los pasos en un orden que cambia cada vez y
 * revisa cada foto; en el ejemplo la prueba de vida es simulada.
 * `?variante=` antes (por defecto) · capturando · error · lista
 * `?paso=1..4` fija la instrucción en «capturando» · `?motivo=` vivo · caras · tapada · oscuro · `?intentos=3`
 */
import { falloDeFoto, type FalloFoto } from "@clover/datos-rifadores";
import { ASI_ES_LA_SELFIE, avisoVida, MIRA_TU_SELFIE } from "@clover/tokens/prueba-vida";
import { haptica, usePruebaVida } from "@clover/ui-movil";
import type { CameraView } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Bloque, Boton, Pantalla, ProveedorTema, Texto, TituloGrande } from "@/locales";
import { useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { usePermiso } from "@/permisos";
import { tomarFoto, useHayCamara, VistaCamara } from "@/flujos/f4/camara";
import { Consejos, OvaloSelfie, PanelError, PantallaCamara, Silueta } from "@/flujos/f4/componentes";
import { cambiarAlta, marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";

type Fase = "antes" | "capturando" | "error" | "lista";

const INSTRUCCIONES = ["Pon tu cara en el óvalo", "Gira despacio a la derecha", "Ahora, a la izquierda", "Mira de frente y parpadea"];

const VIVO = { titulo: "No te vemos en vivo", texto: "Busca más luz y sigue las instrucciones despacio." };
const MOTIVOS: Record<string, { titulo: string; texto: string }> = {
  vivo: VIVO,
  caras: { titulo: "Vemos más de una cara", texto: "Busca un lugar donde no haya nadie detrás y vuelve a empezar." },
  tapada: { titulo: "Tu cara está tapada", texto: "Quítate las gafas, la gorra o el tapabocas." },
  oscuro: { titulo: "Está muy oscuro", texto: "Ponte frente a una ventana o una lámpara." },
};

const SIN_CAMARA: FalloFoto = { motivo: "otro", titulo: "No pudimos abrir la cámara", texto: "Revisa que esté libre y vuelve a intentar." };

export default function Selfie() {
  const p = useLocalSearchParams<{ variante?: string; paso?: string; motivo?: string; intentos?: string }>();
  const inicial: Fase = p.variante === "capturando" || p.variante === "error" || p.variante === "lista" ? p.variante : "antes";
  const [fase, setFase] = useState<Fase>(inicial);
  const [fallidos, setFallidos] = useState(Number(p.intentos) || (inicial === "error" ? 1 : 0));
  const camara = usePermiso("camara");
  const { fotos } = useAlta();
  const [fallo, setFallo] = useState<FalloFoto | null>(null);
  const enServidor = useRepositorio().origen === "api";

  const empezar = () => {
    if (camara.estado === "concedido") setFase("capturando");
    else router.push(`/alta/verificacion/permiso?destino=selfie${camara.estado === "negado" ? "&variante=negado" : ""}`);
  };

  if (fase === "capturando" && enServidor) {
    return (
      <CapturaEnVivo
        onCerrar={volverAlResumen}
        onLista={(uri, ref) => {
          cambiarAlta((e) => ({ fotos: { ...e.fotos, selfie: uri }, revisadas: { ...e.revisadas, selfie: ref } }));
          setFallo(null);
          setFallidos(0);
          setFase("lista");
        }}
        onFallo={(f) => {
          setFallo(f);
          setFallidos((n) => n + 1);
          setFase("error");
        }}
      />
    );
  }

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
      <PantallaCamara
        titulo="Selfie"
        onCerrar={volverAlResumen}
        guia={
          <OvaloSelfie avance={1} listo>
            {fotos.selfie ? <Image source={{ uri: fotos.selfie }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Tu selfie" /> : null}
          </OvaloSelfie>
        }
        mensaje={MIRA_TU_SELFIE.titulo}
        detalle={MIRA_TU_SELFIE.detalle}
        pie={
          <View style={{ flexDirection: "row", gap: 10 }}>
            <ProveedorTema nombre="claro">
              <Boton texto="Repetir" etiqueta="Repetir la selfie" variante="secundario" onPress={empezar} style={{ flex: 1 }} />
            </ProveedorTema>
            <Boton
              texto="Usar"
              etiqueta="Usar esta selfie"
              variante="compra"
              style={{ flex: 1 }}
              onPress={() => {
                marcarPaso("selfie", "lista");
                volverAlResumen();
              }}
            />
          </View>
        }
      />
    );
  }

  if (fase === "error") {
    const m = fallo ?? MOTIVOS[p.motivo ?? "vivo"] ?? VIVO;
    const muchas = fallidos >= 3;
    return (
      <PantallaCamara
        titulo="Selfie"
        onCerrar={volverAlResumen}
        guia={
          <View style={{ opacity: 0.75 }}>
            <OvaloSelfie avance={muchas ? 0 : 0.15} />
          </View>
        }
        panel={
          muchas ? (
            <PanelError titulo="¿Sigue sin funcionar?" texto={`${m.texto} O verifícate por videollamada con una persona de Clover.`}>
              <Boton texto="Verificarme por videollamada" variante="compra" bloque onPress={() => router.push("/alta/verificacion/videollamada?desde=selfie")} />
              <Boton texto="Intentar otra vez" variante="secundario" bloque onPress={empezar} />
            </PanelError>
          ) : (
            <PanelError titulo={m.titulo} texto={m.texto}>
              <Boton texto="Intentar otra vez" variante="compra" bloque onPress={empezar} />
            </PanelError>
          )
        }
      />
    );
  }

  return (
    <Pantalla
      cabecera={{
        atras: volverAlResumen,
        titulo: "Selfie",
        acciones: (
          <Texto nivel="pieFuerte" tono="secundario">
            4 de 4
          </Texto>
        ),
      }}
      accion={<Boton texto="Empezar" variante="compra" bloque onPress={empezar} />}
    >
      <Bloque tono="menta" style={{ height: 250, alignItems: "center", justifyContent: "center" }}>
        <Silueta />
      </Bloque>
      <TituloGrande>{"Ahora, una\nselfie en vivo"}</TituloGrande>
      <View style={{ gap: 8 }}>
        {ASI_ES_LA_SELFIE.map((linea) => (
          <Texto key={linea} tono="secundario">
            {linea}
          </Texto>
        ))}
      </View>
      <Consejos
        items={[
          { icono: "rayo", texto: "Pon la luz de frente" },
          { icono: "ojo-tachado", texto: "Sin gafas, gorra ni tapabocas" },
          { icono: "perfil", texto: "Que solo salgas tú en la imagen" },
        ]}
      />
    </Pantalla>
  );
}

/** La prueba de vida de verdad: un movimiento a la vez, con lo que el servidor vio en cada foto. */
function CapturaEnVivo({ onCerrar, onLista, onFallo }: { onCerrar: () => void; onLista: (uri: string, referencia: string) => void; onFallo: (f: FalloFoto) => void }) {
  const repo = useRepositorio();
  const hayCamara = useHayCamara();
  const [viendo, setViendo] = useState(false);
  const ref = useRef<CameraView>(null);
  const foto = useRef("");
  const { estado } = usePruebaVida<string>(viendo, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: async (id, paso, uri) => {
      const prueba = await repo.pasoPruebaVida(id, paso, await contenidoParaSubir({ uri, nombre: `rostro-${paso}.jpg`, tipo: "image/jpeg" }));
      if (paso === "frente") foto.current = uri; // la que se guarda como selfie; las demás solo prueban que es en vivo
      return prueba;
    },
    tomar: () => tomarFoto(ref, { quality: 0.5, shutterSound: false }),
    falloDe: falloDeFoto,
    alAcertar: haptica.confirmacion,
    alContar: haptica.seleccion,
  });

  const avisos = useRef({ onLista, onFallo });
  useEffect(() => {
    avisos.current = { onLista, onFallo };
  });
  useEffect(() => {
    if (estado.fase === "lista") avisos.current.onLista(foto.current, estado.selfie);
    if (estado.fase === "detenida") avisos.current.onFallo(estado.fallo);
  }, [estado]);
  useEffect(() => {
    if (hayCamara === false) avisos.current.onFallo(SIN_CAMARA);
  }, [hayCamara]);

  const enPaso = estado.fase === "paso" ? estado : null;
  const aviso = avisoVida(estado);
  return (
    <PantallaCamara
      titulo="Selfie"
      onCerrar={onCerrar}
      guia={
        <OvaloSelfie avance={enPaso ? enPaso.hechos / enPaso.total + 0.1 : 0} aviso={aviso}>
          {hayCamara ? (
            <VistaCamara real visible={viendo} facing="front" camaraRef={ref} onError={() => onFallo(SIN_CAMARA)} onLista={() => setViendo(true)} />
          ) : null}
        </OvaloSelfie>
      }
      mensaje={aviso.titulo}
      detalle={aviso.detalle}
      pie={
        <Texto nivel="rotulo" centrado style={{ opacity: 0.7 }}>
          {aviso.avance ? `${aviso.avance}. La cámara avanza sola` : "La cámara avanza sola"}
        </Texto>
      }
    />
  );
}

function Captura({ pasoFijo, onCerrar, onTerminar }: { pasoFijo?: number; onCerrar: () => void; onTerminar: (uri: string | null) => void }) {
  const hayCamara = useHayCamara();
  const camara = usePermiso("camara");
  const [fallo, setFallo] = useState(false);
  const [viendo, setViendo] = useState(false);
  const real = Boolean(hayCamara) && camara.estado === "concedido" && !fallo;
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

  return (
    <PantallaCamara
      titulo="Selfie"
      onCerrar={onCerrar}
      guia={
        <OvaloSelfie avance={procesando ? 1 : (paso - 1) / 4 + 0.1}>
          {real ? (
            <VistaCamara real visible={viendo} facing="front" camaraRef={ref} onError={() => setFallo(true)} onLista={() => setViendo(true)} />
          ) : null}
        </OvaloSelfie>
      }
      mensaje={procesando ? "Un momento…" : INSTRUCCIONES[paso - 1]}
      detalle={procesando ? "Estamos tomando tu selfie" : `Paso ${paso} de 4`}
      pie={
        <Texto nivel="rotulo" centrado style={{ opacity: 0.7 }}>
          La cámara avanza sola
        </Texto>
      }
    />
  );
}
