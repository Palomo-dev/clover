/**
 * R5 · Datos bancarios: cuenta a nombre del titular verificado + certificación bancaria.
 * `?desde=alta` (desde R4: sigue a R6 y marca el alta como hecha) · `?desde=inicio` (tarea de R6)
 * · sin `desde` (Perfil: vuelve atrás).
 * `?variante=` vacio (por defecto) · normal · errores · titular · numero · vencida · ilegible ·
 * leyendo · guardando · exito · error-red · despues · bancos · salir · natural
 */
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Campo, Cifra, Hoja, Icono, Pantalla, Segmentado, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, espacio, margen, medida, radio } from "@/tema";
import {
  ArchivoFila,
  Avance,
  ErrorCampo,
  HojaOrigen,
  PieConEnlace,
  ZonaCarga,
  type OrigenArchivo,
} from "@/flujos/f4/componentes";
import { errorArchivo as errorDelArchivo, soloPdf, textoPermitidos, tiposSelector } from "@/flujos/f4/archivos";
import { cambiarAlta, type ArchivoCargado } from "@/flujos/f4/estado";
import { BANCOS, EXPEDICION } from "@/flujos/f4/historia";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { conPunto, usePerfilAlta } from "@/flujos/f4/perfil";
import { formatearCuenta, soloDigitos, validarCuentaAlta, type CampoCuenta, type FormularioCuenta } from "@/flujos/f4/validar";

type ErrorCertificacion = "titular" | "numero" | "vencida" | "ilegible" | "archivo";

const VACIO: FormularioCuenta = { banco: "", tipo: "", numero: "", confirmacion: "", certificacion: false };
const LLENO: FormularioCuenta = { banco: "Banco Ejemplo", tipo: "Corriente", numero: "0000 0000 4321", confirmacion: "0000 0000 4321", certificacion: true };
const CERTIFICACION: ArchivoCargado = { nombre: "certificacion-bancaria.pdf", expedido: EXPEDICION.certificacionBancaria };

