/**
 * Registro del jugador (tableros Registro, RegistroRevisar y RegistroMenor). Se hace una vez, antes de la primera
 * compra: se lee la cédula con la cámara o de una foto, o se escriben los datos, y la persona confirma. Nada queda
 * guardado sin esa confirmación. Cada 12 meses se pregunta si siguen igual.
 * Rutas: `/compra/[reserva]/registro` (sigue al pago) y `/registro` (desde «Cuenta y soporte»).
 */
import {
  camposPorRevisar,
  datosDesdeLectura,
  documentoQueVence,
  falloDeFoto,
  edadEn,
  ErrorDatos,
  GENEROS,
  limpiarCelular,
  lugarDe,
  REVISA_TU_EDAD,
  segundosRestantes,
  temporizador,
  textoMunicipio,
  TIPOS_IDENTIFICACION,
  validarDatosJugador,
  type BorradorJugador,
  type Comprador,
  type DatosJugador,
  type EstadoRegistro,
  type FalloFoto,
  type Lugar,
  type Municipio,
} from "@clover/datos-compradores";
import { Bloque, Buscador, Campo as CampoBase, esperarCapas, Icono as IconoBase, Selector } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, View, type ScrollView } from "react-native";
import { imagenDe } from "@/datos/imagen";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, BarraPasos, Boton, Cabecera, CajaIcono, Campo, Datos, Desplazable, Enlace, ErrorCarga, Esqueleto, Hoja, Icono, Pantalla, PieFijo, Seccion, Tarjeta, Texto, TituloGrande, useAtrasAndroid, useTema } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { abrirAjustesTelefono, PermisoPrevio, usePermiso } from "@/permisos/permisos";
import { color, espacio, margen, radio } from "@/tema";
import { Aparte, Centrado, Fallo, FilaRadio, MarcoCuenta } from "../cuenta/piezas";
import { compra } from "../f1/comun/compra";
import { SimboloGirando, TemporizadorReserva, useReloj } from "../f1/comun/piezas";
import { errorArchivo, type ArchivoElegido } from "../f2/comun/HojaArchivo";
import { conBarras, datosDe, formularioDe, porRevisarDe, visibleDe, type CampoFecha, type Formulario } from "./registro-datos";
import { ubicacionConLimite } from "./ubicacion";
import { VisorCedula } from "../f2/comun/VisorCedula";
import { abrirGaleria } from "@/datos/selector";

type Vista = "en-uso" | "elegir" | "escaner" | "respaldo" | "revisando" | "leyendo" | "ilegible" | "revisar" | "menor" | "siguen";
type Errores = Record<string, string>;

/** Lo que va lleno, solo en memoria: si se vence la reserva o se cierra la sesión, no hay que empezar de cero. */
let aMedias: { de: string; datos: BorradorJugador; escrito: Formulario; revisar: string[]; leido: boolean } | null = null;
export const olvidarRegistroAMedias = () => {
  aMedias = null;
};

const ORDEN = ["tipoIdentificacion", "numeroIdentificacion", "vencimientoDocumento", "fechaExpedicion", "lugarExpedicion", "nombres", "apellidos", "fechaNacimiento", "lugarNacimiento", "genero", "municipio", "direccion", "correo", "celular"];

const deLaCuenta = (c: Comprador): BorradorJugador => ({
  tipoIdentificacion: "CC",
  ...(c.correo ? { correo: c.correo } : {}),
  ...(c.celular ? { celular: c.celular } : {}),
});

export default function PantallaRegistro() {
  const { reserva } = useLocalSearchParams<{ reserva?: string }>();
  const { sesion } = useApp();
  const carga = useCarga(
    async (r) => {
      const [estado, enCompra] = await Promise.all([r.estadoRegistro(), reserva ? r.reserva(reserva) : null]);
      const parametros = await r.parametros().catch(() => null);
      return { estado, reserva: enCompra, plazo: parametros?.textos.actualizacionJugador };
    },
    [reserva, sesion?.id],
  );
  const vencida = carga.estado === "error" && carga.error instanceof ErrorDatos && carga.error.codigo === "reserva_vencida";
  useEffect(() => {
    if (vencida && reserva) router.replace(`/compra/${reserva}/fallo?motivo=vencida`);
  }, [vencida, reserva]);

  if (carga.estado !== "listo" || !sesion)
    return (
      <Pantalla>
        <Cabecera titulo="Tus datos" onAtras={() => volverAtras("/perfil/cuenta")} />
        {carga.estado === "error" && !vencida ? (
          <ErrorCarga onReintentar={carga.reintentar} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando tus datos">
            <Esqueleto alto={40} />
            <Esqueleto alto={200} />
            <Esqueleto alto={56} />
          </View>
        )}
      </Pantalla>
    );
  return <Registro estado={carga.datos.estado} sesion={sesion} reserva={carga.datos.reserva} plazo={carga.datos.plazo} />;
}

