/**
 * R16 con la API: la entrega tal como la lleva el servidor. Se propone fecha y lugar, se acepta lo que propuso quien ganó
 * y se sigue la validación. El acta exige las dos firmas como imagen y el celular todavía no las puede exportar: se
 * registra desde la web (`repo.registrarActa` ya está; falta la imagen de la firma aquí).
 */
import { ErrorRepositorio, formatearFecha, numeroBoleto, tamanoDe, type Conversacion, type Entrega, type ReglasRifa, type ResultadoSorteo, type Rifa, type Rifador } from "@clover/datos-rifadores";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { BarraPasos, Bloque, Boton, Campo, Chip, FilaChips, Pantalla, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { BloqueCita, TarjetaPersona } from "@/flujos/f6/acta";
import { leerFecha, primerNombre, validarPropuesta, type CamposEntrega, type ErroresEntrega } from "@/flujos/f6/logica";
import { FilasDato, useAviso } from "@/flujos/f6/partes";

const PASOS = ["Coordinar", "Entregar", "Registrar", "Validación de Clover"];
const hoyEnBogota = () => new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);

interface Datos {
  rifa: Rifa;
  rifador: Rifador;
  reglas: ReglasRifa;
  resultado: ResultadoSorteo | null;
  entrega: Entrega;
  conversaciones: Conversacion[];
}

