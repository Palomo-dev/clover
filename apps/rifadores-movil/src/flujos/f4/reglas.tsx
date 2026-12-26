/**
 * R1 · Las cuatro reglas de una rifa, el ejemplo con números y «Ten a mano». El cupo del mes y los días mínimos salen
 * de `repo.obtenerReglas()`, y también el premio mínimo: se cambian en el panel, no aquí.
 */
import { aplicarPorcentaje, formatearCantidad, formatearPesos, formatearPorcentaje, type ReglasRifa } from "@clover/datos-rifadores";
import { View } from "react-native";
import { Bloque, CifraMonumental, Fila, Grupo, Seccion, Separador, Texto } from "@/locales";
import { claro, espacio } from "@/tema";

export interface Regla {
  titulo: string;
  porque: string;
}

export function armarReglas(r: ReglasRifa): Regla[] {
  return [
    { titulo: `Tu premio vale al menos el ${formatearPorcentaje(r.porcentajes.premioMinimo.valor)} del total`, porque: "Si vendes todo, quien gana recibe un premio que lo vale." },
    { titulo: "Premios nuevos y con factura", porque: "A tu nombre. Nada de dinero, bienes usados, armas, alcohol ni tabaco." },
    { titulo: `Hasta ${r.rifasPorMes} rifas por mes`, porque: "Cuentan por el mes en que envías cada rifa a revisión." },
    { titulo: `El sorteo, a más de ${r.diasMinimosSorteo} días`, porque: "Da tiempo para revisar y vender sin afanes." },
  ];
}

/** La rifa de una moto. */
export const EJEMPLO = { boletos: 1000, precio: 80_000 } as const;

export function calcularEjemplo(r: ReglasRifa) {
  const total = EJEMPLO.boletos * EJEMPLO.precio;
  return { total, premioMinimo: aplicarPorcentaje(total, r.porcentajes.premioMinimo.valor) };
}

export function ListaReglas({ reglas }: { reglas: ReglasRifa }) {
  return (
    <View accessibilityRole="list">
      {armarReglas(reglas).map((r, i) => (
        <View key={r.titulo} style={{ flexDirection: "row", gap: 18, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: claro.borde }} accessible accessibilityLabel={`${i + 1}. ${r.titulo}. ${r.porque}`}>
          <Texto nivel="h1" accessibilityRole="text" tono="verde" style={{ width: 30, lineHeight: 36 }}>
            {i + 1}
          </Texto>
          <View style={{ flex: 1, gap: espacio[1] }}>
            <Texto nivel="h3" accessibilityRole="text" style={{ fontSize: 18, lineHeight: 24 }}>
              {r.titulo}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              {r.porque}
            </Texto>
          </View>
        </View>
      ))}
    </View>
  );
}

export function EjemploMoto({ reglas }: { reglas: ReglasRifa }) {
  const e = calcularEjemplo(reglas);
  return (
    <Bloque tono="menta" style={{ padding: espacio[5] }}>
      <CifraMonumental
        etiqueta="Ejemplo: la rifa de una moto"
        valor={formatearPesos(e.total)}
        detalle={`${formatearCantidad(EJEMPLO.boletos)} boletos de ${formatearPesos(EJEMPLO.precio)}`}
      />
      <Separador />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
        <Texto nivel="cuerpoFuerte">Premio mínimo, {formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)}</Texto>
        <Texto nivel="h3" accessibilityRole="text">
          {formatearPesos(e.premioMinimo)}
        </Texto>
      </View>
      <Texto nivel="pie">Además pagas la comisión de Clover. Antes de pagar ves el valor en el simulador.</Texto>
    </Bloque>
  );
}

export function TenAMano() {
  return (
    <Seccion titulo="Ten a mano">
      <Grupo>
        <Fila icono="perfil" titulo="Tu cédula original" />
        <Fila icono="empresa" titulo="NIT y certificado de Cámara" detalle="Si rifas como empresa" />
        <Fila icono="banco" titulo="Certificación bancaria" detalle="De menos de 30 días" />
        <Fila icono="reloj" titulo="Unos 10 minutos y buena luz" />
      </Grupo>
    </Seccion>
  );
}
