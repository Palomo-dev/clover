/**
 * R12 · Resumen y pagos. Revisa la rifa (con «Editar» por bloque), desglose de lo que se paga
 * ahora (porcentajes de las reglas con su origen), medio de pago, casillas y pago en la hoja de
 * la pasarela SIMULADA: la app nunca ve datos de banco ni de tarjeta. Al aprobarse, llama a
 * `repo.pagarYEnviar` y muestra «Tu rifa está en revisión». El cierre de ventas es el que da la API
 * para la fecha elegida (A-01) y el desglose suma gastos de administración y timbre si las reglas los traen (A-21).
 *
 * TR1: el bloque «Sorteo» dice cómo se elige al ganador. Con número aleatorio muestra fecha, hora y «Número aleatorio
 * en vivo» (sin lotería) y valida el día y la hora con las mismas reglas que R9.
 *
 * Variantes: listo, hoja-pago, pasarela, pagando, enviado, pendiente, rechazado, sin-cupo,
 * fecha-invalida, poliza-propia, sin-marcar, aleatorio.
 */
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ErrorRepositorio,
  buscarTamano,
  capitalizar,
  cifrasEnPalabras,
  cifrasGanadoras,
  esFechaSorteoValida,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearFechaConDia,
  formatearPesos,
  formatearPorcentaje,
  loteria as datosLoteria,
  mesEnPalabras,
  type Rifa,
  type TamanoRifa,
} from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Boton, BotonIcono, Cargando, Casilla, Hoja, Icono, Logo, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { reiniciarF5, useDatosF5, cambiarF5 } from "@/flujos/f5/almacen";
import {
  CampoSeleccion,
  ChipOrigenF5,
  Encabezado,
  Enlace,
  ErrorCampo,
  FilaDesglose,
  HojaOpciones,
  LineaIcono,
  MarcoPaso,
  Verificado,
  useAvisoBreve,
} from "@/flujos/f5/componentes";
import { diasAntesDelSorteo, textoCierreVentas, useCierreBorrador } from "@/flujos/f5/coljuegos";
import { filasPagoR12 } from "@/flujos/f5/cuentas";
import { COMPROBANTE, MEDIOS_PAGO, MESES_VIGENCIA_POLIZA, horaLocal, sumarMeses, type MedioPago } from "@/flujos/f5/datos";
import { diaHoraValidos } from "@/flujos/f5/tipo-sorteo";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

type Fase = "resumen" | "pasarela" | "pagando" | "enviado";
type Resultado = null | "pendiente" | "rechazado";

