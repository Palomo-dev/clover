/**
 * C13 · Verificación del ganador (pantalla principal). Foto de la cédula por ambas caras y selfie
 * con prueba de vida (rutas `camara?lado=` y `selfie`, con Permiso previo propio), autorización
 * expresa de datos biométricos y envío con `enviarVerificacion`. Mientras se envía, el atrás de
 * Android no hace nada. Estados: en revisión, aprobada y rechazada (con la tarjeta a repetir).
 */
import { type Reclamo, fechaHora, numeroBoleto } from "@clover/datos-compradores";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Casilla, Desplazable, Esqueleto, Estado, Hoja, Icono, Pantalla, PieFijo, Progreso, Seccion, Texto, useAtrasAndroid, useTema } from "@/locales";
import { color, esquina, espacio, fuente, margen } from "@/tema";
import { ListaDatos, abrirDocumento } from "./comun/componentes";
import { type Capturas, type LadoFoto, borrarCapturas, guardarCaptura, pedirEnPersona, useCapturas, usePedidoEnPersona } from "./comun/estado";
import { MOTIVO_RECHAZO, conPunto, textoFaltan } from "./comun/texto";

const TARJETAS: { lado: LadoFoto; titulo: string; texto: string; boton: string; falta: string }[] = [
  { lado: "frente", titulo: "Cédula · frente", texto: "Lado con tu foto", boton: "Tomar foto", falta: "frente de la cédula" },
  { lado: "reverso", titulo: "Cédula · respaldo", texto: "Lado con el código de barras", boton: "Tomar foto", falta: "respaldo de la cédula" },
  { lado: "selfie", titulo: "Selfie con prueba de vida", texto: "Te pediremos girar la cabeza y parpadear", boton: "Empezar", falta: "selfie" },
];

const CONSEJOS = [
  "Usa tu cédula original, no fotocopias ni fotos de otra pantalla.",
  "Busca buena luz y evita el flash y los reflejos.",
  "Que se vean las cuatro esquinas de la cédula.",
  "Para la selfie: rostro descubierto, sin gafas oscuras ni gorra.",
];

/** En una verificación rechazada, las fotos que no hay que repetir quedan guardadas en el servidor. */
const GUARDADA = "guardada";

