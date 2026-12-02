/**
 * R18 · Historial y cuenta: identidad, reputación basada en hechos y un selector fijo con
 * Rifas · Documentos · Soporte.
 * `?segmento=rifas|documentos|soporte`. Variantes (`?variante=`): normal · despues (después de
 * liquidar la moto) · nuevo (sin rifas anteriores) · sin-casos · cargando · error.
 */
import {
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  type Rifa,
  type ResumenVentas,
} from "@clover/datos-rifadores";
import * as DocumentPicker from "expo-document-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Campo, Cifra, Etiqueta, Fila, Hoja, Icono, Lista, Pantalla, Progreso, Segmentado, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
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
import { CajaIcono, ChipEstado, Esqueleto, Hueso, HuesosFilas, Toast, useConfirmar, useToast } from "@/flujos/f6/componentes";
import { elegirVariante, leerFecha, mesAnio, porcentajeVendido } from "@/flujos/f6/logica";
import { InsigniaVerificado } from "@clover/ui-movil";

const SEGMENTOS = ["rifas", "documentos", "soporte"] as const;
type Segmento = (typeof SEGMENTOS)[number];
const VARIANTES = ["normal", "despues", "nuevo", "sin-casos", "cargando", "error"] as const;

interface FilaAnterior extends RifaAnterior {
  id?: string;
}

