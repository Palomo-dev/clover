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
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { configuracion } from "@/config";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  Cabecera,
  Campo,
  Casilla,
  Desplazable,
  Hoja,
  Icono,
  LineaResponsable,
  Pantalla,
  PieFijo,
  Segmentado,
  Texto,
  useAtrasAndroid,
  useTema,
} from "@/locales";
import { color, espacio, fuente, margen, radio } from "@/tema";
import { compra, RESERVA_PENDIENTE } from "./comun/compra";
import { OpcionUnica, TemporizadorCompacto, useReloj } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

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
const VIGENCIA_CODIGO_MS = 5 * 60 * 1000;
const ESPERA_REENVIO_S = 45;
const INTENTOS = 3;

export default function C5Ingreso() {
  const repo = useRepositorio();
  const app = useApp();
  const ahora = useReloj();
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [modo, setModo] = useState<Modo>("celular");
  const [celular, setCelular] = useState("");
  const [correo, setCorreo] = useState("");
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

  /* Paso 3 */
  const [nombres, setNombres] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>("Cédula de ciudadanía");
  const [hojaTipo, setHojaTipo] = useState(false);
  const [documento, setDocumento] = useState("");
  const [mayor, setMayor] = useState(false);
  const [terminos, setTerminos] = useState(false);
  const [tratamiento, setTratamiento] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const refNombres = useRef<ComponentRef<typeof TextInput>>(null);
  const refApellidos = useRef<ComponentRef<typeof TextInput>>(null);
  const refDocumento = useRef<ComponentRef<typeof TextInput>>(null);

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
    if (paso === 3) setPaso(2);
    else if (paso === 2) setPaso(1);
    else volverAtras();
  };
  useAtrasAndroid(() => {
    atras();
    return true;
  });

  /* --- Paso 1 --- */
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
      await repo.enviarCodigo(contacto);
      setEnviadoEn(Date.now());
      setCodigo("");
      setErrorCodigo(null);
      setIntentos(INTENTOS);
      setPaso(2);
    } catch {
      setErrorConexion(true);
    } finally {
      setEnviando(false);
    }
  };

  /* --- Paso 2 --- */
  const restanteReenvio = Math.max(0, ESPERA_REENVIO_S - Math.floor((ahora.getTime() - enviadoEn) / 1000));
  const codigoVencido = paso === 2 && enviadoEn > 0 && ahora.getTime() - enviadoEn > VIGENCIA_CODIGO_MS;
  const sinIntentos = intentos <= 0;

  const reenviar = async () => {
    setErrorConexion(false);
    try {
      await repo.enviarCodigo(contacto);
      setEnviadoEn(Date.now());
      setCodigo("");
      setErrorCodigo(null);
      setIntentos(INTENTOS);
    } catch {
      setErrorConexion(true);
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
      } else {
        setErrorConexion(true);
      }
    } finally {
      setEnviando(false);
    }
  };

  /* --- Paso 3 --- */
  const continuarAlPago = async () => {
    const e: Record<string, string> = {};
    if (!nombres.trim()) e.nombres = "Escribe tus nombres como aparecen en tu documento.";
    if (!apellidos.trim()) e.apellidos = "Escribe tus apellidos como aparecen en tu documento.";
    if (!/^\d+$/.test(documento)) e.documento = "Escribe solo números, sin puntos ni espacios.";
    if (!mayor) e.mayor = "Para comprar debes ser mayor de 18 años.";
    if (!terminos || !tratamiento) e.autorizacion = "Necesitamos tu autorización para crear la cuenta.";
    setErrores(e);
    if (e.nombres) refNombres.current?.focus();
    else if (e.apellidos) refApellidos.current?.focus();
    else if (e.documento) refDocumento.current?.focus();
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
        app.avisar(e instanceof ErrorDatos ? e.message : "No pudimos reservar tus números. Elige otros.");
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

  const textoBoton = enviando ? "Enviando…" : paso === 1 ? "Enviar código" : paso === 2 ? "Confirmar" : "Continuar al pago";
  const accion = paso === 1 ? enviarCodigo : paso === 2 ? () => confirmar() : continuarAlPago;
  const deshabilitado = paso === 2 && (codigo.length !== LARGO_CODIGO || sinIntentos);

  return (
    <Pantalla sinZonaInferior testID="c5">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Cabecera titulo="Tu cuenta" onAtras={atras} />
        <View style={{ paddingHorizontal: margen, gap: espacio[3], paddingBottom: espacio[2] }}>
          {enCurso && segundos !== null ? <TemporizadorCompacto numeros={enCurso.numeros} segundos={segundos} /> : null}
          <PasosAvance paso={paso} />
        </View>

        <Desplazable contentContainerStyle={{ gap: espacio[4], paddingTop: espacio[3] }}>
          {paso === 1 ? (
            <>
              <Texto nivel="h2">Ingresa o crea tu cuenta</Texto>
              <Texto tono="2">Te enviamos un código para confirmar que eres tú. No necesitas contraseña.</Texto>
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
              {modo === "celular" ? (
                <Campo
                  etiqueta="Número de celular"
                  prefijo="+57"
                  mono
                  value={celular}
                  onChangeText={(t) => setCelular(t.replace(/[^\d ]/g, ""))}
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
              <Texto nivel="h2">Escribe el código</Texto>
              <View style={{ gap: espacio[1], alignItems: "flex-start" }}>
                <Texto tono="2">{modo === "celular" ? `Lo enviamos por SMS al ${contactoVisible}.` : `Lo enviamos al correo ${contactoVisible}.`}</Texto>
                <Boton variante="texto" style={{ paddingHorizontal: 0 }} onPress={() => setPaso(1)}>
                  {modo === "celular" ? "Cambiar número" : "Cambiar correo"}
                </Boton>
              </View>
              <CampoCodigo
                valor={codigo}
                error={errorCodigo ?? (codigoVencido ? "Este código venció. Pide uno nuevo." : null)}
                deshabilitado={enviando || sinIntentos}
                onCambio={(v) => {
                  setCodigo(v);
                  setErrorCodigo(null);
                  if (v.length === LARGO_CODIGO) void confirmar(v);
                }}
              />
              {configuracion.ensayo && repo.modo === "ejemplo" ? (
                <Texto nivel="datoPie" tono="2">{`Ensayo: usa el código ${CODIGO_EJEMPLO}.`}</Texto>
              ) : null}
              <View style={{ alignItems: "flex-start", gap: espacio[1] }}>
                {restanteReenvio > 0 && !codigoVencido ? (
                  <Boton variante="texto" deshabilitado style={{ paddingHorizontal: 0 }} dato={`00:${String(restanteReenvio).padStart(2, "0")}`}>
                    Reenviar código en
                  </Boton>
                ) : (
                  <Boton variante="texto" style={{ paddingHorizontal: 0 }} onPress={() => void reenviar()}>
                    Reenviar código
                  </Boton>
                )}
                {modo === "celular" ? (
                  <Boton
                    variante="texto"
                    style={{ paddingHorizontal: 0 }}
                    onPress={() => {
                      setModo("correo");
                      setPaso(1);
                    }}
                  >
                    Prefiero recibirlo por correo
                  </Boton>
                ) : null}
              </View>
            </>
          ) : (
            <>
              <Texto nivel="h2">Completa tus datos</Texto>
              <Texto tono="2">El boleto queda a tu nombre. Usa los datos de tu documento: los pedimos si ganas.</Texto>
              <Campo ref={refNombres} etiqueta="Nombres" value={nombres} onChangeText={setNombres} placeholder="Laura" autoComplete="given-name" textContentType="givenName" error={errores.nombres} deshabilitado={enviando} />
              <Campo ref={refApellidos} etiqueta="Apellidos" value={apellidos} onChangeText={setApellidos} placeholder="Restrepo" autoComplete="family-name" textContentType="familyName" error={errores.apellidos} deshabilitado={enviando} />
              <CampoSeleccion etiqueta="Tipo de documento" valor={tipo} onPress={() => setHojaTipo(true)} />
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
              <View>
                <Casilla marcada={mayor} onCambio={setMayor} error={Boolean(errores.mayor)}>
                  Declaro que soy mayor de 18 años.
                </Casilla>
                {errores.mayor ? <ErrorCasilla texto={errores.mayor} /> : null}
                <Casilla marcada={terminos} onCambio={setTerminos} error={Boolean(errores.autorizacion) && !terminos}>
                  <Texto>
                    Acepto los <Texto tono="verde" style={{ textDecorationLine: "underline" }}>Términos y condiciones</Texto>.
                  </Texto>
                </Casilla>
                <Casilla marcada={tratamiento} onCambio={setTratamiento} error={Boolean(errores.autorizacion) && !tratamiento}>
                  <Texto>
                    Autorizo el tratamiento de mis datos personales según la <Texto tono="verde" style={{ textDecorationLine: "underline" }}>Política de tratamiento de datos</Texto>.
                  </Texto>
                </Casilla>
                {errores.autorizacion ? <ErrorCasilla texto={errores.autorizacion} /> : null}
              </View>
            </>
          )}
        </Desplazable>

        <PieFijo>
          {errorConexion ? (
            <Aviso>
              {paso === 1 || paso === 2
                ? "No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo."
                : (mensajeApi ?? "No pudimos crear tu cuenta. Revisa tu conexión e inténtalo de nuevo.")}
            </Aviso>
          ) : null}
          <Boton bloque cargando={enviando} deshabilitado={deshabilitado} onPress={() => void accion()}>
            {textoBoton}
          </Boton>
          <LineaResponsable />
        </PieFijo>
      </KeyboardAvoidingView>

      <Hoja visible={hojaTipo} onCerrar={() => setHojaTipo(false)} titulo="Tipo de documento">
        <View accessibilityRole="radiogroup">
          {TIPOS.map((t) => (
            <OpcionUnica
              key={t}
              texto={t}
              elegida={tipo === t}
              onPress={() => {
                setTipo(t);
                setHojaTipo(false);
              }}
            />
          ))}
        </View>
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas ---------- */

/** Pasos con avance: tres segmentos; hechos y activo en negro, los demás en gris 200. */
function PasosAvance({ paso }: { paso: number }) {
  return (
    <View style={{ gap: espacio[2] }} accessible accessibilityLabel={`Paso ${paso} de 3`}>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= paso ? color.tinta : color.neutro[200] }} />
        ))}
      </View>
      <Texto nivel="datoPie" tono="2">{`Paso ${paso} de 3`}</Texto>
    </View>
  );
}

