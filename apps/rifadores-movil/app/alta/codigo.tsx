/**
 * R2.1 · Código de verificación: seis casillas con un solo campo encima (pegar y autocompletar por SMS), reenvío con
 * cuenta regresiva, tres intentos. Lo usan el registro y quien ingresa a su cuenta (`?modo=ingreso`, que sigue a Inicio).
 * `?variante=` vacio (por defecto) · lleno · error · validando · sin-intentos · vencido · reenviado · celular · exito ·
 * error-red · sin-cuenta · no-registro
 * `?reenviar=45` segundos para pedir otro código (los devuelve `repo.registrar`).
 */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard, Vibration, View, type TextInputInstance } from "react-native";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { AvisoEmergente, Boton, Enlace, Icono, Pantalla, Texto, TituloGrande } from "@/locales";
import { claro, espacio } from "@/tema";
import { AvisoRed, CampoCodigo, ErrorLinea } from "@/flujos/f4/componentes";
import { cambiarAlta, useAlta } from "@/flujos/f4/estado";
import { CELULAR_EJEMPLO, CORREO_EJEMPLO } from "@/flujos/f4/historia";
import { atrasO, reiniciarPila } from "@/flujos/f4/navegar";
import { reloj } from "@/flujos/f4/validar";

/**
 * `sin-cuenta`: el código sirvió, pero ese contacto no tiene cuenta de rifador. `no-registro`: el código sirvió y el
 * servidor no aceptó los datos del registro.
 */
type Estado = "escribiendo" | "validando" | "error" | "sin-intentos" | "vencido" | "exito" | "error-red" | "sin-cuenta" | "no-registro";

/** `+57 300 000 0000` → `+57 300 *** 0000`. */
const taparCelular = (c: string) => c.replace(/(\d{3}) \d{3} (\d{4})$/, "$1 *** $2");

const INTENTOS = 3;
/** Vigencia del código y bloqueo tras tres intentos (supuestos de f4.md): 10 minutos. */
const VIGENCIA = 600;

const ESTADOS: Record<string, Estado> = { error: "error", validando: "validando", "sin-intentos": "sin-intentos", vencido: "vencido", exito: "exito", "error-red": "error-red", "sin-cuenta": "sin-cuenta", "no-registro": "no-registro" };
const ESCRITO: Record<string, string> = { lleno: "481027", validando: "481027", exito: "481027", "error-red": "481027", error: "481072" };

