/**
 * La entrega de un combo: cada premio con su fecha, su acta y su estado (tableros EntregaCombo, EntregaComboDos,
 * ComboConfirmar, ComboFalta, ComboResponde y ComboListo).
 */
import {
  casillasDe,
  corto,
  enumerar,
  fecha,
  filaDePremio,
  loQueSigue,
  numeroBoleto,
  pasosDelCaso,
  pesos,
  porFecha,
  premioDeLaRifa,
  type AccionPremio,
  type ComboReclamo,
  type PremioComboReclamo,
  type Reclamo,
  type RespaldoPremio,
  type Rifa,
  identidadEnPersona,
} from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, Campo, Casilla, Enlace, Etiqueta, Fila, Grupo, Hoja, Icono, Pasos, Tarjeta, Texto, useTema } from "@/locales";
import { color, espacio, esquina, radio, sombra } from "@/tema";
import { Fallo, FilaRadio, MarcoCuenta, useAvisoPropio } from "../cuenta/piezas";
import { BloqueCaso, escribirAClover, PaginaCumplida } from "./caso-piezas";
import { CodigoEntrega } from "./codigo-entrega";
import { CajaPremio } from "./dibujos";
import { useAhora } from "../f2/comun/estado";
import { mensajeDe } from "./RespaldoPremio";

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const actaDe = (boletoId: string, premioId: string) => `/premios/${encodeURIComponent(boletoId)}/acta.pdf?premio=${encodeURIComponent(premioId)}`;

export interface DatosEntrega {
  boleto: { id: string; numero: string };
  rifa: Rifa;
  rifador: { id: string; nombre: string };
  reclamo: Reclamo;
}

type Cual = "recibi" | "falta" | "actas" | "codigo";

/** Un tramo por premio: los recibidos, el que tiene caso y los que faltan. */
function Tramos({ hechos, conCaso, total }: { hechos: number; conCaso: boolean; total: number }) {
  return (
    <View accessible accessibilityLabel={`Has recibido ${hechos} de ${total}`} style={{ flexDirection: "row", gap: 6, marginTop: espacio[2] }}>
      {Array.from({ length: total }, (_, i) => {
        const fondo = i < hechos ? (conCaso ? color.estructura : color.protagonista) : i === hechos && conCaso ? color.reserva : conCaso ? "rgba(6,61,39,0.22)" : "rgba(255,255,255,0.22)";
        return <View key={i} style={{ flex: 1, height: 8, borderRadius: radio.pildora, backgroundColor: fondo }} />;
      })}
    </View>
  );
}

