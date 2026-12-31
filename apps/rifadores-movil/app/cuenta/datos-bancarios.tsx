/**
 * R5 · Cuenta bancaria: la cuenta a nombre del titular verificado y su certificación.
 * `?desde=alta` (paso 3 de 3; sigue a R6 y marca el alta como hecha) · `?desde=inicio` (tarea de R6)
 * · sin `desde` (Perfil): si ya hay cuenta, la muestra con «Cambiar cuenta»; si no, el formulario.
 * `?variante=` vacio (por defecto) · normal · errores · titular · numero · certificacion-numero · vencida · ilegible ·
 * archivo · leyendo · guardando · exito · error-red · despues · despues-enviado · bancos · salir · natural · adjuntar ·
 * codigo · codigo-incorrecto · codigo-vencido · codigo-agotado · codigo-sms · codigo-red · cambiar y devuelta (desde Perfil)
 *
 * Guardar: se sube la certificación, el servidor revisa la cuenta y manda un código que solo sirve para esos datos
 * (`pedirCodigoCuenta`); con el código se guarda (`guardarCuentaBancaria`). Si algo cambia, se pide otro.
 */
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type ScrollViewInstance } from "react-native";
import type { CanalCodigo, CodigoEnviado, CuentaBancaria, RecordatorioCuenta } from "@clover/datos-rifadores";
import { campoServidor, codigoServidor, mensajeServidor } from "@/datos/errores";
import { subirAlServidor } from "@/datos/subir";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { abrirArchivos, abrirCamara, abrirGaleria } from "@/datos/selector";
import { useApp } from "@/estado/app";
import {
  BarraPasos,
  Boton,
  Buscador,
  CajaIcono,
  Campo,
  Enlace,
  ErrorCarga,
  Esqueleto,
  Etiqueta,
  Fila,
  Grupo,
  Hoja,
  Icono,
  Lista,
  Pantalla,
  Segmentado,
  Tarjeta,
  Texto,
  TituloGrande,
} from "@/locales";
import { useTextosPendientes } from "@/pantallas/cuenta/legales";
import { usePermiso } from "@/permisos";
import { claro, color, espacio, medida, radio } from "@/tema";
import { useAnclas } from "@/flujos/f4/anclas";
import { errorArchivo as errorDelArchivo, detalleArchivo, textoPermitidos, tiposSelector } from "@/flujos/f4/archivos";
import { aDonde, CajaCodigo, useCodigo } from "@/flujos/f4/codigo";
import { AvisoRed, ErrorLinea, FilaRadio, HojaOrigen, Nota, TarjetaArchivo, type OrigenArchivo } from "@/flujos/f4/componentes";
import { cambiarAlta, type ArchivoCargado } from "@/flujos/f4/estado";
import { EXPEDICION } from "@/flujos/f4/historia";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { conPunto, documentoTitular, usePerfilAlta, type PerfilAlta } from "@/flujos/f4/perfil";
import { formatearCuenta, soloDigitos, validarCuentaAlta, type CampoCuenta, type FormularioCuenta } from "@/flujos/f4/validar";

type ErrorCertificacion = "titular" | "numero" | "vencida" | "ilegible" | "archivo";

const VACIO: FormularioCuenta = { banco: "", tipo: "Ahorros", numero: "", confirmacion: "", certificacion: false };
const LLENO: FormularioCuenta = { banco: "Banco Ejemplo", tipo: "Corriente", numero: "0000 0000 4321", confirmacion: "0000 0000 4321", certificacion: true };
const CERTIFICACION: ArchivoCargado = { nombre: "certificacion-bancaria.pdf", expedido: EXPEDICION.certificacionBancaria, tamano: 327_680 };

/** El celular no dejó elegir: el archivo no tiene la culpa. */
const NO_ABRIO = { titulo: "No pudimos abrir tus archivos", detalle: "Cierra la app e inténtalo de nuevo." };
const SIN_DATOS = ["vacio", "errores", "despues", "bancos", "natural", "leyendo", "adjuntar", "archivo"];
const ERROR_CERTIFICACION: Record<string, ErrorCertificacion> = {
  titular: "titular",
  "certificacion-numero": "numero",
  vencida: "vencida",
  ilegible: "ilegible",
  archivo: "archivo",
};

function inicial(variante?: string): FormularioCuenta {
  if (variante === "errores") return { ...VACIO, numero: "4000" };
  if (variante === "numero") return { ...LLENO, confirmacion: "0000 0000 4312" };
  return variante && !SIN_DATOS.includes(variante) ? LLENO : VACIO;
}

