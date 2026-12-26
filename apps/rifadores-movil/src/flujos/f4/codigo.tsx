/**
 * Un código que autoriza algo ya con la sesión abierta (guardar la cuenta bancaria, firmar el respaldo): casillas,
 * tiempo, reenvío, cambio de canal y cada error con el mensaje del servidor. Quien lo usa pone los botones según
 * `pideOtro`. El de ingreso (`app/alta/codigo.tsx`) tiene su propia pantalla.
 */
import type { CanalCodigo, CodigoEnviado } from "@clover/datos-rifadores";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard, Vibration, View, type TextInputInstance } from "react-native";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { ErrorRepositorio } from "@clover/datos-rifadores";
import { Enlace, Icono, Texto } from "@/locales";
import { claro, espacio } from "@/tema";
import { CampoCodigo, ErrorLinea } from "./componentes";
import { reloj } from "./validar";

export type TipoFallo = "no-coincide" | "agotado" | "vencido" | "otros-datos" | "red" | "otro";
export interface FalloCodigo {
  tipo: TipoFallo;
  texto: string;
}

const SIN_RED = "No pudimos verificar el código. Revisa tu conexión: sigue escrito.";
const TIPOS: Record<string, TipoFallo> = {
  CODIGO_INCORRECTO: "no-coincide",
  DEMASIADOS_INTENTOS: "agotado",
  CODIGO_VENCIDO: "vencido",
  CODIGO_INEXISTENTE: "vencido",
  CODIGO_DE_OTROS_DATOS: "otros-datos",
};

/** Qué pasó con el código, con el mensaje del servidor. */
export function leerFallo(e: unknown): FalloCodigo {
  const texto = mensajeServidor(e);
  return texto ? { tipo: TIPOS[codigoServidor(e)] ?? "otro", texto } : { tipo: "red", texto: SIN_RED };
}

/** Lo que deja armado cada `?variante=codigo-…`, para ver la pantalla sin pasar por ahí. */
const ARMADOS: Record<string, { escrito?: boolean; fallo?: FalloCodigo; segundos?: number; aviso?: string; verificando?: boolean }> = {
  incorrecto: { escrito: true, fallo: { tipo: "no-coincide", texto: "El código no es correcto. Te quedan 2 intentos." }, segundos: 0 },
  vencido: { escrito: true, fallo: { tipo: "vencido", texto: "Este código venció. Pide uno nuevo." }, segundos: 0 },
  agotado: { fallo: { tipo: "agotado", texto: "Hiciste demasiados intentos. Pide un código nuevo." }, segundos: 0 },
  reenviado: { segundos: 59, aviso: "Te enviamos un código nuevo." },
  red: { escrito: true, fallo: { tipo: "red", texto: SIN_RED } },
  verificando: { escrito: true, verificando: true },
};

export interface OpcionesCodigo {
  enviado: CodigoEnviado;
  /** Pide otro, por el mismo medio o por el que diga. */
  pedir: (canal?: CanalCodigo) => Promise<CodigoEnviado>;
  /** Usa el código. Si lanza, el error se muestra aquí. */
  usar: (codigo: string) => Promise<void>;
  armado?: string;
}

