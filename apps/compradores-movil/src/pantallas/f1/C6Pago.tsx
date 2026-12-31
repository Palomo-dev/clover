/**
 * C6 · Resumen y pago. Temporizador de la reserva, resumen de compra, medio de pago (hoja «Elige cómo pagar»)
 * y la pasarela simulada en una hoja propia (la app nunca ve datos de tarjeta). Aprobado → C7; rechazado o
 * reserva vencida → C8. Cerrar la pasarela no cancela nada: los números siguen reservados y se puede elegir otro medio.
 */
import { cantidad, ErrorDatos, esCombo, frenoDe, lugaresDeError, MEDIOS_PAGO, nivelDe, nombreLugar, pesos, pideUbicacion, reservaPorVencer, segundosRestantes, type FrenoDeCompra, type LugaresDeError, type MedioPago, type Municipio, type Ubicacion } from "@clover/datos-compradores";
import { FRASE_SIN_AUTORIZACION, GrupoOpciones, Opcion } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, View, type ScrollView } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { FormularioPasarela, ROTULO_PASARELA } from "@/adaptadores/pasarela";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useControl } from "@/estado/control";
import {
  Aviso,
  Boton,
  Cabecera,
  CajaIcono,
  Casilla,
  Desplazable,
  Dialogo,
  Dock,
  ErrorCarga,
  Esqueleto,
  Hoja,
  Icono,
  LineaResponsable,
  Pantalla,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  useAtrasAndroid,
  type NombreIcono,
} from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { usePermiso } from "@/permisos/permisos";
import { espacio, margen } from "@/tema";
import { autorizacionDe } from "../comun/rifa";
import { ReservaVence, ResumenPago, ResumenPagoCombo, TarjetaUbicacion } from "../compra2026/pago";
import { PantallaUbicacion, ubicacionConLimite, useConfirmarLugar, type PasoUbicacion } from "../compra2026/ubicacion";
import { PagoTope } from "../control/enCompra";
import { compra } from "./comun/compra";
import { SimboloGirando, useReloj } from "./comun/piezas";
import { Traducida } from "@/idiomas";

const ICONO_MEDIO: Record<MedioPago, NombreIcono> = { pse: "banco", tarjeta: "tarjeta", nequi: "celular", daviplata: "celular" };
const DESCRIPCION: Record<MedioPago, string> = {
  pse: "Débito desde tu cuenta",
  tarjeta: "Débito o crédito",
  nequi: "Apruebas en la app de Nequi",
  daviplata: "Apruebas en la app de Daviplata",
};
const ORDEN_MEDIOS: MedioPago[] = ["nequi", "daviplata", "pse", "tarjeta"];
/** Si la pasarela tarda más que esto en responder, se muestra «Estamos confirmando tu pago». */
const ESPERA_PROCESO_MS = 1500;
const FALTA_DECLARAR = "Confírmalo para pagar.";

export default function C6Pago() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}