export default function DatosBancarios() {
  const { desde, variante } = useLocalSearchParams<{ desde?: string; variante?: string }>();
  const rifador = useCarga((r) => r.obtenerRifador());
  const enServidor = useRepositorio().origen === "api";
  const [cambiando, setCambiando] = useState(false);

  // Con una cuenta ya registrada, primero se ve la cuenta; en el ejemplo, solo desde Perfil.
  const dePerfil = (!desde || enServidor) && (!variante || variante === "cambiar" || variante === "devuelta") && !cambiando;
  if (dePerfil && rifador.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Cuenta bancaria" }}>
        <View accessible accessibilityLabel="Cargando tu cuenta" style={{ gap: 18 }}>
          <Esqueleto alto={34} ancho="50%" />
          <Esqueleto alto={180} />
        </View>
      </Pantalla>
    );
  }
  if (dePerfil && rifador.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Cuenta bancaria" }}>
        <ErrorCarga titulo="No pudimos cargar tu cuenta" onReintentar={rifador.reintentar} />
      </Pantalla>
    );
  }
  const registrada = dePerfil ? rifador.datos?.cuentaBancaria : undefined;
  const cuenta = registrada && variante === "devuelta" ? { ...registrada, verificada: false, devuelta: { motivo: "La certificación está a nombre de otra persona. Sube una de una cuenta a tu nombre." } } : registrada;
  return cuenta ? <TuCuenta cuenta={cuenta} hojaAbierta={variante === "cambiar"} onCambiar={() => setCambiando(true)} /> : <Formulario desde={desde} variante={variante} />;
}

/* ---------- La cuenta registrada ---------- */

