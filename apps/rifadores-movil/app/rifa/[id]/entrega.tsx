/**
 * R16 · Entrega del premio: coordinar con quien ganó, llenar el acta el día de la entrega, registrarla y esperar la
 * validación de Clover. Con el servidor y en los combos manda `EntregaServidor`: la etapa sale de la entrega. Lo de aquí
 * es la rifa sencilla con los datos de ejemplo, que recorre los tableros.
 * Coljuegos 2025: el plazo de entrega sale de `reglas.plazoEntregaDias`; el de la declaración, de
 * `reglas.plazoDeclaracionDiasHabiles` desde el acta (A-19); los documentos aceptan solo lo que diga `LIMITES_ARCHIVO`.
 * Variantes (`?variante=`): pendiente · propuesta · confirmada · en-curso · en-curso-lista ·
 * firma · registrada · validada · observaciones · cargando. `?seccion=acta|fotos|firmas|declaracion` abre ese paso
 * del acta; ya registrada, `acta` abre sus fotos y firmas. `?premio=` abre la entrega de un premio del combo.
 */
import { formatearFecha, numeroBoleto, sumarDias, tamanoDe, type Conversacion, type FechaISO, type Liquidacion, type ReglasRifa, type ResultadoSorteo, type Rifa, type Rifador } from "@clover/datos-rifadores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { BarraPasos, Bloque, Boton, Campo, ErrorCarga, Fila, Grupo, Icono, Interruptor, Pantalla, Pasos, Seccion, Tarjeta, Texto, TituloGrande } from "@/locales";
import { claro, espacio } from "@/tema";
import { EntregaServidor } from "@/flujos/f6/EntregaServidor";
import { ActaPasos, papelTexto, type TextosActa } from "@/flujos/f6/ActaPasos";
import { BloqueCita, HojaActa, TarjetaPersona, type Firmado } from "@/flujos/f6/acta";
import { ACTA_VACIA, useActa, type BorradorActa, type FotoActa } from "@/flujos/f6/borradorActa";
import { CampoFecha, CampoHora } from "@/flujos/f6/CampoFecha";
import { ENTREGA_DISENO, ESCENA, GANADOR_EXTRA } from "@/flujos/f6/complementos";
import { FIRMA_EJEMPLO } from "@/flujos/f6/firma";
import { elegirVariante, primerNombre, textoDiasHabiles, validarPropuesta, type CamposEntrega, type ErroresEntrega } from "@/flujos/f6/logica";
import { FilasDato, Silueta, useAviso } from "@/flujos/f6/partes";

const VARIANTES = ["pendiente", "propuesta", "confirmada", "en-curso", "en-curso-lista", "firma", "registrada", "validada", "observaciones", "cargando"] as const;
type Variante = (typeof VARIANTES)[number];
type Estado = Exclude<Variante, "en-curso-lista" | "firma" | "cargando">;

const PASOS = ["Coordinar", "Entregar", "Registrar", "Validación de Clover"];
const PASO_DE: Record<string, number> = { acta: 0, fotos: 1, firmas: 2, declaracion: 3 };

