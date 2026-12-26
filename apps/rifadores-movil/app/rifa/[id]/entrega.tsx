/**
 * R16 · Entrega del premio: coordinar con el ganador verificado, llenar el acta el día de la entrega, registrarla con
 * `repo.registrarEntrega` y esperar la validación de Clover. El acta va en cuatro pasos (permisos, fotos, firmas y
 * declaraciones); nada bloquea el paso siguiente y al registrar se dice qué falta y a dónde ir.
 * Coljuegos 2025: el plazo de entrega sale de `reglas.plazoEntregaDias`; el de la declaración jurada, de
 * `reglas.plazoDeclaracionDiasHabiles` desde el acta (A-19); los documentos del acta y la declaración aceptan solo lo
 * que diga `LIMITES_ARCHIVO` (A-13: PDF). Las fotos tomadas con la cámara siguen como imagen (`foto_entrega`).
 * Variantes (`?variante=`): pendiente · propuesta · confirmada · en-curso · en-curso-lista ·
 * firma · registrada · validada · observaciones · cargando. `?seccion=acta|fotos|firmas|declaracion` abre ese paso
 * del acta; ya registrada, `acta` abre sus fotos y firmas.
 */
import {
  formatearFecha,
  numeroBoleto,
  sumarDias,
  tamanoDe,
  textoArchivosPermitidos,
  type Conversacion,
  type FechaISO,
  type Liquidacion,
  type ReglasRifa,
  type ResultadoSorteo,
  type Rifa,
  type Rifador,
} from "@clover/datos-rifadores";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  BarraPasos,
  Bloque,
  Boton,
  Campo,
  Casilla,
  Dialogo,
  ErrorCarga,
  Fila,
  Grupo,
  Hoja,
  Icono,
  Interruptor,
  Pantalla,
  Pasos,
  PermisoPrevio,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  type NombreIcono,
} from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, espacio } from "@/tema";
import { EntregaServidor } from "@/flujos/f6/EntregaServidor";
import { BloqueCita, FilaFoto, HojaActa, SinCamara, TarjetaFirma, TarjetaPersona, type Firmado, type Foto } from "@/flujos/f6/acta";
import { CargaDocumento, elegirDocumento } from "@/flujos/f6/archivos";
import { ENTREGA_DISENO, ESCENA, GANADOR_EXTRA } from "@/flujos/f6/complementos";
import { FIRMA_EJEMPLO, PantallaFirma } from "@/flujos/f6/firma";
import {
  TEXTO_FALTA,
  elegirVariante,
  faltantesActa,
  primerNombre,
  resumenFaltantes,
  textoDiasHabiles,
  validarPropuesta,
  type CamposEntrega,
  type ErroresEntrega,
  type FaltaActa,
} from "@/flujos/f6/logica";
import { FilasDato, Silueta, useAtras, useAviso } from "@/flujos/f6/partes";

const VARIANTES = ["pendiente", "propuesta", "confirmada", "en-curso", "en-curso-lista", "firma", "registrada", "validada", "observaciones", "cargando"] as const;
type Variante = (typeof VARIANTES)[number];
type Estado = Exclude<Variante, "en-curso-lista" | "firma" | "cargando">;

const PASOS = ["Coordinar", "Entregar", "Registrar", "Validación de Clover"];
const PASOS_ACTA = ["Permisos", "Fotos", "Firmas", "Declaraciones"];
const PASO_DE: Record<string, number> = { acta: 0, fotos: 1, firmas: 2, declaracion: 3 };

/** A qué paso del acta lleva cada cosa que falta, y con qué ícono. */
const LUGAR_FALTA: Record<FaltaActa, { paso: number; icono: NombreIcono }> = {
  fotoPremio: { paso: 1, icono: "camara" },
  tarjeta: { paso: 1, icono: "camara" },
  firmaEntrega: { paso: 2, icono: "firma" },
  firmaRecibe: { paso: 2, icono: "firma" },
  declaracion: { paso: 3, icono: "documento" },
};

