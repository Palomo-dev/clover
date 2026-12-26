/**
 * R18 · Historial y documentos: quién eres, tu reputación hecha de hechos, tus rifas, tus documentos y Soporte.
 * `?segmento=rifas|documentos|soporte`. Variantes (`?variante=`): normal · despues (después de liquidar la moto) ·
 * nuevo (sin rifas anteriores) · sin-casos · cargando · error · ayuda · detalle.
 * Adentro, por `?vista=`: todas · carpeta (`tipo`) · visor (`documento`) · subir (`variante=elegido`) · revision ·
 * escribir (`variante=lleno`) · enviado · caso (`caso`).
 */
import { Campo, InsigniaVerificado, Selector } from "@clover/ui-movil";
import { ErrorRepositorio, formatearBoleto, formatearCantidad, formatearFecha, formatearPesos, loteria, type Documento, type FechaISO, type RepositorioRifadores, type Rifa, type RifaPasada } from "@clover/datos-rifadores";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Avatar,
  Boton,
  BotonIcono,
  Chip,
  Datos,
  ErrorCarga,
  Fila,
  FilaChips,
  Grupo,
  Hoja,
  Icono,
  Lista,
  Pantalla,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
  TituloGrande,
  useTema,
  Vacio,
  type NombreIcono,
} from "@/locales";
import { color, espacio, margen } from "@/tema";
import {
  ANTERIORES,
  CASOS,
  DOCUMENTOS_EMPRESA,
  DOCUMENTOS_RIFAS,
  ENTREGA_DISENO,
  HORARIO_SOPORTE,
  REPUTACION,
  VENCE_CERTIFICADO,
  type RifaAnterior,
} from "@/flujos/f6/complementos";
import { elegirVariante, leerFecha, mesAnio } from "@/flujos/f6/logica";
import { BarraEscritura, Burbuja, MarcoHilo, SeparadorFecha } from "@/flujos/f7/chat";
import { AvisoBreve, CampoTexto, Enlace, Esqueleto, FilasEsqueleto, LogoAsistente, useAvisoBreve } from "@/flujos/f7/comun";
import { FilaRifa, paraAvatar, tonoPremio } from "@/flujos/f7/perfil";

const SEGMENTOS = ["rifas", "documentos", "soporte"] as const;
type Segmento = (typeof SEGMENTOS)[number];
const VARIANTES = ["normal", "despues", "nuevo", "sin-casos", "cargando", "error", "ayuda", "detalle"] as const;
const CERTIFICADO = "Certificado de cámara de comercio";
const MAX_MENSAJE = 1000;
const HORARIO = `de lunes a sábado, de ${HORARIO_SOPORTE.desde} a ${HORARIO_SOPORTE.hasta}`;

interface FilaAnterior extends Omit<RifaAnterior, "loteria"> {
  loteria: RifaPasada["loteria"];
  estado?: string;
  id?: string;
}

interface MensajeCaso {
  texto: string;
  hora?: string;
  captura?: boolean;
  deClover?: boolean;
}
interface Caso {
  id: string;
  asunto: string;
  estado: string;
  fecha: FechaISO;
  mensajes?: MensajeCaso[];
}

/** Lo que pasó en esta sesión: el envío a Soporte y a revisión todavía no salen del equipo. */
const sesion: { casos: Caso[]; certificado: boolean } = { casos: [], certificado: false };

/** Con la API: lo que ya terminó, los documentos y los casos son los del servidor, nunca los del ejemplo. */
async function delServidor(r: RepositorioRifadores): Promise<{ anteriores: FilaAnterior[]; documentos: Documento[]; casos: Caso[] } | null> {
  if (r.origen !== "api") return null;
  const [anteriores, documentos, casos] = await Promise.all([r.listarHistorial(), r.listarDocumentos(), r.listarCasosSoporte()]);
  return { anteriores, documentos, casos: casos.map((c) => ({ id: c.id, asunto: c.asunto, estado: c.estado, fecha: c.fecha, mensajes: [{ texto: c.asunto }, ...(c.respuesta ? [{ texto: c.respuesta, deClover: true }] : [])] })) };
}

type Vista = "todas" | "carpeta" | "visor" | "subir" | "revision" | "escribir" | "enviado" | "caso";
const abrir = (vista: Vista, params: Record<string, string> = {}) => router.push({ pathname: "/cuenta/historial", params: { vista, ...params } });
const cambiar = (vista: Vista, params: Record<string, string> = {}) => router.replace({ pathname: "/cuenta/historial", params: { vista, ...params } });
const volverA = (segmento: Segmento) => (router.canGoBack() ? router.back() : router.replace({ pathname: "/cuenta/historial", params: { segmento } }));

export default function HistorialCuenta() {
  const { vista } = useLocalSearchParams<{ vista?: Vista }>();
  switch (vista) {
    case "todas":
      return <TodasLasRifas />;
    case "carpeta":
      return <Carpeta />;
    case "visor":
      return <Visor />;
    case "subir":
      return <SubirCertificado />;
    case "revision":
      return <CertificadoEnRevision />;
    case "escribir":
      return <EscribirASoporte />;
    case "enviado":
      return <MensajeEnviado />;
    case "caso":
      return <CasoDeSoporte />;
    default:
      return <Historial />;
  }
}

