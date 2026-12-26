/**
 * R5 · Cuenta bancaria: la cuenta a nombre del titular verificado y su certificación.
 * `?desde=alta` (paso 3 de 3; sigue a R6 y marca el alta como hecha) · `?desde=inicio` (tarea de R6)
 * · sin `desde` (Perfil): si ya hay cuenta, la muestra con «Cambiar cuenta»; si no, el formulario.
 * `?variante=` vacio (por defecto) · normal · errores · titular · numero · certificacion-numero · vencida · ilegible ·
 * archivo · leyendo · guardando · exito · error-red · despues · bancos · salir · natural · adjuntar · cambiar (desde Perfil)
 */
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type ScrollViewInstance } from "react-native";
import type { CuentaBancaria } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  BarraPasos,
  Boton,
  Buscador,
  CajaIcono,
  Campo,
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
import { usePermiso } from "@/permisos";
import { claro, color, espacio, medida, radio } from "@/tema";
import { useAnclas } from "@/flujos/f4/anclas";
import { errorArchivo as errorDelArchivo, detalleArchivo, textoPermitidos, tiposSelector } from "@/flujos/f4/archivos";
import { AvisoRed, ErrorLinea, FilaRadio, HojaOrigen, Nota, TarjetaArchivo, type OrigenArchivo } from "@/flujos/f4/componentes";
import { cambiarAlta, type ArchivoCargado } from "@/flujos/f4/estado";
import { BANCOS, EXPEDICION } from "@/flujos/f4/historia";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { conPunto, usePerfilAlta, type PerfilAlta } from "@/flujos/f4/perfil";
import { formatearCuenta, soloDigitos, validarCuentaAlta, type CampoCuenta, type FormularioCuenta } from "@/flujos/f4/validar";

type ErrorCertificacion = "titular" | "numero" | "vencida" | "ilegible" | "archivo";

const VACIO: FormularioCuenta = { banco: "", tipo: "Ahorros", numero: "", confirmacion: "", certificacion: false };
const LLENO: FormularioCuenta = { banco: "Banco Ejemplo", tipo: "Corriente", numero: "0000 0000 4321", confirmacion: "0000 0000 4321", certificacion: true };
const CERTIFICACION: ArchivoCargado = { nombre: "certificacion-bancaria.pdf", expedido: EXPEDICION.certificacionBancaria, tamano: 327_680 };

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
  const [cambiando, setCambiando] = useState(false);

  // Desde Perfil, con una cuenta ya registrada, primero se ve la cuenta.
  const dePerfil = !desde && (!variante || variante === "cambiar") && !cambiando;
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
  const cuenta = dePerfil ? rifador.datos?.cuentaBancaria : undefined;
  return cuenta ? <TuCuenta cuenta={cuenta} hojaAbierta={variante === "cambiar"} onCambiar={() => setCambiando(true)} /> : <Formulario desde={desde} variante={variante} />;
}

/* ---------- La cuenta registrada ---------- */