export default function Resumen() {
  const { variante } = useParametrosF5();
  const repo = useRepositorio();
  const { borrador, reglas, hoy, guardar, guardando } = useBorrador();
  const cierreVentas = useCierreBorrador(borrador, guardando);
  const f5 = useDatosF5();
  const inicio = useCarga((r) => r.obtenerInicio(), []);
  const cuenta = useCarga((r) => r.obtenerRifador(), []);
  const aviso = useAvisoBreve();
  const [fase, setFase] = useState<Fase>("resumen");
  const [resultado, setResultado] = useState<Resultado>(null);
  const [casillas, setCasillas] = useState({ veraz: false, reglamento: false });
  const [erroresCasillas, setErroresCasillas] = useState(false);
  const [hoja, setHoja] = useState<null | "medio" | "reglamento" | "terminos">(null);
  const [sinCupoForzado, setSinCupoForzado] = useState(false);
  const [fechaInvalidaForzada, setFechaInvalidaForzada] = useState(false);
  const [lector, setLector] = useState(false);
  const [enviado, setEnviado] = useState<{ rifa: Rifa | null; hora: string; medio: MedioPago } | null>(null);

  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setLector);
    const s = AccessibilityInfo.addEventListener("screenReaderChanged", setLector);
    return () => s.remove();
  }, []);

  useSembrar(variante, ({ ejemplo }) => {
    ejemplo();
    const marcar = () => setCasillas({ veraz: true, reglamento: true });
    switch (variante) {
      case "hoja-pago":
        marcar();
        return setHoja("medio");
      case "pasarela":
        marcar();
        return setFase("pasarela");
      case "pagando":
        marcar();
        return setFase("pagando");
      case "enviado":
        setEnviado({ rifa: null, hora: "11:07", medio: "PSE" });
        return setFase("enviado");
      case "pendiente":
        marcar();
        return setResultado("pendiente");
      case "rechazado":
        marcar();
        return setResultado("rechazado");
      case "sin-cupo":
        marcar();
        return setSinCupoForzado(true);
      case "fecha-invalida":
        marcar();
        return setFechaInvalidaForzada(true);
      case "poliza-propia":
        ejemplo({ poliza: { modo: "propia", numero: "000000", valorAsegurado: 32_000_000, costo: 0, vigente: true } });
        cambiarF5({ polizaPropia: { aseguradora: "Aseguradora (marcador)", numero: "000000", vigenteHasta: "2027-05-15" }, cotizacionElegida: false });
        return marcar();
      case "sin-marcar":
        setLector(true);
        return setErroresCasillas(true);
      case "aleatorio":
        ejemplo({ tipoSorteo: "aleatorio", loteria: undefined, fechaSorteo: "2027-02-05", horaSorteo: "20:00" });
        return marcar();
      default:
        return marcar();
    }
  });

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso={6}>
        <Cargando />
      </MarcoPaso>
    );
  }

  if (fase === "enviado" && enviado) {
    return <Enviado hoy={hoy} hora={enviado.hora} medio={enviado.medio} total={totalTexto()} rifa={enviado.rifa} />;
  }

  function totalTexto() {
    if (!borrador || !reglas) return "—";
    return filasPagoR12({
      boletos: borrador.boletos ?? 0,
      precio: borrador.precio ?? 0,
      valorPremio: borrador.premio.valor ?? 0,
      polizaPropia: borrador.poliza?.modo === "propia",
      reglas,
    }).total;
  }

  const p = borrador.premio;
  const boletos = borrador.boletos ?? 0;
  const precio = borrador.precio ?? 0;
  const valor = p.valor ?? 0;
  const propia = borrador.poliza?.modo === "propia";
  const pago = filasPagoR12({ boletos, precio, valorPremio: valor, polizaPropia: propia, reglas });
  const tamano = buscarTamano(boletos, reglas.tamanos);
  const lot = borrador.loteria ? datosLoteria(borrador.loteria) : null;
  const fecha = borrador.fechaSorteo;
  // A-16: los días mínimos se cuentan desde la solicitud de autorización; se suma la revisión esperada, como en R9.
  const diasSorteo = diasAntesDelSorteo(reglas);
  const aleatorio = borrador.tipoSorteo === "aleatorio";
  const limitesAleatorio = {
    hoy,
    dias: diasSorteo,
    minimos: reglas.diasMinimosSorteo,
    desde: reglas.sorteoAleatorio?.horaDesde,
    hasta: reglas.sorteoAleatorio?.horaHasta,
  };
  const fechaValida =
    (aleatorio
      ? diaHoraValidos(borrador, limitesAleatorio)
      : Boolean(fecha && borrador.loteria && esFechaSorteoValida(fecha, borrador.loteria, hoy, diasSorteo))) && !fechaInvalidaForzada;
  // A-01: el cierre lo da la API para la fecha elegida; la app no lo calcula.
  const cierre = aleatorio
    ? textoCierreVentas(reglas, { cierre: borrador.cierreVentas ?? null, fechaSorteo: fecha, horaSorteo: borrador.horaSorteo })
    : textoCierreVentas(reglas, { cierre: cierreVentas, fechaSorteo: fecha, horaSorteo: lot?.hora });
  const evidenciasListas = borrador.evidencias.filter((e) => e.estado !== "Pendiente").length;
  const mes = mesEnPalabras(hoy);
  const cupo = inicio.datos?.cupo;
  const sinCupo = sinCupoForzado || Boolean(cupo && cupo.usadas >= cupo.maximo);
  const proxima = cupo?.proximaFecha ?? "2026-12-01";
  const nombreRifador = cuenta.datos?.nombre ?? "tu empresa";
  /** «… a nombre de Motos del Valle S.A.S.» sin doble punto final. */
  const conPunto = nombreRifador.endsWith(".") ? nombreRifador : `${nombreRifador}.`;
  const vigencia = fecha ? formatearFecha(sumarMeses(fecha, MESES_VIGENCIA_POLIZA)) : "—";
  const marcadas = casillas.veraz && casillas.reglamento;
  const bloqueado = sinCupo || !fechaValida;
  const deshabilitado = bloqueado || (!lector && !marcadas);

  const editar = (ruta: "premio" | "numeros" | "sorteo" | "evidencias" | "poliza") =>
    router.push({ pathname: `/crear-rifa/${ruta}`, params: { desde: "resumen" } });

  const pagar = () => {
    if (!marcadas) {
      setErroresCasillas(true);
      return;
    }
    setResultado(null);
    setFase("pasarela");
  };

  const confirmar = async (simulado: "aprobado" | "rechazado" | "pendiente") => {
    setFase("pagando");
    if (simulado !== "aprobado") {
      setTimeout(() => {
        setFase("resumen");
        setResultado(simulado);
      }, 1500);
      return;
    }
    try {
      await guardar();
      const r = await repo.pagarYEnviar(borrador.id);
      setEnviado({ rifa: r.rifa, hora: horaLocal(), medio: f5.medioPago });
      setFase("enviado");
    } catch (e) {
      setFase("resumen");
      if (e instanceof ErrorRepositorio && e.codigo === "sin-cupo") setSinCupoForzado(true);
      else setResultado("rechazado");
    }
  };

  const barra = (
    <>
      <View style={estilos.totalFila} accessible accessibilityLabel={`Total a pagar: ${pago.total}`}>
        <Texto style={{ flex: 1 }}>Total a pagar</Texto>
        <Texto nivel="h3" mono>
          {pago.total}
        </Texto>
      </View>
      {sinCupo ? (
        <Texto nivel="pie" tono="secundario">
          Podrás enviarla desde el <Texto nivel="pie" mono tono="secundario">{formatearFecha(proxima)}</Texto>.
        </Texto>
      ) : !lector && !marcadas && fechaValida ? (
        <Texto nivel="pie" tono="secundario">
          Marca las dos casillas para seguir.
        </Texto>
      ) : null}
      {resultado === "pendiente" ? (
        <Boton texto="Revisar el estado del pago" variante="secundario" bloque onPress={() => aviso.mostrar("Tu banco aún no confirma el pago. Te avisamos apenas llegue.")} />
      ) : (
        <Boton texto={resultado === "rechazado" ? "Intentar de nuevo" : "Pagar y enviar a revisión"} bloque deshabilitado={deshabilitado} onPress={pagar} />
      )}
    </>
  );

  return (
    <MarcoPaso paso={6} barra={barra} encima={aviso.nodo}>
      {sinCupo ? (
        <AvisoNegro icono="fecha">
          <Texto nivel="pie">
            Ya creaste <Texto nivel="pie" mono>{reglas.rifasPorMes}</Texto> rifas en {mes}. Podrás crear otra desde el{" "}
            <Texto nivel="pie" mono>{formatearFecha(proxima)}</Texto>.
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Puedes dejarla lista como borrador y enviarla desde esa fecha.
          </Texto>
        </AvisoNegro>
      ) : null}
      {resultado === "pendiente" ? (
        <AvisoNegro icono="fecha">
          <Texto nivel="pie">Tu banco aún no confirma el pago. Te avisamos apenas llegue. Tu rifa sigue guardada como borrador.</Texto>
        </AvisoNegro>
      ) : null}
      {resultado === "rechazado" ? (
        <AvisoNegro icono="alerta">
          <Texto nivel="pie">Tu pago no se aprobó. No se hizo ningún cobro. Intenta de nuevo o usa otro medio de pago.</Texto>
          <Enlace texto="Cambiar medio de pago" onPress={() => setHoja("medio")} />
        </AvisoNegro>
      ) : null}

      <Encabezado titulo="Revisa y paga" bajada="Revisa tu rifa. Al pagar, la enviamos a revisión." />

      <Tarjeta>
        <Bloque titulo="Premio" onEditar={() => editar("premio")}>
          <View style={{ flexDirection: "row", gap: espacio[3] }}>
            <View style={estilos.miniatura}>
              <Icono nombre="premio" tamano={24} color={color.neutro[400]} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="cuerpoFuerte">{p.nombre ?? "—"}</Texto>
              <Texto nivel="pie" tono="secundario">
                {f5.categoriaTexto ?? p.categoria ?? "—"} · <Texto nivel="pie" mono tono="secundario">{p.fotos ?? 0}</Texto> fotos ·{" "}
                <Texto nivel="pie" mono tono="secundario">{p.tieneVideo ? 1 : 0}</Texto> video
              </Texto>
            </View>
          </View>
          <Dato etiqueta="Valor del premio" valor={formatearPesos(valor)} />
        </Bloque>
        <Separador />
        <Bloque titulo="Números y precio" onEditar={() => editar("numeros")}>
          <Dato etiqueta="Boletos" valor={formatearCantidad(boletos)} />
          {tamano ? <Dato etiqueta="Numeración" valor={`${formatearBoleto(0, tamano.cifras)} a ${formatearBoleto(boletos - 1, tamano.cifras)}`} /> : null}
          <Dato etiqueta="Precio del boleto" valor={formatearPesos(precio)} />
          <Dato etiqueta="Total emitido" valor={formatearPesos(pago.r.totalEmitido)} />
          {pago.r.cumplePremioMinimo ? (
            <Verificado texto={`Cumple la regla del ${formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)}`} verde={false} />
          ) : (
            <ErrorCampo texto={`No cumple la regla del ${formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)}.`} />
          )}
        </Bloque>
        <Separador />
        <Bloque titulo="Sorteo" onEditar={() => editar("sorteo")} conError={!fechaValida}>
          {aleatorio ? (
            <>
              <Dato etiqueta="Cómo se elige" valor="Número aleatorio en vivo" texto />
              <Dato
                etiqueta="Fecha"
                valor={fecha && borrador.horaSorteo ? `${capitalizar(formatearFechaConDia(fecha))} · ${borrador.horaSorteo}` : "—"}
                vertical
              />
            </>
          ) : (
            <>
              <Dato etiqueta="Lotería" valor={lot?.nombre ?? "—"} texto />
              <Dato etiqueta="Fecha" valor={fecha && lot ? `${capitalizar(formatearFechaConDia(fecha))} · ${lot.hora}` : "—"} vertical />
            </>
          )}
          <Dato etiqueta="Cierre de ventas" valor={fecha ? (cierre.valor ?? "—") : "—"} />
          <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center", flexWrap: "wrap" }}>
            {cierre.origen ? <ChipOrigenF5 origen={cierre.origen} /> : null}
            <Texto nivel="pie" tono="secundario" style={{ flexShrink: 1 }}>
              {cierre.detalle}
            </Texto>
          </View>
          {tamano ? (
            <Dato
              etiqueta="Ganador"
              valor={aleatorio ? `Últimas ${cifrasEnPalabras(cifrasGanadoras(tamano))} cifras del número al azar` : ganadorCorto(tamano)}
              texto
              vertical
            />
          ) : null}
          {fecha ? (
            // A-20 y TR1: si el número cae en un boleto sin vender ya no «se sortea de nuevo» solo.
            <Texto nivel="pie" tono="secundario">
              {aleatorio
                ? "Si cae en un boleto sin vender, pides una nueva fecha a la autoridad y se sortea otra vez, en vivo."
                : "Si el número ganador cae en un boleto sin vender, no hay ganador en ese intento y se pide a la autoridad una nueva fecha. Clover te guía."}
            </Texto>
          ) : null}
          {!fechaValida ? (
            <View style={{ gap: espacio[2] }}>
              <ErrorCampo texto={`La fecha del sorteo ya está a ${diasSorteo} días o menos. Los días se cuentan desde la solicitud de autorización. Elige otra.`} />
              <Enlace texto="Elegir otra fecha" onPress={() => editar("sorteo")} />
            </View>
          ) : null}
        </Bloque>
        <Separador />
        <Bloque titulo="Evidencias" onEditar={() => editar("evidencias")}>
          <Texto>Factura, serial y prueba de propiedad</Texto>
          {evidenciasListas === 3 ? (
            <Verificado texto="3 de 3 listas" verde={false} />
          ) : (
            <Texto nivel="pie" tono="secundario">
              <Texto nivel="pie" mono tono="secundario">{evidenciasListas}</Texto> de <Texto nivel="pie" mono tono="secundario">3</Texto> listas
            </Texto>
          )}
        </Bloque>
        <Separador />
        <Bloque titulo="Póliza" onEditar={() => editar("poliza")}>
          <Texto>{propia ? `Póliza propia · ${f5.polizaPropia.aseguradora || "Aseguradora"}` : "Aseguradora aliada"}</Texto>
          <Texto nivel="pie" tono="secundario">
            Cubre <Texto nivel="pie" mono tono="secundario">{formatearPesos(borrador.poliza?.valorAsegurado ?? valor)}</Texto> hasta el{" "}
            <Texto nivel="pie" mono tono="secundario">{propia && f5.polizaPropia.vigenteHasta ? formatearFecha(f5.polizaPropia.vigenteHasta) : vigencia}</Texto>
          </Texto>
        </Bloque>
      </Tarjeta>

      <Tarjeta style={{ borderColor: color.tinta }}>
        <Texto nivel="h3">Pagas ahora</Texto>
        {pago.filas.map((f) => (
          <FilaDesglose key={f.concepto} fila={f} />
        ))}
        <FilaDesglose fila={{ concepto: "Total", valor: pago.total, total: true }} valorGrande />
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pie" tono="secundario">
            {pago.notaAjuste}
          </Texto>
          <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center", flexWrap: "wrap" }}>
            <Texto nivel="pie" tono="secundario">
              Si la rifa no se autoriza, te devolvemos los derechos y la comisión.
            </Texto>
            <ChipOrigenF5 origen="supuesto" />
          </View>
          <Texto nivel="pie" tono="secundario">
            Porcentajes de ejemplo. Los valores finales los confirma Clover.
          </Texto>
        </View>
      </Tarjeta>

      <CampoSeleccion
        etiqueta="Medio de pago"
        valor={f5.medioPago}
        vacio="Elige cómo pagar"
        onPress={() => setHoja("medio")}
      />
      <Texto nivel="pie" tono="secundario" style={{ marginTop: -espacio[3] }}>
        Paga desde una cuenta o tarjeta a nombre de {conPunto}
      </Texto>

      <View style={estilos.avisoGris}>
        <Icono nombre="candado" tamano={20} />
        <Texto nivel="pie" style={{ flex: 1 }}>
          Al pagar, se abre la pasarela de pagos. Clover no ve ni guarda los datos de tu banco ni de tu tarjeta.
        </Texto>
      </View>

      <View>
        <Casilla
          marcada={casillas.veraz}
          onCambiar={(v) => setCasillas((c) => ({ ...c, veraz: v }))}
          error={erroresCasillas && !casillas.veraz ? "Marca esta casilla para enviar la rifa." : null}
        >
          {`Confirmo que la información y los documentos son verdaderos, y que el premio es nuevo y está a nombre de ${conPunto}`}
        </Casilla>
        <Casilla
          marcada={casillas.reglamento}
          onCambiar={(v) => setCasillas((c) => ({ ...c, reglamento: v }))}
          etiqueta="Acepto el reglamento de la rifa y los términos para rifadores."
          error={erroresCasillas && !casillas.reglamento ? "Marca esta casilla para enviar la rifa." : null}
        >
          <Texto>
            Acepto el{" "}
            <Texto tono="verde" style={{ textDecorationLine: "underline" }} onPress={() => setHoja("reglamento")} accessibilityRole="link">
              reglamento de la rifa
            </Texto>{" "}
            y los{" "}
            <Texto tono="verde" style={{ textDecorationLine: "underline" }} onPress={() => setHoja("terminos")} accessibilityRole="link">
              términos para rifadores
            </Texto>
            .
          </Texto>
        </Casilla>
      </View>

      <LineaIcono icono="fecha" texto={`Al enviarla, usas 1 de tus ${reglas.rifasPorMes} rifas de ${mes}.`} />

      <HojaOpciones
        visible={hoja === "medio"}
        onCerrar={() => setHoja(null)}
        titulo="Elige cómo pagar"
        opciones={MEDIOS_PAGO.map((m) => ({ valor: m.valor, texto: m.valor, detalle: m.detalle }))}
        elegida={f5.medioPago}
        onElegir={(o) => {
          cambiarF5({ medioPago: o.valor });
          setHoja(null);
        }}
        pie={
          <Texto nivel="pie" tono="secundario">
            Todos los medios los procesa la pasarela de pagos.
          </Texto>
        }
      />
      <Hoja
        visible={hoja === "reglamento" || hoja === "terminos"}
        onCerrar={() => setHoja(null)}
        titulo={hoja === "terminos" ? "Términos para rifadores" : "Reglamento de la rifa"}
        accion={<Boton texto="Cerrar" variante="secundario" bloque onPress={() => setHoja(null)} />}
      >
        <Texto>
          {hoja === "terminos"
            ? "Texto de los términos para rifadores (marcador). Lo publica Clover antes de abrir las ventas."
            : `Reglamento de «${p.nombre ?? "tu rifa"}» (marcador): premio, cantidad y precio de los boletos, lotería, fecha del sorteo y regla del ganador, tal como los ves en este resumen.`}
        </Texto>
      </Hoja>

      <HojaPasarela
        visible={fase === "pasarela"}
        total={pago.total}
        medio={f5.medioPago}
        titular={nombreRifador}
        onCerrar={() => {
          setFase("resumen");
          aviso.mostrar("No completaste el pago. Tu rifa sigue guardada como borrador.");
        }}
        onResultado={(r) => void confirmar(r)}
      />
      <Pagando visible={fase === "pagando"} onAtras={() => aviso.mostrar("Espera a que confirmemos tu pago.")} />
    </MarcoPaso>
  );
}

