/**
 * R17 · Liquidación: cuánto le desembolsa Clover al rifador, cifra por cifra, y en qué va el
 * pago (doble aprobación por encima del umbral de las reglas). Cifras de
 * `repo.obtenerLiquidacion`, porcentajes de `repo.obtenerReglas` (nunca fijos).
 * Variantes (`?variante=`): transferido · revision · aprobado · devuelto · comprobante ·
 * cargando · error. `?seccion=desglose|resultado|estado` baja hasta esa parte.
 */
import { formatearCantidad, formatearFecha, formatearPesos, type EstadoDesembolso } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Aviso, Boton, BotonIcono, ChipOrigen, Hoja, Pantalla, Separador, Tarjeta, Texto } from "@/locales";
import { color, espacio } from "@/tema";
import { COMPROBANTE } from "@/flujos/f6/complementos";
import {
  ChipEstado,
  EncabezadoCierre,
  Esqueleto,
  FilaDato,
  Hueso,
  HuesosFilas,
  LineaTiempo,
  Rotulo,
  Toast,
  useToast,
  type PasoLinea,
} from "@/flujos/f6/componentes";
import { desglosarLiquidacion, elegirVariante } from "@/flujos/f6/logica";

const VARIANTES = ["transferido", "revision", "aprobado", "devuelto", "comprobante", "cargando", "error"] as const;
type Variante = (typeof VARIANTES)[number];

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
  const toast = useToast();
  const scroll = useRef<ScrollViewInstance>(null);
  const bajar = (s: string) => (y: number) => {
    if (params.seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  const cabecera = {
    titulo: "Liquidación",
    acciones: <BotonIcono icono="descargar" etiqueta="Descargar la liquidación en PDF" onPress={() => toast.mostrar("Descargamos la liquidación en PDF")} />,
  };

  if (variante === "error" || datos.estado === "error" || (datos.estado === "listo" && !datos.datos.liquidacion)) {
    return (
      <Pantalla cabecera={cabecera}>
        <Aviso
          icono="alerta"
          texto="No pudimos cargar tu liquidación. Revisa tu conexión."
          accion={<Boton texto="Reintentar" variante="texto" onPress={datos.reintentar} style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }} />}
        />
      </Pantalla>
    );
  }
  if (variante === "cargando" || datos.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        <Esqueleto>
          <Hueso ancho="70%" alto={24} />
          <Tarjeta>
            <Hueso ancho="40%" />
            <Hueso ancho="80%" alto={40} />
          </Tarjeta>
          <HuesosFilas n={12} alto={20} />
        </Esqueleto>
      </Pantalla>
    );
  }

  const { rifa, rifador, reglas, resultado } = datos.datos;
  const l = datos.datos.liquidacion;
  if (!l) return null;
  const d = desglosarLiquidacion(l, rifa, reglas.porcentajes);
  const vendidos = resultado?.vendidosAlCierre ?? Math.round(l.ventas / rifa.precio);
  const fecha = (e: EstadoDesembolso) => l.linea.find((x) => x.estado === e)?.fecha;
  const registrada = fecha("Entrega registrada");
  const aprobado = fecha("Aprobado");
  const transferido = fecha("Transferido");
  const transferidoHecho = variante === "transferido" || variante === "comprobante";
  const aprobadoHecho = transferidoHecho || variante === "aprobado" || variante === "devuelto";

  const pasos: PasoLinea[] = [
    { titulo: "Entrega registrada", detalle: registrada ? formatearFecha(registrada) : undefined, estado: "hecho" },
    { titulo: "En revisión", detalle: registrada ? `Desde el ${formatearFecha(registrada)}` : undefined, estado: aprobadoHecho ? "hecho" : "actual" },
    {
      titulo: "Aprobado",
      detalle: aprobadoHecho && aprobado ? formatearFecha(aprobado) : undefined,
      nota: aprobadoHecho && l.dobleAprobacion ? `Con doble aprobación, por ser más de ${formatearPesos(reglas.umbralDobleAprobacion)}.` : undefined,
      estado: aprobadoHecho ? "hecho" : "pendiente",
    },
    {
      titulo: "Transferido",
      detalle: transferidoHecho && transferido
        ? `${formatearFecha(transferido)} · Cuenta terminada en ${l.cuentaTerminaEn}`
        : variante === "aprobado" && transferido
          ? `Programado para el ${formatearFecha(transferido)}`
          : variante === "devuelto"
            ? "Devuelto por el banco"
            : undefined,
      estado: transferidoHecho ? "hecho" : variante === "aprobado" || variante === "devuelto" ? "actual" : "pendiente",
    },
  ];

  const chip =
    transferidoHecho ? (
      <ChipEstado texto="Transferido" tipo="exito" />
    ) : (
      <ChipEstado texto={variante === "aprobado" ? "Aprobado" : variante === "devuelto" ? "Pago devuelto" : "En revisión"} />
    );

  const accion =
    variante === "devuelto" ? (
      <>
        <Toast texto={toast.texto} />
        <Boton texto="Revisar datos bancarios" bloque onPress={() => router.push("/cuenta/datos-bancarios")} />
      </>
    ) : (
      <>
        <Toast texto={toast.texto} />
        {!transferidoHecho ? (
          <Texto nivel="pie" tono="secundario" centrado>
            El comprobante aparece cuando hagamos la transferencia.
          </Texto>
        ) : null}
        <Boton texto="Ver comprobante" bloque deshabilitado={!transferidoHecho} onPress={() => setComprobante(true)} />
      </>
    );

  return (
    <Pantalla cabecera={cabecera} accion={accion} scrollProps={{ ref: scroll } as ScrollViewProps}>
      <EncabezadoCierre
        titulo={rifa.titulo}
        chip={chip}
        linea={
          <Texto tono="secundario">
            <Texto mono tono="secundario">{formatearCantidad(vendidos)}</Texto> de <Texto mono tono="secundario">{formatearCantidad(rifa.boletos)}</Texto> boletos vendidos · Sorteo{" "}
            <Texto mono tono="secundario">{formatearFecha(rifa.fechaSorteo)}</Texto>
          </Texto>
        }
      />

      {variante === "revision" ? <Aviso icono="reloj" texto="Liberamos tu desembolso cuando Clover valide la entrega del premio." /> : null}
      {variante === "devuelto" ? (
        <Aviso icono="alerta" texto={`El banco devolvió la transferencia a la cuenta terminada en ${l.cuentaTerminaEn}. Revisa tus datos bancarios y la volvemos a enviar.`} />
      ) : null}

      <Tarjeta>
        <Texto nivel="pie">{transferidoHecho ? "Te desembolsamos" : "Te vamos a desembolsar"}</Texto>
        <Texto nivel="h1" mono adjustsFontSizeToFit numberOfLines={1}>
          {formatearPesos(l.desembolso)}
        </Texto>
        <Texto tono="secundario">
          A la cuenta terminada en <Texto mono tono="secundario">{l.cuentaTerminaEn}</Texto> · {rifador.cuentaBancaria?.titular ?? rifador.nombre}
        </Texto>
      </Tarjeta>

      <View onLayout={(e) => bajar("desglose")(e.nativeEvent.layout.y)}>
        <Tarjeta style={{ gap: 0 }}>
          {d.grupos.map((g, gi) => (
            <View key={g.titulo} style={{ paddingTop: gi === 0 ? 0 : espacio[4] }}>
              <View style={estilos.subtitulo}>
                <Rotulo>{g.titulo}</Rotulo>
                {g.origen ? <ChipOrigen origen={g.origen} /> : null}
              </View>
              {g.filas.map((f, i) => (
                <FilaDato
                  key={f.concepto}
                  etiqueta={f.concepto}
                  formula={f.formula}
                  valor={f.valor}
                  linea={i < g.filas.length - 1}
                  extra={g.titulo === "Ventas" && f.concepto === "Pasarela de pagos" ? <ChipOrigen origen={d.origenPasarela} /> : undefined}
                />
              ))}
            </View>
          ))}
          <View style={estilos.total}>
            <FilaDato etiqueta={d.total.concepto} valor={d.total.valor} formula={d.total.formula} fuerte linea={false} />
          </View>
          <Texto nivel="pie" tono="secundario">
            Porcentajes de ejemplo. Los valores finales los confirma Clover.
          </Texto>
        </Tarjeta>
      </View>

      <View onLayout={(e) => bajar("resultado")(e.nativeEvent.layout.y)}>
        <Tarjeta style={{ gap: 0 }}>
          <Texto nivel="h3">Tu resultado de la rifa</Texto>
          {d.resultado.map((f, i) => (
            <View key={f.concepto + i}>
              {f.concepto === "Neto después del premio" ? <View style={{ height: 1, backgroundColor: color.tinta }} /> : null}
              <FilaDato etiqueta={f.concepto} formula={f.formula} valor={f.valor} fuerte={f.fuerte} linea={i < d.resultado.length - 2} />
            </View>
          ))}
          <View style={{ gap: espacio[2], paddingTop: espacio[3] }}>
            <Texto nivel="pie" tono="secundario">
              La póliza (<Texto nivel="pie" mono tono="secundario">{d.poliza.porcentaje}</Texto> del valor del premio) no se devuelve.
            </Texto>
            <ChipOrigen origen={d.poliza.origen} />
            <Texto nivel="pie" tono="secundario">
              Este resultado es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa.
            </Texto>
          </View>
        </Tarjeta>
      </View>

      <View style={{ gap: espacio[4] }} onLayout={(e) => bajar("estado")(e.nativeEvent.layout.y)}>
        <Texto nivel="h3">Estado del desembolso</Texto>
        <LineaTiempo pasos={pasos} />
      </View>

      <Boton
        texto="¿Algo no cuadra? Escríbenos"
        variante="texto"
        onPress={() => router.push("/cuenta/historial?segmento=soporte")}
        style={{ alignSelf: "flex-start", marginLeft: -espacio[2] }}
      />

      <Hoja
        visible={comprobante}
        onCerrar={() => setComprobante(false)}
        titulo="Comprobante de transferencia"
        accion={
          <>
            <Boton texto="Descargar (PDF)" icono="descargar" bloque onPress={() => (setComprobante(false), toast.mostrar("Descargamos el comprobante en PDF"))} />
            <Boton texto="Cerrar" variante="texto" onPress={() => setComprobante(false)} />
          </>
        }
      >
        <View>
          <FilaDato etiqueta="Fecha" valor={transferido ? formatearFecha(transferido) : ""} />
          <FilaDato etiqueta="Valor" valor={formatearPesos(l.desembolso)} />
          <FilaDato etiqueta="Titular" valor={rifador.cuentaBancaria?.titular ?? rifador.nombre} sans />
          {rifador.nit ? <FilaDato etiqueta="NIT" valor={rifador.nit} /> : null}
          <FilaDato etiqueta="Cuenta" valor={`${COMPROBANTE.tipoCuenta} terminada en ${l.cuentaTerminaEn}`} />
          <FilaDato etiqueta="Referencia" valor={COMPROBANTE.referencia} linea={false} />
        </View>
        <Separador />
      </Hoja>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  subtitulo: { flexDirection: "row", alignItems: "center", gap: espacio[2], paddingBottom: espacio[1] },
  total: { borderTopWidth: 1, borderTopColor: color.tinta, marginTop: espacio[2], marginBottom: espacio[2] },
});
