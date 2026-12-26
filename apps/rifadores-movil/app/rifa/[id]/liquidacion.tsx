/**
 * R17 · Liquidación: cuánto le desembolsa Clover al rifador, en qué va el pago y la cuenta, grupo por grupo, con su
 * fórmula y el origen de cada porcentaje. Cifras de `repo.obtenerLiquidacion`, porcentajes de `repo.obtenerReglas`
 * (nunca fijos). La fase sale de la línea del desembolso (`faseDe`); un pago que sale solo abre en su propia vista y un
 * combo espera guardado hasta la última entrega.
 * Variantes (`?variante=`): espera · transferido · revision · aprobado · devuelto · comprobante · auto · sin-liquidacion ·
 * cargando · error. `?seccion=desglose` abre los grupos y baja hasta la cuenta; `resultado|estado` bajan a esa parte.
 */
import { formatearCantidad, formatearFecha, formatearPesos, type Liquidacion, type ReglasRifa, type ResultadoSorteo, type Rifa, type Rifador } from "@clover/datos-rifadores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Bloque, Boton, ChipOrigen, CifraMonumental, Enlace, ErrorCarga, Fila, Grupo, Hoja, Icono, Pantalla, Pasos, Seccion, Tarjeta, Texto, Vacio } from "@/locales";
import { claro, color, espacio } from "@/tema";
import { COMPROBANTE } from "@/flujos/f6/complementos";
import { desglosarLiquidacion, elegirVariante, type GrupoLiquidacion } from "@/flujos/f6/logica";
import { cuandoSale, cuentaCombo, esCombo, esperaEntregas, faseDe, pasosCombo, pasosDelPago, type Fase } from "@/flujos/f6/pago";
import { EncabezadoRifa, FilasDato, Silueta, sinCorte, useAviso } from "@/flujos/f6/partes";

const VARIANTES = ["real", "espera", "transferido", "revision", "aprobado", "devuelto", "comprobante", "auto", "sin-liquidacion", "cargando", "error"] as const;
type Variante = (typeof VARIANTES)[number];
const FASE: Partial<Record<Variante, Fase>> = { espera: "espera", transferido: "transferido", revision: "revision", aprobado: "aprobado", devuelto: "devuelto", comprobante: "transferido" };

const SOPORTE = "/cuenta/historial?segmento=soporte";

interface Datos {
  rifa: Rifa;
  rifador: Rifador;
  reglas: ReglasRifa;
  resultado: ResultadoSorteo | null;
}