export default function HistorialCuenta() {
  const params = useLocalSearchParams<{ segmento?: string; variante?: string }>();
  const variante = elegirVariante(params.variante, VARIANTES, "normal");
  const [segmento, setSegmento] = useState<Segmento>(elegirVariante(params.segmento, SEGMENTOS, "rifas"));
  const toast = useToast();
  const confirmar = useConfirmar();
  const { setAltaHecha } = useApp();
  const [todas, setTodas] = useState(false);
  const [documento, setDocumento] = useState<string | null>(null);
  const [soporte, setSoporte] = useState(false);
  const [mensaje, setMensaje] = useState("");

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
    return { rifador, enVenta, ventas, resultado, entrega, plazoEntregaDias: reglas.plazoEntregaDias };
  });

  const cabecera = { titulo: "Historial y cuenta" };

  if (variante === "error" || datos.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <Aviso
          icono="alerta"
          texto="No pudimos cargar tu historial. Revisa tu conexión."
          accion={<Boton texto="Reintentar" variante="texto" onPress={datos.reintentar} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />}
        />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <Esqueleto>
          <View style={{ flexDirection: "row", gap: espacio[3] }}>
            <Hueso ancho={64} alto={64} />
            <View style={{ flex: 1, gap: espacio[2] }}>
              <Hueso ancho="70%" alto={20} />
              <Hueso ancho="40%" />
              <Hueso ancho="80%" />
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {Array.from({ length: 4 }, (_, i) => (
              <Hueso key={i} ancho="48%" alto={72} />
            ))}
          </View>
          <HuesosFilas n={5} alto={96} />
        </Esqueleto>
      </Pantalla>
    );
  }

  const { rifador, resultado, entrega } = datos.datos;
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
  const anteriores: FilaAnterior[] = nuevo ? [] : moto ? [moto, ...ANTERIORES] : ANTERIORES;
  const realizadas = nuevo ? 0 : rifador.rifasRealizadas + (despues ? 1 : 0);
  const entregados = nuevo ? 0 : rifador.premiosEntregados + (despues ? 1 : 0);
  const aTiempo = nuevo ? 0 : REPUTACION.aTiempo + (despues ? 1 : 0);
  const reclamos = nuevo ? 0 : REPUTACION.reclamos;
  const resueltos = nuevo ? 0 : REPUTACION.reclamosResueltos;

  const identidad = (
    <View key="identidad" style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
        <View style={estilos.avatar} importantForAccessibility="no-hide-descendants">
          <Texto nivel="h3">{iniciales(rifador.nombre)}</Texto>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Texto nivel="h3">{rifador.nombre}</Texto>
          {rifador.verificado ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <InsigniaVerificado tamano={16} decorativo />
              <Texto nivel="pie" tono="verde">
                Rifador verificado
              </Texto>
            </View>
          ) : null}
          <Texto nivel="pie" tono="secundario">
            {rifador.nit ? (
              <>
                NIT <Texto nivel="pie" mono tono="secundario">{rifador.nit}</Texto> ·{" "}
              </>
            ) : null}
            En Clover desde <Texto nivel="pie" mono tono="secundario">{mesAnio(rifador.enCloverDesde)}</Texto>
          </Texto>
          <Boton texto="Ver mi perfil público" variante="texto" onPress={() => router.push("/cuenta/perfil-publico")} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />
        </View>
      </View>
    </View>
  );

  const reputacion = (
    <Tarjeta key="reputacion" style={{ gap: espacio[3] }}>
      <Texto nivel="h3">Tu reputación</Texto>
      <View style={estilos.hechos}>
        <Hecho cifra={formatearCantidad(realizadas)} etiqueta="Rifas realizadas" />
        <Hecho cifra={formatearCantidad(entregados)} etiqueta="Premios entregados" />
        <Hecho cifra={`${aTiempo} de ${entregados}`} etiqueta="Premios entregados a tiempo" />
        <Hecho cifra={`${resueltos} de ${reclamos}`} etiqueta="Reclamos resueltos" />
      </View>
      <Texto nivel="pie" tono="secundario">
        {nuevo
          ? "Tu reputación se construye con cada premio que entregas."
          : `Así te ven los compradores en tu perfil: solo hechos que Clover verifica.${
              datos.datos.plazoEntregaDias ? ` Una entrega es a tiempo si ocurre en los ${datos.datos.plazoEntregaDias} días siguientes al sorteo.` : ""
            } No hay calificaciones con estrellas.`}
      </Texto>
    </Tarjeta>
  );

  const selector = (
    <View key="selector" style={estilos.fijo}>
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
    </View>
  );

  const rifasSeg = (
    <View key="rifas" style={{ gap: espacio[4] }}>
      {enVenta.length ? (
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="cuerpoFuerte" accessibilityRole="header">
            En venta
          </Texto>
          {enVenta.map((r) => (
            <TarjetaEnVenta key={r.id} rifa={r} ventas={datos.datos.ventas.find((v) => v.rifaId === r.id)} />
          ))}
        </View>
      ) : null}
      <View style={{ gap: espacio[3] }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Texto nivel="cuerpoFuerte" accessibilityRole="header">
            Anteriores
          </Texto>
          <Texto nivel="dato">{formatearCantidad(realizadas)}</Texto>
        </View>
        {anteriores.length === 0 ? (
          <View style={{ alignItems: "center", gap: espacio[3], paddingVertical: espacio[5] }}>
            <CajaIcono icono="rifas" tamano={64} />
            <Texto nivel="h3" centrado>
              Aún no tienes rifas terminadas
            </Texto>
            <Texto tono="secundario" centrado>
              Aquí verás cada rifa cuando entregues el premio.
            </Texto>
          </View>
        ) : (
          <>
            {anteriores.slice(0, 5).map((r) => (
              <TarjetaAnterior key={r.titulo} r={r} />
            ))}
            <Boton texto={`Ver las ${formatearCantidad(realizadas)} rifas`} variante="secundario" bloque onPress={() => setTodas(true)} />
            <Texto nivel="pie" tono="secundario">
              Toca una rifa para ver sus ventas, su sorteo, la entrega y la liquidación.
            </Texto>
          </>
        )}
      </View>
    </View>
  );

  const vence = formatearFecha(VENCE_CERTIFICADO);
  const documentosSeg = (
    <View key="documentos" style={{ gap: espacio[4] }}>
      <Aviso
        icono="alerta"
        texto={`Tu certificado de cámara de comercio vence el ${vence}. Súbelo de nuevo antes de crear tu próxima rifa.`}
        accion={
          <Boton
            texto="Subir el certificado"
            variante="texto"
            onPress={async () => {
              const r = await DocumentPicker.getDocumentAsync({ type: "application/pdf" });
              if (!r.canceled) toast.mostrar("Subimos tu certificado. Clover lo revisa antes de aceptarlo.");
            }}
            style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }}
          />
        }
      />
      <Texto nivel="cuerpoFuerte" accessibilityRole="header">
        De tu empresa
      </Texto>
      <Lista>
        {DOCUMENTOS_EMPRESA.map((d) => (
          <FilaDocumento
            key={d.nombre}
            nombre={d.nombre}
            detalle={d.detalle}
            icono={d.icono}
            chip={<ChipEstado texto={d.estado} tipo={d.estado === "Verificado" ? "exito" : "alerta"} />}
            onPress={() => setDocumento(d.nombre)}
          />
        ))}
      </Lista>
      <Texto nivel="cuerpoFuerte" accessibilityRole="header">
        De tus rifas
      </Texto>
      <Lista>
        {DOCUMENTOS_RIFAS.map((d) => (
          <FilaDocumento key={d.nombre} nombre={d.nombre} detalle={d.detalle} icono={d.icono} onPress={() => setDocumento(d.nombre)} />
        ))}
      </Lista>
      <Texto nivel="pie" tono="secundario">
        Clover revisa cada documento nuevo antes de aceptarlo.
      </Texto>
    </View>
  );

  const casos = variante === "sin-casos" || nuevo ? [] : CASOS;
  const soporteSeg = (
    <View key="soporte" style={{ gap: espacio[4] }}>
      <View style={{ gap: espacio[2] }}>
        <Boton texto="Escribir a Soporte de Clover" icono="mensajes" bloque onPress={() => setSoporte(true)} />
        <Texto nivel="pie" tono="secundario">
          Te respondemos de lunes a sábado, de <Texto nivel="pie" mono tono="secundario">{HORARIO_SOPORTE.desde}</Texto> a{" "}
          <Texto nivel="pie" mono tono="secundario">{HORARIO_SOPORTE.hasta}</Texto>.
        </Texto>
      </View>
      <Pressable
        onPress={() => router.push("/mensajes/asistente")}
        accessibilityRole="button"
        accessibilityLabel="Asistente de Clover, Inteligencia artificial. Responde dudas sobre reglas, pagos y entregas a cualquier hora."
        style={({ pressed }) => [estilos.asistente, pressed && { backgroundColor: claro.superficie }]}
      >
        <CajaIcono icono="asistente" />
        <View style={{ flex: 1, gap: 4 }}>
          <Texto nivel="cuerpoFuerte">Asistente de Clover</Texto>
          <Etiqueta texto="Inteligencia artificial" tipo="neutra" />
          <Texto nivel="pie" tono="secundario">
            Responde dudas sobre reglas, pagos y entregas a cualquier hora.
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} color={claro.texto2} />
      </Pressable>
      <Texto nivel="cuerpoFuerte" accessibilityRole="header">
        Tus casos
      </Texto>
      {casos.length === 0 ? (
        <Texto tono="secundario">No tienes casos abiertos ni cerrados.</Texto>
      ) : (
        <>
          <Lista>
            {casos.map((c) => (
              <View key={c.id} style={estilos.caso} accessible accessibilityLabel={`Caso número ${c.id}: ${c.asunto}. ${c.estado}, ${formatearFecha(c.fecha)}`}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto nivel="pie" mono tono="secundario">
                    Caso N.º {c.id}
                  </Texto>
                  <Texto>{c.asunto}</Texto>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <ChipEstado texto={c.estado} />
                  <Texto nivel="pie" mono tono="secundario">
                    {formatearFecha(c.fecha)}
                  </Texto>
                </View>
              </View>
            ))}
          </Lista>
          <Boton texto="Ver todos los casos" variante="texto" onPress={() => setSoporte(true)} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />
        </>
      )}
      <Texto nivel="cuerpoFuerte" accessibilityRole="header">
        Ayuda
      </Texto>
      <Lista>
        {["Preguntas frecuentes del rifador", "Reglas de las rifas", "Cómo se calcula tu liquidación"].map((t) => (
          <Fila key={t} titulo={t} onPress={() => router.push("/mensajes/asistente")} />
        ))}
      </Lista>
      <Texto nivel="cuerpoFuerte" accessibilityRole="header">
        Cuenta
      </Texto>
      <Lista>
        <Fila titulo="Datos de la empresa" onPress={() => router.push("/cuenta/perfil-publico")} />
        <Fila
          titulo="Datos bancarios"
          detalle={rifador.cuentaBancaria ? `Cuenta terminada en ${rifador.cuentaBancaria.terminaEn}` : undefined}
          onPress={() => router.push("/cuenta/datos-bancarios")}
        />
        <Fila titulo="Notificaciones" onPress={() => router.push("/cuenta/notificaciones")} />
        <Fila titulo="Términos y condiciones" onPress={() => setDocumento("Términos y condiciones")} />
        <Fila titulo="Tratamiento de datos personales" onPress={() => setDocumento("Tratamiento de datos personales")} />
      </Lista>
      <Boton
        texto="Cerrar sesión"
        variante="texto"
        icono="salir"
        style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }}
        onPress={() =>
          confirmar.pedir({
            titulo: "¿Cerrar sesión?",
            texto: "Tendrás que ingresar de nuevo con tu correo o celular.",
            confirmar: "Cerrar sesión",
            onConfirmar: () => {
              setAltaHecha(false);
              router.replace("/alta/bienvenida");
            },
          })
        }
      />
    </View>
  );

  return (
    <Pantalla cabecera={cabecera} scrollProps={{ stickyHeaderIndices: [2] }}>
      {[identidad, reputacion, selector, segmento === "rifas" ? rifasSeg : segmento === "documentos" ? documentosSeg : soporteSeg, <Toast key="toast" texto={toast.texto} flotante={false} />]}

      <Hoja visible={todas} onCerrar={() => setTodas(false)} titulo={`Tus rifas · ${formatearCantidad(realizadas)}`} alta>
        {anteriores.map((r) => (
          <TarjetaAnterior key={r.titulo} r={r} />
        ))}
      </Hoja>
      <Hoja
        visible={documento !== null}
        onCerrar={() => setDocumento(null)}
        titulo={documento ?? undefined}
        accion={
          <>
            <Boton texto="Descargar" icono="descargar" bloque onPress={() => (setDocumento(null), toast.mostrar(`Descargamos: ${documento ?? ""}`))} />
            {documento === "Certificado de cámara de comercio" ? (
              <Boton
                texto="Subir una versión nueva"
                variante="secundario"
                icono="subir"
                bloque
                onPress={async () => {
                  const r = await DocumentPicker.getDocumentAsync({ type: "application/pdf" });
                  setDocumento(null);
                  if (!r.canceled) toast.mostrar("Subimos tu certificado. Clover lo revisa antes de aceptarlo.");
                }}
              />
            ) : null}
          </>
        }
      >
        <View style={[estilos.visor]} accessible accessibilityRole="image" accessibilityLabel={`Vista del documento ${documento ?? ""}`}>
          <Icono nombre="documento" tamano={32} color={claro.texto2} />
        </View>
      </Hoja>
      <Hoja
        visible={soporte}
        onCerrar={() => setSoporte(false)}
        titulo="Escribir a Soporte de Clover"
        accion={
          <Boton
            texto="Enviar"
            icono="enviar"
            bloque
            deshabilitado={mensaje.trim().length === 0}
            onPress={() => {
              setSoporte(false);
              setMensaje("");
              toast.mostrar("Enviamos tu mensaje a Soporte de Clover.");
            }}
          />
        }
      >
        <Campo etiqueta="Tu mensaje" value={mensaje} onChangeText={setMensaje} multiline />
        <Texto nivel="pie" tono="secundario">
          Te respondemos de lunes a sábado, de {HORARIO_SOPORTE.desde} a {HORARIO_SOPORTE.hasta}.
        </Texto>
      </Hoja>
      {confirmar.dialogo}
    </Pantalla>
  );
}

