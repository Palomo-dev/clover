/**
 * R16 en un combo: los premios con su fecha y su estado, y los pasos de una vivienda (certificado de tradición, notaría,
 * escritura, registro y certificado nuevo). Las llaves y los demás premios siguen el camino normal de la entrega.
 * Tableros: ComboEntrega, ComboEntregaInicio, ComboEntregaAtraso, ComboEntregaLista y ComboEntregaApto.
 */
import { conArticulo, enMayuscula, formatearFecha, formatearPesos, type Entrega, type EntregaPremio, type PasoVivienda, type Rifa, type TramiteVivienda } from "@clover/datos-rifadores";
import { router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { subirAlServidor } from "@/datos/subir";
import { Bloque, Boton, Campo, Casilla, Enlace, Etiqueta, Fila, Grupo, Hoja, Icono, Pantalla, Pasos, Tarjeta, Texto, TituloGrande } from "@/locales";
import { DibujoPremio, PremiosConEstado } from "@/flujos/combo/piezas";
import { claro, color, espacio, esquina } from "@/tema";
import { TarjetaPersona } from "./acta";
import { elegirDocumento } from "./archivos";
import { horaAhora, type FotoActa } from "./borradorActa";
import { CampoFecha, CampoHora } from "./CampoFecha";
import { detallePremio, dibujoDe, enOrden, etiquetaPremio, horaCorta, loQueSigue, pasoVivienda, plazosPorDia, quedan, quienResponde, revisarPasoVivienda, textoPaso } from "./entregaCombo";
import { hoyEnBogota, leerFecha } from "./logica";

export interface QuienGano {
  nombre: string;
  corto: string;
  ciudad?: string;
  boleto: string;
  escribirle: () => void;
}

export const rutaPremio = (rifaId: string, premioId: string) => `/rifa/${rifaId}/entrega?premio=${encodeURIComponent(premioId)}` as Href;

// ---------------------------------------------------------------- La lista

export function ListaEntregas({ rifa, entrega, quien, actualizando, onActualizar }: { rifa: Rifa; entrega: Entrega; quien: QuienGano; actualizando?: boolean; onActualizar: () => void }) {
  const { origen } = useRepositorio();
  const combo = entrega.combo;
  if (!combo) return null;
  const hoy = origen === "api" ? hoyEnBogota() : rifa.fechaSorteo;
  const premios = enOrden(combo.premios);
  const todo = combo.entregados === combo.total;
  const atraso = premios.find((p) => p.estado === "atrasado");
  const sigue = loQueSigue(premios);
  const responde = quienResponde(rifa);
  const vencio = atraso?.vence?.slice(0, 10);
  const oscuro = !todo && !atraso;
  const tono = oscuro ? "sobreTinta" : "primario";
  const cuerpo = (
    <>
      <View style={{ alignSelf: "flex-start" }}>
        <Etiqueta tipo={todo || atraso ? "activa" : "exito"} icono={todo ? "check" : atraso ? "reloj" : undefined} texto={todo ? "Todo entregado" : atraso ? "Atrasado" : `Ganó el ${quien.boleto}`} />
      </View>
      <Texto nivel="h1" tono={tono}>
        {atraso ? `${enMayuscula(conArticulo(atraso))} se venció` : combo.texto}
      </Texto>
      <Texto nivel="cuerpoFuerte" tono={tono}>
        {atraso && vencio ? `Tenías hasta el ${formatearFecha(vencio)}. Entrégalo cuanto antes.` : !todo && !sigue ? "Ya registraste las actas. Clover las está revisando." : combo.ayuda}
      </Texto>
      {combo.entregados > 0 ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Premios entregados"
          accessibilityValue={{ min: 0, max: combo.total, now: combo.entregados, text: `${combo.entregados} de ${combo.total}` }}
          style={{ flexDirection: "row", gap: 6, marginTop: espacio[2] }}
        >
          {premios.map((p) => (
            <View key={p.id} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: p.estado === "validada" ? (todo ? claro.texto : color.protagonista) : p.estado === "atrasado" ? claro.alertaTexto : oscuro ? "rgba(255,255,255,0.28)" : claro.borde }} />
          ))}
        </View>
      ) : null}
    </>
  );
  return (
    <Pantalla
      cabecera={{ titulo: "Entrega del combo" }}
      onActualizar={onActualizar}
      actualizando={actualizando}
      accion={
        todo ? (
          <Boton texto="Ver mi pago" bloque onPress={() => router.push(`/rifa/${rifa.id}/liquidacion` as Href)} />
        ) : sigue ? (
          <Boton texto={sigue.texto} variante={sigue.urgente ? "primario" : "compra"} bloque onPress={() => router.push(rutaPremio(rifa.id, sigue.premio.id))} />
        ) : undefined
      }
    >
      {atraso ? (
        <View style={[esquina.tarjeta, { backgroundColor: claro.alertaSuave, padding: espacio[5], gap: espacio[2] }]}>{cuerpo}</View>
      ) : (
        <Bloque tono={todo ? "trebol" : "pino"} style={{ gap: espacio[2] }}>
          {cuerpo}
        </Bloque>
      )}
      {todo ? null : <TarjetaPersona nombre={quien.nombre} lineas={[[`Boleto ${quien.boleto}`, quien.ciudad].filter(Boolean).join(" · ")]} etiquetaMensaje={`Escribirle a ${quien.corto}`} onEscribir={quien.escribirle} />}
      <PremiosConEstado
        premios={premios}
        detalle={detallePremio}
        etiqueta={(p) => {
          const e = etiquetaPremio(p);
          return <Etiqueta tipo={e.tipo} icono={e.icono} texto={e.texto} />;
        }}
        onPremio={(p) => router.push(rutaPremio(rifa.id, p.id))}
      />
      {atraso ? (
        <Tarjeta variante="gris">
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Icono nombre="info" tamano={20} />
            <Texto style={{ flex: 1 }}>{`Todavía puedes entregarlo tú. Si ${quien.corto} lo pide, lo entrega ${responde} y te cobra lo que cueste.`}</Texto>
          </View>
        </Tarjeta>
      ) : todo ? null : (
        <Grupo>
          {plazosPorDia(premios, hoy).map((x) => (
            <Fila key={x.titulo} icono="reloj" titulo={x.titulo} detalle={x.detalle} />
          ))}
          <Fila icono="candado" titulo="La plata sigue guardada" detalle={`Sale cuando estén los ${combo.total}`} />
          <Fila icono={rifa.nivelGarantias === "verificada" ? "verificado" : "poliza"} titulo={rifa.nivelGarantias === "verificada" ? "Respaldo activo" : "Póliza activa"} detalle={`Cubre ${formatearPesos(rifa.poliza?.valorAsegurado ?? rifa.premio.valor)}`} linea={false} />
        </Grupo>
      )}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- La vivienda

const FORMULARIOS: Record<PasoVivienda, { boton: string; titulo: string; fecha: string; sube: boolean }> = {
  tradicion: { boton: "Subir el certificado de tradición", titulo: "Certificado de tradición", fecha: "Fecha del certificado", sube: true },
  cita: { boton: "Poner la cita", titulo: "Cita en la notaría", fecha: "Fecha", sube: false },
  escritura: { boton: "Subir la escritura firmada", titulo: "Escritura firmada", fecha: "Fecha de la firma", sube: true },
  registro: { boton: "Subir el recibo de registro", titulo: "Recibo de registro", fecha: "Fecha del recibo", sube: true },
  certificado: { boton: "Subir el certificado nuevo", titulo: "Certificado nuevo", fecha: "Fecha del certificado", sube: true },
};

export function EntregaVivienda({ rifa, premio, entrega, quien, pasoAbierto, onCambiar }: { rifa: Rifa; premio: EntregaPremio; entrega: Entrega; quien: QuienGano; pasoAbierto?: boolean; onCambiar: (e: Entrega) => void }) {
  const { origen } = useRepositorio();
  const v = entrega.vivienda;
  const paso = v ? pasoVivienda(v) : null;
  const [abierto, setAbierto] = useState<PasoVivienda | null>(pasoAbierto ? paso : null);
  if (!v || !paso) return null;
  const { corto } = quien;
  const limite = premio.vence?.slice(0, 10);
  const hoy = origen === "api" ? hoyEnBogota() : rifa.fechaSorteo;
  const enMenta = paso === "registro" || paso === "certificado";
  const cita = v.cita ? [formatearFecha(v.cita.fecha), horaCorta(v.cita.hora), v.cita.notaria].join(" · ") : "";
  const textos: Record<PasoVivienda, [string, string]> = {
    tradicion: ["Empieza por el certificado", "Súbelo reciente: la notaría lo pide para hacer la escritura."],
    cita: ["Pide la cita en la notaría", `Acuérdala con ${corto}${limite ? `, antes del ${formatearFecha(limite)}` : ""}.`],
    escritura: ["Firma en la notaría", cita],
    registro: ["Ya firmaron la escritura", "Llévala a la oficina de registro y sube el recibo."],
    certificado: ["Ya está en registro", "Tarda unos 10 días hábiles. Cuando salga, sube el certificado y entregas las llaves."],
  };
  const [titulo, apoyo] = textos[paso];
  const detalle = (p: TramiteVivienda["pasos"][number]): string | undefined => {
    if (p.codigo === "registro") return p.estado !== "hecho" ? "Sube el certificado nuevo" : p.fecha ? `Desde el ${formatearFecha(p.fecha)}` : undefined;
    if (p.codigo === "escritura" && p.estado !== "hecho") return v.cita ? formatearFecha(v.cita.fecha) : "Cuando tengan la cita";
    if (p.codigo === "llaves") return `Con acta y fotos${limite ? `, máximo el ${formatearFecha(limite)}` : ""}`;
    return p.fecha ? formatearFecha(p.fecha) : p.detalle;
  };
  // Con la escritura firmada, lo de antes ya no hace falta en la línea.
  const pasos = v.pasos.filter((p) => p.codigo !== "cita" && !(enMenta && ["identidad", "tradicion"].includes(p.codigo))).map((p) => ({ titulo: textoPaso(p, corto), texto: detalle(p), estado: p.estado }));
  const subidos = v.documentos.filter((d) => !d.falta && (paso === "certificado" ? ["escritura", "registro"].includes(d.tipo) : paso === "registro" ? d.tipo === "escritura" : paso === "cita" && d.tipo === "tradicion"));
  return (
    <Pantalla
      cabecera={{ titulo: premio.nombre }}
      accion={v.puedeEditar ? <Boton texto={FORMULARIOS[paso].boton} icono={FORMULARIOS[paso].sube ? "subir" : undefined} variante="compra" bloque onPress={() => setAbierto(paso)} /> : undefined}
    >
      {enMenta ? null : <DibujoPremio premio={dibujoDe(premio, rifa)} alto={168} style={esquina.tarjeta} />}
      {enMenta ? (
        <Bloque tono="menta" style={{ gap: espacio[2] }}>
          <Texto nivel="h1" tono="verde">
            {titulo}
          </Texto>
          <Texto nivel="cuerpoFuerte" tono="verde">
            {apoyo}
          </Texto>
        </Bloque>
      ) : (
        <TituloGrande detalle={apoyo}>{titulo}</TituloGrande>
      )}
      {subidos.length ? (
        <Grupo>
          {subidos.map((d, i) => (
            <Fila
              key={d.tipo}
              icono="check"
              linea={i < subidos.length - 1}
              titulo={d.texto}
              detalle={d.subido ? `Subido el ${formatearFecha(d.subido.slice(0, 10))}` : undefined}
              derecha={v.puedeEditar ? <Enlace etiqueta={`Cambiar: ${d.texto}`} onPress={() => setAbierto(d.tipo)}>Cambiar</Enlace> : undefined}
            />
          ))}
        </Grupo>
      ) : null}
      <Tarjeta>
        <Pasos pasos={pasos} />
      </Tarjeta>
      {v.puedeEditar ? null : <Texto tono="secundario">{entrega.ayuda ?? "Por ahora no puedes cambiar estos papeles."}</Texto>}
      {paso === "escritura" && v.puedeEditar ? <Boton texto="Cambiar la cita" variante="secundario" bloque onPress={() => setAbierto("cita")} /> : null}
      {enMenta || !v.queLlevar.length ? null : <Texto nivel="h2">Qué llevar</Texto>}
      <Grupo>
        {enMenta ? null : v.queLlevar.map((x, i) => <Fila key={x.titulo} icono={i ? "documento" : "perfil"} titulo={x.titulo} detalle={x.detalle} />)}
        {!enMenta && v.gastos ? <Fila icono="finanzas" titulo="Gastos de la escritura" detalle={v.gastos.replace(/\.$/, "")} /> : null}
        {enMenta && limite ? <Fila icono="reloj" titulo={`Máximo el ${formatearFecha(limite)}`} detalle={enMayuscula(quedan(hoy, limite))} /> : null}
        <Fila icono="mensajes" titulo={`Escribirle a ${corto}`} linea={false} onPress={quien.escribirle} />
      </Grupo>
      {abierto ? (
        <HojaPaso
          key={abierto}
          paso={abierto}
          rifa={rifa}
          premio={premio}
          tramite={v}
          corto={corto}
          onCerrar={() => setAbierto(null)}
          onGuardado={(e) => {
            setAbierto(null);
            onCambiar(e);
          }}
        />
      ) : null}
    </Pantalla>
  );
}

/** Un documento en PDF que sube apenas se elige. */
export function SubirPdf({ etiqueta, archivo, error, onArchivo }: { etiqueta: string; archivo?: FotoActa; error?: string; onArchivo: (a: FotoActa) => void }): ReactNode {
  const repo = useRepositorio();
  const [malo, setMalo] = useState("");
  const elegir = async () => {
    const r = await elegirDocumento("acta_entrega");
    if (!r) return;
    if ("error" in r) return setMalo(r.error);
    setMalo("");
    const base: FotoActa = { nombre: r.nombre, uri: r.uri, hora: horaAhora(), estado: "subiendo", documento: true };
    onArchivo(base);
    try {
      onArchivo({ ...base, estado: "lista", referencia: await subirAlServidor(repo, "acta_entrega", r) });
    } catch (e) {
      onArchivo({ ...base, estado: "error", mensaje: mensajeServidor(e) ?? "No subió. Revisa tu conexión e intenta de nuevo." });
    }
  };
  const fallo = malo || (archivo?.estado === "error" ? archivo.mensaje : error);
  return (
    <View style={{ gap: espacio[2] }}>
      {archivo && archivo.estado !== "error" ? (
        <Texto nivel="pieFuerte" accessibilityLiveRegion="polite">
          {archivo.estado === "subiendo" ? "Subiendo…" : archivo.nombre}
        </Texto>
      ) : null}
      <Boton texto={archivo ? "Cambiar el PDF" : "Subir el PDF"} etiqueta={`${archivo ? "Cambiar" : "Subir"}: ${etiqueta}, en PDF`} variante="secundario" icono="subir" bloque deshabilitado={archivo?.estado === "subiendo"} onPress={() => void elegir()} />
      {fallo ? (
        <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
          {fallo}
        </Texto>
      ) : null}
    </View>
  );
}

function HojaPaso({ paso, rifa, premio, tramite, corto, onCerrar, onGuardado }: { paso: PasoVivienda; rifa: Rifa; premio: EntregaPremio; tramite: TramiteVivienda; corto: string; onCerrar: () => void; onGuardado: (e: Entrega) => void }) {
  const repo = useRepositorio();
  const conCita = paso === "cita";
  const cita = tramite.cita;
  const [f, setF] = useState({
    fecha: cita && (conCita || paso === "escritura") ? formatearFecha(cita.fecha) : "",
    hora: conCita ? (cita?.hora ?? "") : "",
    notaria: conCita || paso === "escritura" ? (cita?.notaria ?? "") : "",
    numero: "",
  });
  const [archivo, setArchivo] = useState<FotoActa | undefined>();
  const [aNombre, setANombre] = useState(false);
  const [errores, setErrores] = useState<ReturnType<typeof revisarPasoVivienda>>({});
  const [fallo, setFallo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const limite = premio.vence?.slice(0, 10);
  const cambiar = (k: keyof typeof f) => (x: string) => {
    setF((y) => ({ ...y, [k]: x }));
    setErrores((y) => ({ ...y, [k]: undefined }));
  };
  const guardar = async () => {
    const fecha = leerFecha(f.fecha);
    // El día lo compara el servidor, que tiene la hora de Colombia.
    const e = revisarPasoVivienda(paso, { ...f, fecha, archivo: archivo?.estado === "lista", aNombre }, { limite, corto });
    if (archivo?.estado === "subiendo") e.archivo = "Espera a que termine de subir.";
    setErrores(e);
    setFallo("");
    if (Object.keys(e).length || !fecha) return;
    setGuardando(true);
    try {
      onGuardado(
        await repo.guardarPasoVivienda(
          rifa.id,
          paso,
          {
            fecha,
            ...(archivo?.referencia ? { archivoRef: archivo.referencia } : {}),
            ...(f.notaria.trim() ? { notaria: f.notaria.trim() } : {}),
            ...(conCita ? { hora: f.hora } : {}),
            ...(f.numero.trim() ? { numero: f.numero.trim() } : {}),
            ...(paso === "certificado" ? { aNombreDeQuienGano: true } : {}),
          },
          premio.id,
        ),
      );
    } catch (x) {
      setFallo(mensajeServidor(x) ?? "No pudimos guardarlo. Revisa tu conexión e intenta de nuevo.");
      setGuardando(false);
    }
  };
  return (
    <Hoja visible onCerrar={onCerrar} titulo={FORMULARIOS[paso].titulo} accion={<Boton texto="Guardar" bloque cargando={guardando} onPress={() => void guardar()} />}>
      <View style={{ gap: espacio[4] }}>
        <CampoFecha etiqueta={FORMULARIOS[paso].fecha} valor={f.fecha} onCambiar={cambiar("fecha")} error={errores.fecha} {...(conCita ? { minimo: rifa.fechaSorteo, maximo: limite } : {})} />
        {conCita ? <CampoHora valor={f.hora} onCambiar={cambiar("hora")} error={errores.hora} /> : null}
        {conCita || paso === "escritura" ? <Campo etiqueta="Notaría" value={f.notaria} onChangeText={cambiar("notaria")} placeholder="Número y ciudad" error={errores.notaria} /> : null}
        {paso === "escritura" || paso === "registro" ? <Campo etiqueta={paso === "registro" ? "Número de radicado" : "Número de la escritura (opcional)"} value={f.numero} onChangeText={cambiar("numero")} error={errores.numero} /> : null}
        {conCita ? (
          <Texto nivel="pie" tono="secundario">{`Le avisamos a ${corto} apenas la guardes.`}</Texto>
        ) : (
          <SubirPdf
            etiqueta={FORMULARIOS[paso].titulo}
            archivo={archivo}
            error={errores.archivo}
            onArchivo={(a) => {
              setArchivo(a);
              setErrores((x) => ({ ...x, archivo: undefined }));
            }}
          />
        )}
        {paso === "certificado" ? (
          <Casilla
            marcada={aNombre}
            onCambiar={(x) => {
              setANombre(x);
              setErrores((y) => ({ ...y, nombre: undefined }));
            }}
            error={errores.nombre}
          >
            {`Está a nombre de ${corto}`}
          </Casilla>
        ) : null}
        {fallo ? (
          <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="assertive">
            {fallo}
          </Texto>
        ) : null}
      </View>
    </Hoja>
  );
}
