/**
 * C5 · Registro o ingreso. Tres pasos en la misma ruta: contacto (celular o correo), código de 6 cifras
 * y, solo si la cuenta es nueva, tus datos. Sin contraseña. El temporizador de la reserva de C4 sigue corriendo.
 * Al terminar: reserva lo que esperaba (si el repositorio no reservó sin sesión) y sigue a C6.
 */
import {
  ErrorDatos,
  formatoCelular,
  limpiarCelular,
  segundosRestantes,
  validarCelular,
  validarCorreo,
  type Comprador,
} from "@clover/datos-compradores";
import { CODIGO_EJEMPLO } from "@clover/datos-compradores/ejemplo";
import { Campo as CampoBase, CodigoVerificacion, Selector } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { View, type ScrollView, type TextInput } from "react-native";
import { configuracion } from "@/config";
import { useDocumento } from "@/datos/documentos";
import { useIngresoCelular } from "@/datos/ingresoCelular";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, BarraPasos, Boton, Cabecera, Campo, Casilla, Desplazable, Dock, Enlace, LineaResponsable, Pantalla, Segmentado, Texto, TituloGrande, useAtrasAndroid } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { espacio, margen } from "@/tema";
import { compra, RESERVA_PENDIENTE } from "./comun/compra";
import { TemporizadorReserva, useReloj } from "./comun/piezas";

type Modo = "celular" | "correo";
const TIPOS = ["Cédula de ciudadanía", "Cédula de extranjería", "Permiso por Protección Temporal", "Pasaporte"] as const;
/** El repositorio recibe el código del documento (CC, CE, PPT, PA), no su nombre. */
const CODIGO_TIPO: Record<(typeof TIPOS)[number], string> = {
  "Cédula de ciudadanía": "CC",
  "Cédula de extranjería": "CE",
  "Permiso por Protección Temporal": "PPT",
  Pasaporte: "PA",
};
const LARGO_CODIGO = 6;
/** Solo si el servidor no dice los plazos del código. */
const PLAZOS = { venceMs: 10 * 60 * 1000, esperaMs: 60 * 1000 };
const INTENTOS = 3;

