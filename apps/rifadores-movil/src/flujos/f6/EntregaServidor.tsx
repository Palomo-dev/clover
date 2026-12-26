/**
 * R16 con el servidor, y los combos también con los datos de ejemplo. La etapa sale siempre de la entrega que devuelve el
 * repositorio: coordinar, aceptar lo que propuso quien ganó, llenar y registrar el acta, corregirla y ver la validación.
 * En un combo, sin `?premio=` se ve la lista; con premio, su entrega (o los papeles, si es una vivienda).
 */
import { deEse, conArticulo, formatearFecha, numeroBoleto, tamanoDe, type Conversacion, type Entrega, type ReglasRifa, type ResultadoSorteo, type Rifa, type Rifador } from "@clover/datos-rifadores";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { subirAlServidor } from "@/datos/subir";
import { BarraPasos, Bloque, Boton, Campo, Chip, FilaChips, Icono, Pantalla, Pasos, Seccion, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { claro, espacio } from "@/tema";
import { BloqueCita, TarjetaPersona } from "./acta";
import { ActaPasos, SubirDeclaracion, type TextosActa } from "./ActaPasos";
import { elegirDocumento } from "./archivos";
import { ACTA_VACIA, horaAhora, useActa, type FotoActa } from "./borradorActa";
import { CampoFecha, CampoHora } from "./CampoFecha";
import { EntregaVivienda, ListaEntregas, type QuienGano } from "./EntregaComboVista";
import { ciudadDe, horaCorta, pasoVivienda, quienResponde } from "./entregaCombo";
import { firmaParaSubir } from "./firmaPng";
import { leerFecha, primerNombre, textoDiasHabiles, validarPropuesta, type CamposEntrega, type ErroresEntrega, hoyEnBogota } from "./logica";
import { FilasDato, useAtras, useAviso } from "./partes";

const PASOS = ["Coordinar", "Entregar", "Registrar", "Validación de Clover"];

export interface DatosEntrega {
  rifa: Rifa;
  rifador: Rifador;
  reglas: ReglasRifa;
  resultado: ResultadoSorteo | null;
  entrega: Entrega;
  conversaciones: Conversacion[];
}

type Etapa = "pendiente" | "enviada" | "contrapropuesta" | "confirmada" | "registrada" | "observaciones" | "validada";

/** En qué va la entrega, según lo que devolvió el servidor. */
export function etapaDe(e: Entrega): Etapa {
  if (e.estado === "Validada") return "validada";
  if (e.correccion && e.puedeRegistrarActa) return "observaciones";
  if (e.estado === "Pendiente de validación") return "registrada";
  if (e.acordada && e.fecha) return "confirmada";
  if (e.fecha && e.propuestaPor === "ganador") return "contrapropuesta";
  return e.fecha && e.lugar ? "enviada" : "pendiente";
}

export function EntregaServidor({ datos, premioId, modoInicial = null, actualizando, onRecargar }: { datos: DatosEntrega; premioId?: string; modoInicial?: "acta" | null; actualizando?: boolean; onRecargar: () => void }) {
  const repo = useRepositorio();
  const { rifa, rifador, reglas, resultado, conversaciones } = datos;
  const [propia, setPropia] = useState<Entrega | null>(null);
  const entrega = propia ?? datos.entrega;
  const [modo, setModo] = useState<"proponer" | "aceptar" | "acta" | null>(modoInicial);
  const [enviando, setEnviando] = useState(false);
  const [declaracion, setDeclaracion] = useState<FotoActa | undefined>();
  const [errorPdf, setErrorPdf] = useState("");
  const acta = useActa(`${rifa.id}-${premioId ?? "unico"}`);
  const { aviso, avisar, descargar, bajando } = useAviso();
  useAtras(modo === "proponer" || modo === "aceptar", () => setModo(null));

  // Al volver de un premio del combo (o de los mensajes) se consulta otra vez.
  const visitas = useRef(0);
  useFocusEffect(
    useCallback(() => {
      if (visitas.current++ > 0) {
        setPropia(null);
        onRecargar();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al volver a la pantalla
    }, []),
  );

  const premio = premioId ? entrega.combo?.premios.find((p) => p.id === premioId) : undefined;
  const nombrePremio = premio?.nombre ?? entrega.premio?.nombre ?? rifa.premio.nombre;
  const ge = resultado?.ganadorEntrega;
  const ganador = ge?.nombreCompleto || resultado?.ganador?.nombre || entrega.ganador?.nombre || "";
  const corto = primerNombre(ganador);
  const verificada = ge ? ge.verificacionIdentidad === "verificada" : Boolean(resultado?.ganador);
  const etapa = etapaDe(entrega);
  const cabecera = { titulo: premio ? premio.nombre : "Entrega del premio" };

  if (!resultado?.vendido || !ganador || (!verificada && etapa === "pendiente")) {
    const espera = Boolean(resultado?.vendido && ganador);
    return (
      <Pantalla cabecera={cabecera} onActualizar={onRecargar} actualizando={actualizando}>
        <Vacio
          icono={espera ? "verificado" : "premio"}
          titulo={espera ? "Falta verificar a quien ganó" : "La entrega empieza después del sorteo"}
          texto={espera ? "Clover está verificando su identidad. Podrás coordinar la entrega cuando termine." : "Cuando alguien gane y Clover verifique su identidad, aquí coordinas la entrega."}
          accion={<Boton texto="Volver a consultar" variante="secundario" bloque onPress={onRecargar} />}
        />
      </Pantalla>
    );
  }

  const boleto = ge?.numero ?? numeroBoleto(resultado.boletoGanador, tamanoDe(rifa.boletos, reglas.tamanos).cifras);
  const ciudad = ge?.ciudad || resultado.ganador?.ciudad;
  const conversacion = conversaciones.find((c) => c.tipo === "comprador" && (c.titulo === resultado.ganador?.alias || c.titulo === ge?.nombrePublico));
  const escribirle = () => router.push((conversacion ? `/mensajes/${conversacion.id}` : "/mensajes") as Href);
  const quien: QuienGano = { nombre: ganador, corto, ciudad, boleto, escribirle };

  if (entrega.combo && !premioId) return <ListaEntregas rifa={rifa} entrega={entrega} quien={quien} actualizando={actualizando} onActualizar={onRecargar} />;
  if (premio && entrega.vivienda && pasoVivienda(entrega.vivienda) && etapa === "pendiente") return <EntregaVivienda rifa={rifa} premio={premio} entrega={entrega} quien={quien} onCambiar={setPropia} />;

  const hacer = async (accion: () => Promise<Entrega>) => {
    setEnviando(true);
    try {
      setPropia(await accion());
      setModo(null);
    } catch (e) {
      avisar(mensajeServidor(e) ?? "No pudimos enviarlo. Revisa tu conexión e intenta de nuevo.", "alerta");
    } finally {
      setEnviando(false);
    }
  };

  const elPremio = premio ? conArticulo(premio) : "el premio";
  const serial = rifa.evidencias.find((x) => x.id === "serial")?.datos;
  const numeroSerial = serial?.vin ?? serial?.serial ?? serial?.imei;
  const vehiculo = premio ? premio.tipo === "vehiculo" : Boolean(serial?.vin) || /moto|carro|veh[ií]culo/i.test(rifa.premio.categoria);
  const representante = rifador.representante?.nombre ?? rifador.nombre;
  const plazo = textoDiasHabiles(reglas.plazoDeclaracionDiasHabiles);
  const vence = entrega.vence?.slice(0, 10);
  const responde = quienResponde(rifa);

  // ---------------------------------------------------------------- El acta
  if (modo === "acta") {
    const t: TextosActa = {
      corto,
      ganador,
      entrega: entrega.quienEntrega || representante,
      empresa: rifador.nombre,
      nit: rifador.nit ? `NIT ${rifador.nit}` : "",
      premioCorto: elPremio,
      premio: nombrePremio,
      vehiculo,
      serial: numeroSerial ? String(numeroSerial) : undefined,
      rifaId: rifa.id,
      nivel: rifa.autorizacion ? `5 garantías · ${rifa.autorizacion}` : "Verificada por Clover",
      fecha: formatearFecha(hoyEnBogota()),
      ciudad: ciudadDe(entrega.lugar),
      plazo: plazo ? `hasta ${plazo} después del acta` : "",
    };
    const registrar = async () => {
      const b = acta.actual();
      const firma = async (k: "entrega" | "recibe") => {
        const f = b.firmas[k];
        return f ? (await repo.subirArchivo("foto_entrega", firmaParaSubir(f.firma, `firma-${k}.png`), `firma-${k}.png`)).referencia : undefined;
      };
      const [firmaEntregaRef, firmaRecibeRef] = await Promise.all([firma("entrega"), firma("recibe")]);
      const nueva = await repo.registrarActa(
        rifa.id,
        {
          ...(b.codigo.trim() ? { codigo: b.codigo.trim() } : {}),
          ...(entrega.lugar ? { lugar: entrega.lugar } : {}),
          ...(numeroSerial && !premio ? { serial: String(numeroSerial) } : {}),
          ...(b.fotos.premio?.referencia ? { fotoPremioRef: b.fotos.premio.referencia } : {}),
          ...(b.permisoFotos && b.fotos.ganador?.referencia ? { fotoConGanadorRef: b.fotos.ganador.referencia } : {}),
          ...(b.fotos.tarjeta?.referencia ? { tarjetaPropiedadRef: b.fotos.tarjeta.referencia } : {}),
          ...(firmaEntregaRef ? { firmaEntregaRef } : {}),
          ...(firmaRecibeRef ? { firmaRecibeRef } : {}),
          autorizaFotos: b.permisoFotos,
          autorizaPublicar: b.permisoPerfil,
          aceptaDeclaracion: b.declaro,
          cedulaVistaEnPersona: b.cedulaVista,
        },
        premioId,
      );
      // El acta ya quedó: si la declaración de quien ganó no sube, se puede subir después desde esta pantalla.
      if (b.declaracionGanador?.referencia) {
        await repo.guardarDeclaracionGanador(rifa.id, b.declaracionGanador.referencia, premioId).then(
          () => setDeclaracion(b.declaracionGanador),
          () => undefined,
        );
      }
      acta.cambiar(ACTA_VACIA);
      acta.borrar();
      setPropia(nueva);
      setModo(null);
    };
    return (
      <ActaPasos
        t={t}
        b={acta.b}
        cambiar={acta.cambiar}
        servidor={{ pideCodigo: repo.origen === "api" && entrega.pideCodigo !== false, exigePapel: entrega.exigeTarjetaPropiedad !== false, declaracionLista: Boolean(entrega.declaracion) }}
        onSalir={() => setModo(null)}
        onRegistrar={registrar}
      />
    );
  }

  const persona = (
    <TarjetaPersona nombre={ganador} lineas={[[`Boleto ${boleto}`, ciudad].filter(Boolean).join(" · "), ...(ge?.verificacionTexto ? [ge.verificacionTexto] : []), ...(entrega.direccionGanador ? [entrega.direccionGanador] : [])]} etiquetaMensaje={`Escribirle a ${corto}`} onEscribir={escribirle} />
  );
  const barra = (n: number) => <BarraPasos actual={n} total={PASOS.length} nombre={PASOS[n - 1] ?? ""} />;

  // ---------------------------------------------------------------- Registrada, con observaciones o validada
  if (etapa === "validada" || etapa === "registrada" || etapa === "observaciones") {
    const subirDeclaracion = async () => {
      const r = await elegirDocumento("declaracion_jurada");
      if (!r) return;
      setErrorPdf("error" in r ? r.error : "");
      if ("error" in r) return;
      const base: FotoActa = { nombre: r.nombre, uri: r.uri, hora: horaAhora(), estado: "subiendo", documento: true };
      setDeclaracion(base);
      try {
        const referencia = await subirAlServidor(repo, "declaracion_jurada", r);
        await repo.guardarDeclaracionGanador(rifa.id, referencia, premioId);
        setDeclaracion({ ...base, estado: "lista", referencia });
      } catch (e) {
        setDeclaracion({ ...base, estado: "error", mensaje: mensajeServidor(e) ?? "No subió. Revisa tu conexión e intenta de nuevo." });
      }
    };
    return (
      <Pantalla
        key={etapa}
        cabecera={cabecera}
        bajoCabecera={barra(etapa === "observaciones" ? 3 : 4)}
        encima={aviso}
        contenidoStyle={{ gap: 14 }}
        onActualizar={() => {
          setPropia(null);
          onRecargar();
        }}
        actualizando={actualizando}
        accion={etapa === "observaciones" ? <Boton texto="Corregir el acta" variante="compra" bloque onPress={() => setModo("acta")} /> : undefined}
      >
        {etapa === "observaciones" ? (
          <Tarjeta style={{ gap: espacio[2] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
              <Texto nivel="h2" style={{ flex: 1 }}>
                Corrige el acta
              </Texto>
            </View>
            <Texto>{entrega.correccion}</Texto>
          </Tarjeta>
        ) : (
          <Bloque tono={etapa === "validada" ? "trebol" : "menta"} style={{ gap: espacio[2] }}>
            <Texto nivel="h1" tono={etapa === "validada" ? undefined : "verde"}>
              {etapa === "validada" ? "Premio entregado" : "Clover está revisando tu acta"}
            </Texto>
            <Texto nivel="cuerpoFuerte" tono={etapa === "validada" ? undefined : "verde"}>
              {etapa === "validada" ? "Clover validó el acta." : reglas.revisionActaDiasHabiles ? `Te avisamos en máximo ${textoDiasHabiles(reglas.revisionActaDiasHabiles)}.` : "Te avisamos apenas termine."}
            </Texto>
            {etapa === "validada" ? <Boton texto={premio ? "Ver los otros premios" : "Ver la liquidación"} bloque onPress={() => router.push(`/rifa/${rifa.id}/${premio ? "entrega" : "liquidacion"}` as Href)} /> : null}
          </Bloque>
        )}
        <Tarjeta style={{ paddingVertical: espacio[1] }}>
          <FilasDato
            filas={[
              { concepto: "Premio", valor: nombrePremio },
              { concepto: "Recibió", valor: ganador },
              ...(entrega.quienEntrega ? [{ concepto: "Entregó", valor: entrega.quienEntrega }] : []),
              ...(entrega.fecha ? [{ concepto: "Fecha", valor: formatearFecha(entrega.fecha), ...(entrega.lugar ? { detalle: entrega.lugar } : {}) }] : []),
            ]}
          />
        </Tarjeta>
        {repo.origen === "api" ? <Boton texto="Descargar el acta" etiqueta="Descargar el acta (PDF)" variante="secundario" icono="descargar" bloque cargando={bajando === "acta_entrega"} onPress={() => void descargar({ clave: "acta_entrega", rifaId: rifa.id, ...(premioId ? { premioId } : {}) }, "")} /> : null}
        {entrega.declaracion || etapa === "observaciones" ? null : (
          <Seccion titulo={`Declaración de ${corto}`}>
            <SubirDeclaracion corto={corto} plazo={plazo ? `hasta ${plazo} después del acta` : ""} archivo={declaracion} error={errorPdf} onSubir={() => void subirDeclaracion()} />
          </Seccion>
        )}
        {persona}
      </Pantalla>
    );
  }

  // ---------------------------------------------------------------- Proponer, cambiar o completar para aceptar
  if (etapa === "pendiente" || modo === "proponer" || modo === "aceptar") {
    return (
      <Propuesta
        key={modo ?? "pendiente"}
        entrega={entrega}
        aceptar={modo === "aceptar"}
        corto={corto}
        premio={elPremio}
        vence={vence}
        responde={responde}
        representante={representante}
        persona={persona}
        cabecera={modo ? { ...cabecera, atras: () => setModo(null) } : cabecera}
        barra={barra(1)}
        aviso={aviso}
        enviando={enviando}
        onEnviar={(p) =>
          void hacer(() => (modo === "aceptar" ? repo.aceptarEntrega(rifa.id, premioId, { lugar: p.lugar, quienEntrega: p.quienEntrega, telefono: p.telefono }) : repo.proponerEntrega(rifa.id, p, premioId)))
        }
      />
    );
  }

  const confirmada = etapa === "confirmada";
  const deQuienGano = etapa === "contrapropuesta";
  /** El servidor abre el acta el día de la cita: el botón apagado dice desde cuándo. */
  const antesDeLaCita = entrega.puedeRegistrarActa === false && !!entrega.fecha && entrega.fecha > hoyEnBogota();
  return (
    <Pantalla
      key={etapa}
      cabecera={cabecera}
      bajoCabecera={barra(confirmada ? 2 : 1)}
      encima={aviso}
      onActualizar={() => {
        setPropia(null);
        onRecargar();
      }}
      actualizando={actualizando}
      accion={
        confirmada ? (
          <Boton texto={antesDeLaCita ? `El acta se abre el ${formatearFecha(entrega.fecha ?? "")}` : acta.b.guardado ? "Seguir con el acta" : "Empezar el acta"} variante="compra" bloque deshabilitado={entrega.puedeRegistrarActa === false} onPress={() => setModo("acta")} />
        ) : deQuienGano ? (
          <Boton texto="Aceptar" etiqueta={`Aceptar la propuesta de ${corto}`} variante="compra" bloque cargando={enviando} onPress={() => (entrega.faltaParaAceptar ? setModo("aceptar") : void hacer(() => repo.aceptarEntrega(rifa.id, premioId)))} />
        ) : undefined
      }
    >
      <TituloGrande detalle={confirmada ? `Lleva ${elPremio}, los papeles y tu celular con batería.` : deQuienGano ? "Acéptala o cambia la propuesta." : "Te avisamos cuando confirme o te proponga otra hora."}>
        {confirmada ? `${corto} confirmó` : deQuienGano ? `${corto} te propone otra cita` : `Esperamos a ${corto}`}
      </TituloGrande>
      <BloqueCita rotulo={confirmada ? "Se ven el" : deQuienGano ? "Te propuso" : "Le propusiste"} fecha={entrega.fecha ? formatearFecha(entrega.fecha) : ""} hora={horaCorta(entrega.franja)} lugar={entrega.lugar ?? ""} quien={entrega.quienEntrega ?? ""} comentario={deQuienGano ? entrega.comentarioGanador : undefined} />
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
          {entrega.puedeRegistrarActa === false && entrega.ayuda ? <Texto tono="secundario">{entrega.ayuda}</Texto> : null}
        </Seccion>
      ) : null}
      {vence ? <Texto nivel="pie" tono="secundario">{`Entrega ${premio ? conArticulo(premio) : "el premio"} a más tardar el ${formatearFecha(vence)}.`}</Texto> : null}
      {entrega.puedeProponer === false ? null : <Boton texto={confirmada ? "Cambiar la cita" : "Cambiar la propuesta"} etiqueta={premio ? `Cambiar la cita ${deEse(premio)}` : undefined} variante="secundario" bloque onPress={() => setModo("proponer")} />}
    </Pantalla>
  );
}

interface PropsPropuesta {
  entrega: Entrega;
  /** Quien ganó puso la fecha: solo falta decirle dónde y quién entrega. */
  aceptar: boolean;
  corto: string;
  premio: string;
  vence?: string;
  responde: string;
  representante: string;
  persona: React.ReactNode;
  cabecera: { titulo: string; atras?: () => void };
  barra: React.ReactNode;
  aviso: React.ReactNode;
  enviando: boolean;
  onEnviar: (p: { fecha: string; franja?: string; hora?: string; lugar: string; quienEntrega: string; telefono: string }) => void;
}

function Propuesta({ entrega, aceptar, corto, premio, vence, responde, representante, persona, cabecera, barra, aviso, enviando, onEnviar }: PropsPropuesta) {
  const franjas = entrega.franjas ?? [];
  const [errores, setErrores] = useState<ErroresEntrega>({});
  const [campos, setCampos] = useState<CamposEntrega>({
    fecha: entrega.fecha ? formatearFecha(entrega.fecha) : "",
    hora: entrega.franja ?? "",
    lugar: entrega.lugar ?? "",
    quien: entrega.quienEntrega ?? representante,
    telefono: entrega.telefonoEntrega ?? "",
  });
  const cambiar = (k: keyof CamposEntrega) => (v: string) => {
    setCampos((c) => ({ ...c, [k]: v }));
    setErrores((e) => ({ ...e, [k]: undefined }));
  };
  const hoy = hoyEnBogota();
  const vencido = Boolean(vence && vence < hoy);
  const enviar = () => {
    // Con franjas la hora se elige de la lista: la regla de «HH:MM» no aplica.
    const e = validarPropuesta(franjas.length || aceptar ? { ...campos, hora: "00:00" } : campos, hoy);
    if (franjas.length && !aceptar && !franjas.includes(campos.hora)) e.hora = "Elige una hora.";
    const fecha = leerFecha(campos.fecha);
    if (!e.fecha && fecha && vence && !vencido && fecha > vence) e.fecha = `Debe ser a más tardar el ${formatearFecha(vence)}.`;
    if (aceptar) delete e.fecha;
    setErrores(e);
    if (Object.keys(e).length || !fecha) return;
    onEnviar({ fecha, ...(franjas.length ? { franja: campos.hora } : { hora: campos.hora.trim() }), lugar: campos.lugar.trim(), quienEntrega: campos.quien.trim(), telefono: campos.telefono.replace(/\D/g, "") });
  };
  return (
    <Pantalla cabecera={cabecera} bajoCabecera={barra} encima={aviso} accion={<Boton texto={aceptar ? "Aceptar la cita" : "Enviar la propuesta"} variante="compra" bloque cargando={enviando} deshabilitado={!aceptar && entrega.puedeProponer === false} onPress={enviar} />}>
      <TituloGrande detalle={aceptar ? `${corto} necesita saber dónde y con quién se ve.` : `Propón cuándo y dónde le entregas ${premio}.`}>{aceptar ? "Dile dónde se ven" : `Coordina con ${corto}`}</TituloGrande>
      {vencido && vence ? (
        <Tarjeta variante="gris">
          <Texto>{`Se venció el plazo el ${formatearFecha(vence)}. Todavía puedes entregarlo tú. Si ${corto} lo pide, lo entrega ${responde} y te cobra lo que cueste.`}</Texto>
        </Tarjeta>
      ) : null}
      {entrega.puedeProponer === false && !aceptar && entrega.ayuda ? <Texto tono="secundario">{entrega.ayuda}</Texto> : null}
      {persona}
      {aceptar ? (
        <BloqueCita rotulo="Te propuso" fecha={campos.fecha} hora={horaCorta(entrega.franja)} lugar="" quien="" />
      ) : (
        <>
          <CampoFecha etiqueta="Fecha" valor={campos.fecha} onCambiar={cambiar("fecha")} error={errores.fecha} ayuda={vence && !vencido ? `Máximo el ${formatearFecha(vence)}.` : undefined} minimo={hoy} maximo={vencido ? undefined : vence} />
          {franjas.length ? (
            <View style={{ gap: espacio[2] }}>
              <Texto nivel="pieFuerte">Hora</Texto>
              <FilaChips>
                {franjas.map((f) => (
                  <Chip key={f} texto={horaCorta(f)} activo={campos.hora === f} onPress={() => cambiar("hora")(f)} />
                ))}
              </FilaChips>
              {errores.hora ? (
                <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
                  {errores.hora}
                </Texto>
              ) : null}
            </View>
          ) : (
            <CampoHora valor={campos.hora} onCambiar={cambiar("hora")} error={errores.hora} />
          )}
        </>
      )}
      <Campo etiqueta="Lugar" value={campos.lugar} onChangeText={cambiar("lugar")} multiline placeholder="Dirección y ciudad" error={errores.lugar} />
      <Campo etiqueta="Quién entrega" value={campos.quien} onChangeText={cambiar("quien")} placeholder="Nombre completo" error={errores.quien} />
      <Campo etiqueta="Teléfono de quien entrega" value={campos.telefono} onChangeText={cambiar("telefono")} keyboardType="phone-pad" mono ayuda={`Solo lo ve ${corto}.`} error={errores.telefono} />
    </Pantalla>
  );
}
