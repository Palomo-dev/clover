/** En qué has gastado: el mes, los últimos seis y cada compra. */
import { cantidad, fechaCorta, mesCorto, nombreMes, pesos, plataCorta, type ActividadGasto, type TuControl } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useIdioma } from "@/idiomas";
import { Datos, Fila, Grupo, Seccion, Tarjeta, Texto, useTema } from "@/locales";
import { color, espacio } from "@/tema";
import { Aparte, Centrado, Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { pegarPesos } from "../cuenta/textos";
import { conControl, RUTA } from "./piezas";

const ALTO = 112;

/** Una barra por mes con su valor encima. Al tocarla se ve ese mes. */
function Meses({ datos, elegido, onElegir }: { datos: ActividadGasto; elegido: string; onElegir: (mes: string) => void }) {
  const tema = useTema();
  const { t } = useIdioma();
  const tope = Math.max(1, ...datos.meses.map((m) => m.gastado));
  return (
    <Tarjeta>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[2] }}>
        {datos.meses.map((m) => {
          const este = m.mes === elegido;
          return (
            <Pressable
              key={m.mes}
              onPress={() => onElegir(m.mes)}
              accessibilityRole="button"
              accessibilityState={{ selected: este }}
              accessibilityLabel={`${t(nombreMes(m.mes))}: ${t(pesos(m.gastado, datos.moneda))}`}
              style={{ flex: 1, alignItems: "center", gap: 6 }}
            >
              <Texto nivel="datoPie" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ color: este ? tema.texto : tema.textoTerciario }}>
                {plataCorta(m.gastado)}
              </Texto>
              <View style={{ alignSelf: "stretch", height: Math.max(4, Math.round((m.gastado / tope) * ALTO)), borderTopLeftRadius: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: este ? color.estructura : tema.superficieHundida }} />
              <Texto nivel={este ? "pieFuerte" : "pie"} maxFontSizeMultiplier={1.1} tono={este ? "1" : "2"}>
                {mesCorto(m.mes)}
              </Texto>
            </Pressable>
          );
        })}
      </View>
    </Tarjeta>
  );
}

function Contenido({ control }: { control: TuControl }) {
  const [mes, setMes] = useState<string | undefined>(undefined);
  const carga = useCarga((r) => r.actividadGasto(mes), [mes]);
  if (carga.estado === "error")
    return (
      <MarcoCuenta titulo="En qué has gastado" respaldo={RUTA}>
        <NoCargo titulo="No pudimos cargar tus compras" texto="Revisa tu conexión e intenta de nuevo." onReintentar={carga.reintentar} />
      </MarcoCuenta>
    );
  if (carga.estado !== "listo")
    return (
      <MarcoCuenta titulo="En qué has gastado" respaldo={RUTA}>
        <Esperando etiqueta="Cargando tus compras" altos={[88, 190, 200]} />
      </MarcoCuenta>
    );
  const d = carga.datos;
  const plata = (v: number) => pegarPesos(pesos(v, d.moneda));
  const nunca = d.siempre.gastado === 0 && d.meses.every((m) => m.gastado === 0);
  if (nunca || (d.gastado === 0 && d.compras.length === 0 && mes === undefined && d.meses.every((m) => m.gastado === 0)))
    return (
      <MarcoCuenta titulo="En qué has gastado" centrada respaldo={RUTA} testID="actividad-vacia">
        <Centrado
          icono="documento"
          titulo="Este mes no has gastado"
          texto="Aquí vas a ver cada compra y cuánto suman, mes a mes."
          acciones={[
            ...(control.estado === "autoexclusion" ? [] : [{ texto: "Poner un límite", onPress: () => router.push(`${RUTA}/limite`) }]),
            { texto: "Volver", onPress: () => router.navigate(RUTA) },
          ]}
        />
      </MarcoCuenta>
    );
  return (
    <MarcoCuenta titulo="En qué has gastado" respaldo={RUTA} testID="actividad" refrescar={{ actualizando: carga.actualizando, onRefresh: carga.refrescar }}>
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="pieFuerte" tono="2">
          {nombreMes(d.mes)}
        </Texto>
        <Texto nivel="display" accessibilityRole="text">
          {plata(d.gastado)}
        </Texto>
      </View>
      <Meses datos={d} elegido={d.mes} onElegir={setMes} />
      <Seccion titulo="Compras del mes">
        {d.compras.length > 0 ? (
          <Grupo>
            {d.compras.map((c, i) => (
              <Fila
                key={c.boletoId}
                icono="boleto"
                titulo={c.rifa}
                detalle={`${fechaCorta(c.compradaEn)} · ${numerosDe(c.numeros)}${c.devuelto > 0 ? ` · ${c.devuelto >= c.valor ? "Devuelto" : `Te devolvimos ${plata(c.devuelto)}`}` : ""}`}
                derecha={<Texto nivel="dato">{plata(c.valor)}</Texto>}
                sinFlecha
                onPress={() => router.push(`/boleto/${c.boletoId}`)}
                linea={i < d.compras.length - 1}
              />
            ))}
          </Grupo>
        ) : (
          <Texto tono="2">Ese mes no compraste.</Texto>
        )}
      </Seccion>
      <Seccion titulo="Desde que entraste">
        <Tarjeta>
          <Datos
            columnas={2}
            pares={[
              { rotulo: "Gastado", valor: plata(d.siempre.gastado) },
              { rotulo: "Devuelto", valor: plata(d.siempre.devuelto) },
              { rotulo: "Premios ganados", valor: String(d.siempre.premios) },
              { rotulo: "Boletos", valor: String(d.siempre.boletos) },
            ]}
          />
        </Tarjeta>
      </Seccion>
      <Aparte>Las devoluciones se restan. Los regalos no cuentan.</Aparte>
    </MarcoCuenta>
  );
}

/** «0427 y 0433» o «12 números». */
function numerosDe(n: string[]): string {
  if (n.length > 3) return cantidad(n.length, "número");
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} y ${n.at(-1)}` : (n[0] ?? "");
}
export default conControl(Contenido, "En qué has gastado");
