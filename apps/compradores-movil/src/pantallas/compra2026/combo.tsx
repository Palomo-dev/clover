/**
 * Los combos: una rifa con varios premios que gana una sola persona (tableros FichaCombo, FichaComboHogar, ComboApto,
 * ComboCarro, ComboMoto, PagoCombo y BoletoCombo).
 */
import { corto, enumerar, pesos, type PremioRifa, type Rifa } from "@clover/datos-compradores";
import { Vidrio } from "@clover/ui-movil";
import { useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { Pressable } from "@clover/ui-movil";
import { Boton, Datos, Fila, Hoja, Icono, Texto, useTema } from "@/locales";
import { color, espacio, esquina, mono, sombra } from "@/tema";
import { CajaPremio, FotoDePremio } from "./dibujos";

/** ¿Hay algo más que decir de este premio que su nombre y su valor? */
const conDetalle = (p: PremioRifa) => Boolean(p.descripcion || p.datos?.length || (p.tipo && p.tipo !== "articulo"));

/** «Si sale, te llevas el apartamento, el carro y la moto.» */
export const teLlevas = (rifa: Pick<Rifa, "premios">): string =>
  `Si sale, te llevas ${enumerar((rifa.premios ?? []).map((p) => corto({ nombre: p.nombre, ...(p.tipo === "vehiculo" ? { categoriaCodigo: /\bmotos?\b/i.test(`${p.nombre} ${p.categoria ?? ""}`) ? "moto" : "carro" } : {}) })))}.`;

/** Un premio por dentro: foto, descripción, datos y los papeles que Clover revisó. */
export function HojaPremio({ premio, onCerrar }: { premio: PremioRifa | null; onCerrar: () => void }) {
  /* Al cerrar, la hoja sale con lo último que mostraba. */
  const [visto, setVisto] = useState<PremioRifa | null>(premio);
  if (premio && premio !== visto) setVisto(premio);
  const p = premio ?? visto;
  const [foto, setFoto] = useState(0);
  const [ancho, setAncho] = useState(0);
  const fotos = p?.fotos?.length ? p.fotos : p?.portada ? [p.portada] : [];
  return (
    <Hoja
      visible={premio !== null}
      onCerrar={onCerrar}
      titulo={p?.nombre ?? ""}
      acciones={
        <Boton bloque grande onPress={onCerrar}>
          Cerrar
        </Boton>
      }
      testID="hoja-premio"
    >
      {p ? (
        <View style={{ gap: espacio[4] }}>
          <View onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))} style={[{ height: 128, overflow: "hidden" }, esquina.tarjeta]}>
            {fotos.length > 1 ? (
              <>
                <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setFoto(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, ancho)))}>
                  {fotos.map((f, i) => (
                    <View key={f} style={{ width: ancho, height: 128 }}>
                      <FotoDePremio premio={{ nombre: p.nombre, portada: f }} alt={`Foto ${i + 1} de ${fotos.length} de ${p.nombre}`} />
                    </View>
                  ))}
                </ScrollView>
                <Vidrio modo="oscuro" forma="pildora" style={{ position: "absolute", right: 12, bottom: 12, height: 32, justifyContent: "center", paddingHorizontal: 12 }}>
                  <Texto nivel="rotulo" style={{ color: color.lienzo }}>{`${foto + 1} / ${fotos.length}`}</Texto>
                </Vidrio>
              </>
            ) : (
              <FotoDePremio premio={p} alt={`Foto de ${p.nombre}`} />
            )}
          </View>
          {p.descripcion ? <Texto>{p.descripcion}</Texto> : null}
          <Datos
            pares={[
              { rotulo: "Valor", valor: pesos(p.valor, p.moneda) },
              // La matrícula va con los papeles, en Garantías.
              ...(p.datos ?? []).filter((d) => !/matr[ií]cula/i.test(d.rotulo)),
              ...(p.entregaTexto ? [{ rotulo: "Entrega", valor: p.entregaTexto }] : []),
            ]}
          />
          {p.revisado && p.papeles && p.papeles.length > 0 ? (
            <View style={{ gap: espacio[2] }}>
              <Texto nivel="h3" accessibilityRole="header">
                Papeles que revisamos
              </Texto>
              <View>
                {p.papeles.map((x, i, todos) => (
                  <Fila key={x} icono="documento" titulo={x} derecha={<Icono nombre="check" tamano={20} color={color.protagonista} />} linea={i < todos.length - 1} />
                ))}
              </View>
              <Texto nivel="pie" tono="2">{`${p.tipo === "vivienda" ? "Está a nombre del rifador, sin hipoteca ni embargos. " : ""}Lo volvemos a revisar antes del sorteo.`}</Texto>
            </View>
          ) : null}
        </View>
      ) : null}
    </Hoja>
  );
}

export function FilaPremioCombo({ premio, onPress, lado = 64, children }: { premio: PremioRifa; onPress?: () => void; lado?: number; children?: ReactNode }) {
  const tema = useTema();
  const dentro = (
    <>
      <CajaPremio premio={premio} lado={lado} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Texto nivel="h3" style={{ fontSize: 16 }}>
          {premio.nombre}
        </Texto>
        {children ?? (
          <>
            {premio.detalle ? (
              <Texto nivel="pie" tono="2">
                {premio.detalle}
              </Texto>
            ) : null}
            <Texto nivel="pieFuerte" style={{ ...mono, fontSize: 15 }}>
              {pesos(premio.valor, premio.moneda)}
            </Texto>
          </>
        )}
      </View>
      {onPress ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null}
    </>
  );
  const estilo = { flexDirection: "row", alignItems: "center", gap: 14, minHeight: lado, paddingVertical: espacio[3] } as const;
  if (!onPress) return <View style={estilo}>{dentro}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${premio.nombre}. ${premio.detalle ? `${premio.detalle}. ` : ""}${pesos(premio.valor, premio.moneda)}. Ver`} style={({ pressed }) => [estilo, pressed ? { opacity: 0.6 } : null]}>
      {dentro}
    </Pressable>
  );
}

/** «Los 3 premios» en una tarjeta. Con `abren`, cada uno abre lo suyo si hay más que contar. */
export function TarjetaPremios({ premios, abren = true, lado }: { premios: PremioRifa[]; abren?: boolean; lado?: number }) {
  const tema = useTema();
  const [abierto, setAbierto] = useState<PremioRifa | null>(null);
  return (
    <>
      <View style={[{ paddingHorizontal: espacio[4], paddingVertical: espacio[1], backgroundColor: tema.superficieElevada }, esquina.tarjeta, sombra.tarjeta]}>
        {premios.map((p) => (
          <FilaPremioCombo key={p.id} premio={p} lado={lado} onPress={abren && conDetalle(p) ? () => setAbierto(p) : undefined} />
        ))}
      </View>
      {abren ? <HojaPremio premio={abierto} onCerrar={() => setAbierto(null)} /> : null}
    </>
  );
}