export default function EntregaPremio() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string; premio?: string }>();
  const premioId = params.premio || undefined;
  const id = params.id ?? "RF-00142";
  const api = useRepositorio().origen === "api";
  const datos = useCarga(
    async (repo) => {
      const [rifa, rifador, reglas, resultado, entrega, liquidacion, conversaciones] = await Promise.all([
        repo.obtenerRifa(id),
        repo.obtenerRifador(),
        repo.obtenerReglas(),
        repo.obtenerResultado(id),
        repo.obtenerEntrega(id, premioId),
        // Ni la liquidación ni los mensajes hacen falta para entregar: si fallan, la entrega se abre igual.
        repo.obtenerLiquidacion(id).catch(() => null),
        repo.listarConversaciones().catch((): Conversacion[] => []),
      ]);
      return { rifa, rifador, reglas, resultado, entrega, liquidacion, conversaciones };
    },
    [id, premioId],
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
  // Sin guion: la fecha, la persona y el estado son los de la entrega.
  if (api || datos.datos.entrega.combo) return <EntregaServidor key={`${id}-${premioId ?? ""}`} datos={datos.datos} premioId={premioId} actualizando={datos.actualizando} onRecargar={datos.recargar} />;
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

const FOTO: FotoActa = { nombre: "foto.jpg", hora: ENTREGA_DISENO.horaFotos, estado: "lista" };
const firmaDe = (quien: "entrega" | "recibe"): Firmado => ({ firma: FIRMA_EJEMPLO, hora: quien === "entrega" ? ENTREGA_DISENO.horaFirmaEntrega : ENTREGA_DISENO.horaFirmaRecibe });

/** El acta llena de los tableros. */
const actaDeMuestra = ({ corrige, sinFirma }: { corrige: boolean; sinFirma: boolean }): BorradorActa => ({
  ...ACTA_VACIA,
  permisoFotos: true,
  fotos: { premio: FOTO, ganador: FOTO, ...(corrige ? {} : { tarjeta: FOTO }) },
  firmas: { entrega: firmaDe("entrega"), ...(sinFirma ? {} : { recibe: firmaDe("recibe") }) },
  declaro: !sinFirma,
  guardado: "09:41",
});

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
  const corrige = variante === "observaciones";
  const [sembrada] = useState<BorradorActa | undefined>(() => (lista || corrige ? actaDeMuestra({ corrige, sinFirma: variante === "firma" }) : variante === "en-curso" ? ACTA_VACIA : undefined));
  const acta = useActa(rifa.id, sembrada);
  const [mostrarPerfil, setMostrarPerfil] = useState(true);
  const [verActa, setVerActa] = useState(seccion === "acta" && variante !== "en-curso");
  const { aviso, descargar, bajando } = useAviso();

  const vehiculo = Boolean(rifa.evidencias.find((x) => x.id === "serial")?.datos?.vin) || /moto|carro|veh[ií]culo/i.test(rifa.premio.categoria);
  const t: TextosActa = {
    corto: laura,
    ganador: nombreGanador,
    documento: `C.C. terminada en ${GANADOR_EXTRA.cedulaTerminaEn}`,
    entrega: representante,
    empresa: rifador.nombre,
    nit: `NIT ${rifador.nit}`,
    premioCorto: "el premio",
    premio: rifa.premio.nombre,
    vehiculo,
    serial: ENTREGA_DISENO.serial,
    rifaId: rifa.id,
    nivel: rifa.autorizacion ? `5 garantías · ${rifa.autorizacion}` : "Verificada por Clover",
    fecha: fechaEntrega,
    ciudad: "Cali",
    plazo: plazoDeclaracion ? `hasta ${plazoDeclaracion} después del acta` : "",
  };
  const registrar = async () => {
    await repo.registrarEntrega(rifa.id, { fecha: "2027-01-22", lugar: campos.lugar, acta: "acta-entrega.pdf", declaracion: "declaracion-jurada.pdf" });
    setEstado("registrada");
  };

  const enviarPropuesta = () => {
    const e = validarPropuesta(campos, ESCENA.propuesta, limite);
    setErrores(e);
    if (Object.keys(e).length === 0) setEstado("propuesta");
  };

  const salirDelActa = () => (inicial === "en-curso" ? (router.canGoBack() ? router.back() : router.replace(`/rifa/${rifa.id}/panel` as Href)) : setEstado(inicial === "pendiente" ? "confirmada" : inicial));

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

  const barra = (n: number) => <BarraPasos actual={n} total={PASOS.length} nombre={PASOS[n - 1] ?? ""} />;

  if (estado === "en-curso") return <ActaPasos t={t} b={acta.b} cambiar={acta.cambiar} pasoInicial={paso} intentoInicial={corrige} firmandoInicial={variante === "firma" ? "recibe" : null} onSalir={salirDelActa} onRegistrar={registrar} />;

  // ---------------------------------------------------------------- Coordinar
  if (estado === "pendiente") {
    return (
      <Pantalla
        key="pendiente"
        cabecera={{ titulo: "Entrega del premio" }}
        bajoCabecera={barra(1)}
        accion={<Boton texto="Enviar la propuesta" variante="compra" etiqueta={`Enviar la propuesta a ${laura}`} bloque onPress={enviarPropuesta} />}
      >
        <TituloGrande detalle={`Propón cuándo y dónde le entregas el premio.`}>{`Coordina con ${laura}`}</TituloGrande>
        {persona}
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
            <CampoFecha etiqueta="Fecha" valor={campos.fecha} onCambiar={cambiar("fecha")} error={errores.fecha} minimo={ESCENA.propuesta} maximo={limite} style={{ flex: 1.15 }} />
            <CampoHora valor={campos.hora} onCambiar={cambiar("hora")} error={errores.hora} style={{ flex: 1 }} />
          </View>
          {limite && plazoEntrega && !errores.fecha ? (
            <Texto nivel="rotulo" tono="secundario">
              {`Debe ser antes del ${formatearFecha(limite)}, ${plazoEntrega} días desde que Clover verificó a quien ganó.`}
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
              ? "Lleva el premio, los papeles y tu celular con batería."
              : "Te avisamos cuando confirme o te proponga otra hora."
          }
        >
          {confirmada ? `${laura} confirmó` : `Esperamos a ${laura}`}
        </TituloGrande>
        <BloqueCita rotulo={confirmada ? "Se ven el" : "Le propusiste"} fecha={campos.fecha} hora={campos.hora} lugar={campos.lugar} quien={campos.quien} />
        {persona}
        {confirmada ? (
          <Seccion titulo="Ese día">
            <Tarjeta>
              <Pasos
                pasos={[
                  { titulo: "Pide permiso y toma las fotos", estado: "actual" },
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
  const fotosActa = [
    { nombre: "El premio", foto: acta.b.fotos.premio },
    // Sin permiso de quien ganó no hay foto con la persona.
    ...(inicial !== "en-curso" || (acta.b.permisoFotos && acta.b.fotos.ganador) ? [{ nombre: `${laura} con el premio`, foto: acta.b.fotos.ganador }] : []),
    { nombre: papelTexto(t), foto: acta.b.fotos.tarjeta },
  ];
  const validado = liquidacion?.linea.find((l) => l.estado === "Aprobado")?.fecha;
  return (
    <Pantalla
      key={estado}
      cabecera={{ titulo: "Entrega del premio" }}
      bajoCabecera={barra(estado === "observaciones" ? 3 : 4)}
      encima={aviso}
      contenidoStyle={{ gap: 14 }}
      accion={estado === "observaciones" ? <Boton texto="Corregir el acta" variante="compra" bloque onPress={() => (setPaso(1), setEstado("en-curso"))} /> : undefined}
    >
      {estado === "registrada" ? (
        <Bloque tono="menta" style={{ gap: espacio[2] }}>
          <Texto nivel="h1" tono="verde">
            Clover está revisando tu acta
          </Texto>
          <Texto nivel="cuerpoFuerte" tono="verde">
            {`Te avisamos en máximo ${textoDiasHabiles(reglas.revisionActaDiasHabiles ?? ENTREGA_DISENO.diasRevision)}.`}
          </Texto>
        </Bloque>
      ) : estado === "validada" ? (
        <Bloque tono="trebol" style={{ gap: espacio[2] }}>
          <Texto nivel="h1" style={{ fontSize: 42, lineHeight: 46 }}>
            Premio entregado
          </Texto>
          <Texto nivel="cuerpoFuerte">Clover validó el acta{validado ? ` el ${formatearFecha(validado)}` : ""}. Ya estamos preparando tu desembolso.</Texto>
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
          <Texto>{`En la tarjeta de propiedad no se alcanza a leer el nombre de ${laura}.`}</Texto>
          <Texto nivel="pie" tono="secundario">
            Equipo de Clover · 23/01/2027 · 11:10
          </Texto>
        </Tarjeta>
      )}

      {estado === "validada" ? (
        <Tarjeta style={{ paddingVertical: espacio[1] }}>
          <Interruptor etiqueta="Mostrar en mi perfil" detalle={`Sale el premio, sin el nombre de ${laura}`} activo={mostrarPerfil} onCambiar={setMostrarPerfil} />
        </Tarjeta>
      ) : null}

      <Tarjeta style={{ paddingVertical: espacio[1] }}>
        <FilasDato
          filas={[
            { concepto: "Premio", valor: rifa.premio.nombre },
            { concepto: "Recibió", valor: nombreGanador },
            { concepto: "Entregó", valor: representante },
            { concepto: "Fecha", valor: `${fechaEntrega} · ${ENTREGA_DISENO.horaRegistro}` },
          ]}
        />
      </Tarjeta>
      <Grupo>
        <Fila icono="firma" titulo="Fotos y firmas" detalle={`${fotosActa.length} fotos · 2 firmas`} onPress={() => setVerActa(true)} />
      </Grupo>
      <Boton texto="Descargar el acta" etiqueta="Descargar el acta (PDF)" variante="secundario" icono="descargar" bloque cargando={bajando === "acta_entrega"} onPress={() => void descargar({ clave: "acta_entrega", rifaId: rifa.id }, "Acta descargada en tus archivos.")} />
      {persona}

      <HojaActa
        visible={verActa}
        onCerrar={() => setVerActa(false)}
        fecha={fechaEntrega}
        fotos={fotosActa}
        firmas={[
          { titulo: `Firma de ${representante}`, nombre: representante, papel: `En nombre de ${rifador.nombre}`, firmado: acta.b.firmas.entrega ?? firmaDe("entrega") },
          { titulo: `Firma de ${nombreGanador}`, nombre: nombreGanador, papel: "Recibe el premio", firmado: acta.b.firmas.recibe ?? firmaDe("recibe") },
        ]}
        declaraciones={[
          { concepto: "Tu declaración", valor: `${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionPropia}` },
          { concepto: `Declaración de ${laura}`, valor: `${fechaEntrega} · ${ENTREGA_DISENO.horaDeclaracionLaura}` },
        ]}
      />
    </Pantalla>
  );
}