export default function C5Ingreso() {
  const repo = useRepositorio();
  const app = useApp();
  const ahora = useReloj();
  /* Ya confirmó su código otra vez y le faltaron los datos: no se le pide de nuevo. */
  const [retomada] = useState(() => app.porTerminar);
  const [paso, setPaso] = useState<1 | 2 | 3>(retomada ? 3 : 1);
  const conCelular = useIngresoCelular();
  /* «Entrar con tu correo» ya lo escogió. */
  const { con } = useLocalSearchParams<{ con?: string }>();
  const [elegido, setModo] = useState<Modo | null>(con === "correo" ? "correo" : null);
  const [celular, setCelular] = useState(retomada && !retomada.correo ? retomada.celular : "");
  const [correo, setCorreo] = useState(retomada?.correo ?? "");
  const modo: Modo = !conCelular ? "correo" : (elegido ?? (correo ? "correo" : "celular"));
  const [errorContacto, setErrorContacto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorConexion, setErrorConexion] = useState(false);
  /** Mensaje de la API cuando el error no es de conexión (p. ej. un documento ya registrado). */
  const [mensajeApi, setMensajeApi] = useState<string | null>(null);

  /* Paso 2 */
  const [codigo, setCodigo] = useState("");
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);
  const [intentos, setIntentos] = useState(INTENTOS);
  const [enviadoEn, setEnviadoEn] = useState<number>(0);
  const [plazos, setPlazos] = useState(PLAZOS);

  /* Paso 3 */
  const [nombres, setNombres] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>("Cédula de ciudadanía");
  const [documento, setDocumento] = useState("");
  const [mayor, setMayor] = useState(false);
  const abrirDocumento = useDocumento();
  const [terminos, setTerminos] = useState(false);
  const [tratamiento, setTratamiento] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const refNombres = useRef<ComponentRef<typeof TextInput>>(null);
  const refApellidos = useRef<ComponentRef<typeof TextInput>>(null);
  const refDocumento = useRef<ComponentRef<typeof TextInput>>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Dónde empiezan las casillas: el botón queda fijo abajo y ellas pueden estar fuera de la pantalla. */
  const altoCasillas = useRef(0);
  const porLlevar = useRef(false);
  /* Lleva al primer dato por corregir, cuando los campos ya se pueden tocar. */
  useEffect(() => {
    if (enviando || !porLlevar.current) return;
    porLlevar.current = false;
    if (errores.nombres) refNombres.current?.focus();
    else if (errores.apellidos) refApellidos.current?.focus();
    else if (errores.documento) refDocumento.current?.focus();
    else if (errores.mayor || errores.autorizacion) lista.current?.scrollTo({ y: Math.max(0, altoCasillas.current - espacio[6]), animated: true });
  }, [errores, enviando]);

  /* Reserva en curso (de C4): su temporizador va en los tres pasos. */
  const [enCurso] = useState(() => compra.enCurso());
  const segundos = enCurso ? segundosRestantes(enCurso.vence, ahora) : null;
  const vencida = useRef(false);
  useEffect(() => {
    if (segundos === 0 && enCurso && !vencida.current) {
      vencida.current = true;
      router.replace(`/compra/${enCurso.reservaId ?? RESERVA_PENDIENTE}/fallo?motivo=vencida`);
    }
  }, [segundos, enCurso]);

  const contacto = modo === "celular" ? limpiarCelular(celular) : correo.trim();
  const contactoVisible = modo === "celular" ? formatoCelular(celular) : correo.trim();

  const atras = () => {
    setErrorConexion(false);
    if (paso === 3) setPaso(retomada ? 1 : 2);
    else if (paso === 2) setPaso(1);
    else volverAtras();
  };
  useAtrasAndroid(() => {
    atras();
    return true;
  });

  /* --- Paso 1 --- */
  /** «Hoy ya te enviamos muchos códigos» o «espera un momento» no son la conexión: se dice lo que respondió el servidor. */
  const falloCodigo = (e: unknown) => {
    setMensajeApi(e instanceof ErrorDatos && (e.codigo === "demasiadas_consultas" || e.codigo === "codigo_no_enviado") && e.message ? e.message : null);
    setErrorConexion(true);
  };
  /** Pide el código y toma del servidor cuánto sirve y desde cuándo se puede pedir otro. */
  const pedirCodigo = async () => {
    const { expiraEn, reenviarDesde } = await repo.enviarCodigo(contacto);
    const t = Date.now();
    setPlazos({ venceMs: expiraEn ? Date.parse(expiraEn) - t : PLAZOS.venceMs, esperaMs: reenviarDesde ? Date.parse(reenviarDesde) - t : PLAZOS.esperaMs });
    setEnviadoEn(t);
  };
  const enviarCodigo = async () => {
    const error =
      modo === "celular"
        ? validarCelular(celular)
          ? "Escribe un celular de 10 cifras que empiece por 3."
          : null
        : validarCorreo(correo)
          ? "Escribe un correo válido, por ejemplo nombre@correo.com."
          : null;
    setErrorContacto(error);
    if (error) return;
    setEnviando(true);
    setErrorConexion(false);
    try {
      await pedirCodigo();
      setCodigo("");
      setErrorCodigo(null);
      setIntentos(INTENTOS);
      setPaso(2);
    } catch (e) {
      falloCodigo(e);
    } finally {
      setEnviando(false);
    }
  };

  /* --- Paso 2 --- */
  const restanteReenvio = Math.max(0, Math.ceil((plazos.esperaMs - Math.max(0, ahora.getTime() - enviadoEn)) / 1000));
  const codigoVencido = paso === 2 && enviadoEn > 0 && ahora.getTime() - enviadoEn > plazos.venceMs;
  const sinIntentos = intentos <= 0;

  const reenviar = async () => {
    setErrorConexion(false);
    try {
      await pedirCodigo();
      setCodigo("");
      setErrorCodigo(null);
      setIntentos(INTENTOS);
    } catch (e) {
      falloCodigo(e);
    }
  };

  const confirmar = async (valor = codigo) => {
    if (valor.length !== LARGO_CODIGO || enviando || sinIntentos) return;
    if (codigoVencido) {
      setErrorCodigo("Este código venció. Pide uno nuevo.");
      return;
    }
    setEnviando(true);
    setErrorConexion(false);
    try {
      const { existe } = await repo.verificarCodigo(contacto, valor);
      if (existe) {
        const s = await repo.sesion();
        if (s) app.setSesion(s);
        app.avisar(`Hola, ${s?.nombre ?? ""}. Ya ingresaste.`);
        await seguir(s);
      } else {
        app.setPorTerminar(await repo.sesion().catch(() => null));
        setPaso(3);
      }
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === "codigo_invalido") {
        const quedan = intentos - 1;
        setIntentos(quedan);
        setErrorCodigo(
          quedan <= 0
            ? "Hiciste demasiados intentos. Espera 10 minutos o usa tu correo."
            : `El código no es correcto. Te ${quedan === 1 ? "queda 1 intento" : `quedan ${quedan} intentos`}.`,
        );
      } else falloCodigo(e);
    } finally {
      setEnviando(false);
    }
  };

  /* --- Paso 3 --- */
  const continuarAlPago = async () => {
    const e: Record<string, string> = {};
    if (!nombres.trim() || /\d/.test(nombres)) e.nombres = "Escribe tus nombres como aparecen en tu documento.";
    if (!apellidos.trim() || /\d/.test(apellidos)) e.apellidos = "Escribe tus apellidos como aparecen en tu documento.";
    if (!/^\d+$/.test(documento)) e.documento = "Escribe solo números, sin puntos ni espacios.";
    if (!mayor) e.mayor = "Para comprar debes ser mayor de 18 años.";
    if (!terminos || !tratamiento) e.autorizacion = "Necesitamos tu autorización para crear la cuenta.";
    porLlevar.current = true;
    setErrores(e);
    if (Object.keys(e).length > 0) return;
    setEnviando(true);
    setErrorConexion(false);
    setMensajeApi(null);
    try {
      const c = await repo.registrar({
        contacto,
        nombre: nombres.trim(),
        apellido: apellidos.trim(),
        tipoDocumento: CODIGO_TIPO[tipo],
        documento,
        mayorDeEdad: mayor,
        aceptaTerminos: terminos && tratamiento,
      });
      app.setSesion(c);
      await seguir(c);
    } catch (e) {
      if (__DEV__) console.warn("Clover · no se pudo crear la cuenta:", e);
      /* El servidor dice cuál dato no sirve: se marca ese campo, como en la web. */
      const campos = e instanceof ErrorDatos ? (e.detalle as { campos?: { nombre?: string; apellido?: string; documento?: string } } | undefined)?.campos : undefined;
      if (campos) {
        porLlevar.current = true;
        return setErrores({ ...(campos.nombre ? { nombres: campos.nombre } : {}), ...(campos.apellido ? { apellidos: campos.apellido } : {}), ...(campos.documento ? { documento: campos.documento } : {}) });
      }
      setMensajeApi(e instanceof ErrorDatos && e.codigo !== "sin_conexion" ? e.message : null);
      setErrorConexion(true);
    } finally {
      setEnviando(false);
    }
  };

  /** Con sesión: reserva lo que esperaba en C4 o vuelve adonde iba (C6). */
  const seguir = async (s: Comprador | null) => {
    const pendiente = compra.enCurso();
    /* Con la API, C4 reserva sin sesión: al ingresar, la reserva anónima pasa a la cuenta. */
    if (s && pendiente && pendiente.reservaId !== null) {
      await repo.asociarReserva(pendiente.reservaId).catch((e: unknown) => {
        if (__DEV__) console.warn("Clover · no se pudo asociar la reserva:", e);
      });
    }
    if (s && pendiente && pendiente.reservaId === null) {
      try {
        const r = await repo.reservar(pendiente.rifaId, pendiente.numeros);
        compra.setEnCurso({ rifaId: r.rifaId, numeros: r.numeros, vence: r.vence, reservaId: r.id });
        router.replace(`/compra/${r.id}`);
      } catch (e) {
        compra.setEnCurso(null);
        /* La selección espera en C4: ahí se dice qué números se fueron o dónde se vende la rifa. */
        compra.guardarSeleccion(pendiente.rifaId, pendiente.numeros);
        app.avisar(e instanceof ErrorDatos ? e.message : "No pudimos reservar tus números. Elige otros.", "falla");
        router.replace(`/numeros/${pendiente.rifaId}`);
      }
      return;
    }
    const destino = app.despuesDeIngresar;
    app.setDespuesDeIngresar(null);
    if (destino) router.replace(destino);
    else if (router.canGoBack()) router.back();
    else router.replace("/descubrir");
  };

  const textoBoton = enviando ? "Enviando…" : paso === 1 ? "Enviar código" : paso === 2 ? "Confirmar" : enCurso ? "Continuar al pago" : "Crear mi cuenta";
  const accion = paso === 1 ? enviarCodigo : paso === 2 ? () => confirmar() : continuarAlPago;
  const deshabilitado = paso === 2 && (codigo.length !== LARGO_CODIGO || sinIntentos);

  return (
    <Pantalla sinZonaInferior testID="c5">
      <>
        <Cabecera titulo="Tu cuenta" onAtras={atras} />
        <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingBottom: espacio[2] }}>
          {enCurso && segundos !== null ? <TemporizadorReserva numeros={enCurso.numeros} segundos={segundos} /> : null}
          <BarraPasos total={3} actual={paso} />
        </View>

        <Desplazable ref={lista} contentContainerStyle={{ gap: espacio[5] }}>
          {paso === 1 ? (
            <>
              <TituloGrande detalle="Sirve para ingresar o crear tu cuenta. No necesitas contraseña.">¿A dónde te enviamos el código?</TituloGrande>
              {conCelular ? (
                <Segmentado
                  etiqueta="Cómo quieres recibir el código"
                  opciones={[
                    { valor: "celular", texto: "Celular" },
                    { valor: "correo", texto: "Correo" },
                  ]}
                  valor={modo}
                  onCambio={(m) => {
                    setModo(m);
                    setErrorContacto(null);
                  }}
                />
              ) : null}
              {modo === "celular" ? (
                <Campo
                  etiqueta="Número de celular"
                  prefijo="+57"
                  mono
                  value={celular}
                  onChangeText={(v) => setCelular(v.replace(/[^\d ]/g, ""))}
                  placeholder="300 000 0000"
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                  maxLength={13}
                  deshabilitado={enviando}
                  ayuda="Te enviamos un SMS con un código de 6 cifras."
                  error={errorContacto}
                  onSubmitEditing={() => void enviarCodigo()}
                />
              ) : (
                <Campo
                  etiqueta="Correo electrónico"
                  value={correo}
                  onChangeText={setCorreo}
                  placeholder="laura@ejemplo.com"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  deshabilitado={enviando}
                  ayuda="Te enviamos un correo con un código de 6 cifras."
                  error={errorContacto}
                  onSubmitEditing={() => void enviarCodigo()}
                />
              )}
            </>
          ) : paso === 2 ? (
            <>
              <TituloGrande detalle={`${modo === "celular" ? `Lo enviamos por SMS al ${contactoVisible}` : `Lo enviamos al correo ${contactoVisible}`}. Sirve por ${Math.max(1, Math.round(plazos.venceMs / 60000))} minutos.`}>Escribe el código</TituloGrande>
              <CampoBase etiqueta="Código de 6 cifras" error={errorCodigo ?? (codigoVencido ? "Este código venció. Pide uno nuevo." : undefined)}>
                <CodigoVerificacion
                  autoFocus
                  etiqueta="Código de 6 cifras"
                  valor={codigo}
                  deshabilitado={enviando || sinIntentos}
                  alCambiar={(v) => {
                    setCodigo(v);
                    setErrorCodigo(null);
                  }}
                  alCompletar={(v) => void confirmar(v)}
                />
              </CampoBase>
              {configuracion.ensayo && repo.modo === "ejemplo" ? <Aviso>{`Usa el código ${CODIGO_EJEMPLO}.`}</Aviso> : null}
              <View style={{ gap: espacio[5] }}>
                {restanteReenvio > 0 && !codigoVencido ? (
                  <Texto tono="2">{`Reenviar en 00:${String(restanteReenvio).padStart(2, "0")}`}</Texto>
                ) : (
                  <Boton variante="secundario" bloque onPress={() => void reenviar()}>
                    Reenviar código
                  </Boton>
                )}
                <Enlace onPress={() => setPaso(1)}>{modo === "celular" ? "Cambiar número" : "Cambiar correo"}</Enlace>
                {modo === "celular" ? (
                  <Enlace
                    onPress={() => {
                      setModo("correo");
                      setPaso(1);
                    }}
                  >
                    Prefiero recibirlo por correo
                  </Enlace>
                ) : null}
              </View>
            </>
          ) : (
            <>
              <TituloGrande detalle={enCurso ? "El boleto queda a tu nombre. Usa los datos de tu documento: los pedimos si ganas." : "Usa los datos de tu documento: los pedimos si ganas."}>{enCurso ? "¿A nombre de quién?" : "Crea tu cuenta"}</TituloGrande>
              <Campo ref={refNombres} etiqueta="Nombres" value={nombres} onChangeText={setNombres} placeholder="Laura" autoComplete="given-name" textContentType="givenName" error={errores.nombres} deshabilitado={enviando} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => refApellidos.current?.focus()} />
              <Campo ref={refApellidos} etiqueta="Apellidos" value={apellidos} onChangeText={setApellidos} placeholder="Restrepo" autoComplete="family-name" textContentType="familyName" error={errores.apellidos} deshabilitado={enviando} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => refDocumento.current?.focus()} />
              <CampoBase etiqueta="Tipo de documento">
                <Selector etiqueta="Tipo de documento" valor={tipo} alCambiar={(v) => setTipo(v as (typeof TIPOS)[number])} opciones={TIPOS.map((x) => ({ valor: x, etiqueta: x }))} />
              </CampoBase>
              <Campo
                ref={refDocumento}
                etiqueta="Número de documento"
                value={documento}
                onChangeText={setDocumento}
                placeholder="1000004821"
                keyboardType="number-pad"
                mono
                ayuda="Sin puntos ni espacios."
                error={errores.documento}
                deshabilitado={enviando}
              />
              <View style={{ gap: espacio[1] }} onLayout={(ev) => (altoCasillas.current = ev.nativeEvent.layout.y)}>
                <Casilla marcada={mayor} onCambio={setMayor} error={errores.mayor}>
                  Declaro que soy mayor de 18 años.
                </Casilla>
                <Casilla marcada={terminos} onCambio={setTerminos} error={terminos ? undefined : errores.autorizacion}>
                  <Texto>
                    Acepto los{" "}
                    <Texto tono="verde" style={{ textDecorationLine: "underline" }} role="link" onPress={() => void abrirDocumento("/legales/terminos.pdf")}>
                      Términos y condiciones
                    </Texto>
                    .
                  </Texto>
                </Casilla>
                <Casilla marcada={tratamiento} onCambio={setTratamiento} error={tratamiento || !terminos ? undefined : errores.autorizacion}>
                  <Texto>
                    Autorizo el tratamiento de mis datos según la{" "}
                    <Texto tono="verde" style={{ textDecorationLine: "underline" }} role="link" onPress={() => void abrirDocumento("/legales/politica-datos.pdf")}>
                      Política de datos
                    </Texto>
                    .
                  </Texto>
                </Casilla>
              </View>
            </>
          )}
          {errorConexion ? (
            <Aviso tono="alerta">
              {mensajeApi ??
                (paso === 1 || paso === 2
                  ? "No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo."
                  : "No pudimos crear tu cuenta. Revisa tu conexión e inténtalo de nuevo.")}
            </Aviso>
          ) : null}
          <LineaResponsable />
        </Desplazable>

        <Dock>
          <Boton cargando={enviando} deshabilitado={deshabilitado} onPress={() => void accion()}>
            {textoBoton}
          </Boton>
        </Dock>
      </>
    </Pantalla>
  );
}
