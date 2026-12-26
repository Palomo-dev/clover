/**
 * R17 · Liquidación: cuánto le desembolsa Clover al rifador, en qué va el pago (doble aprobación por encima del
 * umbral de las reglas) y la cuenta, grupo por grupo, con su fórmula y el origen de cada porcentaje. Cifras de
 * `repo.obtenerLiquidacion`, porcentajes de `repo.obtenerReglas` (nunca fijos).
 * Variantes (`?variante=`): transferido · revision · aprobado · devuelto · comprobante ·
 * cargando · error. `?seccion=desglose` abre los grupos y baja hasta la cuenta; `resultado|estado` bajan a esa parte.
 */
import { formatearCantidad, formatearFecha, formatearPesos, type EstadoDesembolso } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Bloque, Boton, ChipOrigen, CifraMonumental, Enlace, ErrorCarga, Fila, Grupo, Hoja, Icono, Pantalla, Pasos, Seccion, Tarjeta, Texto } from "@/locales";
import { claro, espacio } from "@/tema";
import { COMPROBANTE } from "@/flujos/f6/complementos";
import { desglosarLiquidacion, elegirVariante, type GrupoLiquidacion } from "@/flujos/f6/logica";
import { EncabezadoRifa, FilasDato, Silueta, sinCorte, useAviso, type Paso } from "@/flujos/f6/partes";

const VARIANTES = ["transferido", "revision", "aprobado", "devuelto", "comprobante", "cargando", "error"] as const;
type Variante = (typeof VARIANTES)[number];

const SOPORTE = "/cuenta/historial?segmento=soporte";