export function useCodigo({ enviado, pedir, usar, armado }: OpcionesCodigo) {
  const inicio = ARMADOS[armado ?? ""];
  const cifras = enviado.cifras ?? 6;
  const [envio, setEnvio] = useState(enviado);
  const [codigo, setCodigo] = useState(() => (inicio?.escrito ? "482931".slice(0, cifras) : ""));
  const [fallo, setFallo] = useState<FalloCodigo | null>(inicio?.fallo ?? null);
  const [verificando, setVerificando] = useState(!!inicio?.verificando);
  const [pidiendo, setPidiendo] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(inicio?.aviso ? { texto: inicio.aviso, bien: true } : null);
  const [segundos, setSegundos] = useState(inicio?.segundos ?? enviado.segundosParaReenviar ?? 45);
  const campo = useRef<TextInputInstance>(null);
  const ocupado = useRef(false);
  const ponerCampo = useCallback((n: TextInputInstance | null) => {
    campo.current = n;
  }, []);

  useEffect(() => {
    const t = setInterval(() => setSegundos((s) => Math.max(0, s - 1)), 1000);
    // Al volver del correo, el teclado reaparece en la primera casilla vacía.
    const s = AppState.addEventListener("change", (a) => {
      if (a === "active") campo.current?.focus();
    });
    return () => {
      clearInterval(t);
      s.remove();
    };
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  const verificar = async (valor = codigo) => {
    if (ocupado.current) return;
    // Al completar las cifras ya se probó: repetir el mismo código solo gastaría otro intento.
    if (fallo?.tipo === "no-coincide" && valor === codigo) return campo.current?.focus();
    if (valor.length < cifras) {
      setFallo({ tipo: "otro", texto: `Escribe las ${cifras} cifras del código.` });
      campo.current?.focus();
      return;
    }
    ocupado.current = true;
    Keyboard.dismiss();
    setVerificando(true);
    setFallo(null);
    try {
      await usar(valor);
    } catch (e) {
      const f = leerFallo(e);
      Vibration.vibrate([0, 30, 60, 30]);
      setFallo(f);
      if (f.tipo === "agotado" || f.tipo === "otros-datos") setCodigo("");
      setVerificando(false);
    } finally {
      ocupado.current = false;
    }
  };

  const reenviar = async (canal?: CanalCodigo) => {
    if (pidiendo) return;
    setPidiendo(true);
    try {
      const nuevo = await pedir(canal ?? envio.canal);
      setEnvio(nuevo);
      setSegundos(nuevo.segundosParaReenviar ?? 45);
      setAviso({ texto: "Te enviamos un código nuevo.", bien: true });
      setCodigo("");
      setFallo(null);
      campo.current?.focus();
    } catch (e) {
      const espera = e instanceof ErrorRepositorio ? Number(e.detalles.segundos) : 0;
      if (espera > 0) setSegundos(espera);
      setAviso({ texto: mensajeServidor(e) ?? "No pudimos enviar el código. Revisa tu conexión e intenta de nuevo.", bien: false });
    } finally {
      setPidiendo(false);
    }
  };

  const escribir = useCallback((v: string) => {
    setCodigo(v);
    setFallo((f) => (f && f.tipo !== "agotado" ? null : f));
  }, []);

  return {
    cifras,
    envio,
    codigo,
    fallo,
    aviso,
    segundos,
    verificando,
    pidiendo,
    ponerCampo,
    escribir,
    verificar,
    reenviar,
    completo: codigo.length === cifras,
    /** Ya no sirve el que se envió: el botón principal pide otro. */
    pideOtro: fallo?.tipo === "agotado" || fallo?.tipo === "vencido" || fallo?.tipo === "otros-datos",
  };
}

export type EstadoCodigo = ReturnType<typeof useCodigo>;

/** «Lo enviamos a la***@ejemplo.com», «Lo enviamos por SMS al celular *** 0000». */
export function aDonde(e: CodigoEnviado): string {
  const destino = e.enviadoA.replace(/^(correo|celular) /, "");
  return `Lo enviamos ${e.canal === "celular" ? "por SMS al celular " : "a "}${destino}`;
}

export function CajaCodigo({ c, etiqueta = "Código de verificación" }: { c: EstadoCodigo; etiqueta?: string }) {
  const { ponerCampo } = c;
  const otro = c.envio.otrosCanales?.find((x) => x !== c.envio.canal);
  return (
    <View style={{ gap: espacio[4] }}>
      <CampoCodigo
        ref={ponerCampo}
        valor={c.codigo}
        cifras={c.cifras}
        etiqueta={etiqueta}
        error={!!c.fallo && c.fallo.tipo !== "red" && c.fallo.tipo !== "otro"}
        deshabilitado={c.verificando || c.pideOtro}
        onCambiar={(v) => {
          c.escribir(v);
          if (v.length === c.cifras) void c.verificar(v);
        }}
      />
      <View style={{ gap: espacio[2] }}>
        {c.fallo ? (
          <ErrorLinea>{c.fallo.texto}</ErrorLinea>
        ) : (
          <Texto nivel="pieFuerte" tono="secundario" accessibilityLiveRegion="polite">
            {c.verificando ? "Verificando…" : "El código vence en 10 minutos."}
          </Texto>
        )}
        {c.verificando || c.pideOtro ? null : c.segundos > 0 ? (
          <Texto nivel="pie" tono="secundario">
            Puedes pedir otro en {reloj(c.segundos)}
          </Texto>
        ) : (
          <Enlace onPress={() => void c.reenviar()}>Reenviar código</Enlace>
        )}
        {otro && c.segundos === 0 && !c.verificando ? <Enlace onPress={() => void c.reenviar(otro)}>{otro === "celular" ? "Enviarlo a mi celular" : "Enviarlo a mi correo"}</Enlace> : null}
        {c.aviso && c.aviso.texto !== c.fallo?.texto ? (
          <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityLiveRegion="polite">
            <Icono nombre={c.aviso.bien ? "check" : "alerta"} tamano={20} color={c.aviso.bien ? claro.textoVerde : claro.alertaTexto} />
            <Texto nivel="pieFuerte" style={{ flex: 1 }}>
              {c.aviso.texto}
            </Texto>
          </View>
        ) : null}
      </View>
    </View>
  );
}