// ---------------------------------------------------------------- Historial

function Historial() {
  const params = useLocalSearchParams<{ segmento?: string; variante?: string }>();
  const variante = elegirVariante(params.variante, VARIANTES, "normal");
  const [segmento, setSegmento] = useState<Segmento>(elegirVariante(params.segmento, SEGMENTOS, "rifas"));
  const [respuesta, setRespuesta] = useState<Respuesta | null>(variante === "ayuda" ? (RESPUESTAS[0] ?? null) : null);
  const [detalle, setDetalle] = useState<FilaAnterior | null>(variante === "detalle" ? (ANTERIORES[0] ?? null) : null);
  const [, refrescar] = useState(0);
  // Al volver de escribir o de subir un documento, se ve lo nuevo.
  useFocusEffect(useCallback(() => refrescar((n) => n + 1), []));

  const datos = useCarga(async (repo) => {
    const [rifador, rifas, reglas] = await Promise.all([repo.obtenerRifador(), repo.listarRifas(), repo.obtenerReglas()]);
    const enVenta = rifas.filter((r) => r.estado === "En venta");
    const principal = enVenta[0];
    // Para la variante «después de liquidar»: resultado y entrega de la rifa principal.
    const [ventas, resultado, entrega] = await Promise.all([
      Promise.all(enVenta.map((r) => repo.obtenerVentas(r.id))),
      principal ? repo.obtenerResultado(principal.id).catch(() => null) : Promise.resolve(null),
      principal ? repo.obtenerEntrega(principal.id).catch(() => null) : Promise.resolve(null),
    ]);
    return { servidor: await delServidor(repo), rifador, enVenta, ventas, resultado, entrega, plazoEntregaDias: reglas.plazoEntregaDias };
  });

  const cabecera = { titulo: "Historial y documentos" };
  const selector = (
    <Segmentado
      etiqueta="Secciones del historial"
      opciones={[
        { valor: "rifas", texto: "Rifas" },
        { valor: "documentos", texto: "Documentos" },
        { valor: "soporte", texto: "Soporte" },
      ]}
      valor={segmento}
      onCambiar={setSegmento}
    />
  );
  const escribir = <Boton texto="Escribir a Soporte" onPress={() => abrir("escribir")} bloque />;

  if (variante === "error" || datos.estado === "error") {
    return (
      <Pantalla cabecera={cabecera} accion={segmento === "soporte" ? escribir : undefined}>
        {selector}
        <ErrorCarga titulo="No pudimos cargar tu historial" mensaje="Tus datos están a salvo. Revisa tu conexión y vuelve a intentar." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Esqueleto ancho={52} alto={52} />
          <View style={{ flex: 1, gap: 10 }}>
            <Esqueleto ancho="70%" alto={18} />
            <Esqueleto ancho="90%" alto={12} />
          </View>
        </View>
        {selector}
        <FilasEsqueleto bloque={212} filas={4} etiqueta="Cargando tu historial" />
      </Pantalla>
    );
  }

  const { servidor, rifador, resultado, entrega, ventas, plazoEntregaDias } = datos.datos;
  const despues = variante === "despues";
  const nuevo = variante === "nuevo";
  const liquidada = despues && resultado ? datos.datos.enVenta.find((r) => r.id === resultado.rifaId) : undefined;
  const enVenta = nuevo ? [] : datos.datos.enVenta.filter((r) => r !== liquidada);
  const moto: FilaAnterior | null =
    liquidada && resultado
      ? {
          id: liquidada.id,
          titulo: liquidada.titulo,
          boletos: liquidada.boletos,
          precio: liquidada.precio,
          vendidos: resultado.vendidosAlCierre,
          loteria: liquidada.loteria,
          fechaSorteo: liquidada.fechaSorteo,
          boletoGanador: resultado.boletoGanador,
          entregado: entrega?.fecha ?? leerFecha(ENTREGA_DISENO.fecha) ?? "",
        }
      : null;
  const anteriores: FilaAnterior[] = nuevo ? [] : servidor ? servidor.anteriores : moto ? [moto, ...ANTERIORES] : ANTERIORES;
  const extra = despues ? 1 : 0;
  const realizadas = nuevo ? 0 : rifador.rifasRealizadas + extra;
  const entregados = nuevo ? 0 : rifador.premiosEntregados + extra;
  const aTiempo = nuevo ? 0 : REPUTACION.aTiempo + extra;

  const rifasSeg = nuevo ? (
    <Vacio
      icono="rifas"
      titulo="Aquí vas a ver tus rifas"
      texto="Cuando termines la primera, guardamos lo que vendiste, el sorteo y la entrega."
      accion={<Boton texto="Crear una rifa" onPress={() => router.push("/crear")} bloque />}
    />
  ) : (
    <>
      <Tarjeta style={{ padding: 18, gap: 14 }}>
        <Texto nivel="h3">Tu reputación</Texto>
        <Datos
          pares={[
            { rotulo: "Rifas realizadas", valor: formatearCantidad(realizadas) },
            // El servidor todavía no cuenta las entregas a tiempo ni los reclamos.
            ...(servidor
              ? []
              : [
                  { rotulo: "Entregas a tiempo", valor: `${aTiempo} de ${entregados}` },
                  { rotulo: "Reclamos resueltos", valor: `${REPUTACION.reclamosResueltos} de ${REPUTACION.reclamos}` },
                ]),
            rifador.seguidores === null ? { rotulo: "Premios entregados", valor: formatearCantidad(entregados) } : { rotulo: "Seguidores", valor: formatearCantidad(rifador.seguidores) },
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Son hechos que Clover comprueba.{plazoEntregaDias && !servidor ? ` A tiempo es entregar en los ${plazoEntregaDias} días siguientes al sorteo.` : ""} No hay calificaciones con estrellas.
        </Texto>
      </Tarjeta>
      <Seccion titulo="En venta">
        {enVenta.length === 0 ? (
          <View style={{ gap: espacio[3], alignItems: "flex-start" }}>
            <Texto nivel="pie" tono="secundario">
              No tienes rifas en venta.
            </Texto>
            <Boton texto="Crear una rifa" compacto onPress={() => router.push("/crear")} />
          </View>
        ) : (
          <Grupo>
            {enVenta.map((r, i) => {
              const v = ventas.find((x) => x.rifaId === r.id);
              return <FilaEnVenta key={r.id} rifa={r} vendidos={v?.vendidos ?? r.vendidos} linea={i > 0} />;
            })}
          </Grupo>
        )}
      </Seccion>
      <Seccion titulo="Rifas anteriores">
        <ListaAnteriores rifas={anteriores.slice(0, 3)} onAbrir={setDetalle} />
        {servidor && !anteriores.length ? <Texto nivel="pie" tono="secundario">Todavía no has terminado ninguna rifa.</Texto> : null}
        {servidor && anteriores.length <= 3 ? null : <Boton texto={servidor ? `Ver las ${formatearCantidad(anteriores.length)} rifas` : `Ver las ${formatearCantidad(realizadas)} rifas`} variante="secundario" bloque onPress={() => abrir("todas", despues ? { variante: "despues" } : {})} />}
      </Seccion>
    </>
  );

  const documentosSeg = servidor ? (
    <>
      {servidor.documentos.length === 0 ? <Texto tono="secundario">Aquí quedan los documentos de tu empresa y de tus rifas.</Texto> : null}
      {([["De tu empresa", servidor.documentos.filter((d) => d.grupo !== "rifas")], ["De tus rifas", servidor.documentos.filter((d) => d.grupo === "rifas")]] as const).map(([titulo, docs]) =>
        docs.length ? (
          <Seccion key={titulo} titulo={titulo}>
            <Grupo>
              {docs.map((d) => (
                <Fila key={d.id} icono="documento" titulo={d.nombre} detalle={[d.estado, d.detalle, formatearFecha(d.fecha)].filter(Boolean).join(" · ")} chevron={false} />
              ))}
            </Grupo>
          </Seccion>
        ) : null,
      )}
      <Texto nivel="pie" tono="secundario">
        Para descargarlos o subir uno nuevo, entra a Clover desde el navegador.
      </Texto>
    </>
  ) : (
    <>
      <Tarjeta style={{ padding: 18, gap: 14 }}>
        <View style={{ flexDirection: "row", gap: espacio[3] }}>
          <Icono nombre={sesion.certificado ? "reloj" : "alerta"} tamano={24} color={sesion.certificado ? color.autoridad : color.alertaTexto} />
          <View style={{ flex: 1 }}>
            <Texto nivel="h3">{sesion.certificado ? "Estamos revisando tu certificado" : `Tu certificado vence el ${formatearFecha(VENCE_CERTIFICADO)}`}</Texto>
            <Texto nivel="pie" tono="secundario">
              {sesion.certificado ? "Mientras tanto sigue vigente el anterior." : "Súbelo de nuevo antes de crear tu próxima rifa."}
            </Texto>
          </View>
        </View>
        {sesion.certificado ? null : <Boton texto="Subir el certificado" icono="subir" bloque onPress={() => abrir("subir")} />}
      </Tarjeta>
      <Seccion titulo="De tu empresa">
        <Grupo>
          {DOCUMENTOS_EMPRESA.map((d) => (
            <Fila
              key={d.nombre}
              icono={ICONO_DOCUMENTO[d.nombre] ?? d.icono}
              titulo={d.nombre}
              detalle={d.detalle}
              etiqueta={`${d.nombre}. ${d.detalle}. ${d.estado}`}
              onPress={() => abrir("visor", { documento: d.nombre })}
            />
          ))}
        </Grupo>
      </Seccion>
      <Seccion titulo="De tus rifas">
        <Grupo>
          {DOCUMENTOS_RIFAS.map((d) => (
            <Fila key={d.nombre} icono={ICONO_DOCUMENTO[d.nombre] ?? d.icono} titulo={d.nombre} detalle={d.detalle} onPress={() => abrir("carpeta", { tipo: d.nombre })} />
          ))}
        </Grupo>
        <Texto nivel="pie" tono="secundario">
          Clover revisa cada documento nuevo antes de aceptarlo.
        </Texto>
      </Seccion>
    </>
  );

  const casos: Caso[] = servidor ? servidor.casos : [...sesion.casos, ...(variante === "sin-casos" || nuevo ? [] : CASOS)];
  const soporteSeg = (
    <>
      <Texto>Te respondemos {HORARIO}, hora de Bogotá.</Texto>
      <Tarjeta
        onPress={() => router.push("/mensajes/asistente")}
        etiqueta="Asistente de Clover, inteligencia artificial. Responde dudas sobre reglas, pagos y entregas a cualquier hora."
        style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
      >
        <LogoAsistente tamano={48} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3" accessibilityRole="text">
            Asistente de Clover
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Inteligencia artificial · responde al instante
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} color={color.autoridad} />
      </Tarjeta>
      <Seccion titulo="Tus casos">
        {casos.length === 0 ? (
          <Texto nivel="pie" tono="secundario">
            Aquí quedan las conversaciones con Soporte.
          </Texto>
        ) : (
          <Grupo>
            {casos.map((c) => (
              <Fila key={c.id} icono="mensajes" titulo={c.asunto} detalle={`${c.estado} · ${formatearFecha(c.fecha)}`} etiqueta={`Caso ${c.id}: ${c.asunto}. ${c.estado}, ${formatearFecha(c.fecha)}`} onPress={() => abrir("caso", { caso: c.id })} />
            ))}
          </Grupo>
        )}
      </Seccion>
      <Seccion titulo="Respuestas rápidas">
        <Grupo>
          {RESPUESTAS.map((r) => (
            <Fila key={r.pregunta} icono={r.icono} titulo={r.pregunta} onPress={() => setRespuesta(r)} />
          ))}
          <Fila icono="documento" titulo="Reglas de las rifas" onPress={() => router.push("/mensajes/asistente")} />
          <Fila icono="tarjeta" titulo="Cómo se calcula tu liquidación" onPress={() => router.push("/mensajes/asistente")} />
        </Grupo>
      </Seccion>
      <Seccion titulo="Legal">
        <Grupo>
          {["Términos y condiciones", "Tratamiento de datos personales"].map((t) => (
            <Fila key={t} icono="documento" titulo={t} onPress={() => abrir("visor", { documento: t })} />
          ))}
        </Grupo>
      </Seccion>
    </>
  );

  return (
    <Pantalla cabecera={cabecera} onActualizar={datos.recargar} actualizando={datos.actualizando} accion={segmento === "soporte" ? escribir : undefined}>
      <Pressable
        onPress={() => router.push("/cuenta/perfil-publico")}
        accessibilityRole="button"
        accessibilityLabel={`${rifador.nombre}. Ver mi perfil público`}
        style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: espacio[3] }, pressed ? { opacity: 0.7 } : null]}
      >
        <Avatar nombre={paraAvatar(rifador.nombre)} tamano={52} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Texto nivel="h3" accessibilityRole="text" style={{ flexShrink: 1 }}>
              {rifador.nombre}
            </Texto>
            {rifador.verificado ? <InsigniaVerificado tamano={18} /> : null}
          </View>
          <Texto nivel="pie" tono="secundario">
            {rifador.nit ? `NIT ${rifador.nit} · ` : ""}En Clover desde {mesAnio(rifador.enCloverDesde)}
          </Texto>
        </View>
      </Pressable>
      {selector}
      {segmento === "rifas" ? rifasSeg : segmento === "documentos" ? documentosSeg : soporteSeg}

      <Hoja
        visible={respuesta !== null}
        onCerrar={() => setRespuesta(null)}
        titulo={respuesta?.titulo}
        accion={
          <>
            <Boton texto="Entendido" onPress={() => setRespuesta(null)} bloque />
            <Boton texto="Escribir a Soporte" variante="secundario" onPress={() => (setRespuesta(null), abrir("escribir"))} bloque />
          </>
        }
      >
        <Texto>{respuesta?.texto}</Texto>
        {respuesta?.nota ? (
          <Texto nivel="pie" tono="secundario">
            {respuesta.nota}
          </Texto>
        ) : null}
      </Hoja>
      <HojaRifa rifa={detalle} onCerrar={() => setDetalle(null)} />
    </Pantalla>
  );
}