export default function LiquidacionRifa() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const datos = useCarga(
    async (repo) => {
      const [rifa, rifador, reglas, liquidacion, resultado] = await Promise.all([
        repo.obtenerRifa(id),
        repo.obtenerRifador(),
        repo.obtenerReglas(),
        repo.obtenerLiquidacion(id),
        repo.obtenerResultado(id),
      ]);
      return { rifa, rifador, reglas, liquidacion, resultado };
    },
    [id],
  );
  const ultimo = datos.estado === "listo" ? [...(datos.datos.liquidacion?.linea ?? [])].reverse().find((l) => l.fecha)?.estado : undefined;
  const porDefecto: Variante = ultimo === "Transferido" ? "transferido" : ultimo === "Aprobado" ? "aprobado" : "revision";
  const variante = elegirVariante(params.variante, VARIANTES, porDefecto);
  const [comprobante, setComprobante] = useState(variante === "comprobante");
  const [abiertos, setAbiertos] = useState<string[] | "todos">(params.seccion === "desglose" ? "todos" : []);
  const { aviso, avisarDescarga } = useAviso();
  const api = useRepositorio().origen === "api";
  const scroll = useRef<ScrollViewInstance>(null);
  const bajar = (s: string) => (y: number) => {
    if (params.seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  const cabecera = { titulo: "Liquidación" };

  if (variante === "error" || datos.estado === "error" || (datos.estado === "listo" && !datos.datos.liquidacion)) {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar tu liquidación" mensaje="Revisa tu conexión e intenta de nuevo. Tu plata sigue segura en Clover." onReintentar={datos.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <Silueta etiqueta="Cargando tu liquidación" filas={4} />
      </Pantalla>
    );
  }

  const { rifa, rifador, reglas, resultado } = datos.datos;
  const l = datos.datos.liquidacion;
  if (!l) return null;
  const d = desglosarLiquidacion(l, rifa, reglas.porcentajes);
  const vendidos = resultado?.vendidosAlCierre ?? Math.round(l.ventas / rifa.precio);
  const fecha = (e: EstadoDesembolso) => {
    const f = l.linea.find((x) => x.estado === e)?.fecha;
    return f ? formatearFecha(f) : undefined;
  };
  const registrada = fecha("Entrega registrada");
  const aprobado = fecha("Aprobado");
  const transferido = fecha("Transferido");
  const transferidoHecho = variante === "transferido" || variante === "comprobante";
  const devuelto = variante === "devuelto";
  const aprobadoHecho = transferidoHecho || variante === "aprobado" || devuelto;
  const destino = l.cuentaDestino ?? rifador.cuentaBancaria;
  const titular = destino?.titular ?? rifador.nombre;
  const cuenta = `${destino?.banco ? `${destino.banco}, cuenta` : "Cuenta"} terminada en ${l.cuentaTerminaEn}`;

  const pasos: Paso[] = [
    { titulo: "Entrega registrada", fecha: registrada, estado: "hecho" },
    {
      titulo: "En revisión",
      fecha: registrada ? `Desde el ${registrada}` : undefined,
      texto: aprobadoHecho ? undefined : "Liberamos tu desembolso cuando Clover valide la entrega del premio.",
      estado: aprobadoHecho ? "hecho" : "actual",
    },
    {
      titulo: "Aprobado",
      fecha: aprobadoHecho ? aprobado : undefined,
      texto: l.dobleAprobacion ? `${aprobadoHecho ? "Con doble aprobación" : "Necesita doble aprobación"}, por ser más de ${sinCorte(formatearPesos(reglas.umbralDobleAprobacion))}.` : undefined,
      estado: aprobadoHecho ? "hecho" : "pendiente",
    },
    ...(devuelto ? [{ titulo: "El banco la devolvió", texto: `La cuenta terminada en ${l.cuentaTerminaEn} no la recibió.`, estado: "observacion" } satisfies Paso] : []),
    {
      titulo: "Transferido",
      fecha: transferidoHecho ? transferido : variante === "aprobado" && transferido ? `Programado para el ${transferido}` : devuelto ? "Cuando corrijas la cuenta" : undefined,
      estado: transferidoHecho ? "hecho" : variante === "aprobado" ? "actual" : "pendiente",
    },
  ];

  const abierto = (g: GrupoLiquidacion) => abiertos === "todos" || abiertos.includes(g.titulo);
  const todosAbiertos = d.grupos.every(abierto);
  const alternar = (g: GrupoLiquidacion) => {
    const lista = d.grupos.filter(abierto).map((x) => x.titulo);
    setAbiertos(lista.includes(g.titulo) ? lista.filter((t) => t !== g.titulo) : [...lista, g.titulo]);
  };

  return (
    <Pantalla
      cabecera={cabecera}
      encima={aviso}
      scrollProps={{ ref: scroll } as ScrollViewProps}
      accion={
        devuelto ? (
          <Boton texto="Revisar datos bancarios" variante="compra" bloque onPress={() => router.push("/cuenta/datos-bancarios")} />
        ) : transferidoHecho ? (
          <Boton texto="Ver comprobante" bloque onPress={() => setComprobante(true)} />
        ) : undefined
      }
    >
      <View style={{ gap: espacio[4] }}>
        <EncabezadoRifa rifa={rifa} lado={44} detalle={`${formatearCantidad(vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos · Sorteo ${formatearFecha(rifa.fechaSorteo)}`} />
        <Bloque tono={transferidoHecho ? "trebol" : "menta"} style={{ gap: 2 }}>
          <Texto nivel="pieFuerte" tono={transferidoHecho ? "primario" : "verde"}>
            {transferidoHecho ? "Te desembolsamos" : "Te vamos a desembolsar"}
          </Texto>
          <CifraMonumental valor={formatearPesos(l.desembolso)} tono={transferidoHecho ? "normal" : "verde"} />
          {(devuelto ? ["La plata sigue segura en Clover"] : [cuenta, titular, transferidoHecho ? transferido : variante === "aprobado" && transferido ? `Llega el ${transferido}` : undefined]).map((t) =>
            t ? (
              <Texto key={t} nivel="cuerpoFuerte" tono={transferidoHecho ? "primario" : "verde"}>
                {t}
              </Texto>
            ) : null,
          )}
        </Bloque>
        {devuelto ? (
          <Tarjeta style={{ gap: espacio[1] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
              <Texto nivel="h3" tono="error" style={{ flex: 1 }}>
                Tu banco devolvió la transferencia
              </Texto>
            </View>
            <Texto tono="secundario">Iba a la cuenta terminada en {l.cuentaTerminaEn}. Revisa tus datos bancarios y la volvemos a enviar.</Texto>
          </Tarjeta>
        ) : null}
        {d.cuadra ? null : (
          <Aviso
            icono="info"
            texto="Estamos revisando esta cuenta. Escríbenos si tienes dudas."
            accion={
              <Enlace etiqueta="Escribir a soporte" onPress={() => router.push(SOPORTE)}>
                Escribir
              </Enlace>
            }
          />
        )}
      </View>

      <View onLayout={(e) => bajar("estado")(e.nativeEvent.layout.y)}>
        <Seccion titulo="Cómo va">
          <Tarjeta>
            <Pasos pasos={pasos} />
          </Tarjeta>
        </Seccion>
      </View>

      <View onLayout={(e) => bajar("desglose")(e.nativeEvent.layout.y)}>
        <Seccion
          titulo="La cuenta"
          accion={
            <Enlace enFila onPress={() => setAbiertos(todosAbiertos ? [] : "todos")}>
              {todosAbiertos ? "Cerrar los grupos" : "Ver todo"}
            </Enlace>
          }
        >
          <Tarjeta style={{ gap: 0, paddingVertical: espacio[1] }}>
            {d.grupos.map((g) => (
              <GrupoCuenta key={g.titulo} grupo={g} abierto={abierto(g)} onAlternar={() => alternar(g)} origenPasarela={d.origenPasarela} />
            ))}
            <View style={{ paddingVertical: espacio[4], gap: 2 }} accessible accessibilityLabel={`${d.total.concepto}: ${d.total.valor}. ${d.total.formula ?? ""}`}>
              <View style={estilos.fila}>
                <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
                  {d.total.concepto}
                </Texto>
                <Texto nivel="h3">{d.total.valor}</Texto>
              </View>
              <Texto nivel="pie" tono="secundario">
                {sinCorte(d.total.formula ?? "")}
              </Texto>
            </View>
          </Tarjeta>
        </Seccion>
      </View>

      <View onLayout={(e) => bajar("resultado")(e.nativeEvent.layout.y)}>
        <Seccion titulo="Tu resultado">
          <Tarjeta style={{ paddingVertical: espacio[1] }}>
            <FilasDato filas={d.resultado.map((f, i) => ({ concepto: i === d.resultado.length - 1 ? "Te queda" : f.concepto, valor: f.valor, detalle: f.formula, fuerte: f.fuerte }))} />
          </Tarjeta>
          <View style={{ gap: espacio[2] }}>
            {d.poliza.valor > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[2] }}>
                <Texto nivel="pie" tono="secundario" style={{ flexShrink: 1 }}>
                  La póliza ({d.poliza.porcentaje} del valor del premio) no se devuelve.
                </Texto>
                <ChipOrigen origen={d.poliza.origen} />
              </View>
            ) : null}
            <Texto nivel="pie" tono="secundario">
              Es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa. Son porcentajes de ejemplo: los valores finales los confirma Clover.
            </Texto>
          </View>
        </Seccion>
      </View>

      <Grupo>
        <Fila icono="descargar" titulo="Descargar en PDF" onPress={() => avisarDescarga("Liquidación descargada en tus archivos.")} />
        <Fila icono="mensajes" titulo="¿Algo no cuadra? Escríbenos" onPress={() => router.push(SOPORTE)} />
      </Grupo>

      <Hoja
        visible={comprobante}
        onCerrar={() => setComprobante(false)}
        titulo="Comprobante"
        accion={<Boton texto="Descargar PDF" icono="descargar" bloque onPress={() => (setComprobante(false), avisarDescarga("Comprobante descargado en tus archivos."))} />}
      >
        <FilasDato
          filas={[
            { concepto: "Valor", valor: formatearPesos(l.desembolso), fuerte: true },
            { concepto: "Fecha", valor: transferido ?? "" },
            ...(destino?.banco ? [{ concepto: "Banco", valor: destino.banco }] : []),
            { concepto: "Cuenta", valor: `${destino?.tipo ?? (api ? "Cuenta" : COMPROBANTE.tipoCuenta)} terminada en ${l.cuentaTerminaEn}` },
            { concepto: "Titular", valor: titular },
            ...(rifador.nit ? [{ concepto: "NIT", valor: rifador.nit }] : []),
            ...(api ? [] : [{ concepto: "Referencia", valor: COMPROBANTE.referencia }]),
          ]}
        />
      </Hoja>
    </Pantalla>
  );
}