function Registro({ estado, sesion, reserva, plazo }: { estado: EstadoRegistro; sesion: Comprador; reserva: { id: string; numeros: string[]; vence: string } | null; plazo?: string }) {
  const repo = useRepositorio();
  const { avisar, setSesion } = useApp();
  const ahora = useReloj();
  const guardados = estado.completo ? estado.datos : undefined;
  const previo = !guardados && aMedias?.de === sesion.id ? aMedias : null;
  const [vista, setVista] = useState<Vista>(guardados ? (estado.requiereConfirmacion ? "siguen" : "revisar") : previo ? "revisar" : "elegir");
  const [datos, setDatos] = useState<BorradorJugador>(() => guardados ?? previo?.datos ?? deLaCuenta(sesion));
  const [escrito, setEscrito] = useState<Formulario>(() => previo?.escrito ?? formularioDe(guardados ?? { primerNombre: sesion.nombre, primerApellido: sesion.apellido }));
  const [revisar, setRevisar] = useState<string[]>(previo?.revisar ?? []);
  const [leido, setLeido] = useState(previo?.leido ?? false);
  const [errores, setErrores] = useState<Errores>({});
  const [fallo, setFallo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** La foto del frente, ya revisada en el servidor. */
  const [frente, setFrente] = useState<string | null>(null);
  /** Las dos fotos sirven y solo falta leerlas: si se cae la conexión no hay que tomarlas otra vez. */
  const [porLeer, setPorLeer] = useState<[string, string] | null>(null);
  const [falloFoto, setFalloFoto] = useState<FalloFoto | null>(null);
  const [previaCamara, setPreviaCamara] = useState(false);
  const [sinPermiso, setSinPermiso] = useState<"camara" | "fotos" | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [buscando, setBuscando] = useState<"municipio" | "lugarExpedicion" | "lugarNacimiento" | null>(null);
  const [propuesto, setPropuesto] = useState<string | null>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const alturas = useRef<Record<string, number>>({});
  const fechaAvisada = useRef<string | null>(null);
  const ubicacion = usePermiso("ubicacion");
  const camara = usePermiso("camara");

  const llenando = vista === "revisar" && !guardados;
  useEffect(() => {
    if (llenando) aMedias = { de: sesion.id, datos, escrito, revisar, leido };
  }, [llenando, sesion.id, datos, escrito, revisar, leido]);

  /* El municipio se propone solo si ya dio el permiso; la persona lo puede cambiar. */
  const sinMunicipio = !datos.municipio;
  useEffect(() => {
    if (!sinMunicipio || ubicacion.estado !== "concedido") return;
    let vigente = true;
    ubicacionConLimite(10_000)
      .then((u) => (u ? repo.municipioPorUbicacion(u) : null))
      .then((m) => {
        if (!vigente || !m) return;
        setPropuesto(m.codigoDane);
        setDatos((d) => (d.municipio ? d : { ...d, municipio: m }));
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [sinMunicipio, ubicacion.estado, repo]);

  const segundos = reserva ? segundosRestantes(reserva.vence, ahora) : null;
  useEffect(() => {
    if (reserva && segundos === 0 && vista !== "menor") router.replace(`/compra/${reserva.id}/fallo?motivo=vencida`);
  }, [reserva, segundos, vista]);

  const irAMenor = () => {
    olvidarRegistroAMedias();
    setVista("menor");
    if (!reserva) return;
    compra.setEnCurso(null);
    void repo.liberarReserva(reserva.id).catch(() => undefined);
  };

  const cerrarEscaner = () => setVista(frente ? "respaldo" : "elegir");
  const atras = () => {
    setFallo(null);
    if (vista === "escaner") return cerrarEscaner();
    if (vista === "respaldo" || vista === "ilegible" || (vista === "revisar" && !guardados)) return setVista("elegir");
    if (vista === "revisar" && estado.requiereConfirmacion) return setVista("siguen");
    if (reserva) router.navigate(`/rifa/${compra.enCurso()?.rifaId ?? ""}`);
    else volverAtras("/perfil/cuenta");
  };
  useAtrasAndroid(() => {
    if (vista === "leyendo" || vista === "revisando" || ocupado) return true;
    if (vista === "menor") router.navigate("/descubrir");
    else atras();
    return true;
  });

  /* --- Leer la cédula --- */
  const lado = frente ? "respaldo" : "frente";
  const revisarFoto = async (uri: string, tipo?: string | null) => repo.revisarCedula(lado, await imagenDe(uri, `cedula-${lado}.jpg`, tipo ?? undefined), "registro");
  const alFallar = (e: unknown) => {
    setFalloFoto(falloDeFoto(e));
    setVista("ilegible");
  };
  const leer = async (a: string, b: string) => {
    setVista("leyendo");
    try {
      const lectura = await repo.leerDocumento({ frente: a, reverso: b });
      const { correo, celular, municipio, direccion } = datos;
      const leidos = datosDesdeLectura(lectura, { correo, celular, municipio, direccion });
      const dudas = camposPorRevisar(lectura);
      setDatos(leidos);
      setEscrito(formularioDe(leidos));
      setRevisar(porRevisarDe(dudas));
      setLeido(true);
      setErrores({});
      setVista("revisar");
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === "menor_de_edad") return irAMenor();
      /* Cuando no se puede leer, el servidor borra las dos fotos: se empieza por el frente. */
      const sinConexion = falloDeFoto(e).motivo === "conexion";
      setPorLeer(sinConexion ? [a, b] : null);
      if (!sinConexion) setFrente(null);
      alFallar(e);
    }
  };
  /** Una foto que ya pasó la revisión: del frente se sigue con el respaldo. */
  const alServir = (referencia: string) => {
    if (frente) return void leer(frente, referencia);
    setFrente(referencia);
  };
  const elegirFoto = async (): Promise<ArchivoElegido | null> => {
    setErrorFoto(null);
    setSinPermiso(null);
    try {
      const r = await abrirGaleria({ mediaTypes: ["images"], quality: 0.8 });
      const foto = r.canceled ? undefined : r.assets[0];
      if (!foto) return null;
      const error = errorArchivo(foto, { formato: "Sube una foto en JPG o PNG.", peso: "Sube una foto de 10 MB o menos." });
      if (!error) return foto;
      setErrorFoto(error);
    } catch {
      setSinPermiso("fotos");
    }
    if (vista === "escaner") cerrarEscaner();
    return null;
  };
  /** «Subir una foto», sin pasar por la cámara. */
  const subirFoto = async () => {
    const foto = await elegirFoto();
    if (!foto) return;
    setVista("revisando");
    try {
      const referencia = await revisarFoto(foto.uri, foto.mimeType);
      if (!frente) setVista("respaldo");
      alServir(referencia);
    } catch (e) {
      alFallar(e);
    }
  };
  const abrirEscaner = () => {
    setErrorFoto(null);
    setSinPermiso(null);
    setFallo(null);
    // Con el frente listo se sigue por el respaldo; desde el principio, por el frente.
    if (vista === "elegir") setFrente(null);
    setPorLeer(null);
    setVista("escaner");
  };
  const escanear = () => {
    if (camara.estado === "concedido") return abrirEscaner();
    if (camara.estado === "negado" || camara.estado === "bloqueado") return setSinPermiso("camara");
    setPreviaCamara(true);
  };
  const permitirCamara = async () => {
    const nuevo = await camara.solicitar();
    setPreviaCamara(false);
    if (nuevo !== "concedido") return setSinPermiso("camara");
    await esperarCapas();
    abrirEscaner();
  };
  const aMano = () => {
    setFallo(null);
    setVista("revisar");
  };

  /* --- Guardar --- */
  const limpiar = (campo: string) => {
    setRevisar((r) => r.filter((x) => x !== campo));
    setErrores((e) => (campo in e ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== campo)) : e));
  };
  const poner = <K extends keyof DatosJugador>(campo: K, valor: DatosJugador[K] | undefined) => {
    setDatos((d) => ({ ...d, [campo]: valor }));
    limpiar(campo);
  };
  const ponerFecha = (campo: CampoFecha, texto: string) => {
    setEscrito((f) => ({ ...f, fechas: { ...f.fechas, [campo]: conBarras(texto) } }));
    limpiar(campo);
  };
  const mostrarErrores = (e: Errores) => {
    setErrores(e);
    const primero = ORDEN.find((c) => c in e);
    if (primero) lista.current?.scrollTo({ y: Math.max(0, (alturas.current[primero] ?? 0) - 24), animated: true });
  };
  /** Un año mal escrito no cuesta la reserva: primero se marca la fecha; si la confirma igual, ahí se detiene. */
  const alSerMenor = (fecha: string) => {
    if (fechaAvisada.current === fecha) return irAMenor();
    fechaAvisada.current = fecha;
    mostrarErrores({ fechaNacimiento: REVISA_TU_EDAD });
  };
  const terminar = async (aviso?: string) => {
    olvidarRegistroAMedias();
    /* El nombre y el documento de la cuenta quedan como los del registro. */
    const s = await repo.sesion().catch(() => null);
    if (s) setSesion(s);
    if (reserva) return router.replace(`/compra/${reserva.id}`);
    if (aviso) avisar(aviso);
    volverAtras("/perfil/cuenta");
  };
  const confirmar = async () => {
    const listos = datosDe(datos, escrito);
    if (edadEn(listos.fechaNacimiento) < 18) return alSerMenor(listos.fechaNacimiento);
    const locales = validarDatosJugador(listos);
    /* El documento guardado vuelve con sus últimas cifras: si no lo tocó, no se manda ni se revisa. */
    if (guardados && listos.numeroIdentificacion === guardados.numeroIdentificacion) delete locales.numeroIdentificacion;
    const visibles: Errores = {};
    for (const [campo, texto] of Object.entries(locales)) visibles[visibleDe(campo)] ??= texto;
    if (Object.keys(visibles).length > 0) return mostrarErrores(visibles);
    setOcupado(true);
    setFallo(null);
    try {
      await repo.guardarDatosJugador({ ...listos, celular: limpiarCelular(listos.celular) });
      await terminar("Guardamos tus datos.");
    } catch (e) {
      const campos = e instanceof ErrorDatos ? (e.detalle as { campos?: Errores } | undefined)?.campos : undefined;
      if (e instanceof ErrorDatos && e.codigo === "menor_de_edad") alSerMenor(listos.fechaNacimiento);
      else if (e instanceof ErrorDatos && e.codigo === "documento_en_uso") setVista("en-uso");
      else if (campos && Object.keys(campos).length > 0) mostrarErrores(Object.fromEntries(Object.entries(campos).map(([c, t]) => [visibleDe(c), t])));
      else setFallo(e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message ? e.message : "No pudimos guardar tus datos. Revisa tu conexión e intenta otra vez.");
    } finally {
      setOcupado(false);
    }
  };
  const siguenIgual = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      await repo.confirmarDatosVigentes();
      await terminar("Listo, tus datos siguen iguales.");
    } catch (e) {
      setFallo(e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message ? e.message : "No pudimos guardarlo. Revisa tu conexión e intenta otra vez.");
    } finally {
      setOcupado(false);
    }
  };

  /* --- Pantallas --- */
  if (vista === "menor")
    return (
      <MarcoCuenta centrada iconoAtras="cerrar" onAtras={() => router.navigate("/descubrir")} testID="registro-menor">
        <Centrado icono="info" titulo="Aún no puedes comprar" texto="Para comprar en Clover debes ser mayor de edad. Cuando cumplas 18, aquí te esperamos." acciones={[{ texto: "Ir a Descubrir", onPress: () => router.navigate("/descubrir") }]} />
      </MarcoCuenta>
    );

  if (vista === "en-uso") {
    const documento = datos.tipoIdentificacion === "CC" ? "Esta cédula" : "Este documento";
    /* La reserva queda libre: es de esta cuenta y con ella no se puede pagar. */
    const soltar = () => {
      olvidarRegistroAMedias();
      if (!reserva) return;
      compra.setEnCurso(null);
      void repo.liberarReserva(reserva.id).catch(() => undefined);
    };
    return (
      <MarcoCuenta titulo="Tus datos" centrada onAtras={() => setVista("revisar")} testID="registro-en-uso">
        <Centrado
          icono="cedula"
          titulo={`${documento} ya tiene cuenta`}
          texto="Entra con ella para ver tus boletos y premios. Si no recuerdas el correo, te ayudamos."
          acciones={[
            {
              texto: "Entrar a mi cuenta",
              onPress: () => {
                soltar();
                void repo
                  .cerrarSesion()
                  .catch(() => undefined)
                  .then(() => {
                    setSesion(null);
                    router.replace("/ingreso");
                  });
              },
            },
            { texto: "No recuerdo el correo", onPress: () => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "cuenta", texto: "No recuerdo el correo de mi otra cuenta." } }) },
          ]}
        />
        <Aparte>Por reserva no decimos nada más aquí. El detalle llega al correo de esa cuenta.</Aparte>
      </MarcoCuenta>
    );
  }

  if (vista === "escaner")
    return (
      <VisorCedula
        key={frente ? "respaldo" : "frente"}
        lado={frente ? "respaldo" : "frente"}
        nota={reserva && segundos !== null ? `quedan ${temporizador(segundos)}` : undefined}
        onCerrar={cerrarEscaner}
        revisar={revisarFoto}
        onLista={alServir}
        onFotos={async () => (await elegirFoto())?.uri ?? null}
        onFallo={() => {
          cerrarEscaner();
          setSinPermiso("camara");
        }}
      />
    );

  if (vista === "leyendo" || vista === "revisando")
    return (
      <Pantalla testID="registro-leyendo">
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: margen, gap: espacio[5] }} accessibilityLiveRegion="polite">
          <SimboloGirando tamano={72} />
          <TituloGrande detalle={vista === "revisando" ? "Miramos que sea tu cédula y que se lea todo." : "Toma unos segundos."}>{vista === "revisando" ? "Revisando la foto" : "Leyendo tus datos"}</TituloGrande>
        </View>
      </Pantalla>
    );

  if (vista === "siguen" && guardados)
    return (
      <Pantalla sinZonaInferior testID="registro-siguen">
        <Cabecera titulo="Tus datos" onAtras={atras} />
        <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
          {reserva && segundos !== null ? <TemporizadorReserva numeros={reserva.numeros} segundos={segundos} /> : null}
          <TituloGrande detalle={`Te lo preguntamos cada ${plazo ?? "cierto tiempo"} para que tus boletos y premios lleguen bien.`}>¿Tus datos siguen igual?</TituloGrande>
          <Tarjeta>
            <Datos
              columnas={1}
              pares={[
                { rotulo: TIPOS_IDENTIFICACION[guardados.tipoIdentificacion], valor: numeroVisible(guardados.numeroIdentificacion) },
                { rotulo: "Nombre", valor: `${escrito.nombres} ${escrito.apellidos}` },
                { rotulo: "Dónde vives", valor: [guardados.direccion, textoMunicipio(guardados.municipio)].filter(Boolean).join(", ") },
                { rotulo: "Celular", valor: guardados.celular },
                { rotulo: "Correo", valor: guardados.correo },
              ]}
            />
          </Tarjeta>
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </Desplazable>
        <PieFijo>
          <Boton bloque cargando={ocupado} onPress={() => void siguenIgual()}>
            Sí, siguen iguales
          </Boton>
          <Boton bloque variante="secundario" deshabilitado={ocupado} onPress={() => setVista("revisar")}>
            Cambiar algo
          </Boton>
        </PieFijo>
      </Pantalla>
    );

  const encabezado = (paso: 1 | 2) => (
    <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingBottom: espacio[2] }}>
      {reserva && segundos !== null ? <TemporizadorReserva numeros={reserva.numeros} segundos={segundos} /> : null}
      {guardados ? null : <BarraPasos total={2} actual={paso} />}
    </View>
  );

  if (vista !== "revisar") {
    const respaldo = vista === "respaldo";
    const mal = vista === "ilegible";
    return (
      <Pantalla testID="registro">
        <Cabecera titulo="Tus datos" onAtras={atras} />
        {encabezado(1)}
        <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
          <TituloGrande
            detalle={
              respaldo
                ? "Atrás están la fecha y el lugar de nacimiento y de expedición."
                : mal
                  ? [falloFoto?.texto, frente ? "El frente ya quedó." : ""].filter(Boolean).join(" ")
                  : "La leemos y tú solo confirmas. Se hace una vez."
            }
          >
            {respaldo ? "Ahora, el respaldo" : mal ? (falloFoto?.titulo ?? "No pudimos leer tu cédula") : "Escanea tu cédula"}
          </TituloGrande>
          <Bloque tono="pino" style={{ height: 200, alignItems: "center", justifyContent: "center" }}>
            <IconoBase nombre={respaldo ? "documento" : mal ? "alerta" : "tarjeta"} tamano={96} color={color.energia} />
          </Bloque>
          {errorFoto ? <Fallo>{errorFoto}</Fallo> : null}
          {sinPermiso ? (
            <Aviso>
              <View style={{ gap: espacio[1] }}>
                <Texto>{sinPermiso === "camara" ? "Para tomar la foto, permite el acceso a la cámara en Ajustes. También puedes subir una foto." : "Para elegir la foto, permite el acceso a tus fotos en Ajustes."}</Texto>
                <Enlace onPress={abrirAjustesTelefono}>Abrir ajustes del teléfono</Enlace>
              </View>
            </Aviso>
          ) : null}
          <View style={{ gap: 10 }}>
            {mal && porLeer ? (
              <Boton bloque onPress={() => void leer(...porLeer)}>
                Intentar otra vez
              </Boton>
            ) : null}
            <Boton bloque icono="camara" variante={mal && porLeer ? "secundario" : undefined} onPress={escanear}>
              {respaldo || (mal && frente) ? "Escanear el respaldo" : mal ? "Escanear de nuevo" : "Escanear cédula"}
            </Boton>
            <Boton bloque variante="secundario" icono="imagen" onPress={() => void subirFoto()}>
              Subir una foto
            </Boton>
          </View>
          <Enlace centrado onPress={aMano}>
            Prefiero escribirlos
          </Enlace>
          <Texto nivel="datoPie" tono="2" alineacion="center">
            Usamos las fotos solo para leer tus datos y verificar que eres tú.
          </Texto>
        </Desplazable>
        <Hoja visible={previaCamara} onCerrar={() => setPreviaCamara(false)} titulo="Escanear tu cédula">
          <View style={{ marginHorizontal: -margen }}>
            <PermisoPrevio
              forma="camara"
              titulo="Necesitamos tu cámara"
              texto="Solo la usamos para tomar la foto de tu cédula, por los dos lados."
              boton="Continuar"
              onPermitir={() => void permitirCamara()}
              onAhoraNo={() => setPreviaCamara(false)}
            />
          </View>
        </Hoja>
      </Pantalla>
    );
  }

  const error = (campo: string) => errores[campo] ?? (revisar.includes(campo) ? "Revisa este dato" : undefined);
  const lugarDeCampo = (campo: string, hijo: ReactNode) => (
    <View key={campo} onLayout={(e) => (alturas.current[campo] = e.nativeEvent.layout.y)}>
      {hijo}
    </View>
  );
  const campoFecha = (campo: CampoFecha, etiqueta: string) =>
    lugarDeCampo(campo, <Campo etiqueta={etiqueta} value={escrito.fechas[campo]} onChangeText={(v) => ponerFecha(campo, v)} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} error={error(campo)} deshabilitado={ocupado} />);
  const tipo = datos.tipoIdentificacion ?? "CC";
  const dudas = revisar.length;
  const correoFijo = Boolean(sesion.correo) && datos.correo === sesion.correo;

  return (
    <Pantalla sinZonaInferior testID="registro-revisar">
      <>
        <Cabecera titulo="Tus datos" onAtras={atras} />
        {encabezado(2)}
        <Desplazable ref={lista} contentContainerStyle={{ gap: espacio[4] }}>
          <TituloGrande detalle={dudas === 1 ? "Un dato no se leyó bien." : dudas > 1 ? `${dudas} datos no se leyeron bien.` : leido ? "Compáralos con tu cédula." : guardados ? "Cambia lo que ya no sea igual." : "Escríbelos como aparecen en tu documento."}>
            {leido || guardados ? "Revisa y confirma" : "Escribe tus datos"}
          </TituloGrande>

          <Seccion
            titulo="Documento"
            style={{ marginTop: espacio[1], marginBottom: -4 }}
            accion={
              <Enlace enFila onPress={() => setVista("elegir")}>
                {leido ? "Escanear de nuevo" : "Escanear"}
              </Enlace>
            }
          />
          {lugarDeCampo(
            "tipoIdentificacion",
            <CampoBase etiqueta="Tipo de documento" error={error("tipoIdentificacion")}>
              <Selector etiqueta="Tipo de documento" valor={tipo} alCambiar={(v) => poner("tipoIdentificacion", v as DatosJugador["tipoIdentificacion"])} opciones={Object.entries(TIPOS_IDENTIFICACION).map(([valor, etiqueta]) => ({ valor, etiqueta }))} />
            </CampoBase>,
          )}
          {lugarDeCampo(
            "numeroIdentificacion",
            <Campo
              etiqueta={tipo === "CC" ? "Número de cédula" : "Número de documento"}
              value={datos.numeroIdentificacion ?? ""}
              onChangeText={(v) => poner("numeroIdentificacion", v.replace(/[\s.]/g, ""))}
              keyboardType={tipo === "CC" || tipo === "CE" ? "number-pad" : "default"}
              autoCapitalize="characters"
              autoCorrect={false}
              ayuda={guardados && datos.numeroIdentificacion === guardados.numeroIdentificacion ? "Solo mostramos las últimas cifras." : undefined}
              error={error("numeroIdentificacion")}
              deshabilitado={ocupado}
            />,
          )}
          {documentoQueVence(tipo) ? campoFecha("vencimientoDocumento", "Fecha de vencimiento") : null}
          {campoFecha("fechaExpedicion", "Fecha de expedición")}
          {lugarDeCampo("lugarExpedicion", <CampoLugar etiqueta="Lugar de expedición" valor={datos.lugarExpedicion?.texto} error={error("lugarExpedicion")} onPress={() => setBuscando("lugarExpedicion")} />)}

          <Seccion titulo="Nombre" style={{ marginTop: espacio[3], marginBottom: -4 }} />
          {lugarDeCampo(
            "nombres",
            <Campo etiqueta="Nombres" value={escrito.nombres} onChangeText={(nombres) => (setEscrito((f) => ({ ...f, nombres })), limpiar("nombres"))} autoComplete="given-name" textContentType="givenName" error={error("nombres")} deshabilitado={ocupado} />,
          )}
          {lugarDeCampo(
            "apellidos",
            <Campo etiqueta="Apellidos" value={escrito.apellidos} onChangeText={(apellidos) => (setEscrito((f) => ({ ...f, apellidos })), limpiar("apellidos"))} autoComplete="family-name" textContentType="familyName" error={error("apellidos")} deshabilitado={ocupado} />,
          )}
          {campoFecha("fechaNacimiento", "Fecha de nacimiento")}
          {lugarDeCampo("lugarNacimiento", <CampoLugar etiqueta="Lugar de nacimiento" valor={datos.lugarNacimiento?.texto} error={error("lugarNacimiento")} onPress={() => setBuscando("lugarNacimiento")} />)}
          {lugarDeCampo(
            "genero",
            <CampoBase etiqueta="Género" error={error("genero")}>
              <Selector etiqueta="Género" valor={datos.genero} marcador="Elige una opción" alCambiar={(v) => poner("genero", v as DatosJugador["genero"])} opciones={Object.entries(GENEROS).map(([valor, etiqueta]) => ({ valor, etiqueta }))} />
            </CampoBase>,
          )}

          <Seccion titulo="Dónde vives" style={{ marginTop: espacio[3], marginBottom: -4 }} />
          {lugarDeCampo(
            "municipio",
            <View style={{ gap: espacio[2] }}>
              <Tarjeta onPress={() => setBuscando("municipio")} etiqueta={datos.municipio ? `Vives en ${textoMunicipio(datos.municipio)}. Cambiar` : "Elige tu municipio"}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                  <CajaIcono icono="ubicacion" />
                  <View style={{ flex: 1 }}>
                    <Texto nivel="cuerpoFuerte">{datos.municipio ? textoMunicipio(datos.municipio) : "Elige tu municipio"}</Texto>
                    {datos.municipio && datos.municipio.codigoDane === propuesto ? (
                      <Texto nivel="pie" tono="2">
                        Según tu ubicación
                      </Texto>
                    ) : null}
                  </View>
                  {datos.municipio ? (
                    <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
                      Cambiar
                    </Texto>
                  ) : (
                    <Icono nombre="adelante" tamano={20} />
                  )}
                </View>
              </Tarjeta>
              {error("municipio") ? <Fallo>{datos.municipio ? (error("municipio") ?? "") : "Elige el municipio donde vives."}</Fallo> : null}
            </View>,
          )}
          {lugarDeCampo(
            "direccion",
            <Campo etiqueta="Dirección" value={datos.direccion ?? ""} onChangeText={(v) => poner("direccion", v)} placeholder="Calle 00 # 00-00, apto. 000" autoComplete="street-address" textContentType="fullStreetAddress" error={error("direccion")} deshabilitado={ocupado} />,
          )}
          {lugarDeCampo(
            "correo",
            <Campo
              etiqueta="Correo"
              value={datos.correo ?? ""}
              onChangeText={(v) => poner("correo", v)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              error={error("correo")}
              deshabilitado={ocupado || correoFijo}
              sufijo={correoFijo ? <Icono nombre="candado" tamano={20} etiqueta="Es el correo de tu cuenta" /> : undefined}
            />,
          )}
          {lugarDeCampo(
            "celular",
            <Campo etiqueta="Celular" prefijo="+57" mono value={datos.celular ?? ""} onChangeText={(v) => poner("celular", v.replace(/[^\d ]/g, ""))} placeholder="300 000 0000" keyboardType="phone-pad" autoComplete="tel" maxLength={13} error={error("celular")} deshabilitado={ocupado} />,
          )}
          <Texto nivel="datoPie" tono="2">
            Estos datos los exige la norma de rifas de Colombia. El rifador no ve tu documento.
          </Texto>
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </Desplazable>
        <PieFijo>
          <Boton bloque cargando={ocupado} onPress={() => void confirmar()}>
            Confirmar
          </Boton>
        </PieFijo>
      </>
      <HojaMunicipio
        visible={buscando !== null}
        titulo={buscando === "municipio" ? "¿Dónde vives?" : buscando === "lugarNacimiento" ? "¿Dónde naciste?" : "¿Dónde lo expidieron?"}
        libre={buscando !== "municipio"}
        elegido={buscando === "municipio" ? datos.municipio?.codigoDane : buscando ? datos[buscando]?.municipio?.codigoDane : undefined}
        onCerrar={() => setBuscando(null)}
        onElegir={(l) => {
          if (buscando === "municipio") poner("municipio", l.municipio);
          else if (buscando) poner(buscando, l);
          setBuscando(null);
        }}
      />
    </Pantalla>
  );
}

