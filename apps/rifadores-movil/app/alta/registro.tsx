/**
 * R2 · Registro: correo o celular, persona natural o jurídica, datos según el tipo,
 * certificado de Cámara de Comercio (hoja «Sube el certificado») y las tres declaraciones.
 * `?variante=` inicial (por defecto) · juridica · natural · celular · errores · hoja · cargando ·
 * error-red · cuenta-existente · nit-registrado · certificado-vencido · archivo-invalido
 */
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { ErrorRepositorio, type TipoPersona } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Campo, Casilla, Cifra, Pantalla, Segmentado, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { espacio, margen } from "@/tema";
import {
  ArchivoFila,
  Avance,
  Enlace,
  EnlaceEnLinea,
  ErrorCampo,
  HojaDocumento,
  HojaOrigen,
  OpcionRadio,
  PieConEnlace,
  ZonaCarga,
  type OrigenArchivo,
} from "@/flujos/f4/componentes";
import { errorArchivo as errorDelArchivo, soloPdf, textoPermitidos, tiposSelector } from "@/flujos/f4/archivos";
import { cambiarAlta, type ArchivoCargado } from "@/flujos/f4/estado";
import { CORREO_EJEMPLO, EXPEDICION } from "@/flujos/f4/historia";
import { reiniciarPila } from "@/flujos/f4/navegar";
import {
  formatearCedula,
  formatearCelular,
  formatearNit,
  ORDEN_CAMPOS,
  validarRegistro,
  type CampoRegistro,
  type FormularioRegistro,
} from "@/flujos/f4/validar";


const VACIO: FormularioRegistro = {
  medio: "correo",
  correo: "",
  celular: "",
  tipo: null,
  razonSocial: "",
  nit: "",
  representante: "",
  cedulaRepresentante: "",
  nombreCompleto: "",
  cedula: "",
  certificado: false,
  mayor: false,
  terminos: false,
  datos: false,
};

const JURIDICA: FormularioRegistro = {
  ...VACIO,
  correo: CORREO_EJEMPLO,
  tipo: "juridica",
  razonSocial: "Motos del Valle S.A.S.",
  nit: "900.000.000-0",
  representante: "Andrés Gómez",
  cedulaRepresentante: "0.000.000.000",
  certificado: true,
  mayor: true,
  terminos: true,
  datos: true,
};

const CERTIFICADO_EJEMPLO: ArchivoCargado = { nombre: "certificado-camara.pdf", expedido: EXPEDICION.certificado };

function inicial(variante?: string): FormularioRegistro {
  switch (variante) {
    case "juridica":
    case "cargando":
    case "error-red":
    case "cuenta-existente":
    case "nit-registrado":
      return JURIDICA;
    case "hoja":
    case "certificado-vencido":
    case "archivo-invalido":
      return { ...JURIDICA, certificado: false };
    case "natural":
      return { ...VACIO, correo: CORREO_EJEMPLO, tipo: "natural", nombreCompleto: "Andrés Gómez", cedula: "0.000.000.000" };
    case "celular":
      return { ...VACIO, medio: "celular", celular: "300 000 0000" };
    case "errores":
      return { ...VACIO, correo: "andres.gomez@ejemplo" };
    default:
      return VACIO;
  }
}