/** Campo de código (OTP): 6 casillas de 48 × 56, avance automático y pegado completo. */
function CampoCodigo({ valor, error, deshabilitado, onCambio }: { valor: string; error: string | null; deshabilitado: boolean; onCambio: (v: string) => void }) {
  const tema = useTema();
  const entrada = useRef<ComponentRef<typeof TextInput>>(null);
  const [enfocado, setEnfocado] = useState(false);
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="pieFuerte">Código de 6 cifras</Texto>
      <Pressable onPress={() => entrada.current?.focus()} accessible={false} style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {Array.from({ length: LARGO_CODIGO }, (_, i) => {
          const activa = enfocado && i === Math.min(valor.length, LARGO_CODIGO - 1);
          return (
            <View
              key={i}
              importantForAccessibility="no-hide-descendants"
              style={{
                width: 48,
                height: 56,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: radio.s,
                borderWidth: error || activa ? 2 : 1,
                borderColor: error ? tema.error : activa ? tema.texto : tema.lineaControl,
                backgroundColor: deshabilitado ? tema.superficie : tema.fondo,
              }}
            >
              <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25 }}>{valor[i] ?? ""}</Texto>
            </View>
          );
        })}
        <TextInput
          ref={entrada}
          value={valor}
          onChangeText={(t) => onCambio(t.replace(/\D/g, "").slice(0, LARGO_CODIGO))}
          onFocus={() => setEnfocado(true)}
          onBlur={() => setEnfocado(false)}
          editable={!deshabilitado}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={LARGO_CODIGO}
          autoFocus
          caretHidden
          accessibilityLabel="Código de 6 cifras"
          accessibilityHint={error ?? "El código sirve por 5 minutos."}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.01, color: "transparent" }}
        />
      </Pressable>
      {error ? (
        <View style={{ flexDirection: "row", gap: 6 }} accessibilityLiveRegion="polite">
          <Icono nombre="error-circulo" tamano={16} color={tema.error} />
          <Texto nivel="pieFuerte" tono="error" style={{ flex: 1 }}>
            {error}
          </Texto>
        </View>
      ) : (
        <Texto nivel="pie" tono="2">
          El código sirve por 5 minutos.
        </Texto>
      )}
    </View>
  );
}

/** Campo de selección (nuevo): muestra el valor y abre una hoja con las opciones. */
function CampoSeleccion({ etiqueta, valor, onPress }: { etiqueta: string; valor: string; onPress: () => void }) {
  const tema = useTema();
  return (
    <View style={{ gap: 6 }}>
      <Texto nivel="pieFuerte">{etiqueta}</Texto>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${valor}. Cambiar`}
        style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: espacio[2], paddingHorizontal: espacio[4], borderWidth: 1, borderColor: tema.lineaControl, borderRadius: radio.s }}
      >
        <Texto style={{ flex: 1 }}>{valor}</Texto>
        <Icono nombre="abajo" tamano={20} />
      </Pressable>
    </View>
  );
}

function ErrorCasilla({ texto }: { texto: string }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", gap: 6, paddingLeft: 36 }} accessibilityLiveRegion="polite">
      <Icono nombre="error-circulo" tamano={16} color={tema.error} />
      <Texto nivel="pieFuerte" tono="error" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}