export default function C13Verificacion() {
  const { boletoId } = useLocalSearchParams<{ boletoId: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const capturas = useCapturas(boletoId);
  const pedidoEnPersona = usePedidoEnPersona();
  const carga = useCarga(
    async (r) => {
      const [datos, reclamo, comprador] = await Promise.all([r.boleto(boletoId), r.reclamo(boletoId), r.sesion().catch(() => null)]);
      return { ...datos, reclamo, comprador };
    },
    [boletoId],
  );
  const [autoriza, setAutoriza] = useState(false);
  const [enPersona, setEnPersona] = useState(false);
  const [envio, setEnvio] = useState<{ fase: "nada" | "enviando" | "error"; avance: number }>({ fase: "nada", avance: 0 });
  const [enviado, setEnviado] = useState<{ reclamo: Reclamo; en: Date } | null>(null);
  const [corrigiendo, setCorrigiendo] = useState(false);

  const enviando = envio.fase === "enviando";
  useAtrasAndroid(() => true, enviando);

  const volver = () => (router.canGoBack() ? router.back() : router.replace(`/premio/${boletoId}`));
  const cerrarEnPersona = () => {
    setEnPersona(false);
    pedirEnPersona(false);
  };

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Verifica tu identidad" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar tu premio" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }}>
            <Esqueleto alto={48} />
            {[0, 1, 2].map((i) => (
              <Esqueleto key={i} alto={72} />
            ))}
          </View>
        )}
      </Pantalla>
    );
  }

  const { boleto, rifa, rifador, comprador } = carga.datos;
  const reclamo = enviado?.reclamo ?? carga.datos.reclamo;
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const identidad = reclamo.pasos.identidad;
  const rechazada = identidad === "rechazado";

  // Rechazada: solo se repite la foto del motivo; las demás quedan guardadas.
  const aRepetir: LadoFoto = "reverso";
  const efectivas: Capturas = rechazada
    ? { frente: { uri: GUARDADA }, selfie: { uri: GUARDADA }, ...capturas, [aRepetir]: capturas[aRepetir] }
    : capturas;

  async function enviar() {
    const frente = efectivas.frente?.uri;
    const reverso = efectivas.reverso?.uri;
    const selfie = efectivas.selfie?.uri;
    if (!frente || !reverso || !selfie) return;
    setEnvio({ fase: "enviando", avance: 0 });
    const t = setInterval(() => setEnvio((e) => (e.fase === "enviando" ? { ...e, avance: Math.min(90, e.avance + 15) } : e)), 300);
    try {
      const nuevo = await repo.enviarVerificacion(boletoId, { cedula: [frente, reverso], selfie });
      clearInterval(t);
      setEnvio({ fase: "nada", avance: 100 });
      setEnviado({ reclamo: nuevo, en: new Date() });
      setCorrigiendo(false);
      borrarCapturas(boletoId);
    } catch {
      clearInterval(t);
      setEnvio({ fase: "error", avance: 0 });
    }
  }

  /* ---------- Enviando (pantalla bloqueada) ---------- */
  if (enviando) {
    return (
      <Pantalla>
        <Stack.Screen options={{ gestureEnabled: false }} />
        <View style={{ flex: 1, justifyContent: "center", padding: margen, gap: espacio[4] }} accessibilityLiveRegion="polite">
          <Progreso valor={envio.avance} etiqueta={`Enviando tus fotos, ${envio.avance} %`} />
          <Texto nivel="h3">
            Enviando tus fotos…{" "}
            <Texto nivel="h3" style={{ fontFamily: fuente.mono, fontWeight: "500" }}>{`${envio.avance} %`}</Texto>
          </Texto>
          <Texto tono="2">No cierres la app hasta que termine.</Texto>
        </View>
      </Pantalla>
    );
  }

  /* ---------- Resultado de la verificación ---------- */
  if (!corrigiendo && (identidad === "en_revision" || identidad === "hecho")) {
    const aprobada = identidad === "hecho";
    return (
      <Pantalla>
        <Cabecera titulo="Verifica tu identidad" onAtras={volver} />
        <Desplazable contentContainerStyle={{ paddingTop: espacio[6] }}>
          <CajaResultado icono="verificado" verde={aprobada} />
          <Texto nivel="h2">{aprobada ? "Identidad verificada" : "Recibimos tus fotos"}</Texto>
          <Texto>
            {aprobada
              ? conPunto(`Ya puedes coordinar la entrega con ${rifador.nombre}`)
              : `Las revisamos en menos de 24 horas. Te avisamos por notificación${comprador ? ` y a ${comprador.correo}` : ""}.`}
          </Texto>
          {!aprobada && enviado ? <ListaDatos filas={[{ rotulo: "Enviadas el", valor: fechaHora(enviado.en), mono: true }]} /> : null}
          <Boton bloque onPress={() => (aprobada ? router.replace(`/premio/${boletoId}/entrega`) : volver())}>
            {aprobada ? "Coordinar la entrega" : "Volver a mi premio"}
          </Boton>
        </Desplazable>
      </Pantalla>
    );
  }

  if (rechazada && !corrigiendo) {
    return (
      <Pantalla>
        <Cabecera titulo="Verifica tu identidad" onAtras={volver} />
        <Desplazable contentContainerStyle={{ paddingTop: espacio[6] }}>
          <CajaResultado icono="alerta" />
          <Texto nivel="h2">No pudimos verificar tu identidad</Texto>
          <View style={{ gap: espacio[1] }}>
            <Texto nivel="cuerpoFuerte">Motivo</Texto>
            <Texto>{MOTIVO_RECHAZO}</Texto>
          </View>
          <Texto>Vuelve a tomar solo esa foto. Las demás quedan guardadas.</Texto>
          <Boton bloque onPress={() => setCorrigiendo(true)}>
            Volver a tomar la foto
          </Boton>
          <Texto nivel="pie" tono="2">
            Si vuelve a fallar, una persona del equipo de Clover te escribe para ayudarte.
          </Texto>
        </Desplazable>
      </Pantalla>
    );
  }

  /* ---------- Formulario ---------- */
  const faltan = [
    ...TARJETAS.filter((t) => !efectivas[t.lado]).map((t) => t.falta),
    ...(autoriza ? [] : ["autorización"]),
  ];
  const listo = faltan.length === 0;
  const tomar = (lado: LadoFoto) =>
    router.push(lado === "selfie" ? `/verificacion/${boletoId}/selfie` : { pathname: "/verificacion/[boletoId]/camara", params: { boletoId, lado } });

  return (
    <Pantalla>
      <Cabecera titulo="Verifica tu identidad" onAtras={volver} />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
        <View style={{ gap: espacio[3] }}>
          <Texto>
            Confirmamos que eres la titular del boleto <Texto nivel="dato">{numero}</Texto> antes de entregarte el premio.
          </Texto>
          {comprador ? (
            <ListaDatos filas={[{ rotulo: "Titular del boleto", valor: `${comprador.nombre} ${comprador.apellido} · C.C. terminada en ${comprador.documentoTerminaEn}` }]} />
          ) : null}
          <Texto nivel="pie" tono="2">
            Tu cédula debe coincidir con estos datos. Si no coincide,{" "}
            <Texto
              nivel="pie"
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } })}
              style={{ textDecorationLine: "underline" }}
            >
              abre un reclamo
            </Texto>{" "}
            antes de seguir.
          </Texto>
        </View>

        <Seccion titulo="Antes de empezar">
          {CONSEJOS.map((c, i) => (
            <View key={c} style={{ flexDirection: "row", gap: espacio[3] }}>
              <Icono nombre={i === 3 ? "prueba-vida" : i === 1 ? "info" : "cedula"} tamano={20} />
              <Texto style={{ flex: 1 }}>{c}</Texto>
            </View>
          ))}
        </Seccion>

        <Seccion titulo="Tus fotos">
          {envio.fase === "error" ? <Aviso tono="alerta">No pudimos enviar tus fotos. Revisa tu conexión e intenta de nuevo. Tus fotos siguen aquí.</Aviso> : null}
          {TARJETAS.map((t) => (
            <TarjetaCaptura
              key={t.lado}
              titulo={t.titulo}
              texto={t.texto}
              boton={t.boton}
              uri={efectivas[t.lado]?.uri}
              repetir={rechazada && t.lado === aRepetir && !capturas[aRepetir]}
              onTomar={() => tomar(t.lado)}
              onQuitar={() => {
                guardarCaptura(boletoId, t.lado, undefined);
                tomar(t.lado);
              }}
            />
          ))}
        </Seccion>

        <View>
          <Casilla marcada={autoriza} onCambio={setAutoriza} testID="autorizo">
            Autorizo a Clover a tratar mis datos biométricos (las fotos de mi rostro y de mi cédula) solo para verificar que soy la persona ganadora. Sé que son datos sensibles y que no estoy obligada a autorizarlo.
          </Casilla>
          <Boton
            variante="texto"
            onPress={() => void abrirDocumento(undefined).then((ok) => !ok && avisar("El visor de documentos todavía no está disponible."))}
            style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}
          >
            Lee la política de tratamiento de datos
          </Boton>
        </View>

        <Texto nivel="pie" tono="2">
          Guardamos tus fotos cifradas y las borramos 6 meses después de entregado el premio.
        </Texto>
        <Boton variante="texto" onPress={() => setEnPersona(true)} style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}>
          Prefiero verificarme en persona
        </Boton>
      </Desplazable>

      <PieFijo>
        <Boton bloque deshabilitado={!listo} onPress={() => void enviar()} testID="enviar">
          Enviar
        </Boton>
        {!listo ? (
          <Texto nivel="pie" tono="2" alineacion="center" accessibilityLiveRegion="polite">
            {textoFaltan(faltan)}
          </Texto>
        ) : null}
      </PieFijo>

      <Hoja visible={enPersona || pedidoEnPersona} onCerrar={cerrarEnPersona} titulo="Verificarte en persona">
        <Texto>{`Si no quieres autorizar el uso de tus datos biométricos, puedes verificarte el día de la entrega mostrando tu cédula original a ${rifador.nombre}. La entrega puede tardar más en coordinarse.`}</Texto>
        <Boton
          bloque
          onPress={() => {
            cerrarEnPersona();
            avisar("Te verificarás en persona el día de la entrega.");
            volver();
          }}
        >
          Elegir verificación en persona
        </Boton>
        <Boton bloque variante="texto" onPress={cerrarEnPersona}>
          Volver
        </Boton>
      </Hoja>
    </Pantalla>
  );
}

