/**
 * R1 · Las seis reglas con su porqué y el ejemplo con números. Cada porcentaje, el cupo y los
 * días salen de `repo.obtenerReglas()`; el ejemplo (1.000 boletos a $ 80.000, 900 vendidos al
 * cierre) es el de f4.md y se calcula con `aplicarPorcentaje`.
 */
import { aplicarPorcentaje, formatearCantidad, formatearPesos, formatearPorcentaje, type ReglasRifa } from "@clover/datos-rifadores";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Cifra, Icono, Separador, Texto, type NombreIcono } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { CajaIcono } from "./componentes";

export interface Regla {
  numero: string;
  icono: NombreIcono;
  /** Partes de la regla: texto normal y cifras (en Mono). */
  partes: (string | { cifra: string })[];
  porque: string;
}

export function armarReglas(r: ReglasRifa): Regla[] {
  return [
    {
      numero: "01",
      icono: "derechos-pagados",
      partes: ["Pagas por adelantado el ", { cifra: formatearPorcentaje(r.porcentajes.derechos.valor) }, " del total de boletos que emites."],
      porque: "Son los derechos de explotación que exige la ley. Si no vendes todo, al cerrar te devolvemos la diferencia.",
    },
    {
      numero: "02",
      icono: "premio",
      partes: ["El premio vale al menos el ", { cifra: formatearPorcentaje(r.porcentajes.premioMinimo.valor) }, " de ese total."],
      porque: "Así quien compra sabe que el premio está a la altura de lo que se recauda.",
    },
    {
      numero: "03",
      icono: "fecha",
      partes: ["Puedes enviar a revisión máximo ", { cifra: String(r.rifasPorMes) }, " rifas al mes."],
      porque: "Lo pone la ley. Cuentan por el mes en que envías cada rifa a revisión.",
    },
    {
      numero: "04",
      icono: "factura",
      partes: ["El premio es nuevo y tiene factura a tu nombre. Nunca dinero ni bienes usados."],
      porque: "Así comprobamos que el premio existe y es tuyo antes de vender el primer boleto.",
    },
    {
      numero: "05",
      icono: "sorteo",
      partes: ["El sorteo es a más de ", { cifra: String(r.diasMinimosSorteo) }, " días desde que creas la rifa."],
      porque: "Da tiempo para revisar, tramitar la autorización y vender sin afanes.",
    },
    {
      numero: "06",
      icono: "poliza",
      partes: ["Tomas una póliza por el valor del premio."],
      porque: "Si algo impide entregarlo, la aseguradora responde ante el ganador.",
    },
  ];
}

/** Ejemplo de f4.md: la rifa de una moto. */
export const EJEMPLO = { boletos: 1000, precio: 80_000, vendidosAlCierre: 900 } as const;

export function calcularEjemplo(r: ReglasRifa) {
  const total = EJEMPLO.boletos * EJEMPLO.precio;
  const derechos = aplicarPorcentaje(total, r.porcentajes.derechos.valor);
  const premioMinimo = aplicarPorcentaje(total, r.porcentajes.premioMinimo.valor);
  const vendido = EJEMPLO.vendidosAlCierre * EJEMPLO.precio;
  const devolucion = derechos - aplicarPorcentaje(vendido, r.porcentajes.derechos.valor);
  return { total, derechos, premioMinimo, vendido, devolucion };
}

export function ListaReglas({ reglas }: { reglas: ReglasRifa }) {
  const lista = armarReglas(reglas);
  return (
    <View accessibilityRole="list">
      {lista.map((r, i) => (
        <View key={r.numero} style={[estilos.regla, i > 0 && { borderTopWidth: 1, borderTopColor: claro.linea }, i === 0 && { paddingTop: 0 }]}>
          <CajaIcono icono={r.icono} />
          <View style={{ flex: 1 }}>
            <Texto nivel="pie" mono tono="secundario">
              {r.numero}
            </Texto>
            <Texto nivel="cuerpoFuerte">
              {r.partes.map((p, j) => (typeof p === "string" ? p : <Cifra key={j}>{p.cifra}</Cifra>))}
            </Texto>
            <Texto tono="secundario" style={{ marginTop: espacio[1] }}>
              {r.porque}
            </Texto>
          </View>
        </View>
      ))}
    </View>
  );
}