function iniciales(nombre: string) {
  return nombre
    .replace(/S\.A\.S\.|S\.A\./g, "")
    .split(/\s+/)
    .filter((p) => p.length > 0 && !/^(de|del|la|las|los|y)$/i.test(p))
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}

function Hecho({ cifra, etiqueta }: { cifra: string; etiqueta: string }) {
  return (
    <View style={estilos.hecho} accessible accessibilityLabel={`${cifra}: ${etiqueta}`}>
      <Texto nivel="h2" mono>
        {cifra}
      </Texto>
      <Texto nivel="pie" tono="secundario">
        {etiqueta}
      </Texto>
    </View>
  );
}

function TarjetaEnVenta({ rifa, ventas }: { rifa: Rifa; ventas?: ResumenVentas }) {
  const vendidos = ventas?.vendidos ?? rifa.vendidos;
  const pct = porcentajeVendido(vendidos, rifa.boletos);
  return (
    <Tarjeta
      onPress={() => router.push(`/rifa/${rifa.id}/panel`)}
      etiqueta={`${rifa.titulo}, en venta. ${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos. Sorteo ${formatearFecha(rifa.fechaSorteo)}, ${loteria(rifa.loteria).nombre}`}
      style={{ gap: espacio[2] }}
    >
      <View style={estilos.tituloChip}>
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {rifa.titulo}
        </Texto>
        <ChipEstado texto="En venta" />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <View style={{ flex: 1 }}>
          <Progreso valor={pct} />
        </View>
        <Texto nivel="pie" mono>
          {pct} %
        </Texto>
      </View>
      <Texto nivel="pie" mono tono="secundario">
        {formatearCantidad(vendidos)} de {formatearCantidad(rifa.boletos)} vendidos
      </Texto>
      <Texto nivel="pie" tono="secundario">
        Sorteo <Texto nivel="pie" mono tono="secundario">{formatearFecha(rifa.fechaSorteo)}</Texto> · {loteria(rifa.loteria).nombre}
      </Texto>
    </Tarjeta>
  );
}