export default function Registro() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const { setAltaHecha } = useApp();
  const camara = usePermiso("camara");
  const [f, setF] = useState<FormularioRegistro>(() => inicial(variante));
  const [certificado, setCertificado] = useState<ArchivoCargado | null>(() =>
    inicial(variante).certificado ? CERTIFICADO_EJEMPLO : null,
  );
  const [errores, setErrores] = useState<Partial<Record<CampoRegistro, string>>>(() =>
    variante === "errores" ? validarRegistro(inicial("errores")) : {},
  );
  const [errorArchivo, setErrorArchivo] = useState<string | null>(() =>
    variante === "certificado-vencido"
      ? `Este certificado es del ${EXPEDICION.vencida}. Necesitamos uno de los últimos 30 días.`
      : variante === "archivo-invalido"
        ? `Sube otro archivo. ${textoPermitidos("certificado_camara")}`
        : null,
  );
  const [hoja, setHoja] = useState(variante === "hoja");
  const [documento, setDocumento] = useState<string | null>(null);
  const [cargando, setCargando] = useState(variante === "cargando");
  const [errorRed, setErrorRed] = useState(variante === "error-red");
  const [existente, setExistente] = useState(variante === "cuenta-existente");
  const [nitRegistrado, setNitRegistrado] = useState(variante === "nit-registrado");
  const [linea, setLinea] = useState(false);

  const scroll = useRef<ScrollViewInstance>(null);
  // Posición de cada campo en el desplazable, para subir al primer error.
  const [posiciones, setPosiciones] = useState<Partial<Record<CampoRegistro, number>>>({});
  const medir = (campos: CampoRegistro[], y: number) =>
    setPosiciones((p) => (campos.every((c) => p[c] === y) ? p : { ...p, ...Object.fromEntries(campos.map((c) => [c, y])) }));
  const refNit = useRef<TextInputInstance>(null);
  const refRep = useRef<TextInputInstance>(null);
  const refCc = useRef<TextInputInstance>(null);
  const refCedula = useRef<TextInputInstance>(null);

  const cambiar = (c: Partial<FormularioRegistro>) => {
    setF((v) => ({ ...v, ...c }));
    // Al corregir un campo, su error se va.
    const tocados = new Set(
      (Object.keys(c) as (keyof FormularioRegistro)[]).map((k) =>
        k === "correo" || k === "celular" || k === "medio" ? "contacto" : (k as CampoRegistro),
      ),
    );
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !tocados.has(k as CampoRegistro))));
  };
  const marcar = (campo: CampoRegistro) => ({
    onLayout: (e: { nativeEvent: { layout: { y: number } } }) => {
      medir([campo], e.nativeEvent.layout.y);
    },
  });

  const ingresar = () => {
    setAltaHecha(true);
    reiniciarPila("/inicio");
  };

  const ponerCertificado = (a: ArchivoCargado) => {
    setCertificado(a);
    setErrorArchivo(null);
    cambiar({ certificado: true });
  };

  // Coljuegos (A-13): si el certificado solo admite PDF, se va directo al selector de archivos (sin fotos ni cámara).
  const abrirCarga = () => (soloPdf("certificado_camara") ? void elegirOrigen("archivo") : setHoja(true));

  const elegirOrigen = async (o: OrigenArchivo) => {
    setHoja(false);
    if (o === "archivo") {
      const r = await DocumentPicker.getDocumentAsync({ type: tiposSelector("certificado_camara"), copyToCacheDirectory: true });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      const error = errorDelArchivo("certificado_camara", a);
      if (error) return setErrorArchivo(error);
      // La lectura del certificado (fecha de expedición) es simulada.
      return ponerCertificado({ nombre: a.name, expedido: EXPEDICION.certificado, uri: a.uri });
    }
    if (o === "fotos") {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      return ponerCertificado({ nombre: a.fileName ?? "certificado.jpg", expedido: EXPEDICION.certificado, uri: a.uri });
    }
    if (camara.estado !== "concedido") {
      router.push("/alta/verificacion/permiso?destino=certificado");
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled || !r.assets[0]) return;
    ponerCertificado({ nombre: "certificado-camara.jpg", expedido: EXPEDICION.certificado, uri: r.assets[0].uri });
  };

  const continuar = async () => {
    setErrorRed(false);
    const e = validarRegistro(f);
    if (errorArchivo && f.tipo === "juridica") e.certificado = errorArchivo;
    setErrores(e);
    const primero = ORDEN_CAMPOS.find((c) => e[c]);
    if (primero) {
      const y = posiciones[primero];
      scroll.current?.scrollTo({ y: Math.max(0, (y ?? 0) - espacio[4]), animated: true });
      return;
    }
    if (existente || nitRegistrado) return;
    setCargando(true);
    const contacto = f.medio === "correo" ? f.correo.trim() : `+57 ${formatearCelular(f.celular)}`;
    try {
      const juridica = f.tipo === "juridica";
      const declaraciones = { mayorDeEdad: f.mayor, aceptaTerminos: f.terminos, autorizaDatos: f.datos };
      const persona = juridica
        ? {
            ...declaraciones,
            razonSocial: f.razonSocial.trim(),
            nit: f.nit,
            representante: f.representante.trim(),
            cedulaRepresentante: f.cedulaRepresentante,
            ...(certificado ? { certificado: certificado.nombre } : {}),
          }
        : { ...declaraciones, nombre: f.nombreCompleto.trim(), cedula: f.cedula };
      const r = await repo.registrar({ tipoPersona: f.tipo as TipoPersona, contacto, medio: f.medio, persona });
      cambiarAlta({
        registro: {
          medio: f.medio,
          contacto,
          tipoPersona: f.tipo as TipoPersona,
          nombre: juridica ? f.razonSocial.trim() : f.nombreCompleto.trim(),
          nit: juridica ? f.nit : undefined,
          representante: juridica ? f.representante.trim() : undefined,
          cedula: juridica ? f.cedulaRepresentante : f.cedula,
          certificado: juridica ? (certificado ?? undefined) : undefined,
        },
      });
      router.push(`/alta/codigo?reenviar=${r.segundosParaReenviar}`);
    } catch (err) {
      if (err instanceof ErrorRepositorio && err.codigo === "invalido") setExistente(true);
      else setErrorRed(true);
    } finally {
      setCargando(false);
    }
  };

  const juridica = f.tipo === "juridica";
  const errorContacto = errores.contacto;

  return (
    <Pantalla
      cabecera={{ titulo: "Crear cuenta", linea }}
      fija
      accion={
        <>
          {errorRed ? (
            <View accessibilityLiveRegion="polite">
              <Aviso tipo="alerta" texto="No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo." />
            </View>
          ) : null}
          <Boton texto={cargando ? "Enviando código…" : "Continuar"} cargando={cargando} bloque onPress={() => void continuar()} />
          <PieConEnlace antes="¿Ya tienes cuenta?" enlace="Ingresar" onPress={ingresar} />
        </>
      }
    >
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: espacio[6], gap: espacio[5] }}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => setLinea(e.nativeEvent.contentOffset.y > 4)}
      >
        <Avance paso={1} />
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h2">Crea tu cuenta de rifador</Texto>
          <Texto tono="secundario">Te enviamos un código para confirmar que eres tú. No necesitas contraseña.</Texto>
        </View>

        <View style={{ gap: espacio[3] }} {...marcar("contacto")}>
          <Texto nivel="cuerpoFuerte">¿Cómo quieres entrar?</Texto>
          <Segmentado
            etiqueta="¿Cómo quieres entrar?"
            opciones={[
              { valor: "correo", texto: "Correo" },
              { valor: "celular", texto: "Celular" },
            ]}
            valor={f.medio}
            onCambiar={(m) => {
              setExistente(false);
              cambiar({ medio: m });
            }}
          />
          {f.medio === "correo" ? (
            <Campo
              etiqueta="Correo electrónico"
              placeholder="nombre@empresa.com"
              ayuda="Aquí te llega el código y los avisos de tus rifas."
              error={errorContacto}
              value={f.correo}
              onChangeText={(t) => {
                setExistente(false);
                cambiar({ correo: t });
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              editable={!cargando}
            />
          ) : (
            <Campo
              etiqueta="Número de celular"
              prefijo="+57"
              mono
              placeholder="300 000 0000"
              ayuda="Te enviamos el código por SMS."
              error={errorContacto}
              value={f.celular}
              onChangeText={(t) => {
                setExistente(false);
                cambiar({ celular: formatearCelular(t) });
              }}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              returnKeyType="next"
              editable={!cargando}
            />
          )}
          {existente ? (
            <Aviso tipo="error">
              <Texto>{f.medio === "correo" ? "Ya hay una cuenta con este correo." : "Ya hay una cuenta con este celular."}</Texto>
              <Enlace texto="Ingresar" onPress={ingresar} />
            </Aviso>
          ) : null}
        </View>

        <View style={{ gap: espacio[3] }} {...marcar("tipo")}>
          <Texto nivel="cuerpoFuerte">¿A nombre de quién vas a rifar?</Texto>
          <View style={{ gap: espacio[2] }} accessibilityRole="radiogroup">
            <OpcionRadio
              titulo="Persona natural"
              texto="Las rifas van a tu nombre, con tu cédula."
              elegida={f.tipo === "natural"}
              error={Boolean(errores.tipo)}
              onPress={() => cambiar({ tipo: "natural" })}
            />
            <OpcionRadio
              titulo="Persona jurídica"
              texto="Las rifas van a nombre de tu empresa, con NIT y representante legal."
              elegida={juridica}
              error={Boolean(errores.tipo)}
              onPress={() => cambiar({ tipo: "juridica" })}
            />
          </View>
          {errores.tipo ? <ErrorCampo>{errores.tipo}</ErrorCampo> : null}
        </View>

        {juridica ? (
          <>
            <View {...marcar("razonSocial")}>
              <Campo
                etiqueta="Razón social"
                ayuda="Tal como aparece en la Cámara de Comercio."
                error={errores.razonSocial}
                value={f.razonSocial}
                onChangeText={(t) => cambiar({ razonSocial: t })}
                returnKeyType="next"
                onSubmitEditing={() => refNit.current?.focus()}
                editable={!cargando}
              />
            </View>
            <View style={{ gap: espacio[3] }} {...marcar("nit")}>
              <Campo
                ref={refNit}
                etiqueta="NIT"
                mono
                ayuda="Con el dígito de verificación."
                error={errores.nit}
                value={f.nit}
                onChangeText={(t) => {
                  setNitRegistrado(false);
                  cambiar({ nit: formatearNit(t) });
                }}
                keyboardType="number-pad"
                returnKeyType="next"
                onSubmitEditing={() => refRep.current?.focus()}
                editable={!cargando}
              />
              {nitRegistrado ? (
                <Aviso tipo="error">
                  <Texto>Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos.</Texto>
                  <Enlace texto="Hablar con soporte" onPress={() => router.push("/cuenta/historial")} />
                </Aviso>
              ) : null}
            </View>
            <View {...marcar("representante")}>
              <Campo
                ref={refRep}
                etiqueta="Nombre del representante legal"
                error={errores.representante}
                value={f.representante}
                onChangeText={(t) => cambiar({ representante: t })}
                autoComplete="name"
                returnKeyType="next"
                onSubmitEditing={() => refCc.current?.focus()}
                editable={!cargando}
              />
            </View>
            <View {...marcar("cedulaRepresentante")}>
              <Campo
                ref={refCc}
                etiqueta="Cédula del representante legal"
                mono
                error={errores.cedulaRepresentante}
                value={f.cedulaRepresentante}
                onChangeText={(t) => cambiar({ cedulaRepresentante: formatearCedula(t) })}
                keyboardType="number-pad"
                returnKeyType="done"
                editable={!cargando}
              />
            </View>
            <View style={{ gap: espacio[2] }} {...marcar("certificado")}>
              <Texto nivel="pie">Certificado de existencia y representación legal</Texto>
              {certificado ? (
                <ArchivoFila
                  nombre={certificado.nombre}
                  detalle={`Expedido ${certificado.expedido}`}
                  onCambiar={abrirCarga}
                  error={Boolean(errorArchivo)}
                />
              ) : (
                <ZonaCarga boton="Subir archivo" onPress={abrirCarga} error={Boolean(errores.certificado || errorArchivo)} />
              )}
              {errorArchivo || errores.certificado ? (
                <ErrorCampo>{errorArchivo ?? errores.certificado}</ErrorCampo>
              ) : (
                <Texto nivel="pie" tono="secundario">
                  De la Cámara de Comercio, expedido hace menos de <Cifra>30</Cifra> días. {textoPermitidos("certificado_camara")}
                </Texto>
              )}
            </View>
            <Aviso tipo="info">
              <Texto>
                En el paso <Cifra>2</Cifra>, el representante legal se verifica con su cédula y una selfie. Si no eres tú, ten a esa
                persona cerca.
              </Texto>
            </Aviso>
          </>
        ) : null}

        {f.tipo === "natural" ? (
          <>
            <View {...marcar("nombreCompleto")}>
              <Campo
                etiqueta="Nombre completo"
                ayuda="Como aparece en tu cédula."
                error={errores.nombreCompleto}
                value={f.nombreCompleto}
                onChangeText={(t) => cambiar({ nombreCompleto: t })}
                autoComplete="name"
                returnKeyType="next"
                onSubmitEditing={() => refCedula.current?.focus()}
                editable={!cargando}
              />
            </View>
            <View {...marcar("cedula")}>
              <Campo
                ref={refCedula}
                etiqueta="Número de cédula"
                mono
                error={errores.cedula}
                value={f.cedula}
                onChangeText={(t) => cambiar({ cedula: formatearCedula(t) })}
                keyboardType="number-pad"
                returnKeyType="done"
                editable={!cargando}
              />
            </View>
          </>
        ) : null}

        <View
          onLayout={(e) => {
            medir(["mayor", "terminos", "datos"], e.nativeEvent.layout.y);
          }}
        >
          <View>
            <Casilla
              marcada={f.mayor}
              onCambiar={(v) => cambiar({ mayor: v })}
              etiqueta={juridica ? "Soy mayor de 18 años y puedo actuar en nombre de esta empresa." : "Soy mayor de 18 años."}
            >
              <Texto>
                Soy mayor de <Cifra>18</Cifra> años{juridica ? " y puedo actuar en nombre de esta empresa." : "."}
              </Texto>
            </Casilla>
            {errores.mayor ? <ErrorCasilla texto={errores.mayor} /> : null}
          </View>
          <View>
            <Casilla marcada={f.terminos} onCambiar={(v) => cambiar({ terminos: v })} etiqueta="Acepto los Términos y condiciones para rifadores.">
              <Texto>
                Acepto los{" "}
                <EnlaceEnLinea onPress={() => setDocumento("Términos y condiciones para rifadores")}>Términos y condiciones para rifadores</EnlaceEnLinea>.
              </Texto>
            </Casilla>
            {errores.terminos ? <ErrorCasilla texto={errores.terminos} /> : null}
          </View>
          <View>
            <Casilla
              marcada={f.datos}
              onCambiar={(v) => cambiar({ datos: v })}
              etiqueta="Autorizo el tratamiento de mis datos personales según la Política de tratamiento de datos."
            >
              <Texto>
                Autorizo el tratamiento de mis datos personales según la{" "}
                <EnlaceEnLinea onPress={() => setDocumento("Política de tratamiento de datos")}>Política de tratamiento de datos</EnlaceEnLinea>.
              </Texto>
            </Casilla>
            {errores.datos ? <ErrorCasilla texto={errores.datos} /> : null}
          </View>
        </View>
      </ScrollView>

      <HojaOrigen visible={hoja} titulo="Sube el certificado" onCerrar={() => setHoja(false)} onElegir={(o) => void elegirOrigen(o)} />
      <HojaDocumento titulo={documento ?? ""} visible={documento !== null} onCerrar={() => setDocumento(null)} />
    </Pantalla>
  );
}

function ErrorCasilla({ texto }: { texto: string }) {
  const partes = texto.split("18");
  return (
    <View style={{ paddingLeft: 36, marginTop: -espacio[2], marginBottom: espacio[2] }}>
      <ErrorCampo>
        {partes.length > 1 ? (
          <>
            {partes[0]}
            <Cifra>18</Cifra>
            {partes[1]}
          </>
        ) : (
          texto
        )}
      </ErrorCampo>
    </View>
  );
}