const ICONO_DOCUMENTO: Record<string, NombreIcono> = {
  RUT: "factura",
  [CERTIFICADO]: "empresa",
  "Cédula del representante legal": "cedula",
  "Actas de entrega": "firma",
};

interface Respuesta {
  pregunta: string;
  titulo: string;
  texto: string;
  nota?: string;
  icono: NombreIcono;
}
const RESPUESTAS: readonly Respuesta[] = [
  {
    pregunta: "Cuándo me desembolsan",
    titulo: "Cuándo te desembolsamos",
    texto: "Cuando Clover valida el acta de entrega, dos personas revisan la cuenta. La plata llega en 1 día hábil después de aprobarla.",
    nota: "No desembolsamos antes de que el ganador reciba el premio.",
    icono: "finanzas",
  },
  {
    pregunta: "Qué necesita una factura",
    titulo: "Qué necesita una factura",
    texto: "Súbela en PDF, completa y legible. Se deben ver quién vende, a nombre de quién está, el premio y su valor.",
    nota: "Si algo no se lee, te pedimos subirla de nuevo antes de publicar la rifa.",
    icono: "factura",
  },
  {
    pregunta: "Cambiar la fecha del sorteo",
    titulo: "Cambiar la fecha del sorteo",
    texto: "Con la rifa en venta, la fecha no se cambia desde la app. Si el número cae en un boleto sin vender, se propone una nueva fecha y Clover la aprueba.",
    nota: "Si pasó algo distinto, escríbenos y lo revisamos contigo.",
    icono: "fecha",
  },
];

