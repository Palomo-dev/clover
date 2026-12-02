/**
 * R16 · Entrega del premio: coordinar con el ganador verificado, llenar el acta el día de la
 * entrega (permiso de fotos, fotos con la cámara, firmas, declaración jurada), registrarla con
 * `repo.registrarEntrega` y esperar la validación de Clover.
 * Coljuegos 2025: el plazo de entrega sale de `reglas.plazoEntregaDias`; el de la declaración jurada, de
 * `reglas.plazoDeclaracionDiasHabiles` desde el acta (A-19); los documentos del acta y la declaración aceptan solo lo
 * que diga `LIMITES_ARCHIVO` (A-13: PDF). Las fotos tomadas con la cámara siguen como imagen (`foto_entrega`).
 * Variantes (`?variante=`): pendiente · propuesta · confirmada · en-curso · en-curso-lista ·
 * firma · registrada · validada · observaciones · cargando. `?seccion=fotos|declaracion|acta`.
 */
import {
  formatearBoleto,
  formatearFecha,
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
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { Image, Linking, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Campo, Casilla, Hoja, Icono, Interruptor, Pantalla, Tarjeta, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, espacio } from "@/tema";
import { CargaDocumento, elegirDocumento } from "@/flujos/f6/archivos";
import { ENTREGA_DISENO, ESCENA, GANADOR_EXTRA } from "@/flujos/f6/complementos";
import { CajaIcono, ChipEstado, EncabezadoCierre, Esqueleto, FilaDato, Hueso, HuesosFilas, Marcador, PasosAvance, Toast, useConfirmar, useToast } from "@/flujos/f6/componentes";
import { FIRMA_EJEMPLO, HojaFirma, TrazoFirma, type Firma } from "@/flujos/f6/firma";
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

const VARIANTES = ["pendiente", "propuesta", "confirmada", "en-curso", "en-curso-lista", "firma", "registrada", "validada", "observaciones", "cargando"] as const;
type Variante = (typeof VARIANTES)[number];
type Estado = Exclude<Variante, "en-curso-lista" | "firma" | "cargando">;

const PASOS = ["Coordinar", "Entregar", "Registrar", "Validación de Clover"];

export default function EntregaPremio() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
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
        <Aviso icono="alerta" texto={datos.error} accion={<Boton texto="Reintentar" variante="texto" onPress={datos.reintentar} />} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={{ titulo: "Entrega del premio" }}>
        <Esqueleto>
          <Hueso ancho="70%" alto={24} />
          <Tarjeta>
            <Hueso ancho="50%" alto={24} />
            <HuesosFilas n={5} alto={20} />
          </Tarjeta>
          <HuesosFilas n={3} alto={20} />
          <HuesosFilas n={3} alto={20} />
        </Esqueleto>
      </Pantalla>
    );
  }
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

interface Foto {
  uri?: string;
  hora: string;
  /** Nombre del archivo, si se eligió un documento en lugar de tomar la foto. */
  archivo?: string;
}

type ClaveFoto = "premio" | "ganador" | "tarjeta";

const NOMBRE_FOTO: Record<ClaveFoto, string> = {
  premio: "Foto del premio entregado",
  ganador: "Foto de la entrega con el ganador",
  tarjeta: "",
};