const numeroVisible = (n: string) => (n.length <= 4 ? `Terminado en ${n}` : n);

/** Se ve como los demás campos y abre el buscador de municipios. */
function CampoLugar({ etiqueta, valor, error, onPress }: { etiqueta: string; valor?: string; error?: string; onPress: () => void }) {
  const tema = useTema();
  return (
    <CampoBase etiqueta={etiqueta} error={error}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${valor || "sin elegir"}`}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: error ? 15 : 16,
          borderRadius: radio.chica,
          borderWidth: error ? 2 : 1,
          borderColor: error ? color.alerta : tema.bordeCampo,
          backgroundColor: tema.fondo,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Texto tono={valor ? "1" : "2"} style={{ flex: 1 }}>
          {valor || "Busca el municipio"}
        </Texto>
        <Icono nombre="buscar" tamano={20} />
      </Pressable>
    </CampoBase>
  );
}

/** Busca un municipio. `libre`: también se puede escribir un lugar de otro país. */
function HojaMunicipio({ visible, titulo, libre, elegido, onCerrar, onElegir }: { visible: boolean; titulo: string; libre: boolean; elegido?: string; onCerrar: () => void; onElegir: (l: Lugar) => void }) {
  const repo = useRepositorio();
  const [texto, setTexto] = useState("");
  const [hallados, setHallados] = useState<{ q: string; lista: Municipio[] | null } | null>(null);
  const q = texto.trim();
  useEffect(() => {
    if (!visible || q.length < 3) return;
    let vigente = true;
    const t = setTimeout(() => {
      repo.buscarMunicipios(q).then(
        (l) => vigente && setHallados({ q, lista: l }),
        () => vigente && setHallados({ q, lista: null }),
      );
    }, 200);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [q, visible, repo]);
  const cerrar = () => {
    setTexto("");
    setHallados(null);
    onCerrar();
  };
  const elegir = (l: Lugar) => {
    setTexto("");
    setHallados(null);
    onElegir(l);
  };
  const lista = q.length >= 3 ? (hallados?.lista ?? []) : [];
  const nota = q.length < 3 ? "Escribe al menos 3 letras." : !hallados || (hallados.q !== q && lista.length === 0) ? "Buscando…" : hallados.lista === null ? "No pudimos buscar. Revisa tu conexión." : lista.length === 0 ? "No encontramos ese municipio." : "";
  return (
    <Hoja visible={visible} onCerrar={cerrar} titulo={titulo}>
      <View style={{ gap: espacio[3] }}>
        <Buscador valor={texto} alCambiar={setTexto} etiqueta="Busca el municipio" />
        {lista.length > 0 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Municipios">
            {lista.slice(0, 6).map((m) => (
              <FilaRadio key={m.codigoDane} texto={m.nombre} detalle={m.departamento} elegida={m.codigoDane === elegido} linea={false} onPress={() => elegir(lugarDe(m))} />
            ))}
          </View>
        ) : null}
        {nota ? (
          <Texto nivel="pie" tono="2" accessibilityLiveRegion="polite">
            {nota}
          </Texto>
        ) : null}
        {libre && q.length >= 3 && hallados?.q === q && lista.length === 0 ? (
          <Boton bloque variante="secundario" onPress={() => elegir({ texto: q })}>
            {`Es otro país: «${q}»`}
          </Boton>
        ) : null}
      </View>
    </Hoja>
  );
}