function FilaDesglose({ etiqueta, base, cifra }: { etiqueta: ReactNode; base?: string; cifra: string }) {
  return (
    <View style={estilos.fila}>
      <View style={{ flex: 1 }}>
        <Texto>{etiqueta}</Texto>
        {base ? (
          <Texto nivel="pie" tono="secundario">
            {base}
          </Texto>
        ) : null}
      </View>
      <Texto mono style={{ fontSize: 14, lineHeight: 24 }}>
        {cifra}
      </Texto>
    </View>
  );
}

export function EjemploMoto({ reglas }: { reglas: ReglasRifa }) {
  const e = calcularEjemplo(reglas);
  const p = reglas.porcentajes;
  return (
    <View style={estilos.ejemplo}>
      <Texto nivel="rotulo">EJEMPLO: LA RIFA DE UNA MOTO</Texto>
      <View>
        <FilaDesglose
          etiqueta={
            <>
              <Cifra>{formatearCantidad(EJEMPLO.boletos)}</Cifra> boletos a <Cifra>{formatearPesos(EJEMPLO.precio)}</Cifra>
            </>
          }
          base="Total emitido"
          cifra={formatearPesos(e.total)}
        />
        <FilaDesglose
          etiqueta={
            <>
              Pagas por adelantado (<Cifra>{formatearPorcentaje(p.derechos.valor)}</Cifra>)
            </>
          }
          cifra={formatearPesos(e.derechos)}
        />
        <FilaDesglose
          etiqueta={
            <>
              El premio debe valer al menos (<Cifra>{formatearPorcentaje(p.premioMinimo.valor)}</Cifra>)
            </>
          }
          cifra={formatearPesos(e.premioMinimo)}
        />
      </View>
      <Separador />
      <Texto>
        Si al cierre vendes <Cifra>{formatearCantidad(EJEMPLO.vendidosAlCierre)}</Cifra> boletos, los derechos se calculan sobre{" "}
        <Cifra>{formatearPesos(e.vendido)}</Cifra> y te devolvemos <Cifra>{formatearPesos(e.devolucion)}</Cifra>.
      </Texto>
      <Texto nivel="pie" tono="secundario">
        Además pagas la comisión de Clover y la póliza. Antes de pagar ves cada valor en el simulador.
      </Texto>
    </View>
  );
}

/** «Ten a mano» con íconos de 20 px. */
export function TenAMano() {
  const items: { icono: NombreIcono; texto: ReactNode }[] = [
    { icono: "cedula", texto: "Tu cédula original. Si es una empresa, la del representante legal." },
    { icono: "documento", texto: "Si es una empresa: NIT y certificado de Cámara de Comercio." },
    { icono: "banco", texto: "La certificación de una cuenta bancaria a tu nombre o al de tu empresa." },
    {
      icono: "reloj",
      texto: (
        <>
          Unos <Cifra>10</Cifra> minutos y buena luz para las fotos.
        </>
      ),
    },
  ];
  return (
    <View style={{ gap: espacio[3] }}>
      <Texto nivel="h3">Ten a mano</Texto>
      {items.map((it) => (
        <View key={it.icono} style={{ flexDirection: "row", gap: espacio[3] }}>
          <View style={{ paddingTop: 2 }}>
            <Icono nombre={it.icono} tamano={20} color={color.tinta} />
          </View>
          <Texto style={{ flex: 1 }}>{it.texto}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  regla: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start", paddingVertical: espacio[4] },
  ejemplo: {
    ...esquina.m,
    gap: espacio[3],
    padding: espacio[4],
    borderWidth: 1,
    borderColor: claro.linea,
    backgroundColor: claro.superficie,
  },
  fila: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start", paddingVertical: espacio[2] },
});
