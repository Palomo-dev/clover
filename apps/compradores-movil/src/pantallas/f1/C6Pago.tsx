/**
 * C6 · Resumen y pago. Temporizador de la reserva, resumen de compra, medio de pago (hoja «Elige cómo pagar»)
 * y la pasarela simulada en una hoja propia (la app nunca ve datos de tarjeta). Aprobado → C7; rechazado o
 * reserva vencida → C8. Con la pasarela abierta, cerrar o atrás de Android preguntan «¿Cancelar el pago?».
 */
import { ErrorDatos, fechaHora, MEDIOS_PAGO, nombreLoteria, pesos, reservaPorVencer, segundosRestantes, type MedioPago } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { FormularioPasarela, ROTULO_PASARELA } from "@/adaptadores/pasarela";
import { configuracion } from "@/config";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Aviso,
  Boton,
  Cabecera,
  Desplazable,
  Dialogo,
  Esqueleto,
  Estado,
  Hoja,
  Icono,
  LineaResponsable,
  Pantalla,
  PieFijo,
  Texto,
  useAtrasAndroid,
  useTema,
} from "@/locales";
import { color, esquina, espacio, fuente } from "@/tema";
import { compra } from "./comun/compra";
import { ChipNumero, SimboloGirando, TemporizadorCompleto, useReloj } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

const DESCRIPCION: Record<MedioPago, string> = {
  pse: "Débito desde tu cuenta bancaria",
  tarjeta: "Pagas con los datos de tu tarjeta",
  nequi: "Apruebas el pago en la app de Nequi",
  daviplata: "Apruebas el pago en la app de Daviplata",
};
const ORDEN_MEDIOS: MedioPago[] = ["pse", "tarjeta", "nequi", "daviplata"];
/** Si la pasarela tarda más que esto en responder, se muestra «Estamos confirmando tu pago». */
const ESPERA_PROCESO_MS = 1500;