function ganadorCorto(t: TamanoRifa): string {
  const r = t.regla;
  if (r.tipo === "ultimas-cifras") return r.cifras >= t.cifras ? `Las ${cifrasEnPalabras(r.cifras)} cifras del premio mayor` : `Últimas ${cifrasEnPalabras(r.cifras)} cifras del premio mayor`;
  return `Última cifra de la serie y ${cifrasEnPalabras(r.cifrasNumero)} cifras del número del premio mayor`;
}

function Bloque({ titulo, onEditar, children, conError }: { titulo: string; onEditar: () => void; children: ReactNode; conError?: boolean }) {
  return (
    <View style={[{ gap: espacio[2] }, conError && estilos.bloqueError]}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
          {titulo}
        </Texto>
        <Enlace texto="Editar" etiqueta={`Editar ${titulo.toLowerCase()}`} onPress={onEditar} />
      </View>
      {children}
    </View>
  );
}

function Dato({ etiqueta, valor, texto, vertical }: { etiqueta: string; valor: string; texto?: boolean; vertical?: boolean }) {
  if (vertical) {
    return (
      <View style={{ gap: 2 }} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
        <Texto nivel="pie" tono="secundario">
          {etiqueta}
        </Texto>
        <Texto mono={!texto}>{valor}</Texto>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: espacio[3] }} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
      <Texto tono="secundario" style={{ flex: 1 }}>
        {etiqueta}
      </Texto>
      <Texto mono={!texto}>{valor}</Texto>
    </View>
  );
}

