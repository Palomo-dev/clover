/** «¿Quién paga los gastos?» de un combo: el impuesto, la escritura y los traspasos. Variantes: rifador, ganador, error. */
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { deLos, formatearPesos } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { Boton, Cargando, Etiqueta, Fila, Icono, Lista, Tarjeta, Texto } from "@/locales";
import { color, espacio } from "@/tema";
import { Encabezado, ErrorCampo, MarcoPaso, sinCortar } from "@/flujos/f5/componentes";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { comboEjemplo } from "@/flujos/combo/ejemplo";
import { OpcionRadio } from "@/flujos/combo/piezas";

type Quien = "rifador" | "ganador";
const FALTA = "Elige quién paga los gastos.";
const OPCIONES: { valor: Quien; titulo: string; detalle: string }[] = [
  { valor: "rifador", titulo: "Los pago yo", detalle: "Quien gana recibe todo sin poner un peso" },
  { valor: "ganador", titulo: "Los paga quien gane", detalle: "Se lo contamos antes de comprar" },
];

export default function Gastos() {
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, cambiar, guardar, enCombo, guardando } = useBorrador();
  const [elegido, setElegido] = useState<Quien | null>(variante === "rifador" || variante === "ganador" ? variante : null);
  const [error, setError] = useState<string | null>(variante === "error" ? FALTA : null);
  useSembrar(variante, ({ ejemplo }) => ejemplo(comboEjemplo()));

  if (!borrador || !reglas || (variante && !borrador.combo)) {
    return (
      <MarcoPaso paso="numeros" nombrePaso="Gastos">
        <Cargando />
      </MarcoPaso>
    );
  }
  const plan = borrador.combo;
  // Con un solo premio este paso no existe.
  if (!plan) return <Redirect href="/crear-rifa/numeros" />;

  const guardado = plan.gastos?.quienPaga ?? null;
  const quien = elegido ?? guardado;
  const suma = plan.suma;
  const impuesto = plan.gastos?.impuesto ?? 0;
  const viviendas = plan.premios.filter((p) => p.tipo === "vivienda");
  const vehiculos = plan.premios.filter((p) => p.tipo === "vehiculo");
  const deQuien = quien ? <Etiqueta texto={quien === "rifador" ? "Tú" : "Quien gane"} /> : undefined;

  const seguir = async () => {
    if (!quien) return setError(FALTA);
    if (quien !== guardado) {
      const e = await enCombo((r, id) => r.guardarGastos(id, quien));
      if (e) return setError(e);
    }
    cambiar({ paso: Math.max(borrador.paso, 2) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/numeros");
  };

  return (
    <MarcoPaso paso="numeros" nombrePaso="Gastos" barra={<Boton bloque variante="compra" texto={desde === "resumen" ? "Volver al resumen" : "Siguiente"} cargando={guardando && Boolean(elegido)} onPress={() => void seguir()} />}>
      <Encabezado titulo={"¿Quién paga\nlos gastos?"} bajada="Un premio grande trae impuestos y trámites." />
      <VistaConEtiqueta style={{ gap: espacio[2] }} accessibilityRole="radiogroup" accessibilityLabel="Quién paga los gastos">
        {OPCIONES.map((o) => (
          <OpcionRadio
            key={o.valor}
            titulo={o.titulo}
            detalle={o.detalle}
            marcado={quien === o.valor}
            mal={Boolean(error) && !quien}
            onPress={() => {
              setElegido(o.valor);
              setError(null);
            }}
          />
        ))}
        {error ? <ErrorCampo texto={error} /> : null}
      </VistaConEtiqueta>

      <Texto nivel="h2">Cuánto es</Texto>
      <Lista>
        <Fila
          icono="documento"
          titulo="Impuesto por el premio"
          detalle={sinCortar(suma && impuesto ? `${Math.round((impuesto * 100) / suma)} % de ${formatearPesos(suma)}` : "Según el valor")}
          derecha={impuesto ? <Texto nivel="dato">{formatearPesos(impuesto)}</Texto> : undefined}
        />
        {viviendas.length ? <Fila icono="inicio" titulo="Escritura y registro" detalle={deLos(viviendas)} derecha={deQuien} /> : null}
        {vehiculos.length ? <Fila icono="firma" titulo="Traspasos y matrículas" detalle={deLos(vehiculos)} derecha={deQuien} /> : null}
      </Lista>

      {quien ? (
        <Tarjeta variante="menta" style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[3] }}>
          <Icono nombre={quien === "rifador" ? "check" : "info"} tamano={20} color={color.sobreEnergia} />
          <Texto nivel="pieFuerte" tono="verde" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {sinCortar(
              quien === "rifador"
                ? "Te lo recomendamos. Es lo que más confianza da, y nadie rechaza el premio por no tener la plata."
                : `Quien gane tendría que conseguir ${impuesto ? `unos ${formatearPesos(impuesto)}` : "esa plata"} antes de recibir. Va a salir en la rifa, junto al precio.`,
            )}
          </Texto>
        </Tarjeta>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        {plan.gastos?.nota ?? "El porcentaje es una referencia. Confírmalo con tu contador."}
      </Texto>
    </MarcoPaso>
  );
}
