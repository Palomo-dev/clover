/** Un límite que ya rige: cuánto queda y cómo cambiarlo. `Confirmar` es la pregunta del día 7. */
import { diaLargo, enDias, fecha, fechaCorta, limiteDe, losOtros, PERIODO, PERIODOS, pesos, ultimoDia, type TuControl } from "@clover/datos-compradores";
import { CifraMonumental } from "@clover/ui-movil";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Dialogo, Fila, Grupo, Seccion, Tarjeta, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Aparte, Centrado, MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { pegarPesos } from "../cuenta/textos";
import { BarraGasto, conControl, llevas, RUTA, SiFalla, useAccion } from "./piezas";

function useLimite(control: TuControl) {
  const { periodo } = useLocalSearchParams<{ periodo: string }>();
  return limiteDe(control, PERIODOS.find((p) => p === periodo) ?? "mes");
}

function Detalle({ control }: { control: TuControl }) {
  const l = useLimite(control);
  const repo = useRepositorio();
  const { avisar } = useApp();
  const [quitando, setQuitando] = useState(false);
  const { ocupado, fallo, hacer } = useAccion();
  if (!l) return <Redirect href={RUTA} />;
  const { nombre } = PERIODO[l.periodo];
  const { esperaSubirDias: espera } = control.opciones;
  const enEspera = `En ${espera} días, si lo confirmas`;
  const obligatorio = l.obligatorioHasta !== undefined;
  const dia = fechaCorta(enDias(new Date(), espera));
  const ir = (modo: "bajar" | "subir") => () => router.push(`${RUTA}/limite?periodo=${l.periodo}&modo=${modo}`);
  const quitar = async () => {
    const r = await hacer(() => repo.quitarLimite(l.periodo));
    if (!r) return;
    setQuitando(false);
    avisar(`Sigue rigiendo. El ${dia} te preguntamos si aún lo quieres quitar.`);
    router.navigate(RUTA);
  };
  return (
    <MarcoCuenta
      titulo={`Límite por ${nombre}`}
      respaldo={RUTA}
      testID="limite-detalle"
      capas={
        <Dialogo
          visible={quitando}
          titulo={`¿Quitar el límite por ${nombre}?`}
          texto={[`Sigue rigiendo ${espera} días más. El ${dia} te preguntamos si aún lo quieres quitar.`, losOtros(control, l.periodo)].filter(Boolean).join(" ")}
          confirmar={{ texto: "Pedir que lo quiten", onPress: () => void (ocupado ? null : quitar()) }}
          cancelar={{ texto: "Dejarlo", onPress: () => setQuitando(false) }}
        >
          <SiFalla>{fallo}</SiFalla>
        </Dialogo>
      }
    >
      <CifraMonumental etiqueta="Tu límite" valor={pegarPesos(pesos(l.valor, l.moneda))} />
      <Tarjeta style={{ gap: espacio[3] }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3] }}>
          <Texto nivel="cuerpoFuerte">{pegarPesos(llevas(l).split(" de ")[0] ?? "")}</Texto>
          <Texto nivel="cuerpoFuerte">{`${l.porcentaje} %`}</Texto>
        </View>
        <BarraGasto porcentaje={l.porcentaje} etiqueta={llevas(l)} />
        <Texto nivel="pie" tono="2">
          {pegarPesos(`Te quedan ${pesos(l.queda, l.moneda)} hasta ${l.periodo === "dia" ? "la medianoche" : `el ${ultimoDia(l)}`}.`)}
        </Texto>
      </Tarjeta>
      {l.cambio ? (
        <Grupo>
          <Fila
            icono="reloj"
            titulo={pegarPesos(l.cambio.quitar ? "Pediste quitarlo" : `Pediste subirlo a ${pesos(l.cambio.valor ?? 0, l.moneda)}`)}
            detalle={l.cambio.sePuedeConfirmar ? `Tienes hasta el ${fechaCorta(l.cambio.confirmarHasta)} para responder` : `Confírmalo el ${fechaCorta(l.cambio.confirmarDesde)}`}
            onPress={() => (l.cambio?.sePuedeConfirmar ? router.push(`${RUTA}/limite/${l.periodo}/confirmar`) : router.navigate(RUTA))}
            linea={false}
          />
        </Grupo>
      ) : null}
      {obligatorio ? <NotaIcono icono="info" menta>{`Es obligatorio hasta el ${diaLargo(l.obligatorioHasta ?? "")}. Bajarlo sí se puede.`}</NotaIcono> : null}
      <Seccion titulo="Cambiarlo">
        <Grupo>
          <Fila icono="abajo" titulo="Bajarlo" detalle="Rige de una vez" onPress={ir("bajar")} linea={!obligatorio && !l.cambio} />
          {obligatorio || l.cambio ? null : (
            <>
              <Fila icono="mas" titulo="Subirlo" detalle={enEspera} onPress={ir("subir")} />
              <Fila icono="eliminar" titulo="Quitarlo" detalle={enEspera} onPress={() => setQuitando(true)} linea={false} />
            </>
          )}
        </Grupo>
      </Seccion>
      <Aparte>{`Lo pusiste el ${fecha(l.desde)}.`}</Aparte>
    </MarcoCuenta>
  );
}
export default conControl(Detalle, "Tu límite");