function FilaEnVenta({ rifa, vendidos, linea }: { rifa: Rifa; vendidos: number; linea: boolean }) {
  return (
    <FilaRifa
      titulo={rifa.titulo}
      detalle={`Sorteo ${formatearFecha(rifa.fechaSorteo)} · ${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)}`}
      dato={`${formatearPesos(vendidos * rifa.precio)} vendidos`}
      categoria={rifa.premio.categoria}
      tono="pino"
      lado={64}
      linea={linea}
      onPress={() => router.push(`/rifa/${rifa.id}/panel`)}
    />
  );
}

function ListaAnteriores({ rifas, onAbrir }: { rifas: readonly FilaAnterior[]; onAbrir: (r: FilaAnterior) => void }) {
  return (
    <Grupo>
      {rifas.map((r, i) => (
        <FilaRifa
          key={r.id ?? r.titulo}
          titulo={r.titulo}
          detalle={`Sorteo ${formatearFecha(r.fechaSorteo)} · ${r.estado ?? "Entregado"}`}
          dato={`${formatearPesos(r.vendidos * r.precio)} vendidos`}
          categoria={r.titulo}
          tono={tonoPremio(i)}
          lado={64}
          linea={i > 0}
          onPress={() => onAbrir(r)}
        />
      ))}
    </Grupo>
  );
}

