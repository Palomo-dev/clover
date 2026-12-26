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
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, CajaIcono, Casilla, Desplazable, Dock, Enlace, Esqueleto, Estado, Grupo, Hoja, Icono, Pantalla, Progreso, Texto, TituloGrande, useAtrasAndroid, useTema, type NombreIcono } from "@/locales";
import { esquina, espacio, margen, mono } from "@/tema";
import { ListaDatos, MensajePaso } from "./comun/componentes";
import { type Capturas, type LadoFoto, borrarCapturas, guardarCaptura, pedirEnPersona, useCapturas, usePedidoEnPersona } from "./comun/estado";
import { MOTIVO_RECHAZO, conPunto, textoFaltan } from "./comun/texto";

const TARJETAS: { lado: LadoFoto; icono: NombreIcono; titulo: string; texto: string; boton: string; falta: string }[] = [
  { lado: "frente", icono: "cedula", titulo: "Cédula, frente", texto: "Con buena luz", boton: "Tomar foto", falta: "frente de la cédula" },
  { lado: "reverso", icono: "cedula", titulo: "Cédula, respaldo", texto: "Sin reflejos", boton: "Tomar foto", falta: "respaldo de la cédula" },
  { lado: "selfie", icono: "prueba-vida", titulo: "Selfie con prueba de vida", texto: "Sin gafas ni gorra", boton: "Empezar", falta: "selfie" },
];

/** En una verificación rechazada, las fotos que no hay que repetir quedan guardadas en el servidor. */
const GUARDADA = "guardada";

export default function C13Verificacion() {
  const { boletoId } = useLocalSearchParams<{ boletoId: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const abrirDocumento = useDocumento();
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
          <Estado error icono="alerta" titulo="No pudimos cargar tu premio" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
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
            <Texto nivel="h3" style={{ ...mono }}>{`${envio.avance} %`}</Texto>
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
        <Cabecera onAtras={volver} />
        <Desplazable>
          <MensajePaso
            icono={aprobada ? "verificado" : "reloj"}
            titulo={aprobada ? "Sí, eres tú" : "Recibimos tus fotos"}
            texto={
              aprobada
                ? `Tu identidad quedó verificada. ${conPunto(`Ya puedes acordar la entrega con ${rifador.nombre}`)}`
                : `Las revisamos en menos de 24 horas. Te avisamos por notificación${comprador ? ` y a ${comprador.correo}` : ""}.`
            }
          >
            <Boton bloque onPress={() => (aprobada ? router.replace(`/premio/${boletoId}/entrega`) : volver())}>
              {aprobada ? "Coordinar la entrega" : "Volver a mi premio"}
            </Boton>
          </MensajePaso>
          {!aprobada && enviado ? <ListaDatos filas={[{ rotulo: "Enviadas el", valor: fechaHora(enviado.en) }]} /> : null}
        </Desplazable>
      </Pantalla>
    );
  }

  const hojaEnPersona = (
    <Hoja
      visible={enPersona || pedidoEnPersona}
      onCerrar={cerrarEnPersona}
      titulo="También en persona"
      acciones={
        <>
          <Boton
            bloque
            onPress={() => {
              cerrarEnPersona();
              avisar("Te verificarás en persona el día de la entrega.");
              volver();
            }}
          >
            Verificarme en persona
          </Boton>
          <Boton bloque variante="secundario" onPress={cerrarEnPersona}>
            Volver
          </Boton>
        </>
      }
    >
      <Texto>{`Si prefieres no autorizar el uso de tus datos biométricos, muestras tu cédula original a ${conPunto(`${rifador.nombre} el día de la entrega`)} Coordinarla puede tardar un poco más.`}</Texto>
    </Hoja>
  );

  if (rechazada && !corrigiendo) {
    return (
      <Pantalla>
        <Cabecera onAtras={volver} />
        <Desplazable>
          <MensajePaso icono="camara" tono="gris" titulo="Falta una foto clara" texto={`${conPunto(reclamo.rechazo?.motivo ?? MOTIVO_RECHAZO)} Repite solo esa foto; las demás quedaron guardadas.`}>
            <Boton bloque onPress={() => setCorrigiendo(true)}>
              Repetir la foto
            </Boton>
            <Boton bloque variante="secundario" onPress={() => setEnPersona(true)}>
              Prefiero hacerlo en persona
            </Boton>
          </MensajePaso>
          <Texto nivel="pie" tono="2">
            Si vuelve a fallar, alguien del equipo de Clover te escribe para ayudarte.
          </Texto>
        </Desplazable>
        {hojaEnPersona}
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

  const siguiente = TARJETAS.find((x) => !efectivas[x.lado]);

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Verifica tu identidad" onAtras={volver} />
      <Desplazable>
        <TituloGrande detalle="Toma menos de 2 minutos. Revisamos en menos de 24 horas.">Dos fotos de tu cédula y una selfie</TituloGrande>

        <View style={{ gap: espacio[3] }}>
          {envio.fase === "error" ? <Aviso tono="alerta">No pudimos enviar tus fotos. Revisa tu conexión e intenta de nuevo. Tus fotos siguen aquí.</Aviso> : null}
          <Grupo>
            {TARJETAS.map((x, i) => (
              <FilaCaptura
                key={x.lado}
                titulo={x.titulo}
                texto={x.texto}
                icono={x.icono}
                boton={x.boton}
                uri={efectivas[x.lado]?.uri}
                repetir={rechazada && x.lado === aRepetir && !capturas[aRepetir]}
                linea={i < TARJETAS.length - 1}
                onTomar={() => tomar(x.lado)}
                onQuitar={() => {
                  guardarCaptura(boletoId, x.lado, undefined);
                  tomar(x.lado);
                }}
              />
            ))}
          </Grupo>
          <Texto nivel="pie" tono="2">
            Usa tu cédula original y que se vean las cuatro esquinas: no sirven fotocopias ni fotos de otra pantalla.
          </Texto>
        </View>

        {comprador ? (
          <View style={{ gap: espacio[2] }}>
            <ListaDatos
              filas={[
                { rotulo: "Boleto", valor: numero },
                { rotulo: "A nombre de", valor: `${comprador.nombre} ${comprador.apellido}` },
                { rotulo: "Documento", valor: `C.C. terminada en ${comprador.documentoTerminaEn}` },
              ]}
            />
            <Texto nivel="pie" tono="2">
              Tu cédula debe coincidir con estos datos.
            </Texto>
            <Enlace onPress={() => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } })}>No coincide</Enlace>
          </View>
        ) : null}

        <View style={{ gap: espacio[4] }}>
          <Casilla marcada={autoriza} onCambio={setAutoriza} testID="autorizo">
            Autorizo a Clover a tratar mis datos biométricos (las fotos de mi rostro y de mi cédula) solo para verificar que soy la persona ganadora. Sé que son datos sensibles y que no tengo obligación de autorizarlo.
          </Casilla>
          <Enlace onPress={() => void abrirDocumento("/legales/politica-datos.pdf")}>Leer la política de datos</Enlace>
          <Enlace onPress={() => setEnPersona(true)}>Prefiero verificarme en persona</Enlace>
        </View>

        <Texto nivel="pie" tono="2">
          Guardamos tus fotos cifradas y las borramos 6 meses después de entregado el premio.
        </Texto>
      </Desplazable>

      <Dock nota={listo ? undefined : textoFaltan(faltan)}>
        {siguiente ? (
          <Boton variante="compra" onPress={() => tomar(siguiente.lado)}>
            {siguiente.lado === "frente" ? "Tomar las fotos" : "Seguir con las fotos"}
          </Boton>
        ) : (
          <Boton variante="compra" deshabilitado={!listo} onPress={() => void enviar()} testID="enviar">
            Enviar
          </Boton>
        )}
      </Dock>
      {hojaEnPersona}
    </Pantalla>
  );
}