function Contenido({ variante, seccion, datos }: { variante: Variante; seccion?: string; datos: Datos }) {
  const repo = useRepositorio();
  const { rifa, rifador, reglas, resultado, liquidacion, conversaciones } = datos;
  const lista = variante === "en-curso-lista" || variante === "firma";
  const inicial: Estado = lista ? "en-curso" : (variante as Estado);
  const [estado, setEstado] = useState<Estado>(inicial);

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
  const cambiar = (k: keyof CamposEntrega) => (v: string) => setCampos((c) => ({ ...c, [k]: v }));

  // En curso: acta
  const [permisoFotos, setPermisoFotos] = useState(lista || estado === "validada" || estado === "registrada");
  const [permisoPublicar, setPermisoPublicar] = useState(estado === "validada");
  const [mostrarPerfil, setMostrarPerfil] = useState(true);
  const fotoLista: Foto = { hora: ENTREGA_DISENO.horaFotos };
  const [fotos, setFotos] = useState<Partial<Record<ClaveFoto, Foto>>>(lista ? { premio: fotoLista, ganador: fotoLista, tarjeta: fotoLista } : {});
  const [firmas, setFirmas] = useState<{ entrega?: { firma: Firma; hora: string }; recibe?: { firma: Firma; hora: string } }>(
    lista
      ? {
          entrega: { firma: FIRMA_EJEMPLO, hora: ENTREGA_DISENO.horaFirmaEntrega },
          ...(variante === "firma" ? {} : { recibe: { firma: FIRMA_EJEMPLO, hora: ENTREGA_DISENO.horaFirmaRecibe } }),
        }
      : {},
  );
  const [firmando, setFirmando] = useState<"entrega" | "recibe" | null>(variante === "firma" ? "recibe" : null);
  const [declaracion, setDeclaracion] = useState(variante === "en-curso-lista");
  const [declaracionGanador, setDeclaracionGanador] = useState<string | undefined>();
  const [errorTarjeta, setErrorTarjeta] = useState<string | undefined>();
  const [faltan, setFaltan] = useState<FaltaActa[]>([]);
  const [enviando, setEnviando] = useState(false);
  const confirmar = useConfirmar();
  const camara = usePermiso("camara");
  const [previa, setPrevia] = useState<ClaveFoto | null>(null);
  const toast = useToast();

  const scroll = useRef<ScrollViewInstance>(null);
  const bajar = (s: string) => (y: number) => {
    if (seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  const nombreTarjeta = `Tarjeta de propiedad o trámite de matrícula a nombre de ${laura}`;
  const nombreFoto = (k: ClaveFoto) => (k === "tarjeta" ? nombreTarjeta : NOMBRE_FOTO[k]);

  const tomar = async (k: ClaveFoto) => {
    let uri: string | undefined;
    if (Platform.OS !== "web") {
      const r = await ImagePicker.launchCameraAsync({ quality: 0.6 });
      if (r.canceled) return;
      uri = r.assets[0]?.uri;
    }
    setFotos((f) => ({ ...f, [k]: { uri, hora: ENTREGA_DISENO.horaFotos } }));
    setFaltan((x) => x.filter((y) => y !== (k === "premio" ? "fotoPremio" : "tarjeta")));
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
    setFaltan((x) => x.filter((y) => y !== "tarjeta"));
  };

  const acta = {
    fotoPremio: Boolean(fotos.premio),
    tarjeta: Boolean(fotos.tarjeta),
    firmaEntrega: Boolean(firmas.entrega),
    firmaRecibe: Boolean(firmas.recibe),
    declaracion,
  };

  const registrar = () => {
    const f = faltantesActa(acta);
    setFaltan(f);
    if (f.length) return;
    confirmar.pedir({
      titulo: "¿Registrar la entrega?",
      texto: "Después de registrarla no podrás cambiar el acta. Clover la revisa antes de liberar tu desembolso.",
      confirmar: "Registrar",
      onConfirmar: async () => {
        setEnviando(true);
        try {
          await repo.registrarEntrega(rifa.id, {
            fecha: "2027-01-22",
            lugar: campos.lugar,
            acta: "acta-entrega.pdf",
            declaracion: "declaracion-jurada.pdf",
          });
          setEstado("registrada");
        } finally {
          setEnviando(false);
        }
      },
    });
  };

  const enviarPropuesta = () => {
    const e = validarPropuesta(campos, ESCENA.propuesta, limite);
    setErrores(e);
    if (Object.keys(e).length === 0) setEstado("propuesta");
  };

  const chip =
    estado === "validada" ? (
      <ChipEstado texto="Premio entregado" tipo="verde" />
    ) : (
      <ChipEstado
        texto={
          estado === "en-curso" ? "Entrega en curso" : estado === "registrada" ? "Esperando validación" : estado === "observaciones" ? "Acta con observaciones" : "Entrega pendiente"
        }
      />
    );
  const actual = estado === "en-curso" ? 1 : estado === "observaciones" ? 2 : estado === "registrada" ? 3 : estado === "validada" ? 4 : 0;
  const soloLectura = estado === "registrada" || estado === "validada" || estado === "observaciones";

  // ---- Barra de acción
  let accion: ReactNode;
  if (estado === "pendiente") accion = <Boton texto={`Enviar la propuesta a ${laura}`} bloque onPress={enviarPropuesta} />;
  else if (estado === "propuesta") accion = <Boton texto="Registrar la entrega" bloque deshabilitado />;
  else if (estado === "confirmada")
    accion = (
      <>
        <Texto nivel="pie" tono="secundario" centrado>
          Podrás llenar el acta el día de la entrega.
        </Texto>
        <Boton texto="Registrar la entrega" bloque deshabilitado />
      </>
    );
  else if (estado === "en-curso")
    accion = (
      <>
        {faltan.length ? (
          <Texto nivel="pie" tono="error" centrado accessibilityLiveRegion="polite">
            {resumenFaltantes(faltan.length)}
          </Texto>
        ) : null}
        <Boton texto="Registrar la entrega" bloque cargando={enviando} onPress={registrar} />
      </>
    );
  else if (estado === "validada") accion = <Boton texto="Ver la liquidación" bloque onPress={() => router.push(`/rifa/${rifa.id}/liquidacion`)} />;
  else if (estado === "observaciones") accion = <Boton texto="Corregir el acta" bloque onPress={() => setEstado("en-curso")} />;

  const aprobado = liquidacion?.linea.find((l) => l.estado === "Aprobado")?.fecha;

  return (
    <Pantalla cabecera={{ titulo: "Entrega del premio" }} accion={accion} scrollProps={{ ref: scroll } as ScrollViewProps}>
      <EncabezadoCierre titulo={rifa.titulo} chip={chip} />
      <PasosAvance pasos={PASOS} actual={actual} />

      {estado === "registrada" ? (
        <Aviso
          icono="reloj"
          texto={`Registraste la entrega el ${fechaEntrega} a las ${ENTREGA_DISENO.horaRegistro}. Clover la revisa en hasta ${ENTREGA_DISENO.diasRevision} días hábiles. Te avisamos cuando la valide.`}
        />
      ) : estado === "validada" ? (
        <Aviso tipo="exito" icono="verificado" texto={`Clover validó la entrega el ${aprobado ? formatearFecha(aprobado) : ""}. Ya aprobamos tu desembolso.`} />
      ) : estado === "observaciones" ? (
        <Aviso icono="alerta" texto="Clover revisó tu acta y pide una foto más clara de la tarjeta de propiedad." />
      ) : null}

      {/* Ganador verificado */}
      {ganador && estado !== "en-curso" ? (
        <Tarjeta>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <CajaIcono icono="verificado" />
            <ChipEstado texto="Ganador" tipo="verde" icono="ganador" />
          </View>
          <Texto nivel="h3">{ganador.nombre}</Texto>
          <View>
            <FilaDato etiqueta="Documento" valor={`C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn}`} />
            <FilaDato etiqueta="Boleto" valor={resultado ? formatearBoleto(resultado.boletoGanador, tamano.cifras) : ""} />
            <FilaDato etiqueta="Ciudad" valor={ganador.ciudad} sans />
            <FilaDato etiqueta="Celular" valor={GANADOR_EXTRA.celular} />
            <FilaDato etiqueta="Identidad verificada" valor={formatearFecha(ganador.verificado)} linea={false} />
          </View>
          <Texto nivel="pie" tono="secundario">
            Usa estos datos solo para la entrega del premio.
          </Texto>
          <Boton
            texto={`Escribirle a ${laura}`}
            variante="secundario"
            icono="mensajes"
            bloque
            onPress={() => router.push(conversacion ? `/mensajes/${conversacion.id}` : "/mensajes")}
          />
        </Tarjeta>
      ) : null}

      {/* Estado 1 · Pendiente */}
      {estado === "pendiente" || estado === "propuesta" || estado === "confirmada" ? (
        <View style={{ gap: espacio[4] }} onLayout={(e) => bajar("datos")(e.nativeEvent.layout.y)}>
          <Texto nivel="h3">Datos de la entrega</Texto>
          <Texto>Propón fecha, hora y lugar. {laura} los confirma desde su app.</Texto>
          {estado === "propuesta" ? (
            <Aviso icono="reloj" texto={`Enviaste la propuesta el ${formatearFecha(ESCENA.propuesta)}. Esperando que ${laura} la confirme.`} />
          ) : estado === "confirmada" ? (
            <Aviso
              tipo="exito"
              icono="verificado"
              texto={`${laura} confirmó la entrega el ${formatearFecha(ESCENA.confirmada)}: ${campos.fecha} a las ${campos.hora} en ${ENTREGA_DISENO.lugarCorto}.`}
            />
          ) : null}
          <Campo
            etiqueta="Fecha de la entrega"
            value={campos.fecha}
            onChangeText={cambiar("fecha")}
            mono
            keyboardType="numbers-and-punctuation"
            placeholder="DD/MM/AAAA"
            deshabilitado={estado !== "pendiente"}
            ayuda={limite && plazoEntrega ? `Debe ser antes del ${formatearFecha(limite)}, ${plazoEntrega} días después del sorteo.` : undefined}
            error={errores.fecha}
            accesorio={<Icono nombre="fecha" tamano={20} color={claro.texto2} />}
          />
          <Campo
            etiqueta="Hora"
            value={campos.hora}
            onChangeText={cambiar("hora")}
            mono
            keyboardType="numbers-and-punctuation"
            placeholder="HH:MM"
            deshabilitado={estado !== "pendiente"}
            error={errores.hora}
            accesorio={<Icono nombre="reloj" tamano={20} color={claro.texto2} />}
          />
          <Campo
            etiqueta="Lugar"
            value={campos.lugar}
            onChangeText={cambiar("lugar")}
            multiline
            deshabilitado={estado !== "pendiente"}
            ayuda="Escribe la dirección completa."
            error={errores.lugar}
          />
          <Campo etiqueta="Quién entrega" value={campos.quien} onChangeText={cambiar("quien")} deshabilitado={estado !== "pendiente"} error={errores.quien} />
          <Campo
            etiqueta="Teléfono de contacto para la entrega"
            value={campos.telefono}
            onChangeText={cambiar("telefono")}
            keyboardType="phone-pad"
            mono
            deshabilitado={estado !== "pendiente"}
            error={errores.telefono}
          />
          {estado === "propuesta" ? <Boton texto="Cambiar la propuesta" variante="secundario" bloque onPress={() => setEstado("pendiente")} /> : null}
        </View>
      ) : null}

      {/* Estado 2 · En curso */}
      {estado === "en-curso" ? (
        <>
          <View>
            <View style={estilos.cita}>
              <Icono nombre="fecha" tamano={20} />
              <Texto mono>
                {fechaEntrega} · {ENTREGA_DISENO.hora}
              </Texto>
            </View>
            <View style={[estilos.cita, { borderBottomWidth: 0 }]}>
              <Icono nombre="ubicacion" tamano={20} />
              <Texto style={{ flex: 1 }}>{ENTREGA_DISENO.lugar}</Texto>
            </View>
          </View>
          <View style={{ gap: espacio[3] }} onLayout={(e) => bajar("acta")(e.nativeEvent.layout.y)}>
            <Texto nivel="h3">Acta de entrega</Texto>
            <FilasActa premio={rifa.premio.nombre} autorizacion={rifa.autorizacion} fecha={`${fechaEntrega} · ${ENTREGA_DISENO.hora}`} />
            <Casilla marcada={permisoFotos} onCambiar={setPermisoFotos}>
              {`${laura} autorizó tomar fotos de la entrega para el acta.`}
            </Casilla>
            <Casilla marcada={permisoPublicar} onCambiar={setPermisoPublicar}>
              {`${laura} autorizó publicar esas fotos en el perfil de ${rifador.nombre}.`}
            </Casilla>
            <Texto nivel="pie" tono="secundario">
              Pídele permiso antes de tomar las fotos. Si no autoriza, toma solo la foto del premio.
            </Texto>
          </View>

          <View style={{ gap: espacio[3] }} onLayout={(e) => bajar("fotos")(e.nativeEvent.layout.y)}>
            <Texto nivel="cuerpoFuerte" accessibilityRole="header">
              Fotos del acta
            </Texto>
            {(["premio", ...(permisoFotos ? (["ganador"] as const) : []), "tarjeta"] as ClaveFoto[]).map((k) => (
              <CargaFoto
                key={k}
                nombre={nombreFoto(k)}
                foto={fotos[k]}
                fecha={fechaEntrega}
                negado={camara.estado === "negado"}
                error={
                  k === "tarjeta" && errorTarjeta
                    ? errorTarjeta
                    : faltan.includes(k === "premio" ? "fotoPremio" : "tarjeta") && k !== "ganador"
                      ? TEXTO_FALTA[k === "premio" ? "fotoPremio" : "tarjeta"]
                      : undefined
                }
                onTomar={() => pedirFoto(k)}
                onQuitar={() => setFotos((f) => ({ ...f, [k]: undefined }))}
                onArchivo={k === "tarjeta" ? () => void elegirArchivo() : undefined}
                textoArchivo={k === "tarjeta" ? textoArchivosPermitidos("acta_entrega") : undefined}
              />
            ))}
          </View>

          <View style={{ gap: espacio[2] }} onLayout={(e) => bajar("firmas")(e.nativeEvent.layout.y)}>
            <Texto nivel="cuerpoFuerte" accessibilityRole="header">
              Firmas
            </Texto>
            <FilaFirma
              titulo="Firma de quien entrega"
              persona={`${representante} · ${rifador.nombre}`}
              firmado={firmas.entrega}
              fecha={fechaEntrega}
              error={faltan.includes("firmaEntrega") ? TEXTO_FALTA.firmaEntrega : undefined}
              onFirmar={() => setFirmando("entrega")}
            />
            <FilaFirma
              titulo="Firma de quien recibe"
              persona={nombreGanador}
              firmado={firmas.recibe}
              fecha={fechaEntrega}
              error={faltan.includes("firmaRecibe") ? TEXTO_FALTA.firmaRecibe : undefined}
              onFirmar={() => setFirmando("recibe")}
            />
          </View>

          <View style={{ gap: espacio[3] }} onLayout={(e) => bajar("declaracion")(e.nativeEvent.layout.y)}>
            <Texto nivel="h3">Declaración jurada</Texto>
            <ScrollView style={estilos.declaracion} nestedScrollEnabled contentContainerStyle={{ padding: espacio[4] }}>
              <Texto>
                Yo, {representante}, representante legal de {rifador.nombre}, NIT <Texto mono>{rifador.nit}</Texto>, declaro bajo la gravedad de juramento que el{" "}
                <Texto mono>{fechaEntrega}</Texto> entregué a {nombreGanador}, C.C. terminada en <Texto mono>{GANADOR_EXTRA.cedulaTerminaEn}</Texto>, el premio {rifa.premio.nombre} de la rifa autorizada con la{" "}
                <Texto mono>{rifa.autorizacion}</Texto>, nuevo y a su nombre, y que los datos de esta acta son ciertos.
              </Texto>
            </ScrollView>
            <Casilla
              marcada={declaracion}
              onCambiar={(v) => {
                setDeclaracion(v);
                if (v) setFaltan((x) => x.filter((y) => y !== "declaracion"));
              }}
              error={faltan.includes("declaracion") ? TEXTO_FALTA.declaracion : undefined}
            >
              Leí la declaración y la firmo como representante legal.
            </Casilla>
            <FilaDato
              etiqueta={`Declaración jurada de ${laura}`}
              valor={lista ? `Recibida ${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionLaura}` : declaracionGanador ? "Subida por ti, en PDF" : "Pendiente: la firma desde su app"}
              apilado
              sans={!lista}
              gris
              linea={false}
            />
            {!lista ? (
              <>
                <Texto nivel="pie" tono="secundario">
                  {plazoDeclaracion
                    ? `La declaración de ${laura} debe quedar en Clover a más tardar ${plazoDeclaracion} después del acta. Ella la firma desde su app; si la firmó en papel, súbela tú.`
                    : `${laura} la firma desde su app. Si la firmó en papel, súbela tú.`}
                </Texto>
                <CargaDocumento
                  proposito="declaracion_jurada"
                  texto={`Subir la declaración de ${laura}`}
                  archivo={declaracionGanador}
                  onArchivo={setDeclaracionGanador}
                />
              </>
            ) : null}
          </View>
        </>
      ) : null}

      {/* Estados 3 y 4 · Acta en solo lectura */}
      {soloLectura ? (
        <View style={{ gap: espacio[3] }} onLayout={(e) => bajar("acta")(e.nativeEvent.layout.y)}>
          <Texto nivel="h3">Acta de entrega</Texto>
          <FilasActa premio={rifa.premio.nombre} autorizacion={rifa.autorizacion} fecha={`${fechaEntrega} · ${ENTREGA_DISENO.hora}`} />
          <View style={estilos.minis}>
            {["Premio entregado", "Entrega con el ganador", "Tarjeta de propiedad"].map((t) => (
              <View key={t} style={{ flex: 1, gap: 4 }}>
                <Marcador icono="imagen" style={{ aspectRatio: 1 }} />
                <Texto nivel="pie" tono="secundario">
                  {t}
                </Texto>
              </View>
            ))}
          </View>
          <FilaFirma titulo="Firma de quien entrega" persona={`${representante} · ${rifador.nombre}`} firmado={{ firma: FIRMA_EJEMPLO, hora: ENTREGA_DISENO.horaFirmaEntrega }} fecha={fechaEntrega} />
          <FilaFirma titulo="Firma de quien recibe" persona={nombreGanador} firmado={{ firma: FIRMA_EJEMPLO, hora: ENTREGA_DISENO.horaFirmaRecibe }} fecha={fechaEntrega} />
          <Texto nivel="h3">Declaración jurada</Texto>
          <View>
            <FilaDato etiqueta="Tu declaración" valor={`Firmada ${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionPropia}`} gris />
            <FilaDato etiqueta={`Declaración jurada de ${laura}`} valor={`Recibida ${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionLaura}`} gris linea={false} />
          </View>
          {estado === "validada" ? (
            <View style={{ gap: espacio[1] }}>
              <Texto nivel="cuerpoFuerte">Fotos publicadas en tu perfil</Texto>
              <Interruptor etiqueta="Mostrar en mi perfil" activo={mostrarPerfil} onCambiar={setMostrarPerfil} />
            </View>
          ) : null}
          <Boton texto="Descargar el acta (PDF)" variante="secundario" icono="descargar" bloque onPress={() => toast.mostrar("Descargamos el acta de entrega")} />
        </View>
      ) : null}

      <HojaFirma
        visible={firmando !== null}
        titulo={firmando === "entrega" ? "Firma de quien entrega" : "Firma de quien recibe"}
        linea={firmando === "entrega" ? `${representante} · ${rifador.nombre}` : `${nombreGanador} · C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn}`}
        onCerrar={() => setFirmando(null)}
        onGuardar={(f) => {
          const k = firmando;
          if (!k) return;
          setFirmas((x) => ({ ...x, [k]: { firma: f, hora: k === "entrega" ? ENTREGA_DISENO.horaFirmaEntrega : ENTREGA_DISENO.horaFirmaRecibe } }));
          setFaltan((x) => x.filter((y) => y !== (k === "entrega" ? "firmaEntrega" : "firmaRecibe")));
          setFirmando(null);
        }}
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
            <Boton texto="Ahora no" variante="texto" onPress={() => setPrevia(null)} />
          </>
        }
      >
        <View style={{ gap: espacio[4] }}>
          <CajaIcono icono="camara" tamano={64} />
          <Texto nivel="h2">Clover necesita tu cámara</Texto>
          <Texto>La usamos para tomar las fotos del acta de entrega. Las fotos se guardan con la fecha y la hora en que las tomas.</Texto>
        </View>
      </Hoja>
      <Toast texto={toast.texto} flotante={false} />
      {camara.dialogo}
      {confirmar.dialogo}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Piezas de la pantalla

function FilasActa({ premio, autorizacion, fecha }: { premio: string; autorizacion?: string; fecha: string }) {
  return (
    <View>
      <FilaDato etiqueta="Premio" valor={premio} sans />
      <FilaDato etiqueta="Serial" valor={ENTREGA_DISENO.serial} />
      {autorizacion ? <FilaDato etiqueta="Rifa" valor={autorizacion} /> : null}
      <FilaDato etiqueta="Entrega" valor={fecha} linea={false} />
    </View>
  );
}

function CargaFoto({
  nombre,
  foto,
  fecha,
  negado,
  error,
  onTomar,
  onQuitar,
  onArchivo,
  textoArchivo,
}: {
  nombre: string;
  foto?: Foto;
  fecha: string;
  negado: boolean;
  error?: string;
  onTomar: () => void;
  onQuitar: () => void;
  onArchivo?: () => void;
  /** Lo que acepta el selector de archivos, dicho antes de elegir («Solo PDF, hasta 10 MB.»). */
  textoArchivo?: string;
}) {
  if (foto) {
    return (
      <View style={estilos.foto}>
        {foto.uri ? <Image source={{ uri: foto.uri }} style={estilos.miniatura} accessibilityLabel={nombre} /> : <Marcador icono="imagen" style={estilos.miniatura} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="cuerpoFuerte">{nombre}</Texto>
          <Texto nivel="pie" mono tono="secundario">
            {foto.archivo ?? `${fecha} · ${foto.hora}`}
          </Texto>
          <View style={{ flexDirection: "row", marginLeft: -espacio[2] }}>
            <Boton texto="Repetir" variante="texto" etiqueta={`Repetir: ${nombre}`} onPress={onTomar} />
            <Boton texto="Quitar" variante="texto" etiqueta={`Quitar: ${nombre}`} onPress={onQuitar} />
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={[estilos.foto, { flexDirection: "column", alignItems: "stretch" }, error ? { borderColor: claro.error, borderWidth: 2 } : null]}>
      <Texto nivel="cuerpoFuerte">{nombre}</Texto>
      {negado ? (
        <>
          <Texto>No tenemos permiso para usar tu cámara. Actívalo en Ajustes para tomar las fotos del acta.</Texto>
          <Boton texto="Abrir Ajustes" variante="secundario" icono="ajustes" onPress={() => void Linking.openSettings()} />
          {onArchivo ? (
            <>
              <Boton texto="Elegir un archivo" variante="texto" icono="adjuntar" etiqueta={`Elegir un archivo. ${textoArchivo ?? ""}`.trim()} onPress={onArchivo} />
              {textoArchivo ? (
                <Texto nivel="pie" tono="secundario">
                  {textoArchivo}
                </Texto>
              ) : null}
            </>
          ) : null}
        </>
      ) : (
        <Boton texto="Tomar foto" variante="secundario" icono="camara" etiqueta={`Tomar foto: ${nombre}`} onPress={onTomar} />
      )}
      {error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}

function FilaFirma({
  titulo,
  persona,
  firmado,
  fecha,
  error,
  onFirmar,
}: {
  titulo: string;
  persona: string;
  firmado?: { firma: Firma; hora: string };
  fecha: string;
  error?: string;
  onFirmar?: () => void;
}) {
  return (
    <View style={estilos.firma}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {persona}
        </Texto>
        {firmado ? (
          <Texto nivel="pie" mono>
            Firmado {fecha} · {firmado.hora}
          </Texto>
        ) : null}
        {error ? (
          <Texto nivel="pie" tono="error">
            {error}
          </Texto>
        ) : null}
      </View>
      {firmado ? <TrazoFirma firma={firmado.firma} /> : onFirmar ? <Boton texto="Firmar" variante="secundario" icono="firma" etiqueta={`Firmar: ${titulo}`} onPress={onFirmar} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cita: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3], borderBottomWidth: 1, borderBottomColor: claro.linea },
  foto: {
    flexDirection: "row",
    gap: espacio[3],
    alignItems: "flex-start",
    padding: espacio[3],
    borderWidth: 1,
    borderColor: claro.linea,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  miniatura: { width: 72, height: 72 },
  firma: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3], borderBottomWidth: 1, borderBottomColor: claro.linea },
  declaracion: { maxHeight: 176, backgroundColor: claro.superficie, borderTopLeftRadius: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  minis: { flexDirection: "row", gap: espacio[2] },
});