export function EntregaCombo({ datos, cambiar }: { datos: DatosEntrega & { reclamo: Reclamo & { combo: ComboReclamo } }; cambiar: (r: Reclamo) => void }) {
  const repo = useRepositorio();
  const tema = useTema();
  const abrirDocumento = useDocumento();
  const { boleto, rifa, reclamo } = datos;
  const { combo } = reclamo;
  const enPersona = identidadEnPersona(reclamo);
  const hoy = useAhora(60_000);
  const premios = porFecha(combo.premios);
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const { mostrar, nodo: aviso } = useAvisoPropio();

  /* Solo se pregunta por el respaldo de los premios que no llegaron a tiempo. */
  const atrasados = premios.filter((p) => !p.entregado && p.vencida).map((p) => p.id);
  const casos = useCarga(
    async (r) => Object.fromEntries(await Promise.all(atrasados.map(async (premioId) => [premioId, await r.respaldoPremio(boleto.id, { premioId }).catch(() => null)] as const))) as Record<string, RespaldoPremio | null>,
    [boleto.id, atrasados.join()],
  );
  const respaldos = casos.estado === "listo" ? casos.datos : {};

  const [abierto, setAbierto] = useState<Cual | null>(null);
  const [elegido, setElegido] = useState("");
  const [marcadas, setMarcadas] = useState<boolean[]>([]);
  const [que, setQue] = useState("");
  const [direccion, setDireccion] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const abrir = (cual: Cual, premioId = "") => {
    setElegido(premioId);
    setMarcadas([]);
    setFallo(null);
    setAbierto(cual);
  };
  const cerrar = () => {
    if (!ocupado) setAbierto(null);
  };

  const n = combo.total;
  const pendientes = premios.filter((p) => !p.entregado);
  const recibidos = premios.filter((p) => p.entregado);
  const reclamado = pendientes.find((p) => respaldos[p.id]?.caso);
  const caso = reclamado ? respaldos[reclamado.id]?.caso : undefined;
  const responde = rifa.garantias.respaldo ? "Clover" : "la aseguradora";
  const p = premios.find((x) => x.id === elegido);
  const detalle = (x: PremioComboReclamo) => `/premio/${boleto.id}/entrega?premio=${encodeURIComponent(x.id)}`;
  const verActa = (x: PremioComboReclamo) => void abrirDocumento(actaDe(boleto.id, x.id));

  const enviar = async (accion: () => Promise<void>, porDefecto: string) => {
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await accion();
      setAbierto(null);
    } catch (e) {
      setFallo(mensajeDe(e, porDefecto));
    } finally {
      setOcupado(false);
    }
  };

  /* ---------- Hojas: una sola, con lo que toque ---------- */
  const deRifa = p ? premioDeLaRifa(rifa, p) : undefined;
  const casillas = p ? casillasDe(p, deRifa?.tipo) : [];
  const serie = deRifa?.datos?.find((d) => /chasis|serial|motor|matr[ií]cula/i.test(d.rotulo));
  const r = p ? respaldos[p.id] : undefined;
  /* Con el respaldo de Clover hay que decir dónde se entrega el reemplazo. */
  const pideDireccion = Boolean(r?.puedePedir && r.respaldo);
  const contenido: Record<Cual, { titulo: string; cuerpo: ReactNode; acciones?: ReactNode }> = {
    actas: {
      titulo: "Tus actas",
      cuerpo: (
        <View>
          {premios.map((x, i) => (
            <Fila
              key={x.id}
              icono="documento"
              titulo={x.nombre}
              detalle={x.entregado ? filaDePremio(x, { responde }).apoyo : "La ves cuando lo recibas"}
              derecha={
                x.entregado ? (
                  <Enlace etiqueta={`Ver el acta: ${x.nombre}`} onPress={() => verActa(x)}>
                    Ver
                  </Enlace>
                ) : undefined
              }
              linea={i < premios.length - 1}
            />
          ))}
        </View>
      ),
    },
    codigo: { titulo: "Tu código de entrega", cuerpo: <CodigoEntrega boletoId={boleto.id} codigo={reclamo.codigoEntrega} suelto /> },
    recibi: {
      titulo: p ? `¿Recibiste ${corto(p)}?` : "",
      cuerpo: p ? (
        <>
          <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <CajaPremio premio={deRifa ?? { nombre: p.nombre, categoria: p.categoriaCodigo ?? "" }} />
            <View style={{ flex: 1 }}>
              <Texto nivel="h3">{p.nombre}</Texto>
              <Texto nivel="pie" tono="2">
                {serie ? `${serie.rotulo} ${serie.valor}` : pesos(p.valor, rifa.moneda)}
              </Texto>
            </View>
          </View>
          <View>
            {casillas.map((c, i) => (
              <Casilla key={c} marcada={marcadas[i] ?? false} onCambio={(v) => setMarcadas((m) => casillas.map((_, j) => (j === i ? v : (m[j] ?? false))))}>
                {c}
              </Casilla>
            ))}
          </View>
          <Texto nivel="pie" tono="2">
            {loQueSigue(pendientes.filter((x) => x.id !== p.id))}
          </Texto>
          {fallo ? (
            <View style={{ gap: espacio[2] }}>
              <Fallo>{fallo}</Fallo>
              <Enlace
                onPress={() => {
                  setAbierto(null);
                  router.push(detalle(p));
                }}
              >
                Ver la entrega
              </Enlace>
            </View>
          ) : null}
        </>
      ) : null,
      acciones: p ? (
        <>
          <Boton
            bloque
            grande
            variante="compra"
            cargando={ocupado}
            deshabilitado={!casillas.every((_, i) => marcadas[i])}
            onPress={() => void enviar(async () => cambiar(await repo.confirmarRecibido(boleto.id, { premioId: p.id })), "No pudimos guardar tu confirmación. Intenta de nuevo.")}
          >
            {`Sí, recibí ${corto(p)}`}
          </Boton>
          <Boton bloque grande variante="secundario" deshabilitado={ocupado} onPress={() => abrir("falta", p.id)}>
            Hubo un problema
          </Boton>
        </>
      ) : null,
    },
    falta: {
      titulo: "¿Con cuál tienes el problema?",
      cuerpo: (
        <>
          <View accessibilityRole="radiogroup" accessibilityLabel="Premio">
            {premios.map((x, i) => (
              <FilaRadio
                key={x.id}
                texto={x.nombre}
                detalle={x.entregado ? filaDePremio(x, { responde: "" }).apoyo : x.venceEntrega ? `${x.vencida ? "Debía llegar" : "Tiene plazo hasta"} el ${fecha(x.venceEntrega)}` : (x.estado ?? "Por coordinar")}
                elegida={x.id === elegido}
                onPress={() => setElegido(x.id)}
                linea={i < premios.length - 1}
              />
            ))}
          </View>
          <Campo etiqueta="Qué pasó" placeholder="No llegaron a la cita y no contestan." value={que} onChangeText={(v) => setQue(v.slice(0, 500))} maxLength={500} multilinea />
          {pideDireccion ? <Campo etiqueta="Dirección de entrega" ayuda="Escríbela completa, con la ciudad." value={direccion} onChangeText={setDireccion} autoComplete="street-address" maxLength={200} /> : null}
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </>
      ),
      acciones: (
        <Boton
          bloque
          grande
          cargando={ocupado}
          deshabilitado={!p || Boolean(r?.caso) || (pideDireccion && direccion.trim().length < 8)}
          onPress={() => {
            if (!p) return;
            void enviar(async () => {
              const texto = que.trim();
              if (r?.puedePedir) {
                await repo.pedirRespaldo(boleto.id, { motivo: "no_entregado", direccion: direccion.trim() || "La dirección de mi cuenta", ...(texto ? { detalle: texto } : {}) }, { premioId: p.id });
                await casos.recargar();
                return;
              }
              const nuevo = await repo.abrirReclamo("Entrega del premio", `${p.nombre}, boleto ${numero}. ${texto || "Tengo un problema con este premio."}`, rifa.id);
              mostrar(`Recibimos tu reclamo ${nuevo.id}`);
            }, "No pudimos enviarlo. Intenta de nuevo.");
          }}
        >
          {r?.caso ? "Ya lo pediste" : p && !p.entregado && p.vencida ? "Pedir que respondan" : "Enviar el reclamo"}
        </Boton>
      ),
    },
  };
  const c = contenido[abierto ?? "actas"];
  const capas = (
    <>
      <Hoja visible={abierto !== null} onCerrar={cerrar} titulo={c.titulo} acciones={c.acciones} bloqueada={ocupado} testID="hoja-combo">
        {c.cuerpo}
      </Hoja>
      {aviso}
    </>
  );

  /* ---------- Todos recibidos ---------- */
  if (pendientes.length === 0)
    return (
      <PaginaCumplida icono="corona" respaldo="/boletos" titulo={`Ya son tuyos los ${n}`} texto={`Recibiste ${enumerar(premios.map(corto))}. Guardamos las ${n} actas en tu boleto.`} capas={capas}>
        <Boton bloque grande onPress={() => abrir("actas")}>
          Ver las actas
        </Boton>
        <Boton bloque grande variante="secundario" onPress={() => router.push("/comunidad")}>
          Contar cómo me fue
        </Boton>
      </PaginaCumplida>
    );

  const ultimo = pendientes.length === 1 && recibidos.length > 0 ? pendientes[0] : undefined;
  const titulo = caso && reclamado ? `${mayuscula(responde)} responde por ${corto(reclamado)}` : recibidos.length === 0 ? `Vas a recibir ${n} premios` : (combo.texto ?? `Ya vas en ${recibidos.length} de ${n}`);
  const texto = caso
    ? "Lo que ya recibiste es tuyo. Lo demás sigue igual."
    : ultimo
      ? `Te falta ${corto(ultimo)}. ${ultimo.vencida && ultimo.venceEntrega ? `Debía llegar el ${fecha(ultimo.venceEntrega)}.` : ultimo.citaNotaria ? `Firmas en la notaría el ${fecha(ultimo.citaNotaria.fecha)}.` : ultimo.cita ? `Lo recibes el ${fecha(ultimo.cita.fecha)}.` : ultimo.venceEntrega ? `Lo recibes máximo el ${fecha(ultimo.venceEntrega)}.` : ""}`.trim()
      : "Cada premio tiene su fecha y su acta. Los recibes a medida que estén listos.";
  const proximo = pendientes.find((x) => x.estadoCodigo === "cita_acordada" && !x.vencida && !x.pausada);
  const conPasos = pendientes.find((x) => x.estadoCodigo === "en_escritura" || x.estadoCodigo === "en_registro");

  /** Qué hace tocar la fila de un premio. */
  const accionDe = (x: PremioComboReclamo, accion: AccionPremio): { texto: string; ir: () => void } | null => {
    switch (accion) {
      case "acta":
        return { texto: "Ver el acta", ir: () => verActa(x) };
      case "recibi":
        return { texto: `Ya ${corto(x).startsWith("la ") ? "la" : "lo"} recibí`, ir: () => abrir("recibi", x.id) };
      case "pasos":
        return { texto: "Ver pasos", ir: () => router.push(detalle(x)) };
      case "coordinar":
        return { texto: "Coordinar", ir: () => router.push(detalle(x)) };
      case "propuesta":
        return { texto: "Ver la fecha", ir: () => router.push(detalle(x)) };
      case "cita":
        return { texto: "Ver la cita", ir: () => router.push(detalle(x)) };
      case "verificar":
        return { texto: "Verificarme", ir: () => router.push(`/verificacion/${boleto.id}`) };
      case "pedir":
        return { texto: "Pedir que respondan", ir: () => abrir("falta", x.id) };
      case "respaldo":
        return { texto: "Ver cómo va", ir: () => router.push(`/premio/${boleto.id}/respaldo?premio=${encodeURIComponent(x.id)}`) };
      default:
        return null;
    }
  };

  const pie = caso ? (
    <Boton bloque grande icono="mensajes" onPress={() => escribirAClover(boleto.id)}>
      Escribirle a Clover
    </Boton>
  ) : proximo ? (
    <Boton bloque grande icono="fecha" onPress={() => router.push(detalle(proximo))}>
      Ver mi próxima cita
    </Boton>
  ) : conPasos ? (
    <Boton bloque grande onPress={() => router.push(detalle(conPasos))}>
      Ver qué falta
    </Boton>
  ) : undefined;

  return (
    <MarcoCuenta titulo="Tus premios" respaldo={`/premio/${boleto.id}`} pie={pie} capas={capas} testID="entrega-combo">
      <BloqueCaso tono={caso ? "menta" : "pino"} titulo={titulo} texto={texto}>
        <Tramos hechos={recibidos.length} conCaso={Boolean(caso)} total={premios.length} />
      </BloqueCaso>
      {reclamo.pasos.identidad !== "hecho" ? (
        <Grupo>
          <Fila icono="perfil" titulo="Primero verifica tu identidad" detalle="Desde ahí corre el plazo del rifador" onPress={() => router.push(`/verificacion/${boleto.id}`)} linea={false} />
        </Grupo>
      ) : enPersona ? (
        <Grupo>
          <Fila
            icono="cedula"
            titulo={enPersona.texto}
            detalle={enPersona.enlace}
            onPress={enPersona.enlace ? () => router.push({ pathname: "/verificacion/[boletoId]", params: { boletoId: boleto.id, cambiar: "1" } }) : undefined}
            linea={false}
          />
        </Grupo>
      ) : null}
      <View style={[{ paddingHorizontal: espacio[4], paddingVertical: espacio[2], backgroundColor: tema.superficieElevada }, esquina.tarjeta, sombra.tarjeta]}>
        {premios.map((x) => {
          const fila = filaDePremio(x, { responde, pedidoEl: respaldos[x.id]?.caso?.pedidoEn, conRespaldo: Boolean(respaldos[x.id]?.respaldo), hoy });
          const a = accionDe(x, fila.accion);
          const dentro = (
            <>
              <CajaPremio premio={premioDeLaRifa(rifa, x) ?? { nombre: x.nombre, categoria: x.categoriaCodigo ?? "" }} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Texto nivel="h3" style={{ fontSize: 16 }}>
                  {x.nombre}
                </Texto>
                <Texto nivel="pie" tono="2">
                  {fila.apoyo}
                </Texto>
                <Etiqueta tono={fila.chapa.tono} icono={fila.chapa.icono} style={{ alignSelf: "flex-start", marginTop: 2 }}>
                  {fila.chapa.texto}
                </Etiqueta>
              </View>
              {a && fila.accion !== "acta" ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
            </>
          );
          const estilo = { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10 } as const;
          return a ? (
            <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={`${x.nombre}. ${fila.apoyo}. ${fila.chapa.texto}. ${a.texto}`} onPress={a.ir} style={({ pressed }) => [estilo, pressed ? { opacity: 0.6 } : null]}>
              {dentro}
            </Pressable>
          ) : (
            <View key={x.id} accessible style={estilo}>
              {dentro}
            </View>
          );
        })}
      </View>
      {caso ? (
        <Tarjeta>
          <Pasos pasos={pasosDelCaso(caso)} />
        </Tarjeta>
      ) : null}
      {casos.estado === "error" ? <Fallo>No pudimos revisar si ya pediste ayuda por un premio atrasado.</Fallo> : null}
      {reclamo.pasos.identidad === "hecho" ? (
        <Grupo>
          <Fila icono="candado" titulo="Tu código de entrega" detalle="Uno para todos los premios" onPress={() => abrir("codigo")} linea={false} />
        </Grupo>
      ) : null}
      <View style={{ alignItems: "flex-start" }}>
        <Enlace onPress={() => abrir("falta", reclamado?.id ?? atrasados[0] ?? pendientes[0]?.id)}>Tengo un problema con un premio</Enlace>
      </View>
    </MarcoCuenta>
  );
}