function TarjetaAnterior({ r }: { r: FilaAnterior }) {
  const lineas = [
    `${formatearCantidad(r.boletos)} boletos a ${formatearPesos(r.precio)} · ${formatearCantidad(r.vendidos)} vendidos`,
    `Sorteo ${formatearFecha(r.fechaSorteo)} · ${loteria(r.loteria).nombre}`,
    `Ganó el ${formatearBoleto(r.boletoGanador)} · Premio entregado ${formatearFecha(r.entregado)}`,
  ];
  return (
    <Tarjeta
      onPress={r.id ? () => router.push(`/rifa/${r.id}/panel?variante=solo-lectura`) : undefined}
      etiqueta={`${r.titulo}, liquidada. ${lineas.join(". ")}`}
      style={{ gap: 4 }}
    >
      <View style={estilos.tituloChip}>
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {r.titulo}
        </Texto>
        <ChipEstado texto="Liquidada" />
      </View>
      <Texto nivel="pie" tono="secundario">
        <Cifra>{formatearCantidad(r.boletos)}</Cifra> boletos a <Cifra>{formatearPesos(r.precio)}</Cifra> · <Cifra>{formatearCantidad(r.vendidos)}</Cifra> vendidos
      </Texto>
      <Texto nivel="pie" tono="secundario">
        Sorteo <Cifra>{formatearFecha(r.fechaSorteo)}</Cifra> · {loteria(r.loteria).nombre}
      </Texto>
      <Texto nivel="pie" tono="secundario">
        Ganó el <Cifra>{formatearBoleto(r.boletoGanador)}</Cifra> · Premio entregado <Cifra>{formatearFecha(r.entregado)}</Cifra>
      </Texto>
    </Tarjeta>
  );
}

