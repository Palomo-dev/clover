/** Tarjetas de rifa del flujo 3: grande (C19, C30), compacta en fila (C19, C20, C21, C26) y en chat (C25, C26, C28). */
import { fecha, fechaHora, miles, nombreLoteria, pesos, porcentaje, type Rifa, type Rifador } from "@clover/datos-compradores";
import { type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { FotoMarcador, Icono, Progreso, SelloGarantias, Texto, useTema, type NombreIcono } from "@/locales";
import { esquina, espacio } from "@/tema";
import { garantiasCumplidas } from "./datos";
import { Insignia, MarcadorPremio } from "./piezas";
import { InsigniaVerificado } from "@clover/ui-movil";

export const vendidosTexto = (r: Rifa) => `${miles(r.vendidos)} de ${miles(r.cantidadBoletos)} vendidos`;

/** Tarjeta de rifa grande: foto 16:9, nombre, premio, datos en mono, progreso, sello y autorización. */
export function TarjetaRifa({ rifa, rifador, onPress, acciones, datosEnLineas }: { rifa: Rifa; rifador?: Rifador; onPress?: () => void; acciones?: ReactNode; datosEnLineas?: boolean }) {
  const tema = useTema();
  const sorteo = `Sorteo ${fechaHora(rifa.fechaSorteo)}`;
  const datos = datosEnLineas
    ? [`${pesos(rifa.precioBoleto)} por boleto · ${miles(rifa.cantidadBoletos)} boletos`, `${sorteo} · ${nombreLoteria(rifa.loteria)}`]
    : [`${pesos(rifa.precioBoleto)} por boleto · ${miles(rifa.cantidadBoletos)} boletos · ${sorteo} · ${nombreLoteria(rifa.loteria)}`];
  const cuerpo = (
    <>
      <FotoMarcador proporcion={16 / 9} nota="FOTO DEL PREMIO" style={{ borderRadius: 0 }} />
      <View style={{ padding: espacio[4], gap: espacio[2] }}>
        <Texto nivel="h3">{rifa.nombre}</Texto>
        <Texto nivel="dato" tono="2">{`Premio de ${pesos(rifa.valorPremio)}`}</Texto>
        {rifador ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Texto nivel="pieFuerte">{rifador.nombre}</Texto>
            {rifador.verificado ? <Insignia tamano={16} /> : null}
          </View>
        ) : null}
        {datos.map((d) => (
          <Texto key={d} nivel="datoPie">
            {d}
          </Texto>
        ))}
        <Progreso valor={porcentaje(rifa.vendidos, rifa.cantidadBoletos)} izquierda={vendidosTexto(rifa)} derecha={`${porcentaje(rifa.vendidos, rifa.cantidadBoletos)} %`} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
          <SelloGarantias cumplidas={garantiasCumplidas(rifa.garantias)} />
          <Texto nivel="datoPie" tono="2">
            {rifa.garantias.autorizacion}
          </Texto>
        </View>
        {acciones}
      </View>
    </>
  );
  const estilo = { borderWidth: 1, borderColor: tema.linea, overflow: "hidden" as const, backgroundColor: tema.fondo, ...esquina.m };
  if (!onPress) return <View style={estilo}>{cuerpo}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${rifa.nombre}. Premio de ${pesos(rifa.valorPremio)}. ${vendidosTexto(rifa)}. Abrir la rifa`} style={({ pressed }) => [estilo, pressed ? { opacity: 0.9 } : null]}>
      {cuerpo}
    </Pressable>
  );
}

/** Tarjeta de rifa compacta (fila): marcador 56, nombre, líneas en mono y lo que vaya debajo. */
export function TarjetaCompacta({ titulo, lineas, abajo, onPress, icono, etiqueta }: { titulo: string; lineas: string[]; abajo?: ReactNode; onPress?: () => void; icono?: NombreIcono; etiqueta?: string }) {
  const tema = useTema();
  const contenido = (
    <>
      <MarcadorPremio icono={icono} />
      <View style={{ flex: 1, gap: 4 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        {lineas.map((l) => (
          <Texto key={l} nivel="datoPie" tono="2">
            {l}
          </Texto>
        ))}
        {abajo}
      </View>
    </>
  );
  const estilo = { flexDirection: "row" as const, gap: espacio[3], alignItems: "center" as const, padding: espacio[3], borderWidth: 1, borderColor: tema.linea, backgroundColor: tema.fondo, ...esquina.m };
  if (!onPress) return <View style={estilo}>{contenido}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta ?? [titulo, ...lineas].join(". ")} style={({ pressed }) => [estilo, pressed ? { opacity: 0.85 } : null]}>
      {contenido}
    </Pressable>
  );
}

/** Tarjeta de rifa en chat: marcador 48, nombre, datos, progreso fino y una fila final. */
export function TarjetaRifaChat({
  rifa,
  titulo,
  lineas,
  conProgreso = true,
  porcentajeVisible,
  pie,
  hora: horaTexto,
}: {
  rifa: Rifa;
  titulo?: string;
  lineas?: string[];
  conProgreso?: boolean;
  porcentajeVisible?: boolean;
  pie?: ReactNode;
  hora?: string;
}) {
  const tema = useTema();
  const p = porcentaje(rifa.vendidos, rifa.cantidadBoletos);
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, backgroundColor: tema.fondo, padding: espacio[3], gap: espacio[3], ...esquina.m }}>
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "flex-start" }}>
        <MarcadorPremio tamano={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="cuerpoFuerte">{titulo ?? rifa.nombre}</Texto>
          {(lineas ?? [`${pesos(rifa.precioBoleto)} · ${miles(rifa.cantidadBoletos)} boletos · Sorteo ${fecha(rifa.fechaSorteo)}`]).map((l) => (
            <Texto key={l} nivel="datoPie" tono="2">
              {l}
            </Texto>
          ))}
        </View>
      </View>
      {conProgreso ? <Progreso fina valor={p} izquierda={vendidosTexto(rifa)} derecha={porcentajeVisible ? `${p} %` : undefined} /> : null}
      {pie}
      {horaTexto ? (
        <Texto nivel="datoPie" tono="2" alineacion="right">
          {horaTexto}
        </Texto>
      ) : null}
    </View>
  );
}

/** Sello de garantías completo, en orden (C30). */
export function SelloCompleto({ rifa }: { rifa: Rifa }) {
  const tema = useTema();
  const g = rifa.garantias;
  const filas: { icono: NombreIcono; texto: string; ok: boolean }[] = [
    { icono: "verificado", texto: "Rifador verificado", ok: g.rifadorVerificado },
    { icono: "premio", texto: "Premio verificado", ok: g.premioVerificado },
    { icono: "autorizacion", texto: `Autorizada · ${g.autorizacion}`, ok: g.autorizacion.length > 0 },
    { icono: "poliza", texto: "Póliza vigente", ok: g.polizaVigente },
    { icono: "derechos-pagados", texto: "Derechos pagados", ok: g.derechosPagados },
  ];
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, ...esquina.m, overflow: "hidden" }}>
      {filas.map((f, i) => (
        <View
          key={f.texto}
          accessible
          accessibilityLabel={`${f.texto}: ${f.ok ? "cumple" : "pendiente"}`}
          style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tema.linea }}
        >
          <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficie, ...esquina.s }}>
            {f.texto === "Rifador verificado" ? <InsigniaVerificado tamano={20} decorativo /> : <Icono nombre={f.icono} tamano={20} />}
          </View>
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            {f.texto}
          </Texto>
          <Icono nombre={f.ok ? "check-circulo" : "alerta"} tamano={20} color={f.ok ? tema.textoVerde : tema.texto} />
        </View>
      ))}
    </View>
  );
}