function Contenido() {
  const { reserva: reservaId } = useLocalSearchParams<{ reserva: string }>();
  const repo = useRepositorio();
  const ahora = useReloj();
  const carga = useCarga(
    async (r) => {
      const reserva = await r.reserva(reservaId);
      const [{ rifa, rifador }, sesion] = await Promise.all([r.rifa(reserva.rifaId), r.sesion()]);
      /* Se recuerda el último medio usado; si ya compró antes y no hay recuerdo, PSE. */
      const anterior = compra.medio() ?? ((await r.boletos().catch(() => [])).length > 0 ? "pse" : null);
      /* La norma pide el registro antes de la primera compra. En el ejemplo la cuenta ya compró. */
      const registro = r.modo === "api" ? await r.estadoRegistro().catch(() => null) : null;
      /* Se paga en la página de la pasarela, en el navegador del teléfono. */
      const externo = await r.pagoExterno();
      return { reserva, rifa, rifador, sesion, anterior, externo, faltaRegistro: registro !== null && (!registro.completo || registro.requiereConfirmacion) };
    },
    [reservaId],
  );

  const [medioElegido, setMedio] = useState<MedioPago | null>(null);
  const medio = medioElegido ?? (carga.estado === "listo" ? carga.datos.anterior : null);
  const [hojaMedios, setHojaMedios] = useState(false);
  const [pasarela, setPasarela] = useState(false);
  const [salir, setSalir] = useState(false);
  const [borrador, setBorrador] = useState<MedioPago | null>(null);
  const [pagando, setPagando] = useState(false);
  const [enProceso, setEnProceso] = useState(false);
  const { recargar: recargarControl } = useControl();
  const [freno, setFreno] = useState<FrenoDeCompra | null>(null);
  const [errorPasarela, setErrorPasarela] = useState<string | null>(null);
  const permiso = usePermiso("ubicacion");
  const lugar = useConfirmarLugar();
  const [municipio, setMunicipio] = useState<Municipio | null>(null);
  const [pasoUbicacion, setPasoUbicacion] = useState<PasoUbicacion | null>(null);
  /* La ubicación que ya se confirmó en esta compra: es la que va con el pago. */
  const ubicacion = useRef<Ubicacion | null>(null);
  const [declara, setDeclara] = useState(false);
  const [faltaDeclarar, setFaltaDeclarar] = useState(false);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const altoCasilla = useRef(0);
  const anunciado = useRef(false);
  const saliendo = useRef(false);

  const irAFallo = (motivo: "pago" | "vencida", referencia?: string) => {
    if (saliendo.current) return;
    saliendo.current = true;
    setPasarela(false);
    router.replace(`/compra/${reservaId}/fallo?motivo=${motivo}${referencia ? `&referencia=${encodeURIComponent(referencia)}` : ""}`);
  };

  /* La reserva ya venció al llegar. */
  useEffect(() => {
    if (carga.estado === "error" && carga.error instanceof ErrorDatos && carga.error.codigo === "reserva_vencida") irAFallo("vencida");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carga.estado]);

  /* Primero el registro: así nadie llega hasta la pasarela para devolverse. */
  const irARegistro = () => {
    if (saliendo.current) return;
    saliendo.current = true;
    setPasarela(false);
    router.replace(`/compra/${reservaId}/registro`);
  };
  const faltaRegistro = carga.estado === "listo" && carga.datos.faltaRegistro;
  useEffect(() => {
    if (faltaRegistro) irARegistro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faltaRegistro]);

  const lugarRifa = carga.estado === "listo" ? carga.datos.rifa.lugar : undefined;
  const local = lugarRifa !== undefined && lugarRifa.tipo !== "pais";
  /* En una rifa de un lugar, y solo si ya dio el permiso, se dice dónde está. */
  useEffect(() => {
    if (!local || permiso.estado !== "concedido") return;
    let vigente = true;
    ubicacionConLimite(10_000)
      .then((u) => (u ? repo.municipioPorUbicacion(u) : null))
      .then((m) => vigente && setMunicipio(m))
      /* Sin este dato la tarjeta dice que la ubicación está lista; al pagar se vuelve a mirar. */
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [local, permiso.estado, repo]);

  const segundos = carga.estado === "listo" ? segundosRestantes(carga.datos.reserva.vence, ahora) : null;

  /* Se acaba el tiempo (salvo con el pago en proceso: la reserva queda sostenida mientras la pasarela responde). */
  useEffect(() => {
    if (segundos === null) return;
    if (segundos === 0 && !enProceso && !pagando && !freno && pasoUbicacion?.tipo !== "fuera") irAFallo("vencida");
    if (segundos > 0 && reservaPorVencer(segundos) && !anunciado.current) {
      anunciado.current = true;
      AccessibilityInfo.announceForAccessibility("Queda menos de un minuto. Termina el pago ahora. Si el tiempo se acaba, tus números se liberan.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segundos, enProceso, pagando, pasoUbicacion, freno]);

  /* Atrás de Android: con la pasarela abierta la cierra; sin ella, pregunta si sale de la compra. */
  useAtrasAndroid(() => {
    if (pagando) return true;
    if (freno) {
      router.navigate(`/rifa/${carga.estado === "listo" ? carga.datos.rifa.id : ""}`);
      return true;
    }
    if (pasoUbicacion) {
      if (pasoUbicacion.tipo === "fuera") router.navigate(`/rifa/${carga.estado === "listo" ? carga.datos.rifa.id : ""}`);
      else setPasoUbicacion(null);
      return true;
    }
    if (pasarela) setPasarela(false);
    else setSalir(true);
    return true;
  });

  /** Salir libera los números enseguida: otras personas ya pueden elegirlos. */
  const salirDeLaCompra = async () => {
    setSalir(false);
    saliendo.current = true;
    await repo.liberarReserva(reservaId).catch(() => undefined);
    compra.setEnCurso(null);
    volverAtras();
  };

  /** La rifa no se vende donde está la persona: se sueltan los números y no se cobra. */
  const soltarPorLugar = async (lugares: LugaresDeError) => {
    setPasoUbicacion({ tipo: "fuera", lugares });
    compra.setEnCurso(null);
    await repo.liberarReserva(reservaId).catch(() => undefined);
  };

  /** Mira dónde está antes de abrir la pasarela. Pide el permiso: solo se llama desde un botón que lo dice. */
  const mirarLugar = async (): Promise<boolean> => {
    const r = await lugar.confirmar(lugarRifa);
    if (!r.sigue) {
      if (r.paso.tipo === "fuera") await soltarPorLugar(r.paso.lugares);
      else setPasoUbicacion(r.paso);
      return false;
    }
    ubicacion.current = r.ubicacion ?? null;
    setPasoUbicacion(null);
    return true;
  };

  const externo = carga.estado === "listo" && carga.datos.externo;
  const pasarAPagar = () => (externo ? void pagar(false) : setPasarela(true));

  const abrirPago = async () => {
    setErrorPasarela(null);
    if (combo && !declara) {
      /* «Pagar» está fijo abajo y la casilla puede estar fuera de la pantalla: se lleva a la persona hasta ella. */
      setFaltaDeclarar(true);
      lista.current?.scrollTo({ y: Math.max(0, altoCasilla.current - espacio[6]), animated: true });
      AccessibilityInfo.announceForAccessibility(FALTA_DECLARAR);
      return;
    }
    if (local) {
      if (permiso.estado !== "concedido") return setPasoUbicacion({ tipo: permiso.estado === "bloqueado" ? "no" : "confirma" });
      if (!(await mirarLugar())) return;
    }
    pasarAPagar();
  };

  const pagar = async (rechaza: boolean) => {
    if (!medio || carga.estado !== "listo") return;
    setPagando(true);
    setErrorPasarela(null);
    const espera = setTimeout(() => {
      setPasarela(false);
      setEnProceso(true);
    }, ESPERA_PROCESO_MS);
    try {
      /* La ubicación va solo si ya dio el permiso; en una rifa de un lugar es la que se acaba de confirmar. */
      const donde = ubicacion.current ?? (permiso.estado === "concedido" ? await ubicacionConLimite(3000) : null);
      const resultado = await repo.pagar(reservaId, medio, { ...(donde ? { ubicacion: donde } : {}), ...(rechaza ? { simularRechazo: true } : {}) });
      clearTimeout(espera);
      /* Volvió a intentar y ya respondió el otro intento. */
      if (saliendo.current) return;
      compra.setMedio(medio);
      if (resultado.estado === "aprobado") {
        compra.registrarPago(reservaId, medio, new Date().toISOString(), resultado.referencia);
        saliendo.current = true;
        setPasarela(false);
        void recargarControl();
        router.replace(`/compra/${reservaId}/boleto`);
      } else {
        if (resultado.estado === "rechazado") irAFallo("pago", resultado.referencia);
        else irAFallo("vencida");
      }
    } catch (e) {
      clearTimeout(espera);
      if (saliendo.current) return;
      setPasarela(false);
      setEnProceso(false);
      const lugares = lugaresDeError(e);
      const porControl = frenoDe(e);
      if (porControl) {
        /* No se cobró: los números quedan libres y se dice por qué. */
        setFreno(porControl);
        compra.setEnCurso(null);
        await repo.liberarReserva(reservaId).catch(() => undefined);
        void recargarControl();
      } else if (lugares) await soltarPorLugar(lugares);
      else if (pideUbicacion(e)) setPasoUbicacion({ tipo: permiso.estado === "negado" || permiso.estado === "bloqueado" ? "no" : "confirma" });
      else if (e instanceof ErrorDatos && e.codigo === "reserva_vencida") irAFallo("vencida");
      else if (e instanceof ErrorDatos && (e.codigo === "registro_incompleto" || e.codigo === "registro_por_actualizar")) irARegistro();
      /* Ventas en pausa…: se dice la razón. */ else if (e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message) setErrorPasarela(e.message);
      else setErrorPasarela("No pudimos abrir la pasarela de pagos. Inténtalo de nuevo.");
    } finally {
      setPagando(false);
    }
  };

  if (enProceso) {
    return (
      <Pantalla testID="c6">
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: margen, gap: espacio[5] }} accessibilityLiveRegion="polite">
          <SimboloGirando tamano={72} />
          <TituloGrande detalle="Puede tardar unos minutos. Apenas confirme, te mostramos tu boleto.">Estamos confirmando tu pago</TituloGrande>
          <Texto nivel="pie" tono="2">
            Tus números siguen reservados. Si cierras esta pantalla, te avisamos y el boleto aparece en Boletos.
          </Texto>
          {externo ? (
            <Boton
              variante="secundario"
              onPress={() => {
                setEnProceso(false);
                setPagando(false);
              }}
            >
              Volver a intentar
            </Boton>
          ) : null}
        </View>
      </Pantalla>
    );
  }

  const datos = carga.estado === "listo" ? carga.datos : null;
  const combo = datos !== null && esCombo(datos.rifa);
  const total = datos ? pesos(datos.reserva.total, datos.reserva.moneda) : "";
  const abrirMedios = () => {
    setBorrador(medio);
    setHojaMedios(true);
  };

  if (freno && datos) return <PagoTope freno={freno} total={datos.reserva.total} rifaId={datos.rifa.id} />;
  if (pasoUbicacion && datos)
    return (
      <PantallaUbicacion
        paso={pasoUbicacion}
        lugar={lugarRifa}
        rifaId={datos.rifa.id}
        segundos={segundos}
        mirando={lugar.mirando}
        onUsar={() => void mirarLugar().then((sigue) => sigue && medio && pasarAPagar())}
        onCerrar={() => setPasoUbicacion(null)}
      />
    );

  return (
    <Pantalla sinZonaInferior testID="c6">
      <Cabecera titulo={combo ? "Revisa y paga" : "Resumen y pago"} onAtras={() => (datos ? setSalir(true) : volverAtras())} />
      {carga.estado === "error" ? (
        <ErrorCarga onReintentar={carga.reintentar} />
      ) : !datos || segundos === null || faltaRegistro ? (
        <VistaConEtiqueta style={{ padding: margen, gap: espacio[4] }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando tu reserva">
          <Esqueleto alto={56} />
          <Esqueleto alto={220} />
          <Esqueleto alto={76} />
        </VistaConEtiqueta>
      ) : (
        <>
          <Desplazable ref={lista} contentContainerStyle={{ gap: espacio[4] }}>
            <ReservaVence segundos={segundos} cuantos={datos.reserva.numeros.length} />
            {combo ? <ResumenPagoCombo rifa={datos.rifa} rifador={datos.rifador.nombre} reserva={datos.reserva} /> : <ResumenPago rifa={datos.rifa} reserva={datos.reserva} />}
            {datos.sesion ? (
              <Texto nivel="pie" tono="2">{`A nombre de ${datos.sesion.nombre} ${datos.sesion.apellido} · C.C. *${datos.sesion.documentoTerminaEn}`}</Texto>
            ) : null}

            <Seccion titulo={combo ? "Medio de pago" : "¿Cómo pagas?"} style={{ marginTop: espacio[4] }}>
              <FilaMedio medio={medio} onPress={abrirMedios} />
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                <Icono nombre="candado" tamano={16} />
                <Texto nivel="datoPie" tono="2" style={{ flex: 1 }}>
                  El pago lo procesa la pasarela. Clover no ve los datos de tu tarjeta ni de tu cuenta.
                </Texto>
              </View>
            </Seccion>

            {local ? <TarjetaUbicacion permiso={permiso.estado} lugar={lugarRifa} municipio={municipio} mirando={lugar.mirando} onUsar={() => void mirarLugar()} /> : null}
            {combo ? (
              <View onLayout={(ev) => (altoCasilla.current = ev.nativeEvent.layout.y)}>
                <Casilla
                  marcada={declara}
                  onCambio={(v) => {
                    setDeclara(v);
                    setFaltaDeclarar(false);
                  }}
                  error={faltaDeclarar ? FALTA_DECLARAR : undefined}
                >
                  {`Estoy en ${lugarRifa ? nombreLugar(lugarRifa) : "Colombia"} y tengo más de 18 años.`}
                </Casilla>
              </View>
            ) : null}
            {errorPasarela ? <Aviso tono="alerta">{errorPasarela}</Aviso> : null}
            {nivelDe(datos.rifa) === "verificada" ? <Aviso icono="verificado">{`Verificada por Clover. ${FRASE_SIN_AUTORIZACION}`}</Aviso> : <Aviso icono="autorizacion">{["5 garantías · Autorizada", autorizacionDe(datos.rifa)].filter(Boolean).join(", ")}</Aviso>}
            <Texto nivel="pie" tono="2" alineacion="center" onPress={() => router.push(`/rifa/${datos.rifa.id}`)}>
              Al pagar aceptas el{" "}
              <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
                reglamento
              </Texto>{" "}
              de esta rifa.
            </Texto>
            <LineaResponsable />
          </Desplazable>

          <Dock total={combo && medio ? total : undefined} detalle={combo ? cantidad(datos.reserva.numeros.length, "boleto") : undefined}>
            {medio ? (
              <Boton variante="compra" bloque={!combo} cargando={lugar.mirando} onPress={() => void abrirPago()} dato={combo ? undefined : total} etiqueta={`Pagar ${total}`}>
                Pagar
              </Boton>
            ) : (
              <Boton onPress={abrirMedios}>Elige cómo pagar</Boton>
            )}
          </Dock>
        </>
      )}

      <Hoja
        visible={hojaMedios}
        onCerrar={() => setHojaMedios(false)}
        titulo="¿Cómo pagas?"
        acciones={
          <Boton
            bloque
            deshabilitado={!borrador}
            onPress={() => {
              if (!borrador) return;
              setMedio(borrador);
              compra.setMedio(borrador);
              setHojaMedios(false);
            }}
          >
            {borrador ? `Usar ${MEDIOS_PAGO[borrador]}` : "Elige uno"}
          </Boton>
        }
      >
        <GrupoOpciones etiqueta="Medio de pago">
          {ORDEN_MEDIOS.map((m) => (
            <Opcion key={m} seleccionada={borrador === m} alElegir={() => setBorrador(m)} descripcion={DESCRIPCION[m]}>
              {MEDIOS_PAGO[m]}
            </Opcion>
          ))}
        </GrupoOpciones>
      </Hoja>

      <Hoja
        visible={pasarela}
        onCerrar={() => {
          if (!pagando) setPasarela(false);
        }}
        titulo={ROTULO_PASARELA}
        bloqueada={pagando}
      >
        {medio ? <FormularioPasarela medio={medio} total={total} pagando={pagando} onPagar={(rechaza) => void pagar(rechaza)} /> : null}
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Salir de la compra?"
        texto="Tus números se liberan y otras personas podrán elegirlos."
        confirmar={{ texto: "Seguir comprando", onPress: () => setSalir(false) }}
        cancelar={{ texto: "Salir", onPress: () => void salirDeLaCompra() }}
      />
    </Pantalla>
  );
}

/** El medio elegido con «Cambiar»; sin medio, invita a elegirlo. */
function FilaMedio({ medio, onPress }: { medio: MedioPago | null; onPress: () => void }) {
  return (
    <Tarjeta onPress={onPress} etiqueta={medio ? `Medio de pago: ${MEDIOS_PAGO[medio]}. Cambiar` : "Elige un medio de pago"}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <CajaIcono icono={medio ? ICONO_MEDIO[medio] : "tarjeta"} />
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{medio ? MEDIOS_PAGO[medio] : "Elige un medio de pago"}</Texto>
          {medio ? (
            <Texto nivel="pie" tono="2">
              {DESCRIPCION[medio]}
            </Texto>
          ) : null}
        </View>
        {medio ? (
          <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
            Cambiar
          </Texto>
        ) : (
          <Icono nombre="adelante" tamano={20} />
        )}
      </View>
    </Tarjeta>
  );
}