export default function EntregaPremio() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const api = useRepositorio().origen === "api";
  const datos = useCarga(
    async (repo) => {
      const [rifa, rifador, reglas, resultado, entrega, liquidacion, conversaciones] = await Promise.all([
        repo.obtenerRifa(id),
        repo.obtenerRifador(),
        repo.obtenerReglas(),
        repo.obtenerResultado(id),
        repo.obtenerEntrega(id),
        repo.obtenerLiquidacion(id),
        repo.listarConversaciones(),
      ]);
      return { rifa, rifador, reglas, resultado, entrega, liquidacion, conversaciones };
    },
    [id],
  );
  const porDefecto: Variante =
    datos.estado !== "listo" ? "pendiente" : datos.datos.entrega.estado === "Validada" ? "validada" : datos.datos.entrega.estado === "Pendiente de validación" ? "registrada" : "pendiente";
  const variante = elegirVariante(params.variante, VARIANTES, porDefecto);

  if (datos.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Entrega del premio" }}>
        <ErrorCarga titulo="No pudimos abrir la entrega" mensaje="Revisa tu conexión e intenta de nuevo." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Entrega del premio" }}>
        <Silueta etiqueta="Cargando la entrega" />
      </Pantalla>
    );
  }
  // Con la API, sin guion: la fecha, la persona y el estado son los del servidor.
  if (api) return <EntregaServidor key={id} datos={datos.datos} onRecargar={datos.recargar} />;
  return <Contenido key={variante} variante={variante} seccion={params.seccion} datos={datos.datos} />;
}

interface Datos {
  rifa: Rifa;
  rifador: Rifador;
  reglas: ReglasRifa;
  resultado: ResultadoSorteo | null;
  liquidacion: Liquidacion | null;
  conversaciones: Conversacion[];
}

type ClaveFoto = "premio" | "ganador" | "tarjeta";