/** Pasaron los días de espera: ¿todavía lo quiere? Dejarlo como está va primero. */
function Pregunta({ control }: { control: TuControl }) {
  const l = useLimite(control);
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { ocupado, fallo, hacer } = useAccion();
  const [cual, setCual] = useState<"dejar" | "cambiar" | null>(null);
  const [visto] = useState(l);
  const x = l?.cambio ? l : visto;
  const c = x?.cambio;
  if (!x || !c || !c.sePuedeConfirmar) return <Redirect href={RUTA} />;
  const valor = pesos(x.valor, x.moneda);
  const nuevo = pesos(c.valor ?? 0, x.moneda);
  const { nombre } = PERIODO[x.periodo];
  const responder = async (que: "dejar" | "cambiar") => {
    setCual(que);
    const r = await hacer(() => (que === "dejar" ? repo.cancelarCambioLimite(x.periodo) : repo.confirmarCambioLimite(x.periodo)));
    if (!r) return;
    avisar(que === "dejar" ? `Tu límite sigue en ${valor} por ${nombre}` : c.quitar ? `Ya no tienes límite por ${nombre}` : `Tu límite por ${nombre} es de ${nuevo}`);
    router.navigate(RUTA);
  };
  const gasto = `En el último mes gastaste ${pesos(control.ultimoMes, control.moneda)}.`;
  return (
    <MarcoCuenta centrada respaldo={RUTA} testID="limite-confirmar">
      <Centrado
        icono="reloj"
        titulo={c.quitar ? "¿Todavía quieres quitarlo?" : "¿Todavía quieres subirlo?"}
        texto={c.quitar ? `Es de ${valor} por ${nombre}. ${gasto}` : `Pasaría de ${valor} a ${nuevo} por ${nombre}. ${gasto}`}
        acciones={[
          { texto: pegarPesos(`Dejarlo en ${valor}`), cargando: ocupado && cual === "dejar", onPress: () => void responder("dejar") },
          { texto: pegarPesos(c.quitar ? "Quitarlo" : `Subirlo a ${nuevo}`), cargando: ocupado && cual === "cambiar", onPress: () => void responder("cambiar") },
        ]}
      />
      <SiFalla>{fallo}</SiFalla>
      <Aparte>{`Tienes hasta el ${fecha(c.confirmarHasta)}. Si no respondes, queda como está.`}</Aparte>
    </MarcoCuenta>
  );
}
export const Confirmar = conControl(Pregunta, "Tu límite");