function AvisoNegro({ icono, children }: { icono: "fecha" | "alerta"; children: ReactNode }) {
  return (
    <View style={estilos.avisoNegro} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icono nombre={icono} tamano={20} />
      <View style={{ flex: 1, gap: espacio[2] }}>{children}</View>
    </View>
  );
}

/** Hoja de la pasarela (92 %): cabecera de Clover y cuerpo ajeno. Simulada en el ensayo. */
function HojaPasarela({
  visible,
  total,
  medio,
  titular,
  onCerrar,
  onResultado,
}: {
  visible: boolean;
  total: string;
  medio: MedioPago;
  titular: string;
  onCerrar: () => void;
  onResultado: (r: "aprobado" | "rechazado" | "pendiente") => void;
}) {
  const zona = useSafeAreaInsets();
  const app = medio === "Nequi" || medio === "Daviplata";
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.48)" }}>
        <View style={[estilos.pasarela, { paddingBottom: zona.bottom + espacio[4] }]} accessibilityViewIsModal>
          <View style={estilos.asa} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
            <Icono nombre="candado" tamano={20} />
            <Texto nivel="h3" style={{ flex: 1 }}>
              Pasarela de pagos
            </Texto>
            <BotonIcono icono="cerrar" etiqueta="Cerrar pago" onPress={onCerrar} />
          </View>
          <Texto nivel="pie" tono="secundario">
            Formulario seguro de la pasarela de pagos. Clover no ve estos datos.
          </Texto>
          <View style={estilos.formulario}>
            <Texto tono="secundario">{app ? `Aprueba el pago en tu app de ${medio}.` : "Formulario de la pasarela de pagos"}</Texto>
            <Texto nivel="h2" mono>
              {total}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              {medio} · {titular}
            </Texto>
            <View style={{ gap: espacio[2], alignSelf: "stretch", marginTop: espacio[4] }}>
              <Texto nivel="pie" tono="secundario" centrado>
                Pasarela simulada (entorno de ensayo): elige el resultado.
              </Texto>
              <Boton texto="Simular pago aprobado" variante="secundario" bloque onPress={() => onResultado("aprobado")} />
              <Boton texto="Simular pago pendiente" variante="texto" bloque onPress={() => onResultado("pendiente")} />
              <Boton texto="Simular pago rechazado" variante="texto" bloque onPress={() => onResultado("rechazado")} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** «Confirmando tu pago…»: pantalla negra con el símbolo girando 12° en bucle suave. */
