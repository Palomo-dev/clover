/**
 * R3.4 · Selfie con prueba de vida: antes → captura en negro con la cara en un óvalo, el avance en su borde y las
 * instrucciones en secuencia → lista o error. Con el servidor, él manda los pasos en un orden que cambia cada vez y
 * revisa cada foto: si algo falla se dice ahí mismo y se repite solo esa. En el ejemplo la prueba de vida es simulada.
 * `?variante=` antes (por defecto) · capturando · error · lista
 * `?paso=1..4` fija la instrucción en «capturando» · `?motivo=` vivo · caras · tapada · oscuro · `?intentos=3`
 */
import { falloDeFoto, type FalloFoto } from "@clover/datos-rifadores";
import { ASI_ES_LA_SELFIE, CAMARA_NO_ABRE, type EstadoVida, type PasoVida } from "@clover/tokens/prueba-vida";
import { haptica, useCamaraViva, usePruebaVida, VisorSelfie } from "@clover/ui-movil";
import type { CameraView } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Bloque, Boton, Pantalla, Texto, TituloGrande } from "@/locales";
import { useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { usePermiso } from "@/permisos";
import { tomarFoto, useHayCamara, VistaCamara } from "@/flujos/f4/camara";
import { Consejos, PantallaCamara, Silueta } from "@/flujos/f4/componentes";
import { cambiarAlta, marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";

type Fase = "antes" | "capturando" | "error" | "lista";

const PASOS: PasoVida[] = ["frente", "derecha", "izquierda", "cerca"];

const VIVO = { titulo: "No te vemos en vivo", texto: "Busca más luz y sigue las instrucciones despacio." };
const MOTIVOS: Record<string, { titulo: string; texto: string }> = {
  vivo: VIVO,
  caras: { titulo: "Vemos más de una cara", texto: "Busca un lugar donde no haya nadie detrás y vuelve a empezar." },
  tapada: { titulo: "Tu cara está tapada", texto: "Quítate las gafas, la gorra o el tapabocas." },
  oscuro: { titulo: "Está muy oscuro", texto: "Ponte frente a una ventana o una lámpara." },
};

/** Lo que se ve cuando algo falló. Desde la tercera vez se ofrece otra forma. */
const detenida = (fallo: { titulo: string; texto: string }, veces: number): EstadoVida => ({
  fase: "detenida",
  fallo: veces < 3 ? { motivo: "otro", ...fallo } : { motivo: "otro", titulo: "¿Sigue sin funcionar?", texto: `${fallo.texto} O verifícate por videollamada con una persona de Clover.` },
});

function BotonesFallo({ veces, alIntentar }: { veces: number; alIntentar: () => void }) {
  return (
    <>
      {veces >= 3 ? <Boton texto="Verificarme por videollamada" variante="compra" onPress={() => router.push("/alta/verificacion/videollamada?desde=selfie")} /> : null}
      <Boton texto="Intentar otra vez" variante={veces >= 3 ? "secundario" : "compra"} onPress={alIntentar} />
    </>
  );
}

export default function Selfie() {
  const p = useLocalSearchParams<{ variante?: string; paso?: string; motivo?: string; intentos?: string }>();
  const inicial: Fase = p.variante === "capturando" || p.variante === "error" || p.variante === "lista" ? p.variante : "antes";
  const [fase, setFase] = useState<Fase>(inicial);
  const [fallidos, setFallidos] = useState(Number(p.intentos) || (inicial === "error" ? 1 : 0));
  const camara = usePermiso("camara");
  const { fotos } = useAlta();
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
          setFallidos(0);
          setFase("lista");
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
        visor={
          <VisorSelfie
            foto={fotos.selfie}
            estado={{ fase: "lista", selfie: "" }}
            botones={
              <>
                <Boton texto="Repetir" etiqueta="Repetir la selfie" variante="secundario" onPress={empezar} />
                <Boton
                  texto="Usar esta"
                  etiqueta="Usar esta selfie"
                  variante="compra"
                  onPress={() => {
                    marcarPaso("selfie", "lista");
                    volverAlResumen();
                  }}
                />
              </>
            }
          />
        }
      />
    );
  }

  if (fase === "error") {
    return (
      <PantallaCamara
        titulo="Selfie"
        onCerrar={volverAlResumen}
        visor={<VisorSelfie estado={detenida(MOTIVOS[p.motivo ?? "vivo"] ?? VIVO, fallidos)} botones={<BotonesFallo veces={fallidos} alIntentar={empezar} />} />}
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
function CapturaEnVivo({ onCerrar, onLista }: { onCerrar: () => void; onLista: (uri: string, referencia: string) => void }) {
  const repo = useRepositorio();
  const hayCamara = useHayCamara();
  const [rota, setRota] = useState(false);
  const viva = useCamaraViva(hayCamara === true && !rota);
  const ref = useRef<CameraView>(null);
  const foto = useRef("");
  const sinCamara = hayCamara === false || rota || viva.muerta;
  const { estado, repetir } = usePruebaVida<string>(viva.abierta && !sinCamara, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: async (id, paso, uri) => {
      if (paso === "frente") foto.current = uri; // la que se guarda como selfie; las demás solo prueban que es en vivo
      return repo.pasoPruebaVida(id, paso, await contenidoParaSubir({ uri, nombre: `rostro-${paso}.jpg`, tipo: "image/jpeg" }));
    },
    tomar: () => tomarFoto(ref, { quality: 0.5, shutterSound: false }),
    reabrir: viva.reabrir,
    selfieHecha: async () => (await repo.avanceIdentidad()).selfie ?? null,
    falloDe: falloDeFoto,
    alAcertar: haptica.confirmacion,
    alContar: haptica.seleccion,
  });

  const alTerminar = useRef(onLista);
  useEffect(() => {
    alTerminar.current = onLista;
  });
  useEffect(() => {
    if (estado.fase === "lista") alTerminar.current(foto.current, estado.selfie);
  }, [estado]);

  const visto = sinCamara ? CAMARA_NO_ABRE : estado;
  const fallo: FalloFoto | null = visto.fase === "detenida" ? visto.fallo : null;
  const [veces, setVeces] = useState(0);
  const intentar = () => {
    setVeces((n) => n + 1);
    setRota(false);
    if (sinCamara) viva.otraVez();
    else repetir();
  };
  return (
    <PantallaCamara
      titulo="Selfie"
      onCerrar={onCerrar}
      visor={
        <VisorSelfie
          camara={
            hayCamara ? (
              <VistaCamara real llave={viva.llave} visible={viva.abierta} facing="front" camaraRef={ref} onError={() => setRota(true)} onLista={viva.alAbrir} />
            ) : null
          }
          estado={fallo && veces >= 2 ? { ...visto, ...detenida(fallo, 3) } : visto}
          botones={fallo ? <BotonesFallo veces={veces + 1} alIntentar={intentar} /> : null}
        />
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
  const terminar = useRef(onTerminar);
  useEffect(() => {
    terminar.current = onTerminar;
  });

  // Instrucciones en secuencia (simuladas): cada una pinta una parte del óvalo.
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

  const pide = PASOS[paso - 1];
  return (
    <PantallaCamara
      titulo="Selfie"
      onCerrar={onCerrar}
      visor={
        <VisorSelfie
          camara={
            real ? <VistaCamara real visible={viendo} facing="front" camaraRef={ref} onError={() => setFallo(true)} onLista={() => setViendo(true)} /> : null
          }
          estado={{ fase: "paso", paso: pide ?? "cerca", hechos: pide ? paso - 1 : 4, total: 4, momento: pide ? "mueve" : "quedo", cuenta: 0 }}
        />
      }
    />
  );
}
