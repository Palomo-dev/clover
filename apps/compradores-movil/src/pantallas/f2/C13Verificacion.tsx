/**
 * C13 · Verificación del ganador (pantalla principal). Foto de la cédula por ambas caras y selfie
 * con prueba de vida (rutas `camara?lado=` y `selfie`, con Permiso previo propio), autorización
 * expresa de datos biométricos y envío con `enviarVerificacion`. Cada foto llega aquí ya revisada por el servidor.
 * Mientras se compara, el atrás de Android no hace nada. Estados: en revisión, aprobada, en persona y rechazada (con
 * las fotos que toca repetir; las demás las guarda el servidor).
 */
import { type FalloFoto, type Reclamo, falloDeFoto, fechaHora, identidadEnPersona, numeroBoleto, pasoIdentidad } from "@clover/datos-compradores";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Cabecera, CajaIcono, Casilla, Desplazable, Dock, Enlace, Esqueleto, Estado, Grupo, Hoja, Icono, Pantalla, Texto, TituloGrande, useAtrasAndroid, useTema, type NombreIcono } from "@/locales";
import { seguirEnElBoleto, volverAlBoleto } from "@/navegacion/volver";
import { SimboloGirando } from "@/pantallas/f1/comun/piezas";
import { esquina, espacio, margen } from "@/tema";
import { ListaDatos, MensajePaso } from "./comun/componentes";
import { type LadoFoto, autorizar, borrarCapturas, guardarCaptura, pedirEnPersona, useAutorizado, useCapturas, usePedidoEnPersona } from "./comun/estado";
import { conPunto, textoFaltan } from "./comun/texto";

const TARJETAS: { lado: LadoFoto; icono: NombreIcono; titulo: string; texto: string; boton: string; falta: string }[] = [
  { lado: "frente", icono: "cedula", titulo: "Cédula, frente", texto: "Con buena luz", boton: "Tomar foto", falta: "frente de la cédula" },
  { lado: "reverso", icono: "cedula", titulo: "Cédula, respaldo", texto: "Sin reflejos", boton: "Tomar foto", falta: "respaldo de la cédula" },
  { lado: "selfie", icono: "prueba-vida", titulo: "Selfie con prueba de vida", texto: "Sin gafas ni gorra", boton: "Empezar", falta: "selfie" },
];

const AUTORIZACION =
  "Autorizo a Clover a tratar mis datos biométricos (las fotos de mi rostro y de mi cédula) solo para verificar que soy la persona ganadora. Sé que son datos sensibles y que no tengo obligación de autorizarlo.";

