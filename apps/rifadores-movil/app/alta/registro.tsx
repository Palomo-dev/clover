/**
 * R2 · Registro, el primero de los tres pasos del alta, repartido en tres pantallas de la misma ruta:
 * 1 correo o celular y a nombre de quién · 2 los datos (con el certificado de Cámara si es empresa) · 3 revisar y aceptar.
 * `?variante=` inicial (por defecto) · juridica · natural · celular · errores · hoja · cargando ·
 * error-red · cuenta-existente · nit-registrado · certificado-vencido · archivo-invalido · sin-marcar
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Platform, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import type { DatosRegistro, TipoPersona } from "@clover/datos-rifadores";
import { mensajeServidor } from "@/datos/errores";
import { useIngresoCelular } from "@/datos/ingresoCelular";
import { useRepositorio } from "@/datos/repositorio";
import { abrirArchivos, abrirCamara, abrirGaleria } from "@/datos/selector";
import { BarraPasos, Boton, Campo, Casilla, Enlace, Fila, Grupo, Pantalla, Segmentado, Texto, TituloGrande } from "@/locales";
import { contenidoParaSubir } from "@/datos/subir";
import { usePermiso } from "@/permisos";
import { espacio } from "@/tema";
import { detalleArchivo, errorArchivo as errorDelArchivo, textoPermitidos, tiposSelector } from "@/flujos/f4/archivos";
import {
  AvisoRed,
  ErrorLinea,
  FilaRadio,
  HojaDocumento,
  HojaOrigen,
  Nota,
  NOTA_AUTORIZACION,
  TarjetaArchivo,
  type IdDocumento,
  type OrigenArchivo,
} from "@/flujos/f4/componentes";
import { useAnclas } from "@/flujos/f4/anclas";
import { cambiarAlta, type ArchivoCargado } from "@/flujos/f4/estado";
import { CORREO_EJEMPLO, EXPEDICION } from "@/flujos/f4/historia";
import {
  erroresDelPaso,
  formatearCedula,
  formatearCelular,
  formatearNit,
  ORDEN_CAMPOS,
  pasoDeCampo,
  validarRegistro,
  type CampoRegistro,
  type FormularioRegistro,
  type PasoRegistro,
} from "@/flujos/f4/validar";

const VACIO: FormularioRegistro = {
  medio: "celular",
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
  medio: "correo",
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

const CERTIFICADO_EJEMPLO: ArchivoCargado = { nombre: "certificado-camara.pdf", expedido: EXPEDICION.certificado, tamano: 430_080 };

function inicial(variante?: string): FormularioRegistro {
  switch (variante) {
    case "juridica":
    case "cargando":
    case "error-red":
    case "cuenta-existente":
    case "nit-registrado":
      return JURIDICA;
    case "sin-marcar":
      return { ...JURIDICA, datos: false };
    case "hoja":
    case "certificado-vencido":
    case "archivo-invalido":
      return { ...JURIDICA, certificado: false };
    case "natural":
      return { ...VACIO, medio: "correo", correo: CORREO_EJEMPLO, tipo: "natural", nombreCompleto: "Andrés Gómez", cedula: "0.000.000.000" };
    case "celular":
      return { ...VACIO, celular: "300 000 0000", tipo: "natural" };
    case "errores":
      return { ...JURIDICA, nit: "900.000.000-1", representante: "", cedulaRepresentante: "10.000", certificado: false };
    default:
      return VACIO;
  }
}

function pasoInicial(variante?: string): PasoRegistro {
  if (variante === "cargando" || variante === "error-red" || variante === "sin-marcar") return 3;
  if (!variante || variante === "inicial" || variante === "celular" || variante === "cuenta-existente") return 1;
  return 2;
}

export default function Registro() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const conCelular = useIngresoCelular();
  const camara = usePermiso("camara");
  const [paso, setPaso] = useState<PasoRegistro>(() => pasoInicial(variante));
  const [escrito, setF] = useState<FormularioRegistro>(() => inicial(variante));
  const f: FormularioRegistro = conCelular ? escrito : { ...escrito, medio: "correo" };
  const [certificado, setCertificado] = useState<ArchivoCargado | null>(() => (inicial(variante).certificado ? CERTIFICADO_EJEMPLO : null));
  const [errores, setErrores] = useState<Partial<Record<CampoRegistro, string>>>(() =>
    variante === "errores" ? erroresDelPaso(inicial("errores"), 2) : variante === "sin-marcar" ? erroresDelPaso(inicial("sin-marcar"), 3) : {},
  );
  /** El archivo elegido no sirve: vencido, de otro tipo o muy pesado. */
  const [errorArchivo, setErrorArchivo] = useState<string | null>(() =>
    variante === "certificado-vencido"
      ? `Expedido el ${EXPEDICION.vencida}. Tiene más de 30 días.`
      : variante === "archivo-invalido"
        ? `No pudimos leerlo. ${textoPermitidos("certificado_camara")}`
        : null,
  );
  const [hoja, setHoja] = useState(variante === "hoja");
  const [documento, setDocumento] = useState<IdDocumento | null>(null);
  const [cargando, setCargando] = useState(variante === "cargando");
  const [errorRed, setErrorRed] = useState(variante === "error-red");
  /** Lo que respondió el servidor y no es de un solo campo. */
  const [motivo, setMotivo] = useState<string | null>(null);
  const [existente, setExistente] = useState(variante === "cuenta-existente");
  const [nitRegistrado, setNitRegistrado] = useState(variante === "nit-registrado");

  const scroll = useRef<ScrollViewInstance>(null);
  const { marcar, y } = useAnclas<CampoRegistro>();
  const refNit = useRef<TextInputInstance>(null);
  const refRep = useRef<TextInputInstance>(null);
  const refCc = useRef<TextInputInstance>(null);
  const refCedula = useRef<TextInputInstance>(null);

  const juridica = f.tipo === "juridica";

  const cambiar = (c: Partial<FormularioRegistro>) => {
    setF((v) => ({ ...v, ...c }));
    // Al corregir un campo, su error se va.
    const tocados = new Set(
      (Object.keys(c) as (keyof FormularioRegistro)[]).map((k) => (k === "correo" || k === "celular" || k === "medio" ? "contacto" : (k as CampoRegistro))),
    );
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !tocados.has(k as CampoRegistro))));
  };

  const irAlPaso = (n: PasoRegistro) => {
    setErrores({});
    setErrorRed(false);
    setMotivo(null);
    setPaso(n);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const volver = () => {
    if (paso > 1) irAlPaso((paso - 1) as PasoRegistro);
    else if (router.canGoBack()) router.back();
    else router.replace("/alta/bienvenida");
  };

  // Android: el botón atrás del sistema vuelve a la pantalla anterior del registro, no se sale.
  useEffect(() => {
    if (paso === 1 || Platform.OS !== "android") return;
    const s = BackHandler.addEventListener("hardwareBackPress", () => {
      setErrores({});
      setPaso((n) => (n > 1 ? ((n - 1) as PasoRegistro) : n));
      return true;
    });
    return () => s.remove();
  }, [paso]);

  /** Ya tiene cuenta: pide el código con lo que escribió. */
  const ingresar = () => {
    const contacto = f.medio === "correo" ? f.correo.trim() : f.celular ? `+57 ${formatearCelular(f.celular)}` : "";
    if (contacto) cambiarAlta({ ingreso: { medio: f.medio, contacto } });
    router.push("/alta/ingresar");
  };

  // Nadie lee el archivo en el celular: la fecha de expedición solo sale en el ejemplo.
  const ponerCertificado = (a: ArchivoCargado) => {
    setCertificado(repo.origen === "ejemplo" ? { ...a, expedido: EXPEDICION.certificado } : a);
    setErrorArchivo(null);
    cambiar({ certificado: true });
  };

  const elegirOrigen = (o: OrigenArchivo) => {
    setHoja(false);
    return elegirDe(o).catch(() => setErrorArchivo("No pudimos abrir tus archivos. Cierra la app e inténtalo de nuevo."));
  };
  const elegirDe = async (o: OrigenArchivo) => {
    if (o === "archivo") {
      const r = await abrirArchivos({ type: tiposSelector("certificado_camara"), copyToCacheDirectory: true });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      const error = errorDelArchivo("certificado_camara", a);
      if (error) return setErrorArchivo(error);
      return ponerCertificado({ nombre: a.name, tamano: a.size, uri: a.uri, tipo: a.mimeType });
    }
    if (o === "fotos") {
      const r = await abrirGaleria({ mediaTypes: ["images"], quality: 0.8 });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      return ponerCertificado({ nombre: a.fileName ?? "certificado.jpg", tamano: a.fileSize, uri: a.uri, tipo: a.mimeType });
    }
    if (camara.estado !== "concedido") {
      router.push("/alta/verificacion/permiso?destino=certificado");
      return;
    }
    const r = await abrirCamara({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled || !r.assets[0]) return;
    ponerCertificado({ nombre: "certificado-camara.jpg", uri: r.assets[0].uri, tipo: r.assets[0].mimeType });
  };

  /** Muestra los errores y sube al primero, en la pantalla donde esté. */
  const mostrarErrores = (e: Partial<Record<CampoRegistro, string>>): boolean => {
    setErrores(e);
    const primero = ORDEN_CAMPOS.find((c) => e[c]);
    if (!primero) return false;
    const destino = pasoDeCampo(primero);
    if (destino !== paso) setPaso(destino);
    scroll.current?.scrollTo({ y: Math.max(0, (destino === paso ? y(primero) : 0) - espacio[4]), animated: true });
    return true;
  };

  const continuar = async () => {
    setErrorRed(false);
    setMotivo(null);
    const e = paso === 3 ? validarRegistro(f) : erroresDelPaso(f, paso);
    if (errorArchivo && juridica && paso !== 1) e.certificado = errorArchivo;
    if (mostrarErrores(e)) return;
    if (paso !== 3) return irAlPaso((paso + 1) as PasoRegistro);

    setCargando(true);
    const contacto = f.medio === "correo" ? f.correo.trim() : `+57 ${formatearCelular(f.celular)}`;
    try {
      const declaraciones = { mayorDeEdad: f.mayor, aceptaTerminos: f.terminos, autorizaDatos: f.datos };
      const persona = juridica
        ? {
            ...declaraciones,
            razonSocial: f.razonSocial.trim(),
            nit: f.nit,
            representante: f.representante.trim(),
            cedulaRepresentante: f.cedulaRepresentante,
            ...(certificado ? { certificado: certificado.nombre } : {}),
            ...(certificado?.uri ? { certificadoArchivo: await contenidoParaSubir({ uri: certificado.uri, nombre: certificado.nombre, tipo: certificado.tipo ?? null }) } : {}),
          }
        : { ...declaraciones, nombre: f.nombreCompleto.trim(), cedula: f.cedula };
      const datos: DatosRegistro = { tipoPersona: f.tipo as TipoPersona, contacto, medio: f.medio, persona };
      // Primero se revisan los datos: si algo no sirve se corrige aquí, sin gastar un código ni perder lo escrito.
      const revision = await repo.revisarRegistro(datos);
      if (!revision.puedeSeguir) {
        const propios: Partial<Record<CampoRegistro, string>> = {};
        for (const c of revision.campos) {
          if (c.campo === "nit") propios.nit = c.mensaje;
          else if (c.campo === "cedula") propios[juridica ? "cedulaRepresentante" : "cedula"] = c.mensaje;
          else if (c.campo === "destino") propios.contacto = c.mensaje;
          else setMotivo(c.mensaje);
        }
        mostrarErrores(propios);
        return;
      }
      const r = await repo.registrar(datos);
      cambiarAlta({
        ingreso: null,
        avisoRegistro: revision.aviso,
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
      // Nunca se dice si el correo ya tiene cuenta: el mensaje es el del servidor.
      const mensaje = mensajeServidor(err);
      if (mensaje) setMotivo(mensaje);
      else setErrorRed(true);
    } finally {
      setCargando(false);
    }
  };

  const yaExiste = f.medio === "correo" ? "Este correo ya tiene una cuenta." : "Este celular ya tiene una cuenta.";
  const boton =
    paso === 1 && existente ? (
      <Boton texto={f.medio === "correo" ? "Ingresar con este correo" : "Ingresar con este celular"} variante="compra" bloque onPress={ingresar} />
    ) : paso === 2 && juridica && nitRegistrado ? (
      <Boton texto="Ingresar con mi cuenta" variante="compra" bloque onPress={ingresar} />
    ) : paso === 2 && juridica && errorArchivo ? (
      <Boton texto={errorArchivo.startsWith("Expedido") ? "Subir uno reciente" : "Subir otro archivo"} variante="compra" bloque onPress={() => setHoja(true)} />
    ) : (
      <Boton
        texto={cargando ? "Enviando código…" : errorRed ? "Reintentar" : "Continuar"}
        variante="compra"
        cargando={cargando}
        bloque
        onPress={() => void continuar()}
      />
    );

  return (
    <Pantalla
      cabecera={{ titulo: "Crear cuenta", atras: volver }}
      bajoCabecera={<BarraPasos actual={1} total={3} nombre="Tu cuenta" derecha={`${paso} de 3`} />}
      scrollProps={{ ref: scroll }}
      accion={boton}
    >
      {paso === 1 ? (
        <>
          <TituloGrande detalle="Te enviamos un código para confirmar que eres tú.">{"Crea tu cuenta\nde rifador"}</TituloGrande>
          <View style={{ gap: 22 }} {...marcar("contacto")}>
            {conCelular ? (
              <Segmentado
                etiqueta="¿Cómo quieres entrar?"
                opciones={[
                  { valor: "celular", texto: "Celular" },
                  { valor: "correo", texto: "Correo" },
                ]}
                valor={f.medio}
                onCambiar={(m) => {
                  setExistente(false);
                  cambiar({ medio: m });
                }}
              />
            ) : null}
            {f.medio === "correo" ? (
              <Campo
                key="correo"
                etiqueta="Correo"
                placeholder="nombre@empresa.com"
                ayuda="Ahí te avisamos de tus ventas y revisiones."
                error={existente ? yaExiste : errores.contacto}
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
              />
            ) : (
              <Campo
                key="celular"
                etiqueta="Celular"
                prefijo="+57"
                placeholder="300 000 0000"
                ayuda="Te llega por SMS."
                error={existente ? yaExiste : errores.contacto}
                value={f.celular}
                onChangeText={(t) => {
                  setExistente(false);
                  cambiar({ celular: formatearCelular(t) });
                }}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                returnKeyType="next"
              />
            )}
          </View>
          <View style={{ gap: 10 }} {...marcar("tipo")}>
            <Texto nivel="h3">¿A nombre de quién vas a rifar?</Texto>
            <View accessibilityRole="radiogroup" accessibilityLabel="¿A nombre de quién vas a rifar?">
              <Grupo>
                <FilaRadio icono="empresa" titulo="Una empresa" detalle="Con NIT y certificado de Cámara" elegida={juridica} onPress={() => cambiar({ tipo: "juridica" })} />
                <FilaRadio icono="perfil" titulo="A mi nombre" detalle="Con tu cédula" elegida={f.tipo === "natural"} onPress={() => cambiar({ tipo: "natural" })} />
              </Grupo>
            </View>
            {errores.tipo ? <ErrorLinea>{errores.tipo}</ErrorLinea> : null}
          </View>
          {existente ? null : <Enlace onPress={ingresar}>¿Ya tienes cuenta? Ingresar</Enlace>}
        </>
      ) : null}

      {paso === 2 && juridica ? (
        <>
          <TituloGrande>{"Los datos de\ntu empresa"}</TituloGrande>
          <View style={{ marginTop: -espacio[2] }} {...marcar("certificado")}>
            {errorArchivo ? (
              <TarjetaArchivo estado="error" titulo="Certificado de existencia" detalle={errorArchivo} accion="Cambiar" onAccion={() => setHoja(true)} />
            ) : certificado ? (
              <TarjetaArchivo estado="lista" titulo="Certificado de existencia" detalle={detalleArchivo(certificado)} accion="Cambiar" onAccion={() => setHoja(true)} />
            ) : errores.certificado ? (
              <TarjetaArchivo estado="falta" titulo="Falta el certificado" detalle={textoPermitidos("certificado_camara")} accion="Subir" onAccion={() => setHoja(true)} />
            ) : (
              <TarjetaArchivo
                estado="vacia"
                titulo="Certificado de existencia"
                detalle={`De la Cámara de Comercio. ${textoPermitidos("certificado_camara")}`}
                onAccion={() => setHoja(true)}
              />
            )}
          </View>
          <View {...marcar("razonSocial")}>
            <Campo
              etiqueta="Razón social"
              error={errores.razonSocial}
              value={f.razonSocial}
              onChangeText={(t) => cambiar({ razonSocial: t })}
              returnKeyType="next"
              onSubmitEditing={() => refNit.current?.focus()}
            />
          </View>
          <View style={{ gap: espacio[3] }} {...marcar("nit")}>
            <Campo
              ref={refNit}
              etiqueta="NIT"
              placeholder="900.000.000-0"
              ayuda="Con el dígito de verificación."
              error={nitRegistrado ? "Este NIT ya tiene una cuenta en Clover." : errores.nit}
              value={f.nit}
              onChangeText={(t) => {
                setNitRegistrado(false);
                cambiar({ nit: formatearNit(t) });
              }}
              keyboardType="number-pad"
              returnKeyType="next"
              onSubmitEditing={() => refRep.current?.focus()}
            />
            {nitRegistrado ? <Enlace onPress={() => router.push("/cuenta/historial")}>Hablar con soporte</Enlace> : null}
          </View>
          <View {...marcar("representante")}>
            <Campo
              ref={refRep}
              etiqueta="Representante legal"
              placeholder="Nombre completo"
              error={errores.representante}
              value={f.representante}
              onChangeText={(t) => cambiar({ representante: t })}
              autoComplete="name"
              returnKeyType="next"
              onSubmitEditing={() => refCc.current?.focus()}
            />
          </View>
          <View {...marcar("cedulaRepresentante")}>
            <Campo
              ref={refCc}
              etiqueta="Cédula del representante"
              error={errores.cedulaRepresentante}
              value={f.cedulaRepresentante}
              onChangeText={(t) => cambiar({ cedulaRepresentante: formatearCedula(t) })}
              keyboardType="number-pad"
              returnKeyType="done"
            />
          </View>
          <Nota>En el paso 2, el representante legal se verifica con su cédula y una selfie. Si no eres tú, ten a esa persona cerca.</Nota>
        </>
      ) : null}

      {paso === 2 && !juridica ? (
        <>
          <TituloGrande detalle="Como aparecen en tu cédula.">Tus datos</TituloGrande>
          <View {...marcar("nombreCompleto")}>
            <Campo
              etiqueta="Nombre completo"
              error={errores.nombreCompleto}
              value={f.nombreCompleto}
              onChangeText={(t) => cambiar({ nombreCompleto: t })}
              autoComplete="name"
              returnKeyType="next"
              onSubmitEditing={() => refCedula.current?.focus()}
            />
          </View>
          <View {...marcar("cedula")}>
            <Campo
              ref={refCedula}
              etiqueta="Número de cédula"
              ayuda="La verificamos en el paso 2."
              error={errores.cedula}
              value={f.cedula}
              onChangeText={(t) => cambiar({ cedula: formatearCedula(t) })}
              keyboardType="number-pad"
              returnKeyType="done"
            />
          </View>
        </>
      ) : null}

      {paso === 3 ? (
        <>
          <TituloGrande>Revisa y acepta</TituloGrande>
          {errorRed ? <AvisoRed>No pudimos enviar el código. Tus datos siguen aquí.</AvisoRed> : null}
          {motivo ? <ErrorLinea>{motivo}</ErrorLinea> : null}
          <Grupo>
            <Fila
              icono="mensajes"
              titulo={f.medio === "correo" ? "Correo" : "Celular"}
              // Si el correo no cabe, que parta después de la arroba.
              detalle={f.medio === "correo" ? f.correo.trim().replace("@", "@\u200b") : `+57 ${f.celular}`}
              derecha={
                <Enlace enFila etiqueta={f.medio === "correo" ? "Cambiar el correo" : "Cambiar el celular"} onPress={() => irAlPaso(1)}>
                  Cambiar
                </Enlace>
              }
            />
            <Fila
              icono={juridica ? "empresa" : "perfil"}
              titulo={(juridica ? f.razonSocial : f.nombreCompleto).trim()}
              detalle={juridica ? `NIT ${f.nit}` : `C.C. ${f.cedula}`}
              derecha={
                <Enlace enFila etiqueta="Cambiar tus datos" onPress={() => irAlPaso(2)}>
                  Cambiar
                </Enlace>
              }
            />
          </Grupo>
          <View style={{ gap: espacio[2] }}>
            <Declaracion
              marcada={f.mayor}
              onCambiar={(v) => cambiar({ mayor: v })}
              texto={juridica ? "Tengo más de 18 años y poder para actuar por la empresa." : "Tengo más de 18 años."}
            />
            <Declaracion
              marcada={f.terminos}
              onCambiar={(v) => cambiar({ terminos: v })}
              texto="Acepto los Términos y condiciones para rifadores."
              enlace="Leer los términos"
              onLeer={() => setDocumento("terminos")}
            />
            <Declaracion
              marcada={f.datos}
              onCambiar={(v) => cambiar({ datos: v })}
              texto="Acepto la Política de tratamiento de datos."
              enlace="Leer la política"
              onLeer={() => setDocumento("datos")}
            />
          </View>
          {errores.mayor || errores.terminos || errores.datos ? (
            <ErrorLinea>{(errores.mayor ?? errores.terminos ?? errores.datos) as string}</ErrorLinea>
          ) : (
            <Nota>{NOTA_AUTORIZACION}</Nota>
          )}
        </>
      ) : null}

      <HojaOrigen
        visible={hoja}
        titulo="Sube el certificado"
        proposito="certificado_camara"
        detalle="De la Cámara de Comercio, expedido hace menos de 30 días."
        onCerrar={() => setHoja(false)}
        onElegir={(o) => void elegirOrigen(o)}
      />
      <HojaDocumento cual={documento} onCerrar={() => setDocumento(null)} />
    </Pantalla>
  );
}

/** Casilla con el enlace del documento debajo, alineado con el texto. */
function Declaracion({ marcada, onCambiar, texto, enlace, onLeer }: { marcada: boolean; onCambiar: (v: boolean) => void; texto: string; enlace?: string; onLeer?: () => void }) {
  return (
    <View>
      <Casilla marcada={marcada} onCambiar={onCambiar} etiqueta={texto}>
        {texto}
      </Casilla>
      {enlace && onLeer ? (
        <View style={{ paddingLeft: 36, paddingBottom: espacio[2] }}>
          <Enlace onPress={onLeer}>{enlace}</Enlace>
        </View>
      ) : null}
    </View>
  );
}