function FilaDocumento({
  nombre,
  detalle,
  icono,
  chip,
  onPress,
}: {
  nombre: string;
  detalle: string;
  icono: "documento" | "cedula" | "banco" | "poliza" | "autorizacion" | "entregas" | "finanzas";
  chip?: ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${nombre}. ${detalle}`} style={({ pressed }) => [estilos.documento, pressed && { backgroundColor: claro.superficie }]}>
      <CajaIcono icono={icono} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={estilos.tituloChip}>
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            {nombre}
          </Texto>
          {chip}
        </View>
        <Texto nivel="pie" mono tono="secundario">
          {detalle}
        </Texto>
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.texto2} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  avatar: { ...esquina.m, width: 64, height: 64, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  hechos: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderTopColor: claro.linea },
  hecho: { width: "50%", paddingVertical: espacio[3], paddingRight: espacio[2], gap: 2, borderBottomWidth: 1, borderBottomColor: claro.linea },
  fijo: { backgroundColor: color.papel, paddingVertical: espacio[2] },
  tituloChip: { flexDirection: "row", alignItems: "flex-start", gap: espacio[2], flexWrap: "wrap" },
  asistente: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] },
  caso: { flexDirection: "row", gap: espacio[3], paddingVertical: espacio[3] },
  documento: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] },
  visor: { ...esquina.m, height: 280, backgroundColor: claro.superficie, alignItems: "center", justifyContent: "center" },
});