function Pagando({ visible, onAtras }: { visible: boolean; onAtras: () => void }) {
  const [giro] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!visible) return;
    const bucle = Animated.loop(
      Animated.sequence([
        Animated.timing(giro, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(giro, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    bucle.start();
    return () => bucle.stop();
  }, [visible, giro]);
  const rotate = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "12deg"] });
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onAtras}>
      <View style={estilos.pagando} accessibilityLiveRegion="polite" accessibilityLabel="Confirmando tu pago…">
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Logo variante="simbolo" negativo ancho={64} />
        </Animated.View>
        <Texto nivel="h3" tono="sobreTinta" centrado>
          Confirmando tu pago…
        </Texto>
        <Texto nivel="pie" style={{ color: color.neutro[300] }} centrado>
          No cierres la app. Puede tardar unos segundos.
        </Texto>
      </View>
    </Modal>
  );
}

/** Pantalla de éxito: «Tu rifa está en revisión» con el comprobante. Al salir vuelve la barra de pestañas. */
function Enviado({ hoy, hora, medio, total, rifa }: { hoy: string; hora: string; medio: MedioPago; total: string; rifa: Rifa | null }) {
  const zona = useSafeAreaInsets();
  const fecha = `${formatearFecha(hoy)} · ${hora}`;
  // El comprobante real llega con la rifa (API); con datos de ejemplo, el marcador del diseño.
  const comprobante = rifa?.comprobanteDerechos ? `Comprobante N.º ${rifa.comprobanteDerechos}` : COMPROBANTE;
  const ir = () => {
    reiniciarF5();
    router.replace({ pathname: "/rifa/[id]/revision", params: rifa ? { id: rifa.id } : { id: "RF-00142", variante: "en-revision" } });
  };
  return (
    <View style={{ flex: 1, backgroundColor: color.papel, paddingTop: zona.top + espacio[7], paddingBottom: zona.bottom + espacio[3] }}>
      <View style={{ flex: 1, paddingHorizontal: margen, gap: espacio[4] }} accessibilityLiveRegion="polite">
        <View style={estilos.exito}>
          <Icono nombre="check" tamano={32} color={color.tinta} />
        </View>
        <Texto nivel="h2">Tu rifa está en revisión</Texto>
        <Texto tono="secundario">Recibimos tu pago. Revisamos el premio, las evidencias y la póliza, y te avisamos aquí y por correo.</Texto>
        <Tarjeta>
          <Texto nivel="cuerpoFuerte" mono>
            {comprobante}
          </Texto>
          <Dato etiqueta="Valor" valor={total} />
          <Dato etiqueta="Fecha" valor={fecha} />
          <Dato etiqueta="Medio" valor={medio} texto />
        </Tarjeta>
      </View>
      <View style={{ paddingHorizontal: margen, gap: espacio[2] }}>
        <Boton texto="Ver el estado de la revisión" bloque onPress={ir} />
        <Boton
          texto="Descargar comprobante"
          variante="texto"
          bloque
          onPress={() => void Share.share({ message: `${comprobante} · Valor ${total} · Fecha ${fecha} · Medio ${medio}` }).catch(() => undefined)}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  totalFila: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  miniatura: { ...esquina.s, width: 56, height: 56, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  bloqueError: { ...esquina.s, borderWidth: 2, borderColor: claro.error, padding: espacio[3] },
  avisoGris: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: claro.superficie },
  avisoNegro: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], borderWidth: 1, borderColor: color.tinta },
  pasarela: { minHeight: "92%", backgroundColor: color.papel, borderTopLeftRadius: 24, paddingHorizontal: margen, paddingTop: espacio[2], gap: espacio[3] },
  asa: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: color.neutro[300] },
  formulario: { ...esquina.m, flex: 1, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center", padding: espacio[4], gap: espacio[2] },
  pagando: { flex: 1, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center", gap: espacio[4], paddingHorizontal: margen },
  exito: { ...esquina.m, width: 64, height: 64, backgroundColor: color.verdeTrebol, alignItems: "center", justifyContent: "center" },
});