export default function DatosBancarios() {
  const { desde, variante } = useLocalSearchParams<{ desde?: string; variante?: string }>();
  const enAlta = desde === "alta" || desde === "inicio";
  const repo = useRepositorio();
  const navigation = useNavigation();
  const { setAltaHecha } = useApp();
  const camara = usePermiso("camara");
  const { perfil } = usePerfilAlta();
  const natural = variante === "natural" || perfil.tipo === "natural";

  const conDatos = variante && !["vacio", "errores", "despues", "bancos", "natural"].includes(variante);
  const [f, setF] = useState<FormularioCuenta>(conDatos ? LLENO : VACIO);
  const [archivo, setArchivo] = useState<ArchivoCargado | null>(conDatos && variante !== "leyendo" ? CERTIFICACION : null);
  const [errores, setErrores] = useState<Partial<Record<CampoCuenta, string>>>(variante === "errores" ? validarCuentaAlta(VACIO) : {});
  const [errorCert, setErrorCert] = useState<ErrorCertificacion | null>(
    variante === "titular" || variante === "numero" || variante === "vencida" || variante === "ilegible" ? variante : null,
  );
  const [leyendo, setLeyendo] = useState(variante === "leyendo");
  const [guardando, setGuardando] = useState(variante === "guardando");
  const [exito, setExito] = useState(variante === "exito");
  const [errorRed, setErrorRed] = useState(variante === "error-red");
  const [hojaOrigen, setHojaOrigen] = useState(false);
  const [hojaBancos, setHojaBancos] = useState(variante === "bancos");
  const [hojaDespues, setHojaDespues] = useState(variante === "despues");
  const [hojaSalir, setHojaSalir] = useState(variante === "salir");
  const [linea, setLinea] = useState(false);
  const salida = useRef<null | (() => void)>(null);
  const permitirSalir = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const posCert = useRef(0);

  const sucio = f.banco !== "" || f.tipo !== "" || f.numero !== "" || f.confirmacion !== "" || archivo !== null;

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

  // Leyendo la certificación (simulado).
  useEffect(() => {
    if (!leyendo || variante === "leyendo") return;
    const t = setTimeout(() => {
      setLeyendo(false);
      setArchivo((a) => a ?? CERTIFICACION);
    }, 1200);
    return () => clearTimeout(t);
  }, [leyendo, variante]);

  const cambiar = (c: Partial<FormularioCuenta>) => {
    setF((v) => ({ ...v, ...c }));
    const tocados = new Set(Object.keys(c));
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !tocados.has(k))));
    if (c.numero !== undefined && errorCert === "numero") setErrorCert(null);
  };

  const ponerArchivo = (a: ArchivoCargado) => {
    setErrorCert(null);
    setArchivo(null);
    setLeyendo(true);
    cambiar({ certificacion: true });
    // La lectura de la certificación (titular, número y fecha) es simulada: coincide.
    setTimeout(() => setArchivo(a), 0);
  };

  // Coljuegos (A-13): si la certificación solo admite PDF, se va directo al selector de archivos (sin fotos ni cámara).
  const abrirCarga = () => (soloPdf("certificacion_bancaria") ? void elegirOrigen("archivo") : setHojaOrigen(true));

  const elegirOrigen = async (o: OrigenArchivo) => {
    setHojaOrigen(false);
    if (o === "archivo") {
      const r = await DocumentPicker.getDocumentAsync({ type: tiposSelector("certificacion_bancaria"), copyToCacheDirectory: true });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      if (errorDelArchivo("certificacion_bancaria", a)) return setErrorCert("archivo");
      return ponerArchivo({ nombre: a.name, expedido: EXPEDICION.certificacionBancaria, uri: a.uri });
    }
    if (o === "fotos") {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (r.canceled || !r.assets[0]) return;
      return ponerArchivo({ nombre: r.assets[0].fileName ?? "certificacion-bancaria.jpg", expedido: EXPEDICION.certificacionBancaria, uri: r.assets[0].uri });
    }
    if (camara.estado !== "concedido") return router.push("/alta/verificacion/permiso?destino=certificacion");
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (r.canceled || !r.assets[0]) return;
    ponerArchivo({ nombre: "certificacion-bancaria.jpg", expedido: EXPEDICION.certificacionBancaria, uri: r.assets[0].uri });
  };

  const terminar = () => {
    permitirSalir.current = true;
    if (desde === "alta" || desde === "inicio") {
      setAltaHecha(true);
      reiniciarPila("/inicio");
    } else if (router.canGoBack()) router.back();
    else router.replace("/perfil");
  };

  // Éxito: aviso breve y paso a R6 (o atrás) en 1,5 s.
  useEffect(() => {
    if (!exito || variante === "exito") return;
    const t = setTimeout(terminar, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exito, variante]);

  const guardar = async () => {
    setErrorRed(false);
    const e = validarCuentaAlta({ ...f, certificacion: archivo !== null });
    setErrores(e);
    if (Object.keys(e).length > 0 || errorCert) {
      // Sube (o baja) al primer error.
      if (e.banco || e.tipo) scroll.current?.scrollTo({ y: 0, animated: true });
      else scroll.current?.scrollTo({ y: Math.max(0, posCert.current - 280), animated: true });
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
    } finally {
      setGuardando(false);
    }
  };

  const ultimas = soloDigitos(f.numero).slice(-4) || "4321";
  const textoErrorCert: Record<Exclude<ErrorCertificacion, "titular">, ReactNode> = {
    numero: (
      <>
        El número de la certificación termina en <Cifra>7788</Cifra> y el que escribiste termina en <Cifra>{ultimas}</Cifra>. Revisa los dos.
      </>
    ),
    vencida: (
      <>
        Esta certificación es del <Cifra>{EXPEDICION.vencida}</Cifra>. Necesitamos una de los últimos <Cifra>30</Cifra> días.
      </>
    ),
    ilegible: soloPdf("certificacion_bancaria")
      ? "No pudimos leer la certificación. Sube un PDF más legible."
      : "No pudimos leer la certificación. Sube un PDF o una foto más nítida.",
    archivo: `Sube otro archivo. ${textoPermitidos("certificacion_bancaria")}`,
  };

  return (
    <Pantalla
      cabecera={{
        titulo: "Cuenta bancaria",
        linea,
        atras: () => (router.canGoBack() ? router.back() : enAlta ? router.replace("/alta/estado") : router.replace("/perfil")),
      }}
      fija
      accion={
        <>
          {errorRed ? (
            <View accessibilityLiveRegion="polite">
              <Aviso tipo="alerta" texto="No pudimos guardar. Revisa tu conexión; lo que escribiste sigue aquí." />
            </View>
          ) : null}
          <Boton
            texto={guardando ? "Guardando…" : errorRed ? "Reintentar" : "Guardar"}
            cargando={guardando}
            deshabilitado={errorCert === "titular" || exito}
            bloque
            onPress={() => void guardar()}
          />
          {enAlta ? <PieConEnlace enlace="Lo hago después" onPress={() => setHojaDespues(true)} /> : null}
        </>
      }
    >
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={estilos.contenido}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => setLinea(e.nativeEvent.contentOffset.y > 4)}
      >
        {exito ? (
          <View accessibilityLiveRegion="polite">
            <Aviso tipo="exito" texto="Cuenta guardada. La confirmamos en máximo 1 día hábil." />
          </View>
        ) : null}
        {enAlta ? <Avance paso={3} /> : null}
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h2">¿Dónde te enviamos el dinero?</Texto>
          <Texto tono="secundario">
            Aquí te desembolsamos lo recaudado después de entregar el premio. La cuenta debe estar{" "}
            {natural ? "a tu nombre." : `a nombre de ${conPunto(perfil.titular)}`}
          </Texto>
        </View>

        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pie">Titular de la cuenta</Texto>
          <View
            style={estilos.fija}
            accessible
            accessibilityLabel={`Titular de la cuenta: ${perfil.titular}, ${natural ? "C.C." : "NIT"} ${perfil.documento}. No se puede cambiar.`}
          >
            <View style={{ flex: 1 }}>
              <Texto nivel="cuerpoFuerte">{perfil.titular}</Texto>
              <Texto nivel="pie" mono tono="secundario">
                {natural ? "C.C." : "NIT"} {perfil.documento}
              </Texto>
            </View>
            <Icono nombre="candado" tamano={20} />
          </View>
          <Texto nivel="pie" tono="secundario">
            Es el titular verificado. Por seguridad, no se puede cambiar.
          </Texto>
        </View>

        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pie">Banco</Texto>
          <Pressable
            onPress={() => setHojaBancos(true)}
            accessibilityRole="button"
            accessibilityLabel={f.banco ? `Banco: ${f.banco}` : "Banco: elige tu banco"}
            style={[estilos.selector, errores.banco && { borderColor: claro.error, borderWidth: 2 }]}
          >
            <Texto tono={f.banco ? "primario" : "secundario"} style={{ flex: 1 }}>
              {f.banco || "Elige tu banco"}
            </Texto>
            <Icono nombre="abajo" tamano={20} />
          </Pressable>
          {errores.banco ? <ErrorCampo>{errores.banco}</ErrorCampo> : null}
        </View>

        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pie">Tipo de cuenta</Texto>
          <Segmentado<"Ahorros" | "Corriente" | "">
            etiqueta="Tipo de cuenta"
            opciones={[
              { valor: "Ahorros", texto: "Ahorros" },
              { valor: "Corriente", texto: "Corriente" },
            ]}
            valor={f.tipo}
            onCambiar={(t) => cambiar({ tipo: t })}
          />
          {errores.tipo ? <ErrorCampo>{errores.tipo}</ErrorCampo> : null}
        </View>

        <Campo
          etiqueta="Número de cuenta"
          mono
          value={f.numero}
          onChangeText={(t) => cambiar({ numero: formatearCuenta(t) })}
          keyboardType="number-pad"
          error={errores.numero}
          editable={!guardando}
        />
        <Campo
          etiqueta="Confirma el número de cuenta"
          mono
          value={f.confirmacion}
          onChangeText={(t) => cambiar({ confirmacion: formatearCuenta(t) })}
          keyboardType="number-pad"
          contextMenuHidden
          error={errores.confirmacion}
          editable={!guardando}
        />

        <View
          style={{ gap: espacio[2] }}
          onLayout={(e) => {
            posCert.current = e.nativeEvent.layout.y;
          }}
        >
          <Texto nivel="pie">Certificación bancaria</Texto>
          {leyendo ? (
            <View style={estilos.leyendo} accessibilityLiveRegion="polite">
              <View style={estilos.riel}>
                <View style={{ width: "60%", height: "100%", backgroundColor: color.verdeTrebol, borderRadius: 2 }} />
              </View>
              <Texto tono="secundario">Leyendo la certificación…</Texto>
            </View>
          ) : archivo ? (
            <ArchivoFila
              nombre={archivo.nombre}
              detalle={`Expedida ${archivo.expedido}`}
              onCambiar={abrirCarga}
              error={errorCert !== null}
            />
          ) : (
            <ZonaCarga
              titulo="Sube la certificación"
              detalle={textoPermitidos("certificacion_bancaria")}
              onPress={abrirCarga}
              error={Boolean(errores.certificacion) || errorCert === "archivo"}
            />
          )}
          {errorCert && errorCert !== "titular" ? (
            <ErrorCampo>{textoErrorCert[errorCert]}</ErrorCampo>
          ) : errores.certificacion ? (
            <ErrorCampo>{errores.certificacion}</ErrorCampo>
          ) : (
            <Texto nivel="pie" tono="secundario">
              Expedida hace menos de <Cifra>30</Cifra> días, a nombre del titular. PDF o foto, máximo <Cifra>10 MB</Cifra>.
            </Texto>
          )}
        </View>

        {errorCert === "titular" ? (
          <View style={estilos.avisoError} accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <Icono nombre="error-circulo" tamano={20} color={claro.error} />
            <View style={{ flex: 1, gap: espacio[2] }}>
              <Texto nivel="cuerpoFuerte" tono="error">
                {natural ? "La cuenta no está a tu nombre." : `La cuenta no está a nombre de ${conPunto(perfil.titular)}`}
              </Texto>
              <Texto>
                {natural
                  ? "La certificación dice que el titular es otra persona. Solo desembolsamos a cuentas a tu nombre."
                  : `La certificación dice que el titular es ${perfil.persona}. Por seguridad, solo desembolsamos a cuentas del titular verificado. Sube la certificación de una cuenta de la empresa.`}
              </Texto>
              <Boton texto="Subir otra certificación" variante="secundario" onPress={abrirCarga} style={{ alignSelf: "flex-start" }} />
            </View>
          </View>
        ) : null}

        <Aviso
          tipo="info"
          texto="Revisamos que la certificación coincida con el titular y el número. Si después cambias de cuenta, te pediremos un código y una certificación nueva."
        />
      </ScrollView>

      <HojaOrigen visible={hojaOrigen} titulo="Sube la certificación" onCerrar={() => setHojaOrigen(false)} onElegir={(o) => void elegirOrigen(o)} />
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
            <Boton texto="Registrar ahora" bloque onPress={() => setHojaDespues(false)} />
            <Boton
              texto="Ir al inicio"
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
        <Texto>Puedes crear tu primera rifa, pero necesitas la cuenta antes de enviarla a revisión.</Texto>
      </Hoja>
      <Hoja
        visible={hojaSalir}
        onCerrar={() => setHojaSalir(false)}
        titulo="¿Sales sin guardar?"
        accion={
          <>
            <Boton texto="Seguir aquí" bloque onPress={() => setHojaSalir(false)} />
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
    const n = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return [...BANCOS].sort((a, b) => a.localeCompare(b, "es")).filter((b) => n(b).includes(n(busca.trim())));
  }, [busca]);
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Elige tu banco" alta>
      <Campo etiqueta="Buscar" placeholder="Busca tu banco" value={busca} onChangeText={setBusca} autoCorrect={false} accesorio={<Icono nombre="buscar" tamano={20} />} />
      {lista.length === 0 ? (
        <Texto tono="secundario">No encontramos ese banco. Revisa cómo lo escribiste.</Texto>
      ) : (
        <View accessibilityRole="radiogroup">
          {lista.map((b) => (
            <Pressable
              key={b}
              onPress={() => onElegir(b)}
              accessibilityRole="radio"
              accessibilityState={{ checked: b === elegido }}
              style={({ pressed }) => [estilos.banco, pressed && { backgroundColor: claro.superficie }]}
            >
              <Texto style={{ flex: 1 }}>{b}</Texto>
              {b === elegido ? <Icono nombre="check" tamano={20} /> : null}
            </Pressable>
          ))}
        </View>
      )}
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  contenido: { paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: espacio[6], gap: espacio[5] },
  fija: {
    minHeight: 64,
    borderRadius: radio.s,
    borderWidth: 1,
    borderColor: claro.linea,
    backgroundColor: claro.superficie,
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[2],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  selector: {
    minHeight: medida.controlAlto,
    borderRadius: radio.s,
    borderWidth: 1,
    borderColor: claro.lineaControl,
    paddingHorizontal: espacio[4],
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
  },
  leyendo: { gap: espacio[2], paddingVertical: espacio[3] },
  riel: { height: 4, borderRadius: 2, backgroundColor: claro.superficie2, overflow: "hidden" },
  avisoError: {
    flexDirection: "row",
    gap: espacio[3],
    padding: espacio[4],
    borderWidth: 2,
    borderColor: claro.error,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    backgroundColor: color.papel,
  },
  banco: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3], borderBottomWidth: 1, borderBottomColor: claro.linea },
});