export default function LiquidacionRifa() {
  const params = useLocalSearchParams<{ id: string; variante?: string; seccion?: string }>();
  const id = params.id ?? "RF-00142";
  const datos = useCarga(
    async (repo) => {
      const [rifa, rifador, reglas, liquidacion, resultado] = await Promise.all([repo.obtenerRifa(id), repo.obtenerRifador(), repo.obtenerReglas(), repo.obtenerLiquidacion(id), repo.obtenerResultado(id)]);
      return { rifa, rifador, reglas, liquidacion, resultado };
    },
    [id],
  );
  const variante = elegirVariante(params.variante, VARIANTES, "real");
  const [verCuenta, setVerCuenta] = useState(false);
  const cabecera = { titulo: "Liquidación" };

  if (variante === "error" || datos.estado === "error") {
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
  const { rifa, liquidacion } = datos.datos;
  const refresco = { onActualizar: datos.recargar, actualizando: datos.actualizando };
  if (!liquidacion || variante === "sin-liquidacion") {
    const entregado = rifa.estado === "Premio entregado";
    const sorteada = entregado || rifa.estado === "Sorteada";
    return (
      <Pantalla cabecera={cabecera} {...refresco}>
        <Vacio
          icono="finanzas"
          titulo={entregado ? "Estamos haciendo tu liquidación" : sorteada ? "Tu liquidación aparece cuando entregues el premio" : "Tu liquidación aparece cuando se cierre el sorteo"}
          texto="Aquí vas a ver cuánto te desembolsa Clover, en qué va el pago y la cuenta completa."
          accion={<Boton texto={sorteada ? "Ver la entrega" : "Ver el sorteo"} variante="secundario" bloque onPress={() => router.push(`/rifa/${rifa.id}/${sorteada ? "entrega" : "sorteo"}` as Href)} />}
        />
      </Pantalla>
    );
  }
  // La muestra del pago que sale solo: los datos de ejemplo no traen uno.
  const l: Liquidacion = variante === "auto" ? { ...liquidacion, desembolso: 8_420_000, saleSolo: true, programadoPara: new Date().toISOString() } : liquidacion;
  if (l.saleSolo && !verCuenta && (variante === "real" || variante === "auto")) return <PagoSolo l={l} rifa={rifa} refresco={refresco} onVerCuenta={() => setVerCuenta(true)} />;
  return <Contenido datos={datos.datos} l={l} variante={variante} seccion={params.seccion} refresco={refresco} onAtras={verCuenta ? () => setVerCuenta(false) : undefined} />;
}

interface Refresco {
  onActualizar: () => void;
  actualizando?: boolean;
}

/** LiqAuto: el servidor solo programa el pago si todo esto se cumple. */
function PagoSolo({ l, rifa, refresco, onVerCuenta }: { l: Liquidacion; rifa: Rifa; refresco: Refresco; onVerCuenta: () => void }) {
  const lista = ["Acta firmada por las dos partes", "Clover validó la entrega", "La cuenta está a tu nombre", "Sin reclamos abiertos"];
  return (
    <Pantalla cabecera={{ titulo: "" }} {...refresco} accion={<Boton texto="Ver la cuenta completa" bloque onPress={onVerCuenta} />}>
      <Bloque tono="trebol" style={{ gap: 2 }}>
        <Texto nivel="pieFuerte">{l.programadoPara ? cuandoSale(l.programadoPara) : "Te enviamos"}</Texto>
        <CifraMonumental valor={formatearPesos(l.desembolso)} />
        <Texto nivel="cuerpoFuerte">{`${rifa.premio.nombre} · Llega el próximo día hábil`}</Texto>
      </Bloque>
      <Seccion titulo="Todo salió en orden">
        <Tarjeta style={{ gap: espacio[4] }}>
          {lista.map((t) => (
            <View key={t} accessible accessibilityLabel={`${t}, listo`} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
              <View style={estilos.chulo}>
                <Icono nombre="check" tamano={16} color={claro.texto} />
              </View>
              <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
                {t}
              </Texto>
            </View>
          ))}
        </Tarjeta>
      </Seccion>
      <Texto nivel="pie" tono="secundario">
        {l.textoPagoSolo ?? "Por debajo del tope, el pago sale solo si todo está en orden. Por encima, lo aprueban dos personas."}
      </Texto>
    </Pantalla>
  );
}

function Contenido({ datos, l, variante, seccion, refresco, onAtras }: { datos: Datos; l: Liquidacion; variante: Variante; seccion?: string; refresco: Refresco; onAtras?: () => void }) {
  const { rifa, rifador, reglas, resultado } = datos;
  const api = useRepositorio().origen === "api";
  const [comprobante, setComprobante] = useState(variante === "comprobante");
  const [abiertos, setAbiertos] = useState<string[] | "todos">(seccion === "desglose" ? "todos" : []);
  const { aviso, descargar, bajando } = useAviso();
  const scroll = useRef<ScrollViewInstance>(null);
  const bajarA = (s: string) => (y: number) => {
    if (seccion === s) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - espacio[2]), animated: false }), 50);
  };

  const guardada = esperaEntregas(l);
  const fase: Fase = guardada ? "espera" : (FASE[variante] ?? faseDe(l));
  const combo = esCombo(l) ? l : null;
  const transferido = fase === "transferido";
  const devuelto = fase === "devuelto";
  const d = desglosarLiquidacion(l, rifa, reglas.porcentajes);
  // La cuenta de un combo va renglón por renglón con las cifras del servidor: siempre suma.
  const cuadra = d.cuadra || Boolean(combo);
  const vendidos = resultado?.vendidosAlCierre ?? Math.round(l.ventas / rifa.precio);
  const fechaTransferida = l.linea.find((x) => x.estado === "Transferido")?.fecha;
  const cuando = fechaTransferida ? formatearFecha(fechaTransferida) : undefined;
  const destino = l.cuentaDestino ?? rifador.cuentaBancaria;
  const titular = destino?.titular ?? rifador.nombre;
  const cuenta = `${destino?.banco ? `${destino.banco}, cuenta` : "Cuenta"} terminada en ${l.cuentaTerminaEn}`;
  const verde = transferido || Boolean(combo);

  const abierto = (g: GrupoLiquidacion) => abiertos === "todos" || abiertos.includes(g.titulo);
  const todosAbiertos = d.grupos.every(abierto);
  const alternar = (g: GrupoLiquidacion) => {
    const lista = d.grupos.filter(abierto).map((x) => x.titulo);
    setAbiertos(lista.includes(g.titulo) ? lista.filter((t) => t !== g.titulo) : [...lista, g.titulo]);
  };
  const bajarCuenta = () => void descargar({ clave: "liquidacion", rifaId: rifa.id }, "Liquidación descargada en tus archivos.");
  const verEntrega = () => router.push(`/rifa/${rifa.id}/entrega` as Href);

  const accion: ReactNode = devuelto ? (
    <Boton texto="Revisar datos bancarios" variante="compra" bloque onPress={() => router.push("/cuenta/datos-bancarios")} />
  ) : transferido ? (
    <Boton texto="Ver comprobante" bloque onPress={() => setComprobante(true)} />
  ) : guardada ? (
    <Boton texto="Ver las entregas" bloque onPress={verEntrega} />
  ) : combo ? (
    <Boton texto="Descargar en PDF" icono="descargar" bloque cargando={bajando === "liquidacion"} onPress={bajarCuenta} />
  ) : fase === "espera" ? (
    <Boton texto="Ir a la entrega" variante="compra" bloque onPress={verEntrega} />
  ) : undefined;

  return (
    <Pantalla cabecera={{ titulo: combo ? "Tu pago" : "Liquidación", ...(onAtras ? { atras: onAtras } : {}) }} {...refresco} encima={aviso} scrollProps={{ ref: scroll } as ScrollViewProps} accion={accion}>
      <View style={{ gap: espacio[4] }}>
        {combo ? null : <EncabezadoRifa rifa={rifa} lado={44} detalle={`${formatearCantidad(vendidos)} boletos vendidos · Sorteo ${formatearFecha(rifa.fechaSorteo)}`} />}
        {guardada ? (
          <Bloque tono="pino" style={{ gap: 2 }}>
            <Icono nombre="candado" tamano={24} color={color.energia} />
            <Texto nivel="pieFuerte" tono="sobreTinta">
              Está guardado
            </Texto>
            <CifraMonumental valor={formatearPesos(l.desembolso)} />
            <Texto nivel="cuerpoFuerte" tono="sobreTinta">
              {`Te lo enviamos cuando entregues los ${l.combo.total} premios. ${l.combo.entregados ? `Vas en ${l.combo.entregados}.` : "Todavía no has entregado ninguno."}`}
            </Texto>
          </Bloque>
        ) : (
          <Bloque tono={verde ? "trebol" : "menta"} style={{ gap: 2 }}>
            <Texto nivel="pieFuerte" tono={verde ? "primario" : "verde"}>
              {combo ? "Te enviamos" : transferido ? "Te desembolsamos" : "Te vamos a desembolsar"}
            </Texto>
            <CifraMonumental valor={formatearPesos(l.desembolso)} tono={verde ? "normal" : "verde"} />
            {(devuelto ? ["La plata sigue segura en Clover"] : [cuenta, titular, transferido ? cuando : fase === "aprobado" && cuando ? `Llega el ${cuando}` : undefined]).map((t) =>
              t ? (
                <Texto key={t} nivel="cuerpoFuerte" tono={verde ? "primario" : "verde"}>
                  {t}
                </Texto>
              ) : null,
            )}
          </Bloque>
        )}
        {devuelto ? (
          <Tarjeta style={{ gap: espacio[1] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
              <Texto nivel="h3" tono="error" style={{ flex: 1 }}>
                Tu banco devolvió la transferencia
              </Texto>
            </View>
            <Texto tono="secundario">{l.devuelto?.motivo ? `${l.devuelto.motivo.replace(/\.$/, "")}. Revisa tu cuenta y la enviamos otra vez.` : "Revisa tus datos bancarios y la enviamos otra vez."}</Texto>
          </Tarjeta>
        ) : null}
        {cuadra ? null : (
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

      {guardada ? null : (
        <View onLayout={(e) => bajarA("estado")(e.nativeEvent.layout.y)}>
          <Seccion titulo="Cómo va">
            <Tarjeta>
              <Pasos pasos={combo ? pasosCombo(combo, fase, reglas.umbralDobleAprobacion, reglas.pagoDiasHabiles) : pasosDelPago(l, fase, reglas)} />
            </Tarjeta>
          </Seccion>
        </View>
      )}

      <View onLayout={(e) => bajarA("desglose")(e.nativeEvent.layout.y)}>
        <Seccion
          titulo="La cuenta"
          accion={
            combo ? undefined : (
              <Enlace enFila onPress={() => setAbiertos(todosAbiertos ? [] : "todos")}>
                {todosAbiertos ? "Cerrar los grupos" : "Ver todo"}
              </Enlace>
            )
          }
        >
          {combo ? (
            <Tarjeta style={{ paddingVertical: espacio[1] }}>
              <FilasDato filas={cuentaCombo(l, rifa, reglas.porcentajes)} />
            </Tarjeta>
          ) : (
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
                  {l.comisionDescontada === undefined ? "Ventas netas + lo que te devolvemos" : "Ventas netas − comisión"}
                </Texto>
              </View>
            </Tarjeta>
          )}
        </Seccion>
      </View>

      {guardada ? (
        <Tarjeta variante="gris">
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Icono nombre="info" tamano={20} />
            <Texto style={{ flex: 1 }}>No lo mandamos por partes: así quien ganó sabe que va a recibir todo.</Texto>
          </View>
        </Tarjeta>
      ) : null}

      {devuelto || !cuadra || combo ? null : (
        <View onLayout={(e) => bajarA("resultado")(e.nativeEvent.layout.y)}>
          <Seccion titulo="Tu resultado">
            <Tarjeta style={{ paddingVertical: espacio[1] }}>
              <FilasDato filas={d.resultado.map((f) => ({ concepto: f.concepto, valor: f.valor, detalle: f.formula, fuerte: f.fuerte }))} />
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
      )}

      <Grupo>
        {combo && !guardada && !transferido && !devuelto ? null : <Fila icono="descargar" titulo="Descargar en PDF" onPress={bajarCuenta} />}
        <Fila icono="mensajes" titulo="¿Algo no cuadra? Escríbenos" onPress={() => router.push(SOPORTE)} />
      </Grupo>

      <Hoja
        visible={comprobante}
        onCerrar={() => setComprobante(false)}
        titulo="Comprobante"
        accion={
          <Boton
            texto="Descargar PDF"
            icono="descargar"
            bloque
            onPress={() => {
              setComprobante(false);
              void descargar({ clave: "transferencia", rifaId: rifa.id }, "Comprobante descargado en tus archivos.");
            }}
          />
        }
      >
        <FilasDato
          filas={[
            { concepto: "Valor", valor: formatearPesos(l.desembolso), fuerte: true },
            ...(cuando ? [{ concepto: "Fecha", valor: cuando }] : []),
            ...(destino?.banco ? [{ concepto: "Banco", valor: destino.banco }] : []),
            { concepto: "Cuenta", valor: [destino?.tipo ?? (api ? "" : COMPROBANTE.tipoCuenta), `termina en ${l.comprobante?.terminaEn ?? l.cuentaTerminaEn}`].filter(Boolean).join(" · ") },
            { concepto: "Titular", valor: titular },
            ...(l.comprobante?.referencia || !api ? [{ concepto: "Referencia", valor: l.comprobante?.referencia ?? COMPROBANTE.referencia }] : []),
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
  chulo: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  grupo: { borderBottomWidth: 1, borderBottomColor: claro.borde },
});