/** Una foto por tomar: con su miniatura cuando está lista y en ámbar cuando hay que repetirla. */
function FilaCaptura({
  titulo,
  texto,
  icono,
  boton,
  uri,
  repetir,
  linea,
  onTomar,
  onQuitar,
}: {
  titulo: string;
  texto: string;
  icono: NombreIcono;
  boton: string;
  uri?: string;
  repetir?: boolean;
  linea: boolean;
  onTomar: () => void;
  onQuitar: () => void;
}) {
  const tema = useTema();
  const lista = Boolean(uri);
  return (
    <View testID={`captura-${titulo}`} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      {uri && uri !== GUARDADA ? <Image source={{ uri }} style={[{ width: 44, height: 44 }, esquina.celda]} accessibilityIgnoresInvertColors /> : <CajaIcono icono={icono} />}
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {lista ? <Icono nombre="check" tamano={16} /> : repetir ? <Icono nombre="alerta" tamano={16} color={tema.alertaTexto} /> : null}
          <Texto nivel="pie" tono="2" style={repetir ? { color: tema.alertaTexto } : undefined}>
            {lista ? "Lista" : repetir ? "Tómala de nuevo" : texto}
          </Texto>
        </View>
      </View>
      {lista ? (
        <Enlace onPress={onQuitar} etiqueta={`Repetir: ${titulo}`}>
          Repetir
        </Enlace>
      ) : (
        <Boton compacto variante="secundario" onPress={onTomar} etiqueta={`${boton}: ${titulo}`}>
          {boton}
        </Boton>
      )}
    </View>
  );
}