function Contenido({ variante, seccion, datos }: { variante: Variante; seccion?: string; datos: Datos }) {
  const repo = useRepositorio();
  const { rifa, rifador, reglas, resultado, liquidacion, conversaciones } = datos;
  const lista = variante === "en-curso-lista" || variante === "firma";
  const inicial: Estado = lista ? "en-curso" : (variante as Estado);
  const [estado, setEstado] = useState<Estado>(inicial);
  const [paso, setPaso] = useState(variante === "firma" ? 2 : (PASO_DE[seccion ?? ""] ?? 0));

  const ganador = resultado?.ganador;
  const nombreGanador = ganador?.nombre ?? "";
  const laura = primerNombre(nombreGanador);
  const tamano = tamanoDe(rifa.boletos, reglas.tamanos);
  // Plazo del rifador para entregar (no el del ganador para reclamar): sale de las reglas, nunca escrito a mano.
  const plazoEntrega = reglas.plazoEntregaDias;
  const limite: FechaISO | undefined = plazoEntrega ? sumarDias(rifa.fechaSorteo, plazoEntrega) : undefined;
  const plazoDeclaracion = textoDiasHabiles(reglas.plazoDeclaracionDiasHabiles);
  const representante = rifador.representante?.nombre ?? rifador.nombre;
  const fechaEntrega = ENTREGA_DISENO.fecha;
  const conversacion = conversaciones.find((c) => c.tipo === "comprador" && c.titulo === ganador?.alias);

  // Pendiente: datos de la entrega
  const [campos, setCampos] = useState<CamposEntrega>({
    fecha: ENTREGA_DISENO.fecha,
    hora: ENTREGA_DISENO.hora,
    lugar: ENTREGA_DISENO.lugar,
    quien: `${representante} · ${ENTREGA_DISENO.cargo}`,
    telefono: ENTREGA_DISENO.telefono,
  });
  const [errores, setErrores] = useState<ErroresEntrega>({});
  const cambiar = (k: keyof CamposEntrega) => (v: string) => {
    setCampos((c) => ({ ...c, [k]: v }));
    setErrores((e) => ({ ...e, [k]: undefined }));
  };

  // En curso: acta. Con observaciones, lo que ya estaba bien sigue puesto y solo se repite lo que pidió Clover.
  const fotoLista: Foto = { hora: ENTREGA_DISENO.horaFotos };
  const firmaDe = (quien: "entrega" | "recibe"): Firmado => ({ firma: FIRMA_EJEMPLO, hora: quien === "entrega" ? ENTREGA_DISENO.horaFirmaEntrega : ENTREGA_DISENO.horaFirmaRecibe });
  const corrige = variante === "observaciones";
  const [permisoFotos, setPermisoFotos] = useState(lista || corrige);
  const [permisoPublicar, setPermisoPublicar] = useState(false);
  const [mostrarPerfil, setMostrarPerfil] = useState(true);
  const [fotos, setFotos] = useState<Partial<Record<ClaveFoto, Foto>>>(lista ? { premio: fotoLista, ganador: fotoLista, tarjeta: fotoLista } : corrige ? { premio: fotoLista, ganador: fotoLista } : {});
  const [firmas, setFirmas] = useState<{ entrega?: Firmado; recibe?: Firmado }>(
    lista || corrige ? { entrega: firmaDe("entrega"), ...(variante === "firma" ? {} : { recibe: firmaDe("recibe") }) } : {},
  );
  const [firmando, setFirmando] = useState<"entrega" | "recibe" | null>(variante === "firma" ? "recibe" : null);
  const [declaracion, setDeclaracion] = useState(variante === "en-curso-lista" || corrige);
  const [declaracionGanador, setDeclaracionGanador] = useState<string | undefined>();
  const [errorTarjeta, setErrorTarjeta] = useState<string | undefined>();
  /** Ya intentó registrar: desde ahí se señala lo que falta. */
  const [intento, setIntento] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [verActa, setVerActa] = useState(seccion === "acta" && variante !== "en-curso");
  const camara = usePermiso("camara");
  const [previa, setPrevia] = useState<ClaveFoto | null>(null);
  const { aviso, avisar } = useAviso();

  const tomar = async (k: ClaveFoto) => {
    let uri: string | undefined;
    if (Platform.OS !== "web") {
      const r = await ImagePicker.launchCameraAsync({ quality: 0.6 });
      if (r.canceled) return;
      uri = r.assets[0]?.uri;
    }
    setFotos((f) => ({ ...f, [k]: { uri, hora: ENTREGA_DISENO.horaFotos } }));
  };
  const pedirFoto = (k: ClaveFoto) => {
    if (camara.estado === "concedido") void tomar(k);
    else if (camara.estado === "sin-pedir") setPrevia(k);
  };
  // Documento del acta (A-13): solo lo que acepte `acta_entrega` (PDF).
  const elegirArchivo = async () => {
    const r = await elegirDocumento("acta_entrega");
    if (!r) return;
    if ("error" in r) {
      setErrorTarjeta(r.error);
      return;
    }
    setErrorTarjeta(undefined);
    setFotos((f) => ({ ...f, tarjeta: { hora: ENTREGA_DISENO.horaFotos, archivo: r.nombre } }));
  };

  const faltan = intento
    ? faltantesActa({
        fotoPremio: Boolean(fotos.premio),
        tarjeta: Boolean(fotos.tarjeta),
        firmaEntrega: Boolean(firmas.entrega),
        firmaRecibe: Boolean(firmas.recibe),
        declaracion,
      })
    : [];
  const textoFaltante = (k: FaltaActa) => (faltan.includes(k) ? TEXTO_FALTA[k] : undefined);

  const pedirRegistro = () => {
    setIntento(true);
    const completa = fotos.premio && fotos.tarjeta && firmas.entrega && firmas.recibe && declaracion;
    if (completa) setConfirmando(true);
  };
  const registrar = async () => {
    setConfirmando(false);
    setEnviando(true);
    try {
      await repo.registrarEntrega(rifa.id, {
        fecha: "2027-01-22",
        lugar: campos.lugar,
        acta: "acta-entrega.pdf",
        declaracion: "declaracion-jurada.pdf",
      });
      setEstado("registrada");
    } catch {
      avisar("No pudimos registrar la entrega. Intenta de nuevo.", "alerta");
    } finally {
      setEnviando(false);
    }
  };

  const enviarPropuesta = () => {
    const e = validarPropuesta(campos, ESCENA.propuesta, limite);
    setErrores(e);
    if (Object.keys(e).length === 0) setEstado("propuesta");
  };

  const enActa = estado === "en-curso";
  const salirDelActa = () => (inicial === "en-curso" ? (router.canGoBack() ? router.back() : router.replace(`/rifa/${rifa.id}/panel` as Href)) : setEstado(inicial));
  const pasoAtras = () => (firmando ? setFirmando(null) : paso > 0 ? setPaso(paso - 1) : salirDelActa());
  useAtras(enActa, pasoAtras);

  const persona = ganador ? (
    <TarjetaPersona
      nombre={ganador.nombre}
      lineas={[
        `C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn} · ${ganador.ciudad}`,
        `Boleto ${resultado ? numeroBoleto(resultado.boletoGanador, tamano.cifras) : ""} · ${GANADOR_EXTRA.celular}`,
        `Identidad verificada el ${formatearFecha(ganador.verificado)}`,
      ]}
      etiquetaMensaje={`Escribirle a ${laura}`}
      onEscribir={() => router.push((conversacion ? `/mensajes/${conversacion.id}` : "/mensajes") as Href)}
    />
  ) : null;

  const datosActa = [
    { concepto: "Premio", valor: rifa.premio.nombre },
    { concepto: "Serial", valor: ENTREGA_DISENO.serial },
    { concepto: "Rifa", valor: rifa.id, detalle: rifa.autorizacion ?? "Verificada por Clover" },
  ];
  const barra = (n: number) => <BarraPasos actual={n} total={PASOS.length} nombre={PASOS[n - 1] ?? ""} />;

  // ---------------------------------------------------------------- Firmar, a pantalla completa
  if (firmando) {
    const k = firmando;
    return (
      <PantallaFirma
        key={k}
        nombre={k === "entrega" ? representante : nombreGanador}
        papel={k === "entrega" ? `Entrega el premio · ${rifador.nombre}` : `Recibe el premio · C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn}`}
        onCerrar={() => setFirmando(null)}
        onGuardar={(firma) => {
          setFirmas((x) => ({ ...x, [k]: { ...firmaDe(k), firma } }));
          setFirmando(null);
        }}
      />
    );
  }

  // ---------------------------------------------------------------- El acta, paso a paso
  if (enActa) {
    const claves: ClaveFoto[] = ["premio", ...(permisoFotos ? (["ganador"] as const) : []), "tarjeta"];
    const TEXTOS: Record<ClaveFoto, { nombre: string; detalle: string }> = {
      premio: { nombre: "El premio", detalle: "Completo y con buena luz" },
      ganador: { nombre: `${laura} con el premio`, detalle: "Te dio permiso" },
      tarjeta: { nombre: "Tarjeta de propiedad", detalle: `O el trámite de matrícula, a nombre de ${laura}` },
    };
    const primera = faltan[0];
    const accion =
      paso < 3 ? (
        <Boton texto={paso === 0 ? "Seguir con las fotos" : paso === 1 ? "Seguir con las firmas" : "Seguir"} variante="compra" bloque onPress={() => setPaso(paso + 1)} />
      ) : primera && LUGAR_FALTA[primera].paso !== 3 ? (
        <Boton texto="Ver lo que falta" bloque onPress={() => setPaso(LUGAR_FALTA[primera].paso)} />
      ) : (
        <Boton texto="Registrar la entrega" variante="compra" bloque cargando={enviando} onPress={pedirRegistro} />
      );
    return (
      <Pantalla
        key={`acta-${paso}`}
        cabecera={{ titulo: "Haz el acta", atras: pasoAtras }}
        bajoCabecera={<BarraPasos actual={paso + 1} total={4} nombre={PASOS_ACTA[paso] ?? ""} />}
        accion={accion}
        encima={aviso}
      >
        {paso === 0 ? (
          <>
            <TituloGrande detalle="Pídele permiso antes de tomar las fotos. Si no autoriza, toma solo la foto del premio.">{`Permisos de ${laura}`}</TituloGrande>
            <View style={{ gap: espacio[3] }}>
              <Casilla marcada={permisoFotos} onCambiar={setPermisoFotos}>
                {`${laura} autorizó tomar fotos de la entrega para el acta.`}
              </Casilla>
              <Casilla marcada={permisoPublicar} onCambiar={setPermisoPublicar}>
                {`${laura} autorizó publicar esas fotos en tu perfil.`}
              </Casilla>
            </View>
            <Tarjeta style={{ paddingVertical: espacio[1] }}>
              <FilasDato filas={[...datosActa, { concepto: "Entrega", valor: `${fechaEntrega} · ${ENTREGA_DISENO.hora}`, detalle: ENTREGA_DISENO.lugar }]} />
            </Tarjeta>
          </>
        ) : null}

        {paso === 1 ? (
          <>
            <TituloGrande>Fotos de la entrega</TituloGrande>
            {camara.estado === "negado" ? <SinCamara /> : null}
            <View style={{ gap: 10 }}>
              <Tarjeta style={{ paddingVertical: espacio[1], gap: 0 }}>
                {claves.map((k, i) => (
                  <FilaFoto
                    key={k}
                    {...TEXTOS[k]}
                    linea={i > 0}
                    foto={fotos[k]}
                    fecha={fechaEntrega}
                    negado={camara.estado === "negado"}
                    error={k === "premio" ? textoFaltante("fotoPremio") : k === "tarjeta" ? (errorTarjeta ?? textoFaltante("tarjeta")) : undefined}
                    onTomar={() => pedirFoto(k)}
                    onQuitar={() => setFotos((f) => ({ ...f, [k]: undefined }))}
                    onArchivo={k === "tarjeta" ? () => void elegirArchivo() : undefined}
                    textoArchivo={k === "tarjeta" ? textoArchivosPermitidos("acta_entrega") : undefined}
                  />
                ))}
              </Tarjeta>
              <Texto nivel="pie" tono="secundario">
                {claves.filter((k) => fotos[k]).length} de {claves.length} fotos listas
                {permisoFotos ? "" : `. ${laura} no ha dado permiso para salir en las fotos`}
              </Texto>
            </View>
          </>
        ) : null}

        {paso === 2 ? (
          <>
            <TituloGrande detalle="Cada quien firma en tu celular.">Firmas</TituloGrande>
            <View style={{ gap: 10 }}>
              <TarjetaFirma
                titulo="Firma de quien entrega"
                nombre={representante}
                papel={`En nombre de ${rifador.nombre}`}
                firmado={firmas.entrega}
                fecha={fechaEntrega}
                error={textoFaltante("firmaEntrega")}
                onFirmar={() => setFirmando("entrega")}
              />
              <TarjetaFirma
                titulo="Firma de quien recibe"
                nombre={nombreGanador}
                papel="Recibe el premio"
                firmado={firmas.recibe}
                fecha={fechaEntrega}
                error={textoFaltante("firmaRecibe")}
                onFirmar={() => setFirmando("recibe")}
              />
            </View>
          </>
        ) : null}

        {paso === 3 ? (
          <>
            {faltan.length > 0 ? (
              <View accessibilityLiveRegion="polite">
                <Tarjeta style={{ gap: espacio[1], paddingBottom: espacio[1] }}>
                  <Texto nivel="h3">{resumenFaltantes(faltan.length)}</Texto>
                  <View>
                    {faltan.map((k, i) => (
                      <Fila key={k} linea={i < faltan.length - 1} icono={LUGAR_FALTA[k].icono} titulo={TEXTO_FALTA[k]} onPress={LUGAR_FALTA[k].paso === 3 ? undefined : () => setPaso(LUGAR_FALTA[k].paso)} />
                    ))}
                  </View>
                </Tarjeta>
              </View>
            ) : null}
            <TituloGrande>Declaraciones</TituloGrande>
            <Texto>
              Yo, {representante}, representante legal de {rifador.nombre}, NIT {rifador.nit}, declaro bajo la gravedad de juramento que el {fechaEntrega} entregué a {nombreGanador}, C.C. terminada en{" "}
              {GANADOR_EXTRA.cedulaTerminaEn}, el premio {rifa.premio.nombre} de la rifa {rifa.autorizacion ? `autorizada con la ${rifa.autorizacion}` : rifa.id}, nuevo y a su nombre, y que los datos de esta acta son
              ciertos.
            </Texto>
            <Casilla marcada={declaracion} onCambiar={setDeclaracion} error={textoFaltante("declaracion")}>
              Leí la declaración y la firmo como representante legal.
            </Casilla>
            <Seccion titulo={`Declaración de ${laura}`} style={{ marginTop: espacio[2] }}>
              {lista || corrige ? (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Icono nombre="check" tamano={20} color={claro.textoVerde} />
                  <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
                    Recibida {fechaEntrega} · {ENTREGA_DISENO.horaDeclaracionLaura}
                  </Texto>
                </View>
              ) : (
                <>
                  <Texto nivel="pieFuerte">{declaracionGanador ? "Subida por ti, en PDF" : "Pendiente: la firma desde su app"}</Texto>
                  <Texto nivel="pie" tono="secundario">
                    {plazoDeclaracion
                      ? `La declaración de ${laura} debe quedar en Clover a más tardar ${plazoDeclaracion} después del acta. Ella la firma desde su app; si la firmó en papel, súbela tú.`
                      : `${laura} la firma desde su app. Si la firmó en papel, súbela tú.`}
                  </Texto>
                  <CargaDocumento proposito="declaracion_jurada" texto="Subir el PDF" etiqueta={`Subir la declaración de ${laura}`} archivo={declaracionGanador} onArchivo={setDeclaracionGanador} />
                </>
              )}
            </Seccion>
          </>
        ) : null}

        <Dialogo
          visible={confirmando}
          titulo="¿Registrar la entrega?"
          texto="Después no podrás cambiar el acta. Clover la revisa antes de liberar tu desembolso."
          confirmar={{ texto: "Registrar la entrega", onPress: () => void registrar() }}
          cancelar={{ texto: "Revisar otra vez", onPress: () => setConfirmando(false) }}
        />
        <Hoja
          visible={previa !== null}
          onCerrar={() => setPrevia(null)}
          accion={
            <>
              <Boton
                texto="Continuar"
                bloque
                onPress={async () => {
                  const k = previa;
                  setPrevia(null);
                  const r = await camara.pedir();
                  if (r === "concedido" && k) void tomar(k);
                }}
              />
              <Boton texto="Ahora no" variante="secundario" bloque onPress={() => setPrevia(null)} />
            </>
          }
        >
          <PermisoPrevio icono="camara" titulo="Clover necesita tu cámara" texto="La usamos para tomar las fotos del acta de entrega. Las fotos se guardan con la fecha y la hora en que las tomas." />
        </Hoja>
        {camara.dialogo}
      </Pantalla>
    );
  }

  // ---------------------------------------------------------------- Coordinar
  if (estado === "pendiente") {
    return (
      <Pantalla
        key="pendiente"
        cabecera={{ titulo: "Entrega del premio" }}
        bajoCabecera={barra(1)}
        accion={<Boton texto="Enviar la propuesta" variante="compra" etiqueta={`Enviar la propuesta a ${laura}`} bloque onPress={enviarPropuesta} />}
      >
        <TituloGrande detalle={`Propón cuándo y dónde le entregas el premio. ${laura} confirma desde su app.`}>{`Coordina con ${laura}`}</TituloGrande>
        {persona}
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
            <Campo
              etiqueta="Fecha"
              value={campos.fecha}
              onChangeText={cambiar("fecha")}
              mono
              keyboardType="numbers-and-punctuation"
              placeholder="DD/MM/AAAA"
              error={errores.fecha}
              accesorio={<Icono nombre="fecha" tamano={20} />}
              style={{ flex: 1.15 }}
            />
            <Campo etiqueta="Hora" value={campos.hora} onChangeText={cambiar("hora")} mono keyboardType="numbers-and-punctuation" placeholder="HH:MM" error={errores.hora} accesorio={<Icono nombre="reloj" tamano={20} />} style={{ flex: 1 }} />
          </View>
          {limite && plazoEntrega && !errores.fecha ? (
            <Texto nivel="rotulo" tono="secundario">
              {`Debe ser antes del ${formatearFecha(limite)}, ${plazoEntrega} días después del sorteo.`}
            </Texto>
          ) : null}
        </View>
        <Campo etiqueta="Lugar" value={campos.lugar} onChangeText={cambiar("lugar")} multiline ayuda="Escribe la dirección completa, con ciudad." error={errores.lugar} />
        <Campo etiqueta="Quién entrega" value={campos.quien} onChangeText={cambiar("quien")} error={errores.quien} />
        <Campo etiqueta="Teléfono de quien entrega" value={campos.telefono} onChangeText={cambiar("telefono")} keyboardType="phone-pad" mono ayuda={`Solo lo ve ${laura}.`} error={errores.telefono} />
      </Pantalla>
    );
  }

  if (estado === "propuesta" || estado === "confirmada") {
    const confirmada = estado === "confirmada";
    return (
      <Pantalla
        key={estado}
        cabecera={{ titulo: "Entrega del premio" }}
        bajoCabecera={barra(confirmada ? 2 : 1)}
        accion={confirmada ? <Boton texto="Empezar el acta" variante="compra" bloque onPress={() => (setPaso(0), setEstado("en-curso"))} /> : undefined}
      >
        <TituloGrande
          detalle={
            confirmada
              ? `Confirmó el ${formatearFecha(ESCENA.confirmada)}. Lleva el premio, los papeles y tu celular con batería.`
              : `Enviaste la propuesta el ${formatearFecha(ESCENA.propuesta)}. Te avisamos cuando confirme.`
          }
        >
          {confirmada ? `${laura} confirmó` : `Esperamos a ${laura}`}
        </TituloGrande>
        <BloqueCita rotulo={confirmada ? "Se ven el" : "Le propusiste"} fecha={campos.fecha} hora={campos.hora} lugar={campos.lugar} quien={campos.quien} />
        {persona}
        {confirmada ? (
          <Seccion titulo="Ese día" detalle={`Llena el acta el día de la entrega, con ${laura} presente.`}>
            <Tarjeta>
              <Pasos
                pasos={[
                  { titulo: "Pides permiso y tomas las fotos", estado: "actual" },
                  { titulo: "Firman los dos en tu celular", estado: "pendiente" },
                  { titulo: "Registras la entrega", texto: "Antes de irte", estado: "pendiente" },
                ]}
              />
            </Tarjeta>
          </Seccion>
        ) : (
          <Boton texto="Cambiar la propuesta" variante="secundario" bloque onPress={() => setEstado("pendiente")} />
        )}
      </Pantalla>
    );
  }

  // ---------------------------------------------------------------- Registrada, validada o con observaciones
  const validado = liquidacion?.linea.find((l) => l.estado === "Aprobado")?.fecha;
  return (
    <Pantalla
      key={estado}
      cabecera={{ titulo: "Entrega del premio" }}
      bajoCabecera={barra(estado === "observaciones" ? 3 : 4)}
      encima={aviso}
      contenidoStyle={{ gap: 14 }}
      accion={estado === "observaciones" ? <Boton texto="Corregir el acta" variante="compra" bloque onPress={() => (setPaso(1), setIntento(true), setEstado("en-curso"))} /> : undefined}
    >
      {estado === "registrada" ? (
        <Bloque tono="menta" style={{ gap: espacio[2] }}>
          <Texto nivel="h1" tono="verde">
            Clover está revisando tu acta
          </Texto>
          <Texto nivel="cuerpoFuerte" tono="verde">
            Te avisamos en hasta {ENTREGA_DISENO.diasRevision} días hábiles.
          </Texto>
        </Bloque>
      ) : estado === "validada" ? (
        <Bloque tono="trebol" style={{ gap: espacio[2] }}>
          <Texto nivel="h1" style={{ fontSize: 42, lineHeight: 46 }}>
            Premio entregado
          </Texto>
          <Texto nivel="cuerpoFuerte">Clover validó el acta{validado ? ` el ${formatearFecha(validado)}` : ""}. Ya aprobamos tu desembolso.</Texto>
          <View style={{ marginTop: espacio[3] }}>
            <Boton texto="Ver la liquidación" bloque onPress={() => router.push(`/rifa/${rifa.id}/liquidacion`)} />
          </View>
        </Bloque>
      ) : (
        <Tarjeta style={{ gap: espacio[2] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
            <Texto nivel="h2" style={{ flex: 1 }}>
              Corrige una foto
            </Texto>
          </View>
          <Texto>Clover revisó tu acta y pide una foto más clara de la tarjeta de propiedad.</Texto>
        </Tarjeta>
      )}

      {estado === "validada" ? (
        <Tarjeta style={{ paddingVertical: espacio[1] }}>
          <Interruptor etiqueta="Mostrar en mi perfil" detalle="Las fotos de esta entrega" activo={mostrarPerfil} onCambiar={setMostrarPerfil} />
        </Tarjeta>
      ) : null}

      <Tarjeta style={{ paddingVertical: espacio[1] }}>
        <FilasDato
          filas={[
            ...datosActa,
            { concepto: "Recibió", valor: nombreGanador },
            { concepto: "Entregó", valor: representante },
            { concepto: "Entrega", valor: `${fechaEntrega} · ${ENTREGA_DISENO.hora}` },
            { concepto: "Registrada", valor: `${fechaEntrega} · ${ENTREGA_DISENO.horaRegistro}` },
          ]}
        />
      </Tarjeta>
      <Grupo>
        <Fila icono="firma" titulo="Fotos y firmas" detalle="Y las dos declaraciones" onPress={() => setVerActa(true)} />
      </Grupo>
      <Boton texto="Descargar el acta" etiqueta="Descargar el acta (PDF)" variante="secundario" icono="descargar" bloque onPress={() => avisar("Acta descargada en tus archivos.")} />
      {persona}

      <HojaActa
        visible={verActa}
        onCerrar={() => setVerActa(false)}
        fecha={fechaEntrega}
        fotos={[
          { nombre: "El premio", foto: fotos.premio },
          // Sin permiso de quien ganó no hay foto con la persona.
          ...(inicial !== "en-curso" || (permisoFotos && fotos.ganador) ? [{ nombre: `${laura} con el premio`, foto: fotos.ganador }] : []),
          { nombre: "Tarjeta de propiedad", foto: fotos.tarjeta },
        ]}
        firmas={[
          { titulo: "Firma de quien entrega", nombre: representante, papel: `En nombre de ${rifador.nombre}`, firmado: firmas.entrega ?? firmaDe("entrega") },
          { titulo: "Firma de quien recibe", nombre: nombreGanador, papel: "Recibe el premio", firmado: firmas.recibe ?? firmaDe("recibe") },
        ]}
        declaraciones={[
          { concepto: "Tu declaración", valor: `${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionPropia}` },
          { concepto: `Declaración de ${laura}`, valor: `${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionLaura}` },
        ]}
      />
    </Pantalla>
  );
}