function TuCuenta({ cuenta, hojaAbierta, onCambiar }: { cuenta: CuentaBancaria; hojaAbierta: boolean; onCambiar: () => void }) {
  const { perfil } = usePerfilAlta();
  const [hoja, setHoja] = useState(hojaAbierta);
  return (
    <Pantalla cabecera={{ titulo: "Cuenta bancaria" }} accion={
        cuenta.devuelta ? (
          <Boton texto="Corregir mi cuenta" variante="compra" bloque onPress={onCambiar} />
        ) : (
          <Boton texto="Cambiar cuenta" variante="secundario" bloque onPress={() => setHoja(true)} />
        )
      }>
      <TituloGrande>Tu cuenta</TituloGrande>
      <Tarjeta style={{ padding: espacio[5], gap: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <CajaIcono icono="banco" tamanoIcono={20} />
          {cuenta.devuelta ? (
            <Etiqueta tipo="alerta" icono="alerta" texto="Hay que corregirla" />
          ) : (
            <Etiqueta tipo={cuenta.verificada ? "exito" : "pendiente"} icono={cuenta.verificada ? "check" : "reloj"} texto={cuenta.verificada ? "Confirmada" : "Por confirmar"} />
          )}
        </View>
        <Texto nivel="h1" accessibilityRole="text" accessibilityLabel={`Termina en ${cuenta.terminaEn}`} style={{ fontSize: 30, lineHeight: 36, marginTop: 18 }}>
          •••• {cuenta.terminaEn}
        </Texto>
        <Texto nivel="cuerpoFuerte" style={{ fontSize: 15, lineHeight: 21 }}>
          {cuenta.banco} · {cuenta.tipo}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          {cuenta.titular} · {documentoTitular({ ...perfil, documento: cuenta.documentoTitular || perfil.documento })}
        </Texto>
      </Tarjeta>
      {cuenta.devuelta ? <ErrorLinea>{cuenta.devuelta.motivo || "No pudimos pagarte en esta cuenta. Registra otra para recibir tus desembolsos."}</ErrorLinea> : null}
      <Nota>Aquí te llega el desembolso de cada rifa, después de entregar el premio.</Nota>
      {cuenta.esperaTexto && !cuenta.devuelta ? <Nota icono="reloj">{cuenta.esperaTexto}</Nota> : null}
      <Hoja
        visible={hoja}
        onCerrar={() => setHoja(false)}
        titulo="Cambiar tu cuenta"
        accion={
          <>
            <Boton
              texto="Registrar otra cuenta"
              variante="compra"
              bloque
              onPress={() => {
                setHoja(false);
                onCambiar();
              }}
            />
            <Boton texto="Dejarla como está" variante="secundario" bloque onPress={() => setHoja(false)} />
          </>
        }
      >
        <Texto>Por seguridad te pedimos una certificación nueva, a nombre del mismo titular, y un código. Cuando la guardes, reemplaza a la cuenta actual.</Texto>
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Registrar la cuenta ---------- */

function Formulario({ desde, variante }: { desde?: string; variante?: string }) {
  const enAlta = desde === "alta" || desde === "inicio";
  const repo = useRepositorio();
  const navigation = useNavigation();
  const { setAltaHecha } = useApp();
  const camara = usePermiso("camara");
  const { perfil: perfilReal } = usePerfilAlta();
  const natural = variante === "natural" || perfilReal.tipo === "natural";
  const perfil: PerfilAlta = variante === "natural" && perfilReal.tipo !== "natural" ? { ...perfilReal, tipo: "natural", titular: perfilReal.persona, documento: perfilReal.cedula } : perfilReal;

  const [f, setF] = useState<FormularioCuenta>(() => inicial(variante));
  const [archivo, setArchivo] = useState<ArchivoCargado | null>(() => (inicial(variante).certificacion ? CERTIFICACION : null));
  const [errores, setErrores] = useState<Partial<Record<CampoCuenta, string>>>(() => (variante === "errores" || variante === "numero" ? validarCuentaAlta(inicial(variante)) : {}));
  const [errorCert, setErrorCert] = useState<ErrorCertificacion | null>(ERROR_CERTIFICACION[variante ?? ""] ?? null);
  const [subiendo, setSubiendo] = useState<ArchivoCargado | null>(variante === "leyendo" ? CERTIFICACION : null);
  const [progreso, setProgreso] = useState(variante === "leyendo" ? 62 : 0);
  const [guardando, setGuardando] = useState(variante === "guardando");
  const [exito, setExito] = useState(variante === "exito");
  const textos = useTextosPendientes(variante === "textos");
  const [errorRed, setErrorRed] = useState(variante === "error-red");
  /** Lo que respondió el servidor al revisar la cuenta. */
  const [motivo, setMotivo] = useState<string | null>(null);
  const [mensajeCert, setMensajeCert] = useState<string | null>(null);
  const [envio, setEnvio] = useState<CodigoEnviado | null>(() => envioDeVariante(variante));
  const [guardada, setGuardada] = useState<CuentaBancaria | null>(null);
  const [recordado, setRecordado] = useState<RecordatorioCuenta | null>(variante === "despues-enviado" ? RECORDATORIO_EJEMPLO : null);
  const [recordando, setRecordando] = useState(false);
  const [hojaOrigen, setHojaOrigen] = useState(variante === "adjuntar");
  const [hojaBancos, setHojaBancos] = useState(variante === "bancos");
  const [hojaDespues, setHojaDespues] = useState(variante === "despues" || variante === "despues-enviado");
  const [hojaSalir, setHojaSalir] = useState(variante === "salir");
  const salida = useRef<null | (() => void)>(null);
  /** «Ahorros» viene marcado: mientras no lo toque, vale lo que diga la certificación. */
  const tipoElegido = useRef(false);
  const permitirSalir = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const { marcar, y } = useAnclas<CampoCuenta>();

  const sucio = f.banco !== "" || f.numero !== "" || f.confirmacion !== "" || archivo !== null;

  // «¿Sales sin guardar?» al salir con datos escritos (atrás, gesto o botón atrás de Android).
  useEffect(() => {
    const nav = navigation as unknown as {
      addListener: (evento: "beforeRemove", f: (e: { preventDefault: () => void; data: { action: unknown } }) => void) => () => void;
      dispatch: (accion: unknown) => void;
    };
    return nav.addListener("beforeRemove", (e) => {
      if (!sucio || permitirSalir.current || exito) return;
      e.preventDefault();
      salida.current = () => nav.dispatch(e.data.action);
      setHojaSalir(true);
    });
  }, [navigation, sucio, exito]);

  // Con el servidor se sube de una vez; en el ejemplo, se simula.
  const enServidor = repo.origen === "api";
  useEffect(() => {
    if (!subiendo || variante === "leyendo") return;
    if (enServidor) {
      let vivo = true;
      const avance = setInterval(() => setProgreso((p) => Math.min(90, p + 15)), 250);
      subirAlServidor(repo, "certificacion_bancaria", { uri: subiendo.uri ?? "", nombre: subiendo.nombre, tipo: subiendo.tipo ?? null })
        .then(async (referencia) => {
          if (!vivo) return;
          clearInterval(avance);
          setProgreso(100); // desde aquí, el servidor la está leyendo
          const l = await repo.leerCertificacion(referencia);
          if (!vivo) return;
          setArchivo({ ...subiendo, referencia, ...(l.expedida ? { expedido: l.expedida } : {}) });
          // Se llena solo lo que está vacío: nunca se cambia lo que la persona ya escribió.
          setF((v) => ({
            ...v,
            banco: v.banco || (l.banco ?? ""),
            tipo: tipoElegido.current ? v.tipo : (l.tipo ?? v.tipo),
            numero: v.numero || formatearCuenta(l.numero ?? ""),
          }));
          setErrores({});
        })
        .catch((e: unknown) => {
          if (!vivo) return;
          setMensajeCert(mensajeServidor(e) ?? "No pudimos subir el archivo. Revisa tu conexión e intenta de nuevo.");
          setErrorCert(codigoServidor(e) === "TITULAR_NO_COINCIDE" ? "titular" : "archivo");
        })
        .finally(() => {
          clearInterval(avance);
          if (vivo) setSubiendo(null);
        });
      return () => {
        vivo = false;
        clearInterval(avance);
      };
    }
    const avance = setInterval(() => setProgreso((p) => Math.min(100, p + 12)), 130);
    const fin = setTimeout(() => {
      setArchivo(subiendo);
      setSubiendo(null);
    }, 1200);
    return () => {
      clearInterval(avance);
      clearTimeout(fin);
    };
  }, [subiendo, variante, enServidor, repo]);

  const cambiar = (c: Partial<FormularioCuenta>) => {
    setF((v) => ({ ...v, ...c }));
    const tocados = new Set(Object.keys(c));
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !tocados.has(k))));
    if (c.numero !== undefined && errorCert === "numero") setErrorCert(null);
  };

  const ponerArchivo = (elegido: ArchivoCargado) => {
    // En el ejemplo la fecha es fija; con el servidor, la que se lee del papel.
    const a = enServidor ? elegido : { ...elegido, expedido: EXPEDICION.certificacionBancaria };
    setErrorCert(null);
    setMensajeCert(null);
    setArchivo(null);
    setProgreso(0);
    setSubiendo(a);
    cambiar({ certificacion: true });
  };
  const cancelarSubida = () => {
    setSubiendo(null);
    cambiar({ certificacion: false });
  };
  const abrirCarga = () => setHojaOrigen(true);

  const elegirOrigen = (o: OrigenArchivo) => {
    setHojaOrigen(false);
    return elegirDe(o).catch(() => {
      setMensajeCert(NO_ABRIO.detalle);
      setErrorCert("archivo");
    });
  };
  const elegirDe = async (o: OrigenArchivo) => {
    if (o === "archivo") {
      const r = await abrirArchivos({ type: tiposSelector("certificacion_bancaria"), copyToCacheDirectory: true });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      if (errorDelArchivo("certificacion_bancaria", a)) {
        setMensajeCert(null);
        return setErrorCert("archivo");
      }
      return ponerArchivo({ nombre: a.name, tamano: a.size, uri: a.uri, tipo: a.mimeType });
    }
    if (o === "fotos") {
      const r = await abrirGaleria({ mediaTypes: ["images"], quality: 0.85 });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      return ponerArchivo({ nombre: a.fileName ?? "certificacion-bancaria.jpg", tamano: a.fileSize, uri: a.uri, tipo: a.mimeType });
    }
    if (camara.estado !== "concedido") return router.push("/alta/verificacion/permiso?destino=certificacion");
    const r = await abrirCamara({ mediaTypes: ["images"], quality: 0.85 });
    if (r.canceled || !r.assets[0]) return;
    ponerArchivo({ nombre: "certificacion-bancaria.jpg", uri: r.assets[0].uri, tipo: r.assets[0].mimeType });
  };

  const terminar = () => {
    permitirSalir.current = true;
    if (enAlta) {
      setAltaHecha(true);
      reiniciarPila("/inicio");
    } else if (router.canGoBack()) router.back();
    else router.replace("/perfil");
  };

  const guardar = () => {
    setErrorRed(false);
    setMotivo(null);
    const e = validarCuentaAlta({ ...f, certificacion: archivo !== null });
    if (subiendo) e.certificacion = "Espera a que termine de subir la certificación.";
    setErrores(e);
    const primero = e.certificacion || errorCert ? "certificacion" : (["banco", "tipo", "numero", "confirmacion"] as const).find((c) => e[c]);
    if (primero) {
      scroll.current?.scrollTo({ y: Math.max(0, y(primero) - espacio[4]), animated: true });
      return;
    }
    // Registrar dónde le pagan sí espera a que acepte los textos legales que cambiaron.
    textos.antesDe(() => void pedirYGuardar());
  };

  const pedirYGuardar = async () => {
    setGuardando(true);
    try {
      const codigo = await pedirCodigo();
      if (codigo) setEnvio(codigo);
      else await escribirCuenta();
    } catch (err) {
      const mensaje = mensajeServidor(err);
      const campo = CAMPO_API[campoServidor(err)];
      if (!mensaje) setErrorRed(true);
      else if (campo === "certificacion") {
        setMensajeCert(mensaje);
        setErrorCert(codigoServidor(err) === "TITULAR_NO_COINCIDE" ? "titular" : "archivo");
      } else if (campo) setErrores({ [campo]: mensaje });
      else setMotivo(mensaje);
      scroll.current?.scrollTo({ y: Math.max(0, (campo ? y(campo) : 0) - espacio[4]), animated: true });
    } finally {
      setGuardando(false);
    }
  };

  const datos = () => ({
    banco: f.banco,
    tipo: f.tipo as "Ahorros" | "Corriente",
    titular: perfil.titular,
    documentoTitular: perfil.documento,
    numero: soloDigitos(f.numero),
    ...(archivo ? { certificacion: archivo.referencia ?? archivo.nombre } : {}),
  });
  const pedirCodigo = (canal?: CanalCodigo) => repo.pedirCodigoCuenta(datos(), canal);
  const escribirCuenta = async (codigo?: string) => {
    setGuardada(await repo.guardarCuentaBancaria({ ...datos(), ...(codigo ? { codigo } : {}) }));
    cambiarAlta({ cuentaPendiente: false });
    setEnvio(null);
    setExito(true);
  };

  /** «Lo hago después»: el servidor le manda el enlace para cuando tenga la certificación. */
  const dejarParaDespues = async () => {
    setRecordando(true);
    cambiarAlta({ cuentaPendiente: true });
    try {
      setRecordado(await repo.recordarCuentaBancaria());
    } catch {
      // El recordatorio es un favor: si no sale, igual puede seguir. Queda como tarea en Inicio.
      setHojaDespues(false);
      terminar();
    } finally {
      setRecordando(false);
    }
  };

  const ultimas = soloDigitos(f.numero).slice(-4) || "4321";

  if (exito) {
    return (
      <Pantalla cabecera={{ atras: terminar }}>
        <View style={{ flexGrow: 1, justifyContent: "center", paddingVertical: espacio[8] }} accessibilityLiveRegion="polite">
          <CajaIcono icono="check" tamano="l" style={{ width: 96, height: 96, backgroundColor: color.protagonista }}>
            <Icono nombre="check" tamano={48} color={color.sobreProtagonista} />
          </CajaIcono>
          <View style={{ marginTop: espacio[5], marginBottom: espacio[6] }}>
            <TituloGrande detalle={`${f.banco} · ${f.tipo} · termina en ${ultimas}. ${guardada?.esperaTexto ?? (guardada?.verificada ? "Ya quedó confirmada." : "La confirmamos en máximo 1 día hábil.")}`}>Cuenta guardada</TituloGrande>
          </View>
          <Boton texto={enAlta ? "Ir al inicio" : "Volver"} bloque onPress={terminar} />
        </View>
      </Pantalla>
    );
  }

  if (envio) {
    return (
      <PasoCodigo
        envio={envio}
        cuenta={{ banco: f.banco, tipo: f.tipo, ultimas }}
        armado={variante?.startsWith("codigo-") ? variante.slice(7) : undefined}
        pedir={async (canal) => (await pedirCodigo(canal)) ?? envio}
        usar={escribirCuenta}
        onCorregir={() => setEnvio(null)}
      />
    );
  }

  const textoErrorCert: Record<ErrorCertificacion, string> = {
    titular: natural ? "Está a nombre de otra persona. Solo desembolsamos a cuentas a tu nombre." : `Está a nombre de ${perfil.persona}, no de ${perfil.titular}`,
    numero: `Termina en 7788 y el número que escribiste termina en ${ultimas}. Revisa los dos.`,
    vencida: `Es del ${EXPEDICION.vencida}. Necesitamos una de los últimos 30 días.`,
    ilegible: "No pudimos leerla. Sube una más nítida.",
    archivo: `Sube otro archivo. ${textoPermitidos("certificacion_bancaria")}`,
  };

  const otraCertificacion = errorCert === "titular";
  return (
    <Pantalla
      cabecera={{
        titulo: "Cuenta bancaria",
        atras: () => (router.canGoBack() ? router.back() : enAlta ? router.replace("/alta/estado") : router.replace("/perfil")),
      }}
      bajoCabecera={desde === "alta" ? <BarraPasos actual={3} total={3} nombre="Tu banco" /> : undefined}
      scrollProps={{ ref: scroll }}
      encima={textos.hoja}
      accion={
        <>
          {otraCertificacion ? (
            <Boton texto="Subir otra certificación" variante="compra" bloque onPress={abrirCarga} />
          ) : (
            <Boton texto={guardando ? "Enviando código…" : errorRed ? "Reintentar" : "Guardar"} variante="compra" cargando={guardando} bloque onPress={guardar} />
          )}
          {enAlta ? <Boton texto="Lo hago después" variante="secundario" deshabilitado={guardando} bloque onPress={() => setHojaDespues(true)} /> : null}
        </>
      }
    >
      <TituloGrande detalle="Aquí te desembolsamos lo recaudado, después de entregar el premio.">{"¿Dónde te\nenviamos la plata?"}</TituloGrande>
      {errorRed ? <AvisoRed>No pudimos guardar tu cuenta. Lo que escribiste sigue aquí.</AvisoRed> : null}
      {motivo ? <ErrorLinea>{motivo}</ErrorLinea> : null}

      <View accessible accessibilityLabel={`Titular de la cuenta: ${perfil.titular}, ${documentoTitular(perfil)}. No se puede cambiar.`}>
        <Grupo>
          <Fila
            icono={natural ? "perfil" : "empresa"}
            titulo={perfil.titular}
            detalle={`Titular · ${documentoTitular(perfil)}`}
            derecha={<Icono nombre="candado" tamano={20} color={claro.textoTerciario} />}
          />
        </Grupo>
      </View>

      <View style={{ gap: 10 }} {...marcar("certificacion")}>
        <Texto nivel="h3">Certificación bancaria</Texto>
        {subiendo ? (
          <TarjetaArchivo estado="leyendo" titulo={subiendo.nombre} detalle={progreso < 100 ? `Subiendo, ${progreso} %` : "Leyendo la certificación…"} progreso={progreso} onAccion={cancelarSubida} />
        ) : errorCert ? (
          <TarjetaArchivo estado="error" titulo={mensajeCert === NO_ABRIO.detalle ? NO_ABRIO.titulo : (archivo?.nombre ?? "Ese archivo no sirve")} detalle={mensajeCert ?? textoErrorCert[errorCert]} accion="Cambiar" onAccion={abrirCarga} />
        ) : archivo ? (
          <TarjetaArchivo estado="lista" titulo={archivo.nombre} detalle={detalleArchivo(archivo, "expedida")} accion="Cambiar" onAccion={abrirCarga} />
        ) : errores.certificacion ? (
          <TarjetaArchivo estado="falta" titulo="Falta la certificación" detalle="Súbela para poder guardar" accion="Subir" onAccion={abrirCarga} />
        ) : (
          <TarjetaArchivo estado="vacia" titulo="Subir la certificación" detalle={textoPermitidos("certificacion_bancaria")} onAccion={abrirCarga} />
        )}
      </View>

      <View style={{ gap: espacio[2] }} {...marcar("banco")}>
        <Texto nivel="pieFuerte">Banco</Texto>
        <Pressable
          onPress={() => setHojaBancos(true)}
          disabled={guardando}
          accessibilityRole="button"
          accessibilityLabel={f.banco ? `Banco: ${f.banco}` : "Banco: elige tu banco"}
          style={[estilos.selector, errores.banco ? { borderColor: color.alerta, borderWidth: 2 } : null]}
        >
          <Texto tono={f.banco ? "primario" : "secundario"} style={{ flex: 1 }}>
            {f.banco || "Elige tu banco"}
          </Texto>
          <Icono nombre="abajo" tamano={20} />
        </Pressable>
        {errores.banco ? <ErrorLinea>{errores.banco}</ErrorLinea> : null}
      </View>

      <View style={{ gap: espacio[2] }} {...marcar("tipo")}>
        <Texto nivel="pieFuerte">Tipo de cuenta</Texto>
        <Segmentado<"Ahorros" | "Corriente" | "">
          etiqueta="Tipo de cuenta"
          opciones={[
            { valor: "Ahorros", texto: "Ahorros" },
            { valor: "Corriente", texto: "Corriente" },
          ]}
          valor={f.tipo}
          onCambiar={(t) => {
            tipoElegido.current = true;
            cambiar({ tipo: t });
          }}
        />
        {errores.tipo ? <ErrorLinea>{errores.tipo}</ErrorLinea> : null}
      </View>

      <View {...marcar("numero")}>
        <Campo
          etiqueta="Número de cuenta"
          placeholder="0000 0000 0000"
          value={f.numero}
          onChangeText={(t) => cambiar({ numero: formatearCuenta(t) })}
          keyboardType="number-pad"
          error={errores.numero}
          editable={!guardando}
        />
      </View>
      <View {...marcar("confirmacion")}>
        <Campo
          etiqueta="Confirma el número"
          placeholder="0000 0000 0000"
          value={f.confirmacion}
          onChangeText={(t) => cambiar({ confirmacion: formatearCuenta(t) })}
          keyboardType="number-pad"
          contextMenuHidden
          error={errores.confirmacion}
          editable={!guardando}
        />
      </View>

      <Texto nivel="pie" tono="secundario">
        La revisamos en máximo 1 día hábil. Para cambiarla después te pedimos un código y otra certificación.
      </Texto>

      <HojaOrigen
        visible={hojaOrigen}
        titulo="Certificación bancaria"
        proposito="certificacion_bancaria"
        detalle={natural ? "De menos de 30 días y a tu nombre." : `De menos de 30 días y a nombre de ${conPunto(perfil.titular)}`}
        onCerrar={() => setHojaOrigen(false)}
        onElegir={(o) => void elegirOrigen(o)}
      />
      <HojaBancos
        visible={hojaBancos}
        elegido={f.banco}
        onCerrar={() => setHojaBancos(false)}
        onElegir={(b) => {
          cambiar({ banco: b });
          setHojaBancos(false);
        }}
      />
      <Hoja
        visible={hojaDespues}
        onCerrar={() => (recordado ? terminar() : setHojaDespues(false))}
        titulo={recordado ? "Te lo recordamos" : "¿Lo dejas para después?"}
        accion={
          recordado ? (
            <Boton texto="Ir al inicio" bloque onPress={terminar} />
          ) : (
            <>
              <Boton texto="Seguir aquí" variante="compra" deshabilitado={recordando} bloque onPress={() => setHojaDespues(false)} />
              <Boton texto="Dejarla para después" variante="secundario" cargando={recordando} bloque onPress={() => void dejarParaDespues()} />
            </>
          )
        }
      >
        <Texto>{recordado ? recordado.texto : "Puedes crear tu rifa sin esto. La necesitamos antes de tu primer desembolso."}</Texto>
        {recordado?.enviadoA ? <Texto style={{ marginTop: espacio[2] }}>Lo enviamos a {recordado.enviadoA}.</Texto> : null}
      </Hoja>
      <Hoja
        visible={hojaSalir}
        onCerrar={() => setHojaSalir(false)}
        titulo="¿Sales sin guardar?"
        accion={
          <>
            <Boton texto="Seguir aquí" variante="compra" bloque onPress={() => setHojaSalir(false)} />
            <Boton
              texto="Salir sin guardar"
              variante="secundario"
              bloque
              onPress={() => {
                setHojaSalir(false);
                permitirSalir.current = true;
                if (salida.current) salida.current();
                else if (router.canGoBack()) router.back();
              }}
            />
          </>
        }
      >
        <Texto>Lo que escribiste se borra.</Texto>
      </Hoja>
    </Pantalla>
  );
}

/** Los campos con error del servidor, por su nombre en el contrato. */
const CAMPO_API: Record<string, CampoCuenta | undefined> = { banco: "banco", tipo: "tipo", numero: "numero", numero_confirmacion: "confirmacion", certificacion_ref: "certificacion" };

const RECORDATORIO_EJEMPLO: RecordatorioCuenta = { enviadoA: "an***@ejemplo.com", texto: "Te enviamos el enlace para registrarla cuando tengas el certificado." };
const ENVIO_EJEMPLO: CodigoEnviado = { enviadoA: "an***@ejemplo.com", canal: "correo", otrosCanales: ["celular"], cifras: 6, segundosParaReenviar: 45 };
/** `?variante=codigo`, `codigo-incorrecto`, `codigo-sms`…: el paso del código sin llenar antes el formulario. */
const envioDeVariante = (variante = ""): CodigoEnviado | null =>
  !/^codigo(-|$)/.test(variante) ? null : variante === "codigo-sms" ? { ...ENVIO_EJEMPLO, enviadoA: "*** 0000", canal: "celular", otrosCanales: ["correo"] } : ENVIO_EJEMPLO;

/** El código que autoriza justo esta cuenta. Cambiar un dato devuelve al formulario y pide otro. */
function PasoCodigo({
  envio,
  cuenta,
  armado,
  pedir,
  usar,
  onCorregir,
}: {
  envio: CodigoEnviado;
  cuenta: { banco: string; tipo: string; ultimas: string };
  armado?: string;
  pedir: (canal?: CanalCodigo) => Promise<CodigoEnviado>;
  usar: (codigo: string) => Promise<void>;
  onCorregir: () => void;
}) {
  const c = useCodigo({ enviado: envio, pedir, usar, armado });
  return (
    <Pantalla
      cabecera={{ titulo: "Cuenta bancaria", atras: onCorregir }}
      accion={
        c.pideOtro ? (
          <Boton texto="Pedir un código nuevo" variante="compra" cargando={c.pidiendo} bloque onPress={() => void c.reenviar()} />
        ) : (
          <Boton
            texto={c.verificando ? "Guardando…" : c.fallo?.tipo === "red" ? "Reintentar" : "Guardar la cuenta"}
            variante="compra"
            cargando={c.verificando}
            deshabilitado={!c.completo || c.fallo?.tipo === "no-coincide"}
            bloque
            onPress={() => void c.verificar()}
          />
        )
      }
    >
      <TituloGrande detalle={aDonde(c.envio)}>Confirma que eres tú</TituloGrande>
      <Grupo>
        <Fila
          icono="banco"
          titulo={`${cuenta.banco} · ${cuenta.tipo}`}
          detalle={`Termina en ${cuenta.ultimas}`}
          derecha={
            <Enlace enFila etiqueta="Cambiar los datos de la cuenta" onPress={onCorregir}>
              Cambiar
            </Enlace>
          }
        />
      </Grupo>
      <CajaCodigo c={c} etiqueta="Código para guardar la cuenta" />
      <Nota icono="candado">El código solo sirve para esta cuenta. No lo compartas con nadie: Clover nunca te lo pide.</Nota>
    </Pantalla>
  );
}

function HojaBancos({ visible, elegido, onCerrar, onElegir }: { visible: boolean; elegido: string; onCerrar: () => void; onElegir: (b: string) => void }) {
  const [busca, setBusca] = useState("");
  const carga = useCarga((repo) => repo.listarBancos());
  const bancos = carga.estado === "listo" ? carga.datos : undefined;
  const lista = useMemo(() => {
    const n = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return [...(bancos ?? [])].sort((a, b) => a.localeCompare(b, "es")).filter((b) => n(b).includes(n(busca.trim())));
  }, [busca, bancos]);
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Elige tu banco">
      <Buscador valor={busca} alCambiar={setBusca} etiqueta="Busca tu banco" />
      {carga.estado === "error" ? (
        <View style={{ marginTop: espacio[4], gap: espacio[3] }}>
          <Texto tono="secundario">No pudimos cargar los bancos. Revisa tu conexión.</Texto>
          <Boton variante="secundario" onPress={carga.reintentar} texto="Intentar de nuevo" />
        </View>
      ) : carga.estado === "cargando" ? (
        <Texto tono="secundario" style={{ marginTop: espacio[4] }}>
          Cargando los bancos…
        </Texto>
      ) : lista.length === 0 ? (
        <Texto tono="secundario" style={{ marginTop: espacio[4] }}>
          No encontramos ese banco. Revisa cómo lo escribiste.
        </Texto>
      ) : (
        <View accessibilityRole="radiogroup" accessibilityLabel="Elige tu banco">
          <Lista suelta>
            {lista.map((b) => (
              <FilaRadio key={b} titulo={b} elegida={b === elegido} onPress={() => onElegir(b)} />
            ))}
          </Lista>
        </View>
      )}
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  selector: {
    minHeight: medida.controlAlto,
    borderRadius: radio.m,
    borderWidth: 1,
    borderColor: claro.bordeCampo,
    backgroundColor: claro.superficieElevada,
    paddingHorizontal: espacio[4],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
});