function CajaResultado({ icono, verde }: { icono: "verificado" | "alerta"; verde?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center", backgroundColor: verde ? color.verdeTrebol : tema.superficie, ...esquina.m }}>
      <Icono nombre={icono} tamano={48} color={color.tinta} />
    </View>
  );
}

/** Tarjeta de captura (nuevo): por hacer, lista (miniatura y check) y a repetir (borde rojo). */
function TarjetaCaptura({
  titulo,
  texto,
  boton,
  uri,
  repetir,
  onTomar,
  onQuitar,
}: {
  titulo: string;
  texto: string;
  boton: string;
  uri?: string;
  repetir?: boolean;
  onTomar: () => void;
  onQuitar: () => void;
}) {
  const tema = useTema();
  const lista = Boolean(uri);
  return (
    <View
      testID={`captura-${titulo}`}
      style={{
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        gap: espacio[3],
        padding: espacio[3],
        borderWidth: repetir ? 2 : 1,
        borderColor: repetir ? tema.error : tema.linea,
        ...esquina.m,
      }}
    >
      {lista ? (
        <View style={{ width: 48, height: 48, backgroundColor: tema.superficie2, overflow: "hidden", alignItems: "center", justifyContent: "center", ...esquina.s }}>
          {uri && uri !== GUARDADA ? <Image source={{ uri }} style={{ width: 48, height: 48 }} accessibilityIgnoresInvertColors /> : <Icono nombre="imagen" tamano={20} color={tema.texto2} />}
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        {lista ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icono nombre="check" tamano={16} color={tema.textoVerde} />
            <Texto nivel="pie">Lista</Texto>
          </View>
        ) : (
          <Texto nivel="pie" tono={repetir ? "error" : "2"}>
            {repetir ? "Tómala de nuevo" : texto}
          </Texto>
        )}
      </View>
      {lista ? (
        <Boton variante="texto" onPress={onQuitar} etiqueta={`Volver a tomar: ${titulo}`}>
          Volver a tomar
        </Boton>
      ) : (
        <Boton variante="secundario" onPress={onTomar} etiqueta={`${boton}: ${titulo}`}>
          {boton}
        </Boton>
      )}
    </View>
  );
}
