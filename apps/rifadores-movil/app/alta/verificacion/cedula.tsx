/**
 * R3.1 / R3.2 · Cédula: frente o reverso. Antes de capturar → cámara a pantalla completa con guía → el servidor revisa
 * la foto → error (un motivo a la vez, con sus palabras) o «Se lee bien». En el ejemplo, la captura y la lectura son simuladas.
 * `?cara=` frente (por defecto) · reverso
 * `?variante=` antes (por defecto) · capturando · detectada · error · lista · no-coincide
 * `?motivo=` borrosa (por defecto en error) · esquinas · reflejo · oscura · cara · no-cedula
 */
import { falloDeFoto, type FalloFoto } from "@clover/datos-rifadores";
import { haptica, useEncuadre, type Rectangulo } from "@clover/ui-movil";
import type { CameraView } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, useWindowDimensions, Vibration, View } from "react-native";
import { Bloque, Boton, BotonIcono, Enlace, Icono, Pantalla, ProveedorTema, Texto, TituloGrande } from "@/locales";
import { useRepositorio } from "@/datos/repositorio";
import { usePermiso } from "@/permisos";
import { color, espacio } from "@/tema";
import { revisarCara, subirCaraDesdeFotos } from "@/flujos/f4/acciones";
import { tomarFoto, useHayCamara, VistaCamara } from "@/flujos/f4/camara";
import { CedulaDibujada, Consejos, FotoCedula, GuiaCedula, Obturador, PanelError, PantallaCamara } from "@/flujos/f4/componentes";
import { cambiarAlta, marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";
import { usePerfilAlta } from "@/flujos/f4/perfil";

type Fase = "antes" | "capturando" | "revisando" | "detectada" | "error" | "lista" | "no-coincide";
type Cara = "frente" | "reverso";

const FASES: Fase[] = ["capturando", "detectada", "error", "lista", "no-coincide"];

const BORROSA = { titulo: "La foto salió borrosa", texto: "Apoya los codos y espera a que la cámara enfoque." };

function motivos(cara: Cara): Record<string, { titulo: string; texto: string }> {
  return {
    borrosa: BORROSA,
    "sin-foto": { titulo: "No pudimos tomar la foto", texto: "Revisa que la cámara esté libre, o súbela desde tus fotos." },
    esquinas: { titulo: "Faltan esquinas", texto: "Aleja un poco el celular hasta ver las cuatro." },
    reflejo: { titulo: "Hay un reflejo", texto: "Inclina un poco la cédula para que se lean los datos." },
    oscura: { titulo: "Está muy oscura", texto: "Busca más luz o acércate a una ventana." },
    cara:
      cara === "frente"
        ? { titulo: "Ese es el reverso", texto: "Voltea la cédula: necesitamos el lado de tu foto." }
        : { titulo: "Ese es el frente", texto: "Voltea la cédula: necesitamos el lado del código de barras." },
    "no-cedula": { titulo: "No parece una cédula", texto: "Usa la cédula colombiana original, no una fotocopia ni una foto de otra pantalla." },
  };
}

export default function Cedula() {
  const p = useLocalSearchParams<{ cara?: string; variante?: string; motivo?: string }>();
  const cara: Cara = p.cara === "reverso" ? "reverso" : "frente";
  const inicial: Fase = FASES.includes(p.variante as Fase) ? (p.variante as Fase) : "antes";
  const [fase, setFase] = useState<Fase>(inicial);
  const [motivo, setMotivo] = useState(p.motivo ?? "borrosa");
  const camara = usePermiso("camara");
  const alta = useAlta();
  const { perfil } = usePerfilAlta();
  const repo = useRepositorio();
  const enServidor = repo.origen === "api";
  const [fallo, setFallo] = useState<FalloFoto | null>(null);
  const turno = useRef(0);
  useEffect(() => () => void (turno.current += 1), []);
  const frente = cara === "frente";
  const titulo = frente ? "Cédula: frente" : "Cédula: reverso";

  /** Si se repite o se cierra antes de la respuesta, ya no cuenta. */
  const revisar = async (uri: string) => {
    const vez = (turno.current += 1);
    setFallo(null);
    setFase("revisando");
    try {
      await revisarCara(repo, cara, uri);
      if (turno.current === vez) setFase("lista");
    } catch (e) {
      if (turno.current !== vez) return;
      setFallo(falloDeFoto(e));
      marcarPaso(cara, "error");
      setFase("error");
    }
  };

  const empezar = () => {
    turno.current += 1;
    if (camara.estado === "concedido") setFase("capturando");
    else router.push(`/alta/verificacion/permiso?destino=${cara}${camara.estado === "negado" ? "&variante=negado" : ""}`);
  };

  const subir = async () => {
    const uri = await subirCaraDesdeFotos(cara);
    if (!uri) return;
    if (enServidor) return revisar(uri);
    setFase("lista");
  };

  const alCapturar = (uri: string | null) => {
    if (uri) cambiarAlta((e) => ({ fotos: { ...e.fotos, [cara]: uri } }));
    else if (enServidor) {
      setFallo(null);
      setMotivo("sin-foto");
      return setFase("error");
    }
    if (uri && enServidor) return void revisar(uri);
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
        titulo={titulo}
        detectadaFija={inicial === "detectada" && fase === "detectada"}
        inicial={fase}
        automatica={!enServidor}
        onCerrar={volverAlResumen}
        onCapturar={alCapturar}
        onSubir={() => void subir()}
      />
    );
  }

  const foto = alta.fotos[cara];

  if (fase === "revisando") {
    return (
      <PantallaCamara
        titulo={titulo}
        onCerrar={volverAlResumen}
        guia={foto ? <FotoCedula uri={foto} /> : <CedulaDibujada cara={cara} />}
        mensaje="Revisando la foto…"
        detalle="Miramos que sea tu cédula y que se lea todo"
        pie={
          <ProveedorTema nombre="claro">
            <Boton texto="Repetir la foto" variante="secundario" bloque onPress={empezar} />
          </ProveedorTema>
        }
      />
    );
  }

  if (fase === "error") {
    const m = fallo ?? motivos(cara)[motivo] ?? BORROSA;
    // La foto puede estar bien: lo que falló fue mandarla.
    const sinRevisar = Boolean(foto) && (fallo?.motivo === "conexion" || fallo?.motivo === "otro");
    return (
      <PantallaCamara
        titulo={titulo}
        onCerrar={volverAlResumen}
        guia={
          <>
            <Vibra />
            {/* En «ese es el frente», lo que se ve es la otra cara. */}
            {foto ? <FotoCedula uri={foto} /> : <CedulaDibujada cara={motivo === "cara" ? (frente ? "reverso" : "frente") : cara} borrosa={motivo === "borrosa"} apagada />}
          </>
        }
        panel={
          <PanelError titulo={m.titulo} texto={m.texto}>
            {sinRevisar && foto ? <Boton texto="Revisar otra vez" variante="compra" bloque onPress={() => void revisar(foto)} /> : null}
            <Boton texto="Repetir" variante={sinRevisar ? "secundario" : "compra"} bloque onPress={empezar} />
            <Boton texto="Subir desde Fotos" variante="secundario" bloque onPress={() => void subir()} />
          </PanelError>
        }
      />
    );
  }

  if (fase === "no-coincide") {
    return (
      <PantallaCamara
        titulo={titulo}
        onCerrar={volverAlResumen}
        guia={foto ? <FotoCedula uri={foto} /> : <CedulaDibujada cara={cara} apagada />}
        panel={
          <PanelError titulo="El número no coincide" texto={`El de esta cédula no es el que escribiste en tu registro: ${perfil.cedula}. Revisa cuál es el correcto.`}>
            <Boton texto="Corregir el registro" variante="compra" bloque onPress={() => router.push("/alta/registro")} />
            <Boton texto="Tomar otra" variante="secundario" bloque onPress={empezar} />
          </PanelError>
        }
      />
    );
  }

  if (fase === "lista") {
    return (
      <PantallaCamara
        titulo={titulo}
        onCerrar={volverAlResumen}
        guia={foto ? <FotoCedula uri={foto} /> : <CedulaDibujada cara={cara} />}
        mensaje="Se lee bien"
        detalle={
          enServidor
            ? frente
              ? "Es tu cédula y se leen tus datos"
              : "Leímos el respaldo completo"
            : frente
              ? `Leímos: ${perfil.persona} · C.C. ${perfil.cedula}`
              : "Se ve completo el código de barras"
        }
        pie={
          <View style={{ flexDirection: "row", gap: 10 }}>
            <ProveedorTema nombre="claro">
              <Boton texto="Repetir" etiqueta="Repetir la foto" variante="secundario" onPress={empezar} style={{ flex: 1 }} />
            </ProveedorTema>
            <Boton
              texto="Usar"
              etiqueta="Usar esta foto"
              variante="compra"
              style={{ flex: 1 }}
              onPress={() => {
                marcarPaso(cara, "lista");
                volverAlResumen();
              }}
            />
          </View>
        }
      />
    );
  }

  return (
    <Pantalla
      cabecera={{
        atras: volverAlResumen,
        titulo,
        acciones: (
          <Texto nivel="pieFuerte" tono="secundario">
            {frente ? "1 de 4" : "2 de 4"}
          </Texto>
        ),
      }}
      accion={
        <>
          <Boton texto="Tomar foto" icono="camara" variante="compra" bloque onPress={empezar} />
          <View style={{ paddingVertical: espacio[2] }}>
            <Enlace centrado onPress={() => void subir()}>
              Subir desde Fotos
            </Enlace>
          </View>
        </>
      }
    >
      <Bloque tono="menta" style={{ alignItems: "center", paddingVertical: 34 }}>
        <View style={{ transform: [{ rotate: "-5deg" }] }}>
          <CedulaDibujada cara={cara} ancho={276} />
        </View>
      </Bloque>
      <TituloGrande>{frente ? "Que se lea todo" : "Ahora, el reverso"}</TituloGrande>
      <Consejos
        items={[
          { icono: "rayo", texto: "Busca buena luz, sin flash" },
          { icono: "tarjeta", texto: "Sácala del estuche" },
          { icono: "ojo", texto: "Que quepan las cuatro esquinas" },
        ]}
      />
      <Texto nivel="pie" tono="secundario">
        Sirven la cédula amarilla con hologramas y la cédula digital. Usa la original, no una fotocopia.
      </Texto>
      {camara.dialogo}
    </Pantalla>
  );
}