/** Todo lo de una rifa que ya terminó. Si sigue en la app, abre su panel. */
function HojaRifa({ rifa, onCerrar }: { rifa: FilaAnterior | null; onCerrar: () => void }) {
  return (
    <Hoja
      visible={rifa !== null}
      onCerrar={onCerrar}
      titulo={rifa?.titulo}
      accion={
        rifa?.id ? (
          <Boton
            texto="Ver la rifa"
            bloque
            onPress={() => {
              onCerrar();
              router.push(`/rifa/${rifa.id}/panel?variante=solo-lectura`);
            }}
          />
        ) : (
          <Boton texto="Ver sus documentos" bloque onPress={() => (onCerrar(), abrir("carpeta", { tipo: "Liquidaciones" }))} />
        )
      }
    >
      {rifa ? (
        <Datos
          pares={[
            { rotulo: "Vendiste", valor: formatearPesos(rifa.vendidos * rifa.precio) },
            { rotulo: "Boletos", valor: `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)}` },
            { rotulo: "Precio del boleto", valor: formatearPesos(rifa.precio) },
            { rotulo: "Sorteo", valor: formatearFecha(rifa.fechaSorteo) },
            { rotulo: "Lotería", valor: loteria(rifa.loteria).nombre },
            { rotulo: "Ganó", valor: rifa.boletoGanador < 0 ? "Nadie tenía ese boleto" : formatearBoleto(rifa.boletoGanador) },
            { rotulo: "Premio entregado", valor: rifa.entregado ? formatearFecha(rifa.entregado) : "Pendiente" },
            { rotulo: "Estado", valor: rifa.estado ?? "Liquidada" },
          ]}
        />
      ) : null}
    </Hoja>
  );
}