function TuCuenta({ cuenta, hojaAbierta, onCambiar }: { cuenta: CuentaBancaria; hojaAbierta: boolean; onCambiar: () => void }) {
  const { perfil } = usePerfilAlta();
  const [hoja, setHoja] = useState(hojaAbierta);
  return (
    <Pantalla cabecera={{ titulo: "Cuenta bancaria" }} accion={<Boton texto="Cambiar cuenta" variante="secundario" bloque onPress={() => setHoja(true)} />}>
      <TituloGrande>Tu cuenta</TituloGrande>
      <Tarjeta style={{ padding: espacio[5], gap: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <CajaIcono icono="banco" tamanoIcono={20} />
          <Etiqueta tipo={cuenta.verificada ? "exito" : "pendiente"} icono={cuenta.verificada ? "check" : "reloj"} texto={cuenta.verificada ? "Confirmada" : "Por confirmar"} />
        </View>
        <Texto nivel="h1" accessibilityRole="text" accessibilityLabel={`Termina en ${cuenta.terminaEn}`} style={{ fontSize: 30, lineHeight: 36, marginTop: 18 }}>
          •••• {cuenta.terminaEn}
        </Texto>
        <Texto nivel="cuerpoFuerte" style={{ fontSize: 15, lineHeight: 21 }}>
          {cuenta.banco} · {cuenta.tipo}
        </Texto>
        <Texto nivel="pie" tono="secundario">
          {cuenta.titular} · {perfil.tipo === "natural" ? "C.C." : "NIT"} {cuenta.documentoTitular}
        </Texto>
      </Tarjeta>
      <Nota>Aquí te llega el desembolso de cada rifa, después de entregar el premio.</Nota>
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
        <Texto>Por seguridad te pedimos una certificación nueva, a nombre del mismo titular. Cuando la guardes, reemplaza a la cuenta actual.</Texto>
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
  const [errorRed, setErrorRed] = useState(variante === "error-red");
  const [hojaOrigen, setHojaOrigen] = useState(variante === "adjuntar");
  const [hojaBancos, setHojaBancos] = useState(variante === "bancos");
  const [hojaDespues, setHojaDespues] = useState(variante === "despues");
  const [hojaSalir, setHojaSalir] = useState(variante === "salir");
  const salida = useRef<null | (() => void)>(null);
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

  // La subida y la lectura de la certificación (titular, número y fecha) son simuladas: coincide.
  useEffect(() => {
    if (!subiendo || variante === "leyendo") return;
    const avance = setInterval(() => setProgreso((p) => Math.min(100, p + 12)), 130);
    const fin = setTimeout(() => {
      setArchivo(subiendo);
      setSubiendo(null);
    }, 1200);
    return () => {
      clearInterval(avance);
      clearTimeout(fin);
    };
  }, [subiendo, variante]);

  const cambiar = (c: Partial<FormularioCuenta>) => {
    setF((v) => ({ ...v, ...c }));
    const tocados = new Set(Object.keys(c));
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !tocados.has(k))));
    if (c.numero !== undefined && errorCert === "numero") setErrorCert(null);
  };

  const ponerArchivo = (a: ArchivoCargado) => {
    setErrorCert(null);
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

  const elegirOrigen = async (o: OrigenArchivo) => {
    setHojaOrigen(false);
    if (o === "archivo") {
      const r = await DocumentPicker.getDocumentAsync({ type: tiposSelector("certificacion_bancaria"), copyToCacheDirectory: true });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      if (errorDelArchivo("certificacion_bancaria", a)) return setErrorCert("archivo");
      return ponerArchivo({ nombre: a.name, expedido: EXPEDICION.certificacionBancaria, tamano: a.size, uri: a.uri });
    }
    if (o === "fotos") {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      return ponerArchivo({ nombre: a.fileName ?? "certificacion-bancaria.jpg", expedido: EXPEDICION.certificacionBancaria, tamano: a.fileSize, uri: a.uri });
    }
    if (camara.estado !== "concedido") return router.push("/alta/verificacion/permiso?destino=certificacion");
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (r.canceled || !r.assets[0]) return;
    ponerArchivo({ nombre: "certificacion-bancaria.jpg", expedido: EXPEDICION.certificacionBancaria, uri: r.assets[0].uri });
  };

  const terminar = () => {
    permitirSalir.current = true;
    if (enAlta) {
      setAltaHecha(true);
      reiniciarPila("/inicio");
    } else if (router.canGoBack()) router.back();
    else router.replace("/perfil");
  };

  const guardar = async () => {
    setErrorRed(false);
    const e = validarCuentaAlta({ ...f, certificacion: archivo !== null });
    if (subiendo) e.certificacion = "Espera a que termine de subir la certificación.";
    setErrores(e);
    const primero = e.certificacion || errorCert ? "certificacion" : (["banco", "tipo", "numero", "confirmacion"] as const).find((c) => e[c]);
    if (primero) {
      scroll.current?.scrollTo({ y: Math.max(0, y(primero) - espacio[4]), animated: true });
      return;
    }
    setGuardando(true);
    try {
      await repo.guardarCuentaBancaria({
        banco: f.banco,
        tipo: f.tipo as "Ahorros" | "Corriente",
        titular: perfil.titular,
        documentoTitular: perfil.documento,
        numero: soloDigitos(f.numero),
      });
      cambiarAlta({ cuentaPendiente: false });
      setExito(true);
    } catch {
      setErrorRed(true);
      scroll.current?.scrollTo({ y: 0, animated: true });
    } finally {
      setGuardando(false);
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
            <TituloGrande detalle={`${f.banco} · ${f.tipo} · termina en ${ultimas}. La confirmamos en máximo 1 día hábil.`}>Cuenta guardada</TituloGrande>
          </View>
          <Boton texto={enAlta ? "Ir al inicio" : "Volver"} bloque onPress={terminar} />
        </View>
      </Pantalla>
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
      accion={
        <>
          {otraCertificacion ? (
            <Boton texto="Subir otra certificación" variante="compra" bloque onPress={abrirCarga} />
          ) : (
            <Boton texto={guardando ? "Guardando…" : errorRed ? "Reintentar" : "Guardar"} variante="compra" cargando={guardando} bloque onPress={() => void guardar()} />
          )}
          {enAlta ? <Boton texto="Lo hago después" variante="secundario" deshabilitado={guardando} bloque onPress={() => setHojaDespues(true)} /> : null}
        </>
      }
    >
      <TituloGrande detalle="Aquí te desembolsamos lo recaudado, después de entregar el premio.">{"¿Dónde te\nenviamos la plata?"}</TituloGrande>
      {errorRed ? <AvisoRed>No pudimos guardar tu cuenta. Lo que escribiste sigue aquí.</AvisoRed> : null}

      <View accessible accessibilityLabel={`Titular de la cuenta: ${perfil.titular}, ${natural ? "C.C." : "NIT"} ${perfil.documento}. No se puede cambiar.`}>
        <Grupo>
          <Fila
            icono={natural ? "perfil" : "empresa"}
            titulo={perfil.titular}
            detalle={`Titular · ${natural ? "C.C." : "NIT"} ${perfil.documento}`}
            derecha={<Icono nombre="candado" tamano={20} color={claro.textoTerciario} />}
          />
        </Grupo>
      </View>

      <View style={{ gap: 10 }} {...marcar("certificacion")}>
        <Texto nivel="h3">Certificación bancaria</Texto>
        {subiendo ? (
          <TarjetaArchivo estado="leyendo" titulo={subiendo.nombre} detalle={progreso < 100 ? `Subiendo, ${progreso} %` : "Leyendo la certificación…"} progreso={progreso} onAccion={cancelarSubida} />
        ) : errorCert ? (
          <TarjetaArchivo estado="error" titulo={archivo?.nombre ?? "Ese archivo no sirve"} detalle={textoErrorCert[errorCert]} accion="Cambiar" onAccion={abrirCarga} />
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
          onCambiar={(t) => cambiar({ tipo: t })}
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
        La revisamos en máximo 1 día hábil. Para cambiarla después te pedimos otra certificación.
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
        onCerrar={() => setHojaDespues(false)}
        titulo="¿Lo dejas para después?"
        accion={
          <>
            <Boton texto="Seguir aquí" variante="compra" bloque onPress={() => setHojaDespues(false)} />
            <Boton
              texto="Dejarla para después"
              variante="secundario"
              bloque
              onPress={() => {
                setHojaDespues(false);
                cambiarAlta({ cuentaPendiente: true });
                terminar();
              }}
            />
          </>
        }
      >
        <Texto>Puedes crear tu rifa sin esto. La necesitamos antes de tu primer desembolso.</Texto>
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

function HojaBancos({ visible, elegido, onCerrar, onElegir }: { visible: boolean; elegido: string; onCerrar: () => void; onElegir: (b: string) => void }) {
  const [busca, setBusca] = useState("");
  const lista = useMemo(() => {
    const n = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return [...BANCOS].sort((a, b) => a.localeCompare(b, "es")).filter((b) => n(b).includes(n(busca.trim())));
  }, [busca]);
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Elige tu banco">
      <Buscador valor={busca} alCambiar={setBusca} etiqueta="Busca tu banco" />
      {lista.length === 0 ? (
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