export default function Codigo() {
  const { variante = "", reenviar, modo } = useLocalSearchParams<{ variante?: string; reenviar?: string; modo?: string }>();
  const repo = useRepositorio();
  const { setAltaHecha } = useApp();
  const { registro, ingreso, avisoRegistro } = useAlta();
  const ingresando = modo === "ingreso";
  const origen = ingresando ? ingreso : registro;
  const celular = variante === "celular" || origen?.medio === "celular";
  const contacto = origen?.contacto ?? (celular ? `+57 ${CELULAR_EJEMPLO}` : CORREO_EJEMPLO);
  const espera = Number(reenviar) > 0 ? Number(reenviar) : 45;

  const [codigo, setCodigo] = useState(ESCRITO[variante] ?? "");
  const [estadoBase, setEstado] = useState<Estado>(ESTADOS[variante] ?? "escribiendo");
  const [intentos, setIntentos] = useState(variante === "error" ? 2 : variante === "sin-intentos" ? 0 : INTENTOS);
  const [paraReenviar, setParaReenviar] = useState(variante === "error" ? 32 : variante === "vencido" ? 0 : espera);
  const [vigencia, setVigencia] = useState(variante === "vencido" ? 0 : VIGENCIA);
  const [bloqueo, setBloqueo] = useState(variante === "sin-intentos" ? VIGENCIA : 0);
  const [reenviado, setReenviado] = useState(variante === "reenviado");
  const [errorReenvio, setErrorReenvio] = useState<string | null>(null);
  /** Lo que dijo el servidor de este código. */
  const [mensaje, setMensaje] = useState<string | null>(variante === "no-registro" ? "Esta cédula ya tiene una cuenta de rifador. Ingresa con esa cuenta o escríbenos." : null);
  const [pidiendo, setPidiendo] = useState(false);
  const campo = useRef<TextInputInstance>(null);

  // Cuentas regresivas: reenvío, vigencia del código y bloqueo.
  useEffect(() => {
    const t = setInterval(() => {
      setParaReenviar((s) => Math.max(0, s - 1));
      setVigencia((s) => Math.max(0, s - 1));
      setBloqueo((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Si la vigencia llega a cero mientras escribe, el código se ve vencido.
  const estado: Estado = vigencia === 0 && estadoBase === "escribiendo" ? "vencido" : estadoBase;

  useEffect(() => {
    if (!reenviado) return;
    const t = setTimeout(() => setReenviado(false), 4000);
    return () => clearTimeout(t);
  }, [reenviado]);

  // Al volver del correo, el teclado reaparece en la primera casilla vacía.
  useEffect(() => {
    const s = AppState.addEventListener("change", (a) => {
      if (a === "active") campo.current?.focus();
    });
    return () => s.remove();
  }, []);

  const validar = useCallback(
    async (valor: string) => {
      if (valor.length < 6) return;
      Keyboard.dismiss();
      setEstado("validando");
      setMensaje(null);
      let r: Awaited<ReturnType<typeof repo.verificarCodigo>>;
      try {
        r = await repo.verificarCodigo(valor);
      } catch (e) {
        const texto = mensajeServidor(e);
        // Sin red no se gasta un intento: el código sigue escrito.
        if (!texto) return setEstado("error-red");
        setMensaje(texto);
        if (codigoServidor(e) === "DEMASIADOS_INTENTOS") {
          setBloqueo(VIGENCIA);
          return setEstado("sin-intentos");
        }
        return setEstado(ingresando && /REQUERID/.test(codigoServidor(e)) ? "sin-cuenta" : "no-registro");
      }
      if (r.valido) {
        setEstado("exito");
        Vibration.vibrate(20);
        setTimeout(() => {
          // Con el servidor, la entrada mira si ya envió su identidad: a Inicio o a terminarla.
          if (repo.origen === "api") return reiniciarPila("/");
          if (ingresando) setAltaHecha(true);
          reiniciarPila(ingresando ? "/inicio" : "/alta/verificacion");
        }, 400);
        return;
      }
      Vibration.vibrate([0, 30, 60, 30]);
      if (r.codigoApi === "CODIGO_VENCIDO" || r.codigoApi === "CODIGO_INEXISTENTE") {
        setMensaje(r.mensaje ?? null);
        return setEstado("vencido");
      }
      const quedan = r.intentosRestantes ?? intentos - 1;
      setIntentos(quedan);
      if (quedan <= 0) {
        setEstado("sin-intentos");
        setBloqueo(VIGENCIA);
      } else setEstado("error");
    },
    [intentos, repo, ingresando, setAltaHecha],
  );

  const pedirOtro = async () => {
    setErrorReenvio(null);
    setPidiendo(true);
    try {
      const r = await repo.reenviarCodigo();
      setCodigo("");
      setEstado("escribiendo");
      setIntentos(INTENTOS);
      setVigencia(VIGENCIA);
      setBloqueo(0);
      setParaReenviar(r.segundosParaReenviar);
      setMensaje(null);
      setReenviado(true);
      campo.current?.focus();
    } catch (e) {
      setErrorReenvio(mensajeServidor(e) ?? "No pudimos enviarte otro código. Revisa tu conexión.");
    } finally {
      setPidiendo(false);
    }
  };

  const agotado = estado === "sin-intentos";
  const parado = estado === "sin-cuenta" || estado === "no-registro";

  /** El código abrió una sesión sin cuenta de rifador: se cierra y se crea la cuenta con ese contacto. */
  const crearCuenta = () => {
    void repo.cerrarSesion();
    cambiarAlta({ ingreso: null });
    router.replace("/alta/registro");
  };
  const soporte = <Enlace centrado onPress={() => router.push("/cuenta/historial")}>Hablar con soporte</Enlace>;
  const pedirNuevo = (variante: "compra" | "secundario") => (
    <Boton texto="Pedir un código nuevo" variante={variante} deshabilitado={agotado && bloqueo > 0} cargando={pidiendo} bloque onPress={() => void pedirOtro()} />
  );
  const accion = agotado ? (
    <>
      {pedirNuevo("secundario")}
      <View style={{ alignItems: "center", paddingVertical: espacio[2] }}>{soporte}</View>
    </>
  ) : estado === "sin-cuenta" ? (
    <Boton texto="Crear mi cuenta" variante="compra" bloque onPress={crearCuenta} />
  ) : estado === "no-registro" ? (
    <Boton texto="Corregir mis datos" variante="compra" bloque onPress={() => atrasO(ingresando ? "/alta/ingresar" : "/alta/registro")} />
  ) : estado === "vencido" ? (
    pedirNuevo("compra")
  ) : estado === "validando" ? (
    <Boton texto="Verificando…" variante="secundario" cargando bloque />
  ) : (
    <Boton
      texto={estado === "error-red" ? "Reintentar" : "Continuar"}
      variante="compra"
      deshabilitado={estado !== "exito" && (codigo.length < 6 || estado === "error")}
      bloque
      onPress={() => (estado === "exito" ? undefined : void validar(codigo))}
    />
  );

  return (
    <Pantalla cabecera={{ atras: () => atrasO(ingresando ? "/alta/ingresar" : "/alta/registro") }} accion={accion} encima={<AvisoEmergente visible={reenviado} icono="check" texto="Te enviamos un código nuevo." />}>
      <View style={{ gap: espacio[3] }}>
        <TituloGrande detalle={`Lo enviamos a ${celular ? taparCelular(contacto) : contacto}`}>Escribe el código</TituloGrande>
        <Enlace onPress={() => atrasO(ingresando ? "/alta/ingresar" : "/alta/registro")}>{celular ? "Cambiar celular" : "Cambiar correo"}</Enlace>
      </View>

      <CampoCodigo
        ref={campo}
        valor={codigo}
        error={estado === "error" || estado === "vencido" || agotado}
        exito={estado === "exito"}
        deshabilitado={estado === "validando" || estado === "exito" || agotado || parado || estado === "vencido"}
        onCambiar={(v) => {
          setCodigo(v);
          if (estado === "error" || estado === "error-red") setEstado("escribiendo");
          if (v.length === 6) void validar(v);
        }}
      />

      <View style={{ gap: espacio[2] }}>
        {estado === "exito" ? (
          <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityLiveRegion="polite">
            <Icono nombre="check" tamano={20} color={claro.textoSecundario} />
            <Texto nivel="pieFuerte" tono="verde" style={{ fontSize: 15, lineHeight: 21 }}>
              Listo, eres tú.
            </Texto>
          </View>
        ) : null}
        {estado === "error" ? <ErrorLinea>{`El código no coincide. Te ${intentos === 1 ? "queda 1 intento" : `quedan ${intentos} intentos`}.`}</ErrorLinea> : null}
        {agotado ? <ErrorLinea>{bloqueo > 0 ? `Superaste los intentos. Pide un código nuevo en ${reloj(bloqueo)}.` : "Superaste los intentos. Ya puedes pedir un código nuevo."}</ErrorLinea> : null}
        {estado === "vencido" ? <ErrorLinea>{mensaje ?? "Este código venció. Pide uno nuevo."}</ErrorLinea> : null}
        {estado === "sin-cuenta" ? <ErrorLinea>{`Aún no hay una cuenta de rifador con ${celular ? "este celular" : "este correo"}.`}</ErrorLinea> : null}
        {estado === "no-registro" ? <ErrorLinea>{mensaje ?? "No pudimos crear tu cuenta con esos datos."}</ErrorLinea> : null}
        {estado === "error-red" ? <AvisoRed>No pudimos verificar el código. Revisa tu conexión: sigue escrito.</AvisoRed> : null}
        {!ingresando && avisoRegistro && estado === "escribiendo" ? (
          <Texto nivel="pie" tono="secundario">
            {avisoRegistro}
          </Texto>
        ) : null}
        {errorReenvio ? <AvisoRed>{errorReenvio}</AvisoRed> : null}
        {estado === "escribiendo" || estado === "error" || estado === "validando" ? (
          <>
            {estado === "error" ? null : (
              <Texto nivel="pieFuerte" tono="secundario" style={{ fontSize: 15, lineHeight: 21 }} accessibilityLiveRegion="polite">
                {estado === "validando" ? "Verificando…" : "El código vence en 10 minutos."}
              </Texto>
            )}
            {estado === "validando" ? null : paraReenviar > 0 ? (
              <Texto nivel="pie" tono="secundario">
                Puedes pedir otro en {reloj(paraReenviar)}
              </Texto>
            ) : (
              <Enlace onPress={() => void pedirOtro()}>Reenviar código</Enlace>
            )}
          </>
        ) : null}
      </View>
    </Pantalla>
  );
}