export function EntregaServidor({ datos, onRecargar }: { datos: Datos; onRecargar: () => void }) {
  const repo = useRepositorio();
  const { rifa, rifador, reglas, resultado, conversaciones } = datos;
  const [entrega, setEntrega] = useState(datos.entrega);
  const [editando, setEditando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState<ErroresEntrega>({});
  const [campos, setCampos] = useState<CamposEntrega>({
    fecha: entrega.fecha ? formatearFecha(entrega.fecha) : "",
    hora: entrega.franja ?? "",
    lugar: entrega.lugar ?? "",
    quien: entrega.quienEntrega ?? rifador.representante?.nombre ?? "",
    telefono: "",
  });
  const { aviso, avisar } = useAviso();

  const ge = resultado?.ganadorEntrega;
  const ganador = ge?.nombreCompleto || resultado?.ganador?.nombre || entrega.ganador?.nombre || "";
  const corto = primerNombre(ganador);
  const verificada = ge ? ge.verificacionIdentidad === "verificada" : Boolean(resultado?.ganador);
  const cabecera = { titulo: "Entrega del premio" };
  const terminada = entrega.estado === "Validada";
  const enRevision = entrega.estado === "Pendiente de validación";

  if (!resultado?.vendido || !ganador || (!verificada && !entrega.fecha && !terminada && !enRevision)) {
    const espera = Boolean(resultado?.vendido && ganador);
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono={espera ? "verificado" : "premio"}
          titulo={espera ? "Falta verificar a quien ganó" : "La entrega empieza después del sorteo"}
          texto={espera ? "Clover está verificando su identidad. Podrás coordinar la entrega cuando termine." : "Cuando alguien gane y Clover verifique su identidad, aquí coordinas la entrega."}
          accion={<Boton texto="Volver a consultar" variante="secundario" bloque onPress={onRecargar} />}
        />
      </Pantalla>
    );
  }

  const hacer = async (accion: () => Promise<Entrega>) => {
    setEnviando(true);
    try {
      setEntrega(await accion());
      setEditando(false);
    } catch (e) {
      avisar(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos enviarlo. Revisa tu conexión e intenta de nuevo.", "alerta");
    } finally {
      setEnviando(false);
    }
  };
  const franjas = entrega.franjas ?? [];
  const proponer = () => {
    // Con franjas la hora se elige de la lista: la regla de «HH:MM» no aplica.
    const e = validarPropuesta(franjas.length ? { ...campos, hora: "00:00" } : campos, hoyEnBogota());
    if (franjas.length && !franjas.includes(campos.hora)) e.hora = "Elige una hora.";
    setErrores(e);
    const fecha = leerFecha(campos.fecha);
    if (Object.keys(e).length || !fecha) return;
    void hacer(() =>
      repo.proponerEntrega(rifa.id, {
        fecha,
        ...(franjas.length ? { franja: campos.hora } : { hora: campos.hora.trim() }),
        lugar: campos.lugar.trim(),
        quienEntrega: campos.quien.trim(),
        telefono: campos.telefono.replace(/\D/g, ""),
      }),
    );
  };
  const cambiar = (k: keyof CamposEntrega) => (v: string) => {
    setCampos((c) => ({ ...c, [k]: v }));
    setErrores((e) => ({ ...e, [k]: undefined }));
  };

  const conversacion = conversaciones.find((c) => c.tipo === "comprador" && (c.titulo === resultado.ganador?.alias || c.titulo === ge?.nombrePublico));
  const ciudad = ge?.ciudad || resultado.ganador?.ciudad;
  const persona = (
    <TarjetaPersona
      nombre={ganador}
      lineas={[...(ciudad ? [ciudad] : []), `Boleto ${ge?.numero ?? numeroBoleto(resultado.boletoGanador, tamanoDe(rifa.boletos, reglas.tamanos).cifras)}`, ...(ge?.verificacionTexto ? [ge.verificacionTexto] : [])]}
      etiquetaMensaje={`Escribirle a ${corto}`}
      onEscribir={() => router.push((conversacion ? `/mensajes/${conversacion.id}` : "/mensajes") as Href)}
    />
  );
  const barra = (n: number) => <BarraPasos actual={n} total={PASOS.length} nombre={PASOS[n - 1] ?? ""} />;
  const vence = entrega.vence ? `Entrégalo a más tardar el ${formatearFecha(entrega.vence)}.` : undefined;

  if (terminada || enRevision) {
    return (
      <Pantalla cabecera={cabecera} bajoCabecera={barra(4)} contenidoStyle={{ gap: 14 }}>
        <Bloque tono={terminada ? "trebol" : "menta"} style={{ gap: espacio[2] }}>
          <Texto nivel="h1" tono={terminada ? undefined : "verde"}>
            {terminada ? "Premio entregado" : "Clover está revisando tu acta"}
          </Texto>
          <Texto nivel="cuerpoFuerte" tono={terminada ? undefined : "verde"}>
            {terminada ? "Clover validó el acta." : "Te avisamos apenas termine."}
          </Texto>
          {terminada ? <Boton texto="Ver la liquidación" bloque onPress={() => router.push(`/rifa/${rifa.id}/liquidacion`)} /> : null}
        </Bloque>
        <Tarjeta style={{ paddingVertical: espacio[1] }}>
          <FilasDato
            filas={[
              { concepto: "Premio", valor: rifa.premio.nombre },
              { concepto: "Recibió", valor: ganador },
              ...(entrega.fecha ? [{ concepto: "Entrega", valor: formatearFecha(entrega.fecha), ...(entrega.lugar ? { detalle: entrega.lugar } : {}) }] : []),
              ...(entrega.acta ? [{ concepto: "Acta", valor: entrega.acta }] : []),
            ]}
          />
        </Tarjeta>
        {persona}
      </Pantalla>
    );
  }

  if (!entrega.fecha || editando) {
    return (
      <Pantalla
        cabecera={editando ? { ...cabecera, atras: () => setEditando(false) } : cabecera}
        bajoCabecera={barra(1)}
        encima={aviso}
        accion={<Boton texto="Enviar la propuesta" variante="compra" bloque cargando={enviando} deshabilitado={entrega.puedeProponer === false} onPress={proponer} />}
      >
        <TituloGrande detalle={`Propón cuándo y dónde entregas el premio. ${corto} confirma desde su app.`}>{`Coordina con ${corto}`}</TituloGrande>
        {entrega.ayuda ? <Texto tono="secundario">{entrega.ayuda}</Texto> : null}
        {persona}
        <Campo etiqueta="Fecha" value={campos.fecha} onChangeText={cambiar("fecha")} mono keyboardType="numbers-and-punctuation" placeholder="DD/MM/AAAA" error={errores.fecha} ayuda={vence} />
        {franjas.length ? (
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="pieFuerte">Hora</Texto>
            <FilaChips>
              {franjas.map((f) => (
                <Chip key={f} texto={f.replace("-", " a ")} activo={campos.hora === f} onPress={() => cambiar("hora")(f)} />
              ))}
            </FilaChips>
            {errores.hora ? (
              <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
                {errores.hora}
              </Texto>
            ) : null}
          </View>
        ) : (
          <Campo etiqueta="Hora" value={campos.hora} onChangeText={cambiar("hora")} mono keyboardType="numbers-and-punctuation" placeholder="HH:MM" error={errores.hora} />
        )}
        <Campo etiqueta="Lugar" value={campos.lugar} onChangeText={cambiar("lugar")} multiline ayuda="Escribe la dirección completa, con ciudad." error={errores.lugar} />
        <Campo etiqueta="Quién entrega" value={campos.quien} onChangeText={cambiar("quien")} error={errores.quien} />
        <Campo etiqueta="Teléfono de quien entrega" value={campos.telefono} onChangeText={cambiar("telefono")} keyboardType="phone-pad" mono ayuda={`Solo lo ve ${corto}.`} error={errores.telefono} />
      </Pantalla>
    );
  }

  const deQuienGano = !entrega.acordada && entrega.propuestaPor === "ganador";
  return (
    <Pantalla
      cabecera={cabecera}
      bajoCabecera={barra(entrega.acordada ? 2 : 1)}
      encima={aviso}
      accion={deQuienGano ? <Boton texto="Aceptar" variante="compra" bloque cargando={enviando} onPress={() => void hacer(() => repo.aceptarEntrega(rifa.id))} /> : undefined}
    >
      <TituloGrande detalle={entrega.acordada ? "Lleva el premio y los papeles." : deQuienGano ? "Acéptala o propón otra." : "Te avisamos cuando confirme."}>
        {entrega.acordada ? "La entrega está acordada" : deQuienGano ? `${corto} propuso otra fecha` : `Esperamos a ${corto}`}
      </TituloGrande>
      <BloqueCita rotulo={entrega.acordada ? "Se ven el" : deQuienGano ? "Te propuso" : "Le propusiste"} fecha={formatearFecha(entrega.fecha)} hora={(entrega.franja ?? "").replace("-", " a ")} lugar={entrega.lugar ?? ""} quien={entrega.quienEntrega ?? ""} />
      {entrega.correccion ? (
        <Tarjeta style={{ gap: espacio[2] }}>
          <Texto nivel="h3">Clover pide corregir el acta</Texto>
          <Texto>{entrega.correccion}</Texto>
        </Tarjeta>
      ) : null}
      {persona}
      {entrega.acordada || entrega.puedeRegistrarActa ? (
        <Tarjeta style={{ gap: espacio[2] }}>
          <Texto nivel="h3">El acta se hace en la web</Texto>
          <Texto>{`El día de la entrega entra a Clover desde el navegador, con ${corto} presente. Ahí tomas las fotos, firman los dos y registras el acta.`}</Texto>
          {vence ? (
            <Texto nivel="pie" tono="secundario">
              {vence}
            </Texto>
          ) : null}
        </Tarjeta>
      ) : null}
      {entrega.puedeProponer === false ? null : <Boton texto={entrega.acordada ? "Cambiar la fecha" : "Cambiar la propuesta"} variante="secundario" bloque onPress={() => setEditando(true)} />}
    </Pantalla>
  );
}
