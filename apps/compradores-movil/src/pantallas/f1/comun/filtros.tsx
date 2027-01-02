/** La hoja «Filtros» del catálogo y de los resultados de una búsqueda, y cómo se aplican en el teléfono. */
import { cantidad, miles, type Loteria, type LugarVenta, type Rifa } from "@clover/datos-compradores";
import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";
import type { Ciudad } from "@/estado/ciudad";
import { Boton, Chip, FilaChips, Hoja, Interruptor, Texto } from "@/locales";
import { espacio } from "@/tema";

const PRECIOS = [
  { texto: "Hasta $ 20.000", min: 0, max: 20000 },
  { texto: "$ 20.000 a $ 50.000", min: 20000, max: 50000 },
  { texto: "$ 50.000 a $ 100.000", min: 50000, max: 100000 },
  { texto: "Más de $ 100.000", min: 100000, max: Number.POSITIVE_INFINITY },
] as const;
const FECHAS = ["Esta semana", "Este mes", "Próximos 3 meses", "Más adelante"] as const;
const LOTERIAS: Loteria[] = ["Medellín", "Manizales", "Bogotá", "Boyacá", "Tolima", "Huila"];

export interface Filtros {
  precio: number | null;
  fecha: (typeof FECHAS)[number] | null;
  cantidad: number | null;
  loteria: Loteria | null;
  /** Dónde se vende. */
  lugar: LugarVenta["tipo"] | null;
  /** Solo las que se compran de a un boleto. */
  sinMinimo: boolean;
}
export const SIN_FILTROS: Filtros = { precio: null, fecha: null, cantidad: null, loteria: null, lugar: null, sinMinimo: false };

const DIA = 24 * 60 * 60 * 1000;

function cumpleFecha(rifa: Rifa, f: Filtros["fecha"], ahora: Date): boolean {
  if (!f) return true;
  const t = Date.parse(rifa.fechaSorteo) - ahora.getTime();
  if (f === "Esta semana") return t <= 7 * DIA;
  if (f === "Este mes") {
    const fin = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 1).getTime();
    return Date.parse(rifa.fechaSorteo) < fin;
  }
  if (f === "Próximos 3 meses") return t <= 90 * DIA;
  return t > 90 * DIA;
}

export function aplicar(rifas: Rifa[], f: Filtros, ahora: Date): Rifa[] {
  return rifas.filter((r) => {
    const precio = f.precio === null ? null : PRECIOS[f.precio];
    if (precio && (r.precioBoleto < precio.min || r.precioBoleto > precio.max)) return false;
    if (f.cantidad !== null && r.cantidadBoletos !== f.cantidad) return false;
    if (f.loteria && r.loteria !== f.loteria) return false;
    if (f.lugar && (r.lugar?.tipo ?? "pais") !== f.lugar) return false;
    if (f.sinMinimo && (r.compraMinima ?? 1) > 1) return false;
    return cumpleFecha(r, f.fecha, ahora);
  });
}

export const cuentaFiltros = (f: Filtros) => [f.precio, f.fecha, f.cantidad, f.loteria, f.lugar].filter((v) => v !== null).length + (f.sinMinimo ? 1 : 0);

/** `rifas`: sobre cuáles se cuenta; sin ella todavía están cargando. `tamanos`: de dónde salen las cantidades de boletos. */
export function HojaFiltros({ visible, onCerrar, filtros, onAplicar, rifas, tamanos: todas = rifas, ciudad }: { visible: boolean; onCerrar: () => void; filtros: Filtros; onAplicar: (f: Filtros) => void; rifas?: Rifa[]; tamanos?: Rifa[]; ciudad: Ciudad | null }) {
  const [borrador, setBorrador] = useState(filtros);
  const [abierta, setAbierta] = useState(visible);
  if (visible !== abierta) {
    setAbierta(visible);
    if (visible) setBorrador(filtros);
  }
  const ahora = useMemo(() => new Date(), []);
  const enBorrador = useMemo(() => aplicar(rifas ?? [], borrador, ahora).length, [rifas, borrador, ahora]);
  /* La cantidad de boletos no es una lista fija: se ofrecen los tamaños que hay en el catálogo. */
  const tamanos = useMemo(() => [...new Set((todas ?? []).map((r) => r.cantidadBoletos))].sort((a, b) => a - b), [todas]);
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Filtros"
      acciones={
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Boton variante="secundario" style={{ flex: 1 }} onPress={() => setBorrador(SIN_FILTROS)}>
            Limpiar
          </Boton>
          <Boton
            style={{ flex: 2 }}
            onPress={() => {
              onAplicar(borrador);
              onCerrar();
            }}
          >
            {rifas ? `Ver ${cantidad(enBorrador, "rifa")}` : "Ver rifas"}
          </Boton>
        </View>
      }
    >
      {ciudad ? (
        <GrupoFiltro titulo="Dónde se vende">
          {([["municipio", `Solo ${ciudad.nombre}`], ["departamento", ciudad.departamento], ["pais", "Todo el país"]] as const).map(([valor, texto]) => (
            <Chip key={valor} activo={borrador.lugar === valor} onPress={() => setBorrador((b) => ({ ...b, lugar: b.lugar === valor ? null : valor }))}>
              {texto}
            </Chip>
          ))}
        </GrupoFiltro>
      ) : null}
      <GrupoFiltro titulo="Precio del boleto">
        {PRECIOS.map((p, i) => (
          <Chip key={p.texto} activo={borrador.precio === i} onPress={() => setBorrador((b) => ({ ...b, precio: b.precio === i ? null : i }))}>
            {p.texto}
          </Chip>
        ))}
      </GrupoFiltro>
      <Interruptor
        nivel="h3"
        etiqueta="Sin compra mínima"
        detalle="Solo rifas que venden desde 1 boleto"
        activo={borrador.sinMinimo}
        onCambio={(si) => setBorrador((b) => ({ ...b, sinMinimo: si }))}
      />
      <GrupoFiltro titulo="Fecha del sorteo">
        {FECHAS.map((f) => (
          <Chip key={f} activo={borrador.fecha === f} onPress={() => setBorrador((b) => ({ ...b, fecha: b.fecha === f ? null : f }))}>
            {f}
          </Chip>
        ))}
      </GrupoFiltro>
      <GrupoFiltro titulo="Cantidad de boletos" ayuda="Menos boletos, más probabilidad de que salga el tuyo.">
        {tamanos.map((n) => (
          <Chip key={n} activo={borrador.cantidad === n} onPress={() => setBorrador((b) => ({ ...b, cantidad: b.cantidad === n ? null : n }))}>
            {miles(n)}
          </Chip>
        ))}
      </GrupoFiltro>
      <GrupoFiltro titulo="Lotería">
        {LOTERIAS.map((l) => (
          <Chip key={l} activo={borrador.loteria === l} onPress={() => setBorrador((b) => ({ ...b, loteria: b.loteria === l ? null : l }))}>
            {l}
          </Chip>
        ))}
      </GrupoFiltro>
    </Hoja>
  );
}

function GrupoFiltro({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="h3" accessibilityRole="header">
        {titulo}
      </Texto>
      <FilaChips>{children}</FilaChips>
      {ayuda ? (
        <Texto nivel="datoPie" tono="2">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
}