const NOMBRE_FOTO: Record<LadoFoto, string> = { frente: "el frente", reverso: "el respaldo", selfie: "la selfie" };
const enumerar = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(", ")} y ${x.at(-1)}` : (x[0] ?? ""));

const LADO_DE: Record<string, LadoFoto> = { cedula_frente: "frente", cedula_reverso: "reverso", selfie: "selfie" };
const LADOS = TARJETAS.map((t) => t.lado);

/** Las fotos que toca tomar otra vez después de un rechazo. Si no se sabe cuáles, todas. */
function porRepetir(rechazo: Reclamo["rechazo"]): LadoFoto[] {
  const claves = rechazo?.fotosARepetir ?? (rechazo?.fotoARepetir ? [rechazo.fotoARepetir] : []);
  const lados = claves.map((c) => LADO_DE[c]).filter((l) => l !== undefined);
  return lados.length > 0 ? lados : LADOS;
}

export default function C13Verificacion() {
  /* `cambiar`: había escogido en persona y, desde la entrega, prefirió verificarse aquí. */
  const { boletoId, cambiar } = useLocalSearchParams<{ boletoId: string; cambiar?: string }>();
  const repo = useRepositorio();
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
  const autoriza = useAutorizado(boletoId);
  const setAutoriza = (si: boolean) => autorizar(boletoId, si);
  const [pideAutorizar, setPideAutorizar] = useState(false);
  const [enPersona, setEnPersona] = useState(false);
  const [envio, setEnvio] = useState<"nada" | "comparando" | "en_persona">("nada");
  const [fallo, setFallo] = useState<FalloFoto | null>(null);
  const [enviado, setEnviado] = useState<{ reclamo: Reclamo; en: Date } | null>(null);
  const [corrigiendo, setCorrigiendo] = useState(cambiar === "1");

  const enviando = envio !== "nada";
  useAtrasAndroid(() => true, enviando);

  const volver = () => volverAlBoleto(`/premio/${boletoId}`);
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
  const identidad = pasoIdentidad(reclamo);
  const rechazada = identidad === "rechazado";

  const aRepetir = rechazada ? porRepetir(reclamo.rechazo) : LADOS;
  const guardada = (lado: LadoFoto) => rechazada && !aRepetir.includes(lado);
  const lista = (lado: LadoFoto) => Boolean(capturas[lado]) || guardada(lado);

  async function enviar(conFotos: boolean) {
    setFallo(null);
    setEnvio(conFotos ? "comparando" : "en_persona");
    try {
      const nuevo = conFotos
        ? await repo.enviarVerificacion(boletoId, { cedula: [capturas.frente?.ref, capturas.reverso?.ref], selfie: capturas.selfie?.ref })
        : await repo.enviarVerificacion(boletoId, { cedula: [] }, { biometriaAutorizada: false });
      setEnviado({ reclamo: nuevo, en: new Date() });
      setCorrigiendo(false);
      borrarCapturas(boletoId);
    } catch (e) {
      setFallo(falloDeFoto(e));
    } finally {
      setEnvio("nada");
    }
  }

  /* ---------- Enviando (pantalla bloqueada) ---------- */
  if (enviando) {
    return (
      <Pantalla>
        <Stack.Screen options={{ gestureEnabled: false }} />
        <View style={{ flex: 1, justifyContent: "center", padding: margen, gap: espacio[5] }} accessibilityLiveRegion="polite">
          <SimboloGirando tamano={72} />
          {envio === "comparando" ? <TituloGrande detalle="Comparamos tu selfie con la foto de tu cédula. Toma unos segundos: no cierres la app.">Mirando que seas tú</TituloGrande> : <TituloGrande>Un momento…</TituloGrande>}
        </View>
      </Pantalla>
    );
  }

  /* ---------- Resultado de la verificación ---------- */
  if (identidad === "en_revision" || (identidad === "hecho" && !(corrigiendo && reclamo.enLaApp))) {
    const aprobada = identidad === "hecho";
    const presencial = aprobada && identidadEnPersona(reclamo) !== undefined;
    return (
      <Pantalla>
        <Cabecera onAtras={volver} />
        <Desplazable>
          <MensajePaso
            icono={aprobada ? "verificado" : "reloj"}
            titulo={presencial ? "Te verificas en persona" : aprobada ? "Sí, eres tú" : "Recibimos tus fotos"}
            texto={
              presencial
                ? `El día de la entrega muestras tu cédula original. ${conPunto(`Ya puedes acordarla con ${rifador.nombre}`)}`
                : aprobada
                ? `Tu identidad quedó verificada. ${conPunto(`Ya puedes acordar la entrega con ${rifador.nombre}`)}`
                : `Las revisamos en menos de 24 horas. Te avisamos por notificación${comprador ? ` y a ${comprador.correo}` : ""}.`
            }
          >
            <Boton bloque onPress={() => (aprobada && !cambiar ? seguirEnElBoleto(`/premio/${boletoId}/entrega`) : volver())}>
              {cambiar ? "Volver a la entrega" : aprobada ? "Coordinar la entrega" : "Volver a mi premio"}
            </Boton>
            {presencial && reclamo.enLaApp ? (
              <Boton bloque variante="secundario" onPress={() => setCorrigiendo(true)}>
                Verificarme aquí mismo
              </Boton>
            ) : null}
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
              void enviar(false);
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
          <MensajePaso icono="camara" tono="gris" titulo="No pudimos confirmar que eres tú" texto={[conPunto(reclamo.rechazo?.motivo ?? "Las fotos no nos alcanzaron"), aRepetir.length < LADOS.length ? `Repite solo ${enumerar(aRepetir.map((l) => NOMBRE_FOTO[l]))}; lo demás quedó guardado.` : "Toma las fotos otra vez, con buena luz."].join(" ")}>
            {fallo ? <Aviso tono="alerta">{`${fallo.titulo}. ${fallo.texto}`}</Aviso> : null}
            <Boton bloque onPress={() => setCorrigiendo(true)}>
              {aRepetir.length === 1 ? "Repetir la foto" : "Repetir las fotos"}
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
    ...TARJETAS.filter((t) => !lista(t.lado)).map((t) => t.falta),
    ...(autoriza ? [] : ["autorización"]),
  ];
  const listo = faltan.length === 0;
  const abrir = (lado: LadoFoto) =>
    router.push(
      lado === "selfie" ? `/verificacion/${boletoId}/selfie` : { pathname: "/verificacion/[boletoId]/camara", params: { boletoId, lado, ...(guardada("reverso") ? { sola: "1" } : {}) } },
    );
  // Para mirar el rostro hace falta la autorización antes de la primera foto, no solo al enviar.
  const tomar = (lado: LadoFoto) => (lado === "selfie" && !autoriza ? setPideAutorizar(true) : abrir(lado));

  const siguiente = TARJETAS.find((x) => !lista(x.lado));

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Verifica tu identidad" onAtras={volver} />
      <Desplazable>
        <TituloGrande detalle="Toma menos de 2 minutos. Revisamos en menos de 24 horas.">Dos fotos de tu cédula y una selfie</TituloGrande>

        <View style={{ gap: espacio[3] }}>
          {fallo ? <Aviso tono="alerta">{fallo.motivo === "conexion" ? "No pudimos enviarlo. Revisa tu conexión e intenta de nuevo. Tus fotos siguen aquí." : `${fallo.titulo}. ${fallo.texto}`.trim()}</Aviso> : null}
          <Grupo>
            {TARJETAS.map((x, i) => (
              <FilaCaptura
                key={x.lado}
                titulo={x.titulo}
                texto={x.texto}
                icono={x.icono}
                boton={x.boton}
                uri={capturas[x.lado]?.uri}
                lista={lista(x.lado)}
                repetir={rechazada && !lista(x.lado)}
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
            {AUTORIZACION}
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
          <Boton variante="compra" deshabilitado={!listo} onPress={() => void enviar(true)} testID="enviar">
            Enviar
          </Boton>
        )}
      </Dock>
      {hojaEnPersona}
      <Hoja
        visible={pideAutorizar}
        onCerrar={() => setPideAutorizar(false)}
        titulo="Antes de mirar tu rostro"
        acciones={
          <>
            <Boton
              bloque
              onPress={() => {
                setPideAutorizar(false);
                setAutoriza(true);
                abrir("selfie");
              }}
            >
              Autorizar y seguir
            </Boton>
            <Boton
              bloque
              variante="secundario"
              onPress={() => {
                setPideAutorizar(false);
                setEnPersona(true);
              }}
            >
              Prefiero en persona
            </Boton>
          </>
        }
      >
        <Texto>{AUTORIZACION}</Texto>
      </Hoja>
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
  lista,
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
  /** Tomada ahora o guardada del envío anterior. */
  lista: boolean;
  repetir?: boolean;
  linea: boolean;
  onTomar: () => void;
  onQuitar: () => void;
}) {
  const tema = useTema();
  return (
    <View testID={`captura-${titulo}`} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      {uri ? <Image source={{ uri }} style={[{ width: 44, height: 44 }, esquina.celda]} accessibilityIgnoresInvertColors /> : <CajaIcono icono={icono} />}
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