export default function C6Pago() {
  const { reserva: reservaId } = useLocalSearchParams<{ reserva: string }>();
  const repo = useRepositorio();
  const ahora = useReloj();
  const carga = useCarga(
    async (r) => {
      const reserva = await r.reserva(reservaId);
      const [{ rifa, rifador }, sesion] = await Promise.all([r.rifa(reserva.rifaId), r.sesion()]);
      /* Se recuerda el último medio usado; si ya compró antes y no hay recuerdo, PSE. */
      const anterior = compra.medio() ?? ((await r.boletos().catch(() => [])).length > 0 ? "pse" : null);
      return { reserva, rifa, rifador, sesion, anterior };
    },
    [reservaId],
  );

  const [medioElegido, setMedio] = useState<MedioPago | null>(null);
  const medio = medioElegido ?? (carga.estado === "listo" ? carga.datos.anterior : null);
  const [hojaMedios, setHojaMedios] = useState(false);
  const [pasarela, setPasarela] = useState(false);
  const [cancelar, setCancelar] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [enProceso, setEnProceso] = useState(false);
  const [errorPasarela, setErrorPasarela] = useState(false);
  const anunciado = useRef(false);
  const saliendo = useRef(false);

  const irAFallo = (motivo: "pago" | "vencida") => {
    if (saliendo.current) return;
    saliendo.current = true;
    setPasarela(false);
    router.replace(`/compra/${reservaId}/fallo?motivo=${motivo}`);
  };

  /* La reserva ya venció al llegar. */
  useEffect(() => {
    if (carga.estado === "error" && carga.error instanceof ErrorDatos && carga.error.codigo === "reserva_vencida") irAFallo("vencida");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carga.estado]);

  const segundos = carga.estado === "listo" ? segundosRestantes(carga.datos.reserva.vence, ahora) : null;

  /* Se acaba el tiempo (salvo con el pago en proceso: la reserva queda sostenida mientras la pasarela responde). */
  useEffect(() => {
    if (segundos === null) return;
    if (segundos === 0 && !enProceso && !pagando) irAFallo("vencida");
    if (segundos > 0 && reservaPorVencer(segundos) && !anunciado.current) {
      anunciado.current = true;
      AccessibilityInfo.announceForAccessibility("Queda menos de un minuto. Termina el pago ahora. Si el tiempo se acaba, tus números se liberan.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segundos, enProceso, pagando]);

  /* Atrás de Android con la pasarela abierta: pregunta antes de cancelar. */
  useAtrasAndroid(() => {
    if (pagando) return true;
    setCancelar(true);
    return true;
  }, pasarela);

  const pagar = async () => {
    if (!medio || carga.estado !== "listo") return;
    setPagando(true);
    setErrorPasarela(false);
    const espera = setTimeout(() => {
      setPasarela(false);
      setEnProceso(true);
    }, ESPERA_PROCESO_MS);
    try {
      const resultado = await repo.pagar(reservaId, medio);
      clearTimeout(espera);
      compra.setMedio(medio);
      if (resultado.estado === "aprobado") {
        compra.registrarPago(reservaId, medio, new Date().toISOString());
        saliendo.current = true;
        setPasarela(false);
        router.replace(`/compra/${reservaId}/boleto`);
      } else {
        irAFallo(resultado.estado === "rechazado" ? "pago" : "vencida");
      }
    } catch {
      clearTimeout(espera);
      setPasarela(false);
      setEnProceso(false);
      setErrorPasarela(true);
    } finally {
      setPagando(false);
    }
  };

  if (enProceso) {
    return (
      <Pantalla testID="c6">
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: espacio[6], gap: espacio[4] }} accessibilityLiveRegion="polite">
          <SimboloGirando />
          <Texto nivel="h3" accessibilityRole="header">
            Estamos confirmando tu pago
          </Texto>
          <Texto>Puede tardar unos minutos. Tus números siguen reservados mientras tanto. Si cierras esta pantalla, te avisamos y el boleto aparece en Boletos.</Texto>
        </View>
      </Pantalla>
    );
  }

  const datos = carga.estado === "listo" ? carga.datos : null;
  const total = datos ? pesos(datos.reserva.total) : "";

  return (
    <Pantalla sinZonaInferior testID="c6">
      <Cabecera titulo="Resumen y pago" onAtras={() => volverAtras()} />
      {carga.estado === "error" ? (
        <Estado
          icono="alerta"
          titulo="No pudimos cargar tu reserva"
          texto="Revisa tu conexión e inténtalo de nuevo."
          accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
        />
      ) : !datos || segundos === null ? (
        <View style={{ padding: espacio[4], gap: espacio[4] }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando tu reserva">
          <Esqueleto alto={120} style={esquina.m} />
          <Esqueleto alto={280} style={esquina.m} />
          <Esqueleto alto={64} style={esquina.m} />
        </View>
      ) : (
        <>
          <Desplazable contentContainerStyle={{ gap: espacio[4], paddingTop: espacio[1] }}>
            <TemporizadorCompleto segundos={segundos} />

            <ResumenCompra>
              <View style={{ gap: 2 }}>
                <Texto nivel="h3">{datos.rifa.nombre}</Texto>
                <Texto nivel="pie" tono="2">
                  {datos.rifador.nombre}
                </Texto>
              </View>
              <View style={{ gap: espacio[2] }}>
                <FilaResumen rotulo="Sorteo" valor={fechaHora(datos.rifa.fechaSorteo)} />
                <FilaResumen rotulo="Lotería" valor={nombreLoteria(datos.rifa.loteria)} />
                <FilaResumen rotulo="Tus números">
                  <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: espacio[1], flexShrink: 1 }}>
                    {datos.reserva.numeros.map((n) => (
                      <ChipNumero key={n} numero={n} />
                    ))}
                  </View>
                </FilaResumen>
                <FilaResumen rotulo="Precio por boleto" valor={pesos(datos.rifa.precioBoleto)} />
                <FilaResumen rotulo="Cantidad" valor={String(datos.reserva.numeros.length)} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: color.neutro[100], paddingTop: espacio[3] }} accessible accessibilityLabel={`Total: ${total}`}>
                <Texto nivel="cuerpoFuerte">Total</Texto>
                <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25 }}>{total}</Texto>
              </View>
              {datos.sesion ? (
                <Texto nivel="pie" tono="2">{`El boleto queda a nombre de ${datos.sesion.nombre} ${datos.sesion.apellido} · C.C. terminada en ${datos.sesion.documentoTerminaEn}.`}</Texto>
              ) : null}
            </ResumenCompra>

            {configuracion.ensayo ? <Aviso>Estás en ensayo. Usa los datos de prueba de la pasarela: no se cobra nada.</Aviso> : null}

            <View style={{ gap: espacio[3] }}>
              <Texto nivel="h3" accessibilityRole="header">
                Medio de pago
              </Texto>
              <FilaMedio medio={medio} onPress={() => setHojaMedios(true)} />
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                <Icono nombre="candado" tamano={16} />
                <Texto nivel="pie" tono="2" style={{ flex: 1 }}>
                  El pago lo procesa la pasarela de pagos. Clover no ve los datos de tu tarjeta ni de tu cuenta.
                </Texto>
              </View>
            </View>
          </Desplazable>

          <PieFijo>
            {errorPasarela ? <Aviso tono="alerta">No pudimos abrir la pasarela de pagos. Inténtalo de nuevo.</Aviso> : null}
            {medio ? (
              <Texto nivel="pie" tono="2" alineacion="center">
                Al pagar aceptas el <Texto nivel="pie" tono="verde" style={{ textDecorationLine: "underline" }}>reglamento</Texto> de esta rifa.
              </Texto>
            ) : (
              <Texto nivel="pie" tono="2" alineacion="center">
                Elige un medio de pago para continuar.
              </Texto>
            )}
            <View>
              <Boton variante="compra" bloque deshabilitado={!medio} onPress={() => setPasarela(true)} dato={total} style={{ minHeight: 52 }}>
                Pagar
              </Boton>
              {medio ? null : (
                /* Tocar el botón deshabilitado abre la hoja de medios. */
                <Pressable
                  onPress={() => setHojaMedios(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Pagar ${total}. Primero elige un medio de pago`}
                  style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
                />
              )}
            </View>
            <LineaResponsable />
          </PieFijo>
        </>
      )}

      <Hoja visible={hojaMedios} onCerrar={() => setHojaMedios(false)} titulo="Elige cómo pagar">
        <View accessibilityRole="radiogroup" style={{ gap: espacio[2] }}>
          {ORDEN_MEDIOS.map((m) => (
            <OpcionMedio
              key={m}
              medio={m}
              elegido={medio === m}
              onPress={() => {
                setMedio(m);
                compra.setMedio(m);
                setHojaMedios(false);
              }}
            />
          ))}
        </View>
      </Hoja>

      <Hoja visible={pasarela} onCerrar={() => {
          if (!pagando) setCancelar(true);
        }} titulo={ROTULO_PASARELA} bloqueada={pagando}>
        {medio ? <FormularioPasarela medio={medio} total={total} pagando={pagando} onPagar={() => void pagar()} /> : null}
        <Dialogo
          visible={cancelar}
          titulo="¿Cancelar el pago?"
          texto="Tus números siguen reservados hasta que se acabe el tiempo."
          confirmar={{ texto: "Seguir pagando", onPress: () => setCancelar(false) }}
          cancelar={{
            texto: "Cancelar el pago",
            onPress: () => {
              setCancelar(false);
              setPasarela(false);
            },
          }}
        />
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas ---------- */

/** Resumen de compra (nuevo): tarjeta con borde gris 200 y esquina ganadora. */
function ResumenCompra({ children }: { children: ReactNode }) {
  return <View style={{ borderWidth: 1, borderColor: color.neutro[200], padding: espacio[4], gap: espacio[4], ...esquina.m }}>{children}</View>;
}

function FilaResumen({ rotulo, valor, children }: { rotulo: string; valor?: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], minHeight: 28 }} accessible={valor !== undefined} accessibilityLabel={valor !== undefined ? `${rotulo}: ${valor}` : undefined}>
      <Texto tono="2">{rotulo}</Texto>
      {valor !== undefined ? <Texto nivel="dato">{valor}</Texto> : children}
    </View>
  );
}

/** Fila de medio de pago (nuevo), versión elegida con «Cambiar»; sin medio, «Elige un medio de pago». */
function FilaMedio({ medio, onPress }: { medio: MedioPago | null; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={medio ? `Medio de pago: ${MEDIOS_PAGO[medio]}. Cambiar` : "Elige un medio de pago"}
      style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: espacio[3], paddingHorizontal: espacio[4], borderWidth: 1, borderColor: tema.linea, ...esquina.m }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{medio ? MEDIOS_PAGO[medio] : "Elige un medio de pago"}</Texto>
        {medio ? (
          <Texto nivel="pie" tono="2">
            {DESCRIPCION[medio]}
          </Texto>
        ) : null}
      </View>
      {medio ? (
        <Texto nivel="cuerpoFuerte" style={{ textDecorationLine: "underline" }}>
          Cambiar
        </Texto>
      ) : (
        <Icono nombre="adelante" tamano={20} />
      )}
    </Pressable>
  );
}

/** Fila de medio de pago en la hoja: una sola elección; elegido con borde de 2 px y círculo relleno. */
function OpcionMedio({ medio, elegido, onPress }: { medio: MedioPago; elegido: boolean; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegido, selected: elegido }}
      accessibilityLabel={`${MEDIOS_PAGO[medio]}, ${DESCRIPCION[medio]}`}
      style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: espacio[3], paddingHorizontal: espacio[4], borderWidth: elegido ? 2 : 1, borderColor: elegido ? tema.texto : tema.linea, ...esquina.m }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: elegido ? tema.texto : color.neutro[400], alignItems: "center", justifyContent: "center" }}>
        {elegido ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tema.texto }} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{MEDIOS_PAGO[medio]}</Texto>
        <Texto nivel="pie" tono="2">
          {DESCRIPCION[medio]}
        </Texto>
      </View>
    </Pressable>
  );
}