function Vibra() {
  useEffect(() => {
    Vibration.vibrate([0, 30, 60, 30]);
  }, []);
  return null;
}

function Captura({
  cara,
  titulo,
  inicial,
  detectadaFija,
  automatica,
  onCerrar,
  onCapturar,
  onSubir,
}: {
  cara: Cara;
  titulo: string;
  inicial: "capturando" | "detectada";
  detectadaFija: boolean;
  /** Encuadre y disparo solos, simulados: solo en el ejemplo. */
  automatica: boolean;
  onCerrar: () => void;
  onCapturar: (uri: string | null) => void;
  onSubir: () => void;
}) {
  const hayCamara = useHayCamara();
  const camara = usePermiso("camara");
  const [fallo, setFallo] = useState(false);
  const [viendo, setViendo] = useState(false);
  const real = Boolean(hayCamara) && camara.estado === "concedido" && !fallo;
  /** Cédula dibujada mientras no haya imagen de la cámara (p. ej. web sin cámara o permiso del navegador negado). */
  const simulada = !real || !viendo;
  const ref = useRef<CameraView>(null);
  const [detectada, setDetectada] = useState(inicial === "detectada");
  const [linterna, setLinterna] = useState(false);
  const [capturando, setCapturando] = useState(false);

  const pantalla = useWindowDimensions();
  const [guia, setGuia] = useState<Rectangulo>({ x: 0, y: 0, ancho: 0, alto: 0 });
  const { encuadrada, soltar } = useEncuadre({ camara: ref, activo: real && viendo && !automatica && guia.ancho > 0, area: { ancho: pantalla.width, alto: pantalla.height }, marco: guia });
  useEffect(() => {
    if (encuadrada) haptica.impacto();
  }, [encuadrada]);

  const capturar = useCallback(async () => {
    if (capturando) return;
    setCapturando(true);
    Vibration.vibrate(20);
    await soltar();
    const uri = real && viendo ? await tomarFoto(ref) : null;
    onCapturar(uri);
  }, [capturando, real, viendo, onCapturar, soltar]);

  // Detección y captura automática simuladas: busca, «Quieto, ya casi…», captura.
  useEffect(() => {
    if (detectadaFija || !automatica) return;
    const t1 = setTimeout(() => setDetectada(true), 1800);
    const t2 = setTimeout(() => void capturar(), 3200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detectadaFija, automatica]);

  return (
    <PantallaCamara
      titulo={titulo}
      onCerrar={onCerrar}
      derecha={
        // La linterna solo existe con la cámara encendida.
        real ? (
          <BotonIcono icono="linterna" etiqueta={linterna ? "Apagar la linterna" : "Encender la linterna"} relleno sobreTinta onPress={() => setLinterna((v) => !v)} />
        ) : undefined
      }
      fondo={real ? <VistaCamara real facing="back" linterna={linterna} camaraRef={ref} onError={() => setFallo(true)} onLista={() => setViendo(true)} /> : undefined}
      guia={
        <GuiaCedula detectada={detectada || encuadrada} onMedir={setGuia}>{simulada && detectada ? <CedulaDibujada cara={cara} ancho={306} /> : null}</GuiaCedula>
      }
      mensaje={detectada || capturando ? "Quieto, ya casi…" : encuadrada ? "Así está perfecta" : cara === "frente" ? "Encuadra el frente de tu cédula" : "Ahora, el reverso"}
      detalle={detectada ? "La foto se toma sola" : capturando ? "Estamos tomando la foto" : encuadrada ? "Toma la foto ahora" : cara === "reverso" ? "El lado del código de barras" : automatica ? "Buscando las cuatro esquinas…" : "Que se vean las cuatro esquinas"}
      pie={
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={onSubir} accessibilityRole="button" accessibilityLabel="Subir desde Fotos" style={{ width: 72, minHeight: 48, alignItems: "center", justifyContent: "center", gap: espacio[1] }}>
            <Icono nombre="imagen" tamano={24} color={color.lienzo} />
            <Texto nivel="rotulo">Fotos</Texto>
          </Pressable>
          <Obturador onPress={() => void capturar()} listo={encuadrada} />
          <View style={{ width: 72 }} />
        </View>
      }
    />
  );
}