function TodasLasRifas() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const datos = useCarga(async (r) => ({ rifador: await r.obtenerRifador(), servidor: r.origen === "api" ? await r.listarHistorial() : null }));
  const api = useRepositorio().origen === "api";
  const todas: FilaAnterior[] = api ? (datos.estado === "listo" ? (datos.datos.servidor ?? []) : []) : ANTERIORES;
  const [anio, setAnio] = useState("Todas");
  const [detalle, setDetalle] = useState<FilaAnterior | null>(null);
  const total = api ? todas.length : datos.estado === "listo" ? datos.datos.rifador.rifasRealizadas + (variante === "despues" ? 1 : 0) : ANTERIORES.length;
  const anios = [...new Set(todas.map((r) => r.fechaSorteo.slice(0, 4)))];
  const visibles = anio === "Todas" ? todas : todas.filter((r) => r.fechaSorteo.startsWith(anio));
  return (
    <Pantalla cabecera={{ titulo: "Rifas anteriores", atras: () => volverA("rifas") }}>
      <FilaChips corrida>
        <Chip texto="Todas" activo={anio === "Todas"} onPress={() => setAnio("Todas")} />
        {anios.map((a) => (
          <Chip key={a} texto={a} activo={anio === a} onPress={() => setAnio(a)} />
        ))}
      </FilaChips>
      <ListaAnteriores rifas={visibles} onAbrir={setDetalle} />
      <Texto nivel="pie" tono="secundario" centrado>
        {visibles.length} de {formatearCantidad(total)} rifas
      </Texto>
      <HojaRifa rifa={detalle} onCerrar={() => setDetalle(null)} />
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Documentos

const NOMBRE_SUELTO: Record<string, string> = {
  Pólizas: "Póliza",
  "Resoluciones de autorización": "Resolución",
  "Actas de entrega": "Acta",
  Liquidaciones: "Liquidación",
};

/** Un tipo de documento, rifa por rifa. */
function Carpeta() {
  const { tipo = "Actas de entrega" } = useLocalSearchParams<{ tipo?: string }>();
  const suelto = NOMBRE_SUELTO[tipo] ?? "Documento";
  const resumen = DOCUMENTOS_RIFAS.find((d) => d.nombre === tipo)?.detalle;
  return (
    <Pantalla cabecera={{ titulo: tipo, atras: () => volverA("documentos") }}>
      <Grupo>
        {ANTERIORES.map((r, i) => (
          <FilaRifa
            key={r.titulo}
            titulo={r.titulo}
            detalle={`Entregado el ${formatearFecha(r.entregado)}`}
            dato={`${suelto} · PDF`}
            categoria={r.titulo}
            tono={tonoPremio(i)}
            lado={64}
            linea={i > 0}
            onPress={() => abrir("visor", { documento: `${suelto} · ${r.titulo}` })}
          />
        ))}
      </Grupo>
      {resumen ? (
        <Texto nivel="pie" tono="secundario">
          Ves las {ANTERIORES.length} más recientes. En total: {resumen.charAt(0).toLowerCase() + resumen.slice(1)}.
        </Texto>
      ) : null}
    </Pantalla>
  );
}

const RENGLONES = [60, 95, 88, 92, 40, 0, 90, 96, 84, 93, 55, 0, 88, 70] as const;

/** El documento en grande, sobre negro. */
function Visor() {
  const { documento = "" } = useLocalSearchParams<{ documento?: string }>();
  const toast = useAvisoBreve();
  const renovable = documento === CERTIFICADO;
  return (
    <Pantalla
      sobreTinta
      cabecera={{
        titulo: documento,
        cerrar: () => volverA("documentos"),
        acciones: <BotonIcono icono="compartir" etiqueta="Compartir el documento" variante="sobre-video" onPress={() => void Share.share({ message: `${documento} · Clover` }).catch(() => undefined)} />,
      }}
      contenidoStyle={{ flexGrow: 1 }}
      encima={<AvisoBreve icono="check" texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />}
    >
      <View style={{ flex: 1, minHeight: 440, alignItems: "center", justifyContent: "center" }}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Vista del documento ${documento}`}
          style={{ width: 270, height: 372, backgroundColor: color.superficie, borderRadius: 6, paddingVertical: 26, paddingHorizontal: 22, gap: 11 }}
        >
          <Texto nivel="h3" accessibilityRole="text" style={{ fontSize: 15, lineHeight: 19, color: color.texto }}>
            {documento}
          </Texto>
          {RENGLONES.map((ancho, i) => (
            <View key={i} style={{ height: 7, width: `${ancho}%`, borderRadius: 4, backgroundColor: color.borde }} />
          ))}
        </View>
      </View>
      <Texto nivel="pieFuerte" centrado style={{ color: color.energia }}>
        Vista previa
      </Texto>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Boton texto="Descargar" icono="descargar" variante="secundario" onPress={() => toast.mostrar(`Descargamos: ${documento}`)} style={{ flex: 1 }} />
        {renovable ? <Boton texto="Subir otra" icono="subir" variante="secundario" onPress={() => cambiar("subir")} style={{ flex: 1 }} /> : null}
      </View>
    </Pantalla>
  );
}

interface Archivo {
  nombre: string;
  bytes?: number;
}
const peso = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function SubirCertificado() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const [archivo, setArchivo] = useState<Archivo | null>(variante === "elegido" ? { nombre: "certificado-diciembre.pdf", bytes: 410 * 1024 } : null);
  const [error, setError] = useState(false);
  const elegir = async () => {
    setError(false);
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: "application/pdf" });
      const a = r.canceled ? undefined : r.assets[0];
      if (a) setArchivo({ nombre: a.name, bytes: a.size });
    } catch {
      setError(true);
    }
  };
  return (
    <Pantalla
      cabecera={{ atras: () => volverA("documentos") }}
      accion={
        <Boton
          texto="Enviar a revisión"
          variante="compra"
          deshabilitado={!archivo}
          bloque
          onPress={() => {
            sesion.certificado = true;
            cambiar("revision");
          }}
        />
      }
    >
      <TituloGrande detalle="Debe tener menos de 30 días y verse completo.">{CERTIFICADO}</TituloGrande>
      <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, borderTopRightRadius: 0, alignItems: "center", justifyContent: "center", backgroundColor: archivo ? color.protagonista : color.energia }}>
          <Icono nombre={archivo ? "check" : "documento"} tamano={20} color={archivo ? color.texto : color.sobreEnergia} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto nivel="cuerpoFuerte">{archivo?.nombre ?? "Elige el certificado"}</Texto>
          <Texto nivel="pie" tono="secundario">
            {archivo ? (archivo.bytes ? peso(archivo.bytes) : "PDF") : "En PDF"}
          </Texto>
        </View>
        <View style={{ alignSelf: "center" }}>
          <Enlace texto={archivo ? "Cambiar" : "Elegir"} onPress={() => void elegir()} />
        </View>
      </Tarjeta>
      {error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          No pudimos abrir tus archivos. Vuelve a intentar.
        </Texto>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        Mientras lo revisamos sigue vigente el anterior.
      </Texto>
    </Pantalla>
  );
}

function CertificadoEnRevision() {
  const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/cuenta/historial", params: { segmento: "documentos" } }));
  return (
    <Pantalla cabecera={{ atras: volver }}>
      <Vacio icono="reloj" titulo="Estamos revisando tu certificado" texto="Te avisamos en menos de 1 día hábil. Tus rifas en venta siguen igual." accion={<Boton texto="Volver a documentos" onPress={volver} bloque />} />
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Soporte

const TEMAS_SOPORTE = ["Una rifa", "Mi plata", "Un comprador", "Mis documentos", "Otra cosa"] as const;

function EscribirASoporte() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const rifas = useCarga((r) => r.listarRifas());
  const repo = useRepositorio();
  const api = repo.origen === "api";
  const enVenta = rifas.estado === "listo" ? rifas.datos.filter((r) => r.estado === "En venta").map((r) => r.titulo) : [];
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tema, setTema] = useState<string>("Mi plata");
  const [rifa, setRifa] = useState<string | undefined>();
  const [texto, setTexto] = useState(variante === "lleno" ? "La comisión que aparece en la liquidación no coincide con lo que pagué." : "");
  const [captura, setCaptura] = useState<string | null>(null);
  const [aviso, setAviso] = useState(false);
  const elegida = rifa ?? enVenta[0];
  const opciones = [...enVenta, ...(api ? [] : ANTERIORES.map((r) => r.titulo)), "Ninguna en especial"].map((t) => ({ valor: t, etiqueta: t }));
  const agregar = async () => {
    setAviso(false);
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      const a = r.canceled ? undefined : r.assets[0];
      if (a) setCaptura(a.fileName ?? "captura.jpg");
    } catch {
      setAviso(true);
    }
  };
  const enviar = async () => {
    if (api) {
      const rifaId = rifas.estado === "listo" ? rifas.datos.find((r) => r.titulo === elegida)?.id : undefined;
      setEnviando(true);
      setError(null);
      try {
        const caso = await repo.abrirCasoSoporte({ tema, texto: texto.trim(), ...(rifaId ? { rifaId } : {}) });
        sesion.casos.unshift({ id: caso.id, asunto: caso.asunto, estado: caso.estado, fecha: caso.fecha, mensajes: [{ texto: texto.trim() }] });
        cambiar("enviado", { caso: caso.id });
      } catch (e) {
        setError(e instanceof ErrorRepositorio && e.codigo !== "red" ? e.message : "No pudimos enviarlo. Lo que escribiste sigue aquí.");
      } finally {
        setEnviando(false);
      }
      return;
    }
    const mayor = Math.max(...[...CASOS, ...sesion.casos].map((c) => Number(c.id.replace(/\D/g, ""))));
    const id = `SP-${String(mayor + 1).padStart(4, "0")}`;
    const asunto = elegida && elegida !== "Ninguna en especial" ? `${tema} · ${elegida}` : tema;
    sesion.casos.unshift({ id, asunto, estado: "Abierto", fecha: "2026-11-30", mensajes: [{ texto: texto.trim(), hora: "09:41", captura: captura !== null }] });
    cambiar("enviado", { caso: id });
  };
  return (
    <Pantalla cabecera={{ atras: () => volverA("soporte") }} accion={<Boton texto="Enviar" onPress={() => void enviar()} cargando={enviando} deshabilitado={!texto.trim() || texto.length > MAX_MENSAJE} bloque />}>
      <TituloGrande>Escríbele a Soporte</TituloGrande>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pieFuerte">Sobre qué</Texto>
        <FilaChips>
          {TEMAS_SOPORTE.map((t) => (
            <Chip key={t} texto={t} activo={tema === t} onPress={() => setTema(t)} />
          ))}
        </FilaChips>
      </View>
      <Campo etiqueta="Rifa">
        <Selector etiqueta="Rifa" opciones={opciones} valor={elegida} marcador="Elige una rifa" alCambiar={setRifa} />
      </Campo>
      <CampoTexto etiqueta="Cuéntanos qué pasó" valor={texto} onCambiar={setTexto} max={MAX_MENSAJE} lineas={4} error={texto.length > MAX_MENSAJE ? `Te pasaste por ${texto.length - MAX_MENSAJE} letras.` : null} />
      {error ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          {error}
        </Texto>
      ) : null}
      {/* El caso se abre solo con texto: con la API no se ofrece una captura que no se envía. */}
      {api ? null : captura ? (
        <Lista>
          <Fila icono="imagen" titulo={captura} chevron={false} derecha={<Enlace texto="Quitar" onPress={() => setCaptura(null)} />} />
        </Lista>
      ) : (
        <Boton texto="Agregar una captura" icono="imagen" variante="secundario" compacto onPress={() => void agregar()} style={{ alignSelf: "flex-start" }} />
      )}
      {aviso ? (
        <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
          No pudimos abrir tus fotos. Vuelve a intentar.
        </Texto>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        Te respondemos {HORARIO}.
      </Texto>
    </Pantalla>
  );
}

function MensajeEnviado() {
  const { caso = "SP-0004" } = useLocalSearchParams<{ caso?: string }>();
  const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/cuenta/historial", params: { segmento: "soporte" } }));
  return (
    <Pantalla cabecera={{ atras: volver }}>
      <Vacio
        icono="check"
        titulo="Recibimos tu mensaje"
        texto={`Caso ${caso}. Te respondemos aquí, ${HORARIO}.`}
        accion={
          <View style={{ gap: 10 }}>
            <Boton texto="Ver el caso" onPress={() => cambiar("caso", { caso })} bloque />
            <Boton texto="Volver" variante="secundario" onPress={volver} bloque />
          </View>
        }
      />
    </Pantalla>
  );
}

function CasoDeSoporte() {
  const { caso: id = "" } = useLocalSearchParams<{ caso?: string }>();
  const api = useRepositorio().origen === "api";
  const servidor = useCarga(delServidor);
  const deApi = servidor.estado === "listo" ? servidor.datos?.casos.find((c) => c.id === id) : undefined;
  const caso: Caso | undefined = sesion.casos.find((c) => c.id === id) ?? (api ? deApi : CASOS.find((c) => c.id === id));
  const [propios, setMensajes] = useState<MensajeCaso[]>(caso?.mensajes ?? (caso ? [{ texto: caso.asunto }] : []));
  const mensajes = api ? (caso?.mensajes ?? []) : propios;
  const [borrador, setBorrador] = useState("");
  const tema = useTema();

  if (!caso && api && servidor.estado === "cargando") {
    return (
      <Pantalla cabecera={{ atras: () => volverA("soporte") }}>
        <FilasEsqueleto filas={2} etiqueta="Cargando el caso" />
      </Pantalla>
    );
  }
  if (!caso) {
    return (
      <Pantalla cabecera={{ atras: () => volverA("soporte") }}>
        <Vacio icono="mensajes" titulo="No encontramos ese caso" texto="Tus casos están en Soporte." accion={<Boton texto="Ver mis casos" onPress={() => volverA("soporte")} bloque />} />
      </Pantalla>
    );
  }
  // Con la API el caso se lee; para seguir la conversación se abre otro mensaje a Soporte.
  const abierto = caso.estado === "Abierto" && !api;
  const enviar = () => {
    if (!borrador.trim()) return;
    const nuevo = { texto: borrador.trim(), hora: "09:41" };
    setMensajes((m) => [...m, nuevo]);
    caso.mensajes?.push(nuevo);
    setBorrador("");
  };
  const nota = (texto: string): ReactNode => (
    <Texto nivel="pie" tono="secundario" centrado style={{ marginTop: espacio[2] }}>
      {texto}
    </Texto>
  );
  return (
    <Pantalla
      fija
      cabecera={{
        titulo: "Soporte de Clover",
        subtitulo: `Caso ${caso.id} · ${caso.estado}`,
        atras: () => volverA("soporte"),
        inicio: (
          <View style={{ width: 44, height: 44, borderRadius: 14, borderTopRightRadius: 0, backgroundColor: color.autoridad, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="info" tamano={24} color={color.energia} />
          </View>
        ),
      }}
      accion={abierto ? undefined : <Boton texto="Escribir a Soporte" onPress={() => cambiar("escribir")} bloque />}
    >
      {abierto ? (
        <MarcoHilo pie={<BarraEscritura valor={borrador} onCambio={setBorrador} onEnviar={enviar} />}>
          {(hueco) => (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: tema.pagina }} contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: hueco, gap: 10 }}>
              <SeparadorFecha texto="Hoy" />
              {mensajes.map((m, i) => (
                <Burbuja key={i} tipo="propia" hora={m.hora} partes={[{ tipo: "texto", texto: m.texto }]} pie={m.captura ? "Con una captura" : undefined} />
              ))}
              {nota(`Te respondemos aquí, ${HORARIO}.`)}
            </ScrollView>
          )}
        </MarcoHilo>
      ) : (
        <ScrollView style={{ backgroundColor: tema.pagina }} contentContainerStyle={{ paddingHorizontal: margen, gap: 10 }}>
          <SeparadorFecha texto={formatearFecha(caso.fecha)} />
          {mensajes.map((m, i) => (
            <Burbuja key={i} tipo={m.deClover ? "ajena" : "propia"} partes={[{ tipo: "texto", texto: m.texto }]} />
          ))}
          {nota(caso.estado === "Abierto" ? `Te respondemos ${HORARIO}.` : "Este caso está resuelto. Si necesitas algo más, escríbenos.")}
        </ScrollView>
      )}
    </Pantalla>
  );
}