/** Un grupo de la cuenta: cerrado muestra lo que suma; abierto, cada renglón con su fórmula y su origen. */
function GrupoCuenta({ grupo, abierto, onAlternar, origenPasarela }: { grupo: GrupoLiquidacion; abierto: boolean; onAlternar: () => void; origenPasarela: "ley" | "supuesto" }) {
  return (
    <View style={estilos.grupo}>
      <Pressable role="button" accessibilityRole="button" accessibilityState={{ expanded: abierto }} aria-expanded={abierto} accessibilityLabel={`${grupo.titulo}: ${grupo.neto}`} onPress={onAlternar} style={[estilos.fila, { minHeight: 56 }]}>
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {grupo.titulo}
        </Texto>
        <Texto nivel="dato">{grupo.neto}</Texto>
        <Icono nombre={abierto ? "arriba" : "abajo"} tamano={20} color={claro.textoTerciario} />
      </Pressable>
      {abierto ? (
        <View style={{ gap: espacio[3], paddingBottom: espacio[4] }}>
          {grupo.origen ? <ChipOrigen origen={grupo.origen} /> : null}
          {grupo.filas.map((f) => (
            <View key={f.concepto} style={{ gap: 2 }}>
              <View style={estilos.fila} accessible accessibilityLabel={`${f.concepto}: ${f.valor}${f.formula ? `. ${f.formula}` : ""}`}>
                <View style={{ flex: 1 }}>
                  <Texto nivel="pieFuerte">{f.concepto}</Texto>
                  {f.formula ? (
                    <Texto nivel="pie" tono="secundario">
                      {sinCorte(f.formula)}
                    </Texto>
                  ) : null}
                </View>
                <Texto nivel="pieFuerte">{f.valor}</Texto>
              </View>
              {f.concepto === "Pasarela de pagos" ? <ChipOrigen origen={origenPasarela} /> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  grupo: { borderBottomWidth: 1, borderBottomColor: claro.borde },
});
