import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta, Text } from "../base/nativo";
import { color, esquina, espacio, medida, radio, sombra, type Tema } from "@clover/tokens";
import { BotonIcono, Icono, estiloFamilia, useTema } from "../base";
import { Dato, sans, titular } from "./_comun";
import {
  DIAS_CORTOS,
  aIso,
  aTextoFecha,
  aTextoLargo,
  comparar,
  diaSemana,
  diasDelMes,
  finMes,
  hoyIso,
  inicioMes,
  leerIso,
  moverMes,
  nombreMes,
} from "./fechas";

export interface CalendarioProps {
  /** Fecha elegida, «AAAA-MM-DD» (por ejemplo «2027-01-15»). */
  valor?: string;
  /** Primera fecha que se puede elegir, «AAAA-MM-DD». */
  minimo?: string;
  /** Última fecha que se puede elegir, «AAAA-MM-DD». */
  maximo?: string;
  /** Se llama con la fecha «AAAA-MM-DD» al tocar un día disponible. */
  alElegir: (fecha: string) => void;
  /**
   * Dice por qué un día no se puede elegir (o nada si sí se puede). El motivo se lee con el día:
   * `(f) => esViernes(f) ? null : "no juega la Lotería de Medellín"`.
   */
  motivoNoDisponible?: (fecha: string) => string | null | undefined;
  /** Mes que se muestra al abrir si no hay `valor` («AAAA-MM» o «AAAA-MM-DD»). Por defecto, el de `minimo` o el actual. */
  mesInicial?: string;
  /** Muestra la hora debajo del calendario. */
  conHora?: boolean;
  /** Hora elegida, «HH:MM» en 24 horas. */
  hora?: string;
  /** Sin `alElegirHora`, la hora es de solo lectura (la fija la lotería), con candado. */
  alElegirHora?: (hora: string) => void;
  /** Solo móvil: horas que se pueden elegir, como opciones (en la web es un campo de hora). */
  horas?: string[];
  /** Nombre del campo de hora. Por defecto «Hora del sorteo». */
  etiquetaHora?: string;
  /** Ayuda bajo la hora, por ejemplo «La fija la lotería.». */
  ayudaHora?: string;
  /** Nombre del calendario. Por defecto «Fecha del sorteo». */
  etiqueta?: string;
  /** Muestra la leyenda Disponible / Elegida / No disponible. Por defecto, sí. */
  leyenda?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

type EstadoDia = "elegida" | "disponible" | "apagada";

const ANCHO_CELDA = medida.areaTactil; // 48
const LADO_DIA = 46;

/** Disponible en Menta; la elegida en Trébol con anillo negro, para que se note también sin color. */
const pinta = (estado: EstadoDia, tema: Tema): ViewStyle =>
  estado === "elegida"
    ? { backgroundColor: color.protagonista, boxShadow: `0 0 0 2px ${tema.accion}` }
    : { backgroundColor: estado === "disponible" ? color.energia : "transparent" };

/**
 * Calendario para elegir la fecha (y la hora) del sorteo. Componente nuevo (R9): no existía clase `cl-*`;
 * sigue `r5-cal` del diseño de rifadores. Días en mono; el elegido en tinta; los apagados sin borde.
 */
export function Calendario({
  valor,
  minimo,
  maximo,
  motivoNoDisponible,
  alElegir,
  mesInicial,
  conHora = false,
  hora,
  horas,
  alElegirHora,
  ayudaHora,
  etiquetaHora = "Hora del sorteo",
  etiqueta = "Fecha del sorteo",
  leyenda = true,
  style,
  testID,
}: CalendarioProps) {
  const tema = useTema();
  // El mes inicial se calcula solo al montar: después manda la navegación.
  const [vista, setVista] = useState(() => {
    const base =
      (valor && leerIso(valor)) ||
      (mesInicial && leerIso(mesInicial.length === 7 ? `${mesInicial}-01` : mesInicial)) ||
      (minimo && leerIso(minimo)) ||
      leerIso(hoyIso());
    return base ? { anio: base.anio, mes: base.mes } : { anio: 2027, mes: 1 };
  });

  const anterior = moverMes(vista.anio, vista.mes, -1);
  const siguiente = moverMes(vista.anio, vista.mes, 1);
  const hayAnterior = !minimo || comparar(finMes(anterior.anio, anterior.mes), minimo) >= 0;
  const haySiguiente = !maximo || comparar(inicioMes(siguiente.anio, siguiente.mes), maximo) <= 0;

  const estadoDe = (iso: string): { estado: EstadoDia; motivo?: string } => {
    if (minimo && comparar(iso, minimo) < 0) return { estado: "apagada", motivo: "antes de la primera fecha posible" };
    if (maximo && comparar(iso, maximo) > 0) return { estado: "apagada", motivo: "después de la última fecha posible" };
    const motivo = motivoNoDisponible?.(iso);
    if (motivo) return { estado: "apagada", motivo };
    return { estado: iso === valor ? "elegida" : "disponible" };
  };

  const huecos = diaSemana({ anio: vista.anio, mes: vista.mes, dia: 1 });
  const total = diasDelMes(vista.anio, vista.mes);
  const celdas: (string | null)[] = [
    ...Array.from({ length: huecos }, () => null),
    ...Array.from({ length: total }, (_, i) => aIso({ anio: vista.anio, mes: vista.mes, dia: i + 1 })),
  ];
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));

  const tituloMes = `${nombreMes(vista.mes)} ${vista.anio}`;
  const horaFija = !alElegirHora || !horas || horas.length < 2;

  return (
    <View
      testID={testID}
      style={[
        { gap: espacio[3], padding: espacio[4], maxWidth: 392, width: "100%", backgroundColor: tema.superficieElevada },
        esquina.tarjeta,
        sombra.tarjeta,
        style,
      ]}
    >
      {/* Cabeza: mes anterior · mes · mes siguiente */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BotonIcono icono="atras" etiqueta="Mes anterior" style={{ backgroundColor: tema.pagina }} deshabilitado={!hayAnterior} onPress={() => setVista(anterior)} />
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${etiqueta}: ${tituloMes}`}
          style={[titular(), { color: tema.texto }]}
        >
          {tituloMes}
        </Text>
        <BotonIcono icono="adelante" etiqueta="Mes siguiente" style={{ backgroundColor: tema.pagina }} deshabilitado={!haySiguiente} onPress={() => setVista(siguiente)} />
      </View>

      {/* Días de la semana (decorativos: cada día ya dice su nombre) */}
      <View
        style={{ flexDirection: "row", alignSelf: "center", width: "100%", maxWidth: ANCHO_CELDA * 7 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {DIAS_CORTOS.map((d) => (
          <Text key={d} style={[sans("pie", "medio"), { flex: 1, textAlign: "center", color: tema.textoTerciario }]}>
            {d}
          </Text>
        ))}
      </View>

      <View style={{ alignSelf: "center", width: "100%", maxWidth: ANCHO_CELDA * 7, gap: 2 }}>
        {semanas.map((semana, s) => (
          <View key={s} style={{ flexDirection: "row", gap: 2 }}>
            {semana.map((iso, d) => {
              if (!iso) return <View key={`h${d}`} style={{ flex: 1, height: ANCHO_CELDA }} />;
              const { estado, motivo } = estadoDe(iso);
              const dia = iso.slice(8, 10);
              const apagada = estado === "apagada";
              const elegida = estado === "elegida";
              const textoEstado = elegida ? "elegida" : apagada ? `no disponible: ${motivo}` : "disponible";
              return (
                <Pressable
                  key={iso}
                  testID={`dia-${iso}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${aTextoLargo(iso)}, ${textoEstado}`}
                  accessibilityState={{ selected: elegida, disabled: apagada }}
                  disabled={apagada}
                  onPress={() => alElegir(iso)}
                  style={{ flex: 1, height: ANCHO_CELDA, alignItems: "center", justifyContent: "center" }}
                >
                  <View
                    // Sin aplanar, para que Android no pierda las puntas al pasar de transparente a Menta.
                    collapsable={false}
                    style={{
                      width: "100%",
                      maxWidth: LADO_DIA,
                      height: LADO_DIA,
                      ...esquina.celda,
                      ...pinta(estado, tema),
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Dato
                      tamano={16}
                      colorTexto={elegida ? color.sobreProtagonista : apagada ? tema.textoTerciario : color.sobreEnergia}
                      style={estiloFamilia(apagada ? 500 : 800, "marca")}
                    >
                      {String(Number(dia))}
                    </Dato>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {leyenda ? <Leyenda /> : null}

      {/* Fecha elegida, siempre en DD/MM/AAAA */}
      <VistaConEtiqueta
        accessibilityLiveRegion="polite"
        accessible
        accessibilityLabel={valor ? `Fecha elegida: ${aTextoLargo(valor)}${conHora && hora ? `, ${hora}` : ""}` : "Todavía no eliges una fecha"}
        style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" }}
      >
        <Icono nombre="fecha" tamano={20} />
        {valor ? (
          <>
            <Text style={[sans("cuerpo"), { color: tema.textoTerciario }]}>Fecha elegida</Text>
            <Dato testID="calendario-fecha">{`${aTextoFecha(valor)}${conHora && hora ? ` · ${hora}` : ""}`}</Dato>
          </>
        ) : (
          <Text style={[sans("cuerpo"), { color: tema.textoTerciario }]}>Elige una fecha en el calendario.</Text>
        )}
      </VistaConEtiqueta>

      {conHora ? (
        <View style={{ gap: espacio[2] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
            <Text style={[sans("cuerpo", "medio"), { color: tema.texto }]}>{etiquetaHora}</Text>
            {horaFija ? <Icono nombre="candado" tamano={16} color={tema.textoTerciario} /> : null}
          </View>
          {horaFija ? (
            <VistaConEtiqueta accessible accessibilityLabel={`${etiquetaHora}: ${hora ?? horas?.[0] ?? "sin definir"}${ayudaHora ? `. ${ayudaHora}` : ""}`}>
              <Dato tamano={16}>{hora ?? horas?.[0] ?? "--:--"}</Dato>
              {ayudaHora ? <Text style={[sans("pie"), { color: tema.textoTerciario }]}>{ayudaHora}</Text> : null}
            </VistaConEtiqueta>
          ) : (
            <VistaConEtiqueta accessibilityRole="radiogroup" accessibilityLabel={etiquetaHora} style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
              {(horas ?? []).map((h) => {
                const activa = h === hora;
                return (
                  <Pressable
                    key={h}
                    accessibilityRole="radio"
                    accessibilityLabel={h}
                    accessibilityState={{ checked: activa, selected: activa }}
                    onPress={() => alElegirHora?.(h)}
                    style={{
                      minHeight: medida.areaTactil,
                      minWidth: medida.areaTactil,
                      paddingHorizontal: espacio[4],
                      borderRadius: radio.pildora,
                      borderWidth: 1,
                      borderColor: activa ? tema.accion : tema.borde,
                      backgroundColor: activa ? tema.accion : tema.superficieElevada,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Dato colorTexto={activa ? tema.sobreAccion : tema.texto}>{h}</Dato>
                  </Pressable>
                );
              })}
            </VistaConEtiqueta>
          )}
          {!horaFija && ayudaHora ? <Text style={[sans("pie"), { color: tema.textoTerciario }]}>{ayudaHora}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function Leyenda() {
  const tema = useTema();
  const muestras: { clave: EstadoDia; texto: string }[] = [
    { clave: "disponible", texto: "Disponible" },
    { clave: "elegida", texto: "Elegida" },
    { clave: "apagada", texto: "No disponible" },
  ];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: espacio[5], rowGap: espacio[2] }}
    >
      {muestras.map((m) => (
        <View key={m.clave} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              width: 16,
              height: 16,
              borderRadius: 5,
              borderTopRightRadius: 0,
              ...(m.clave === "apagada" ? { borderWidth: 1, borderColor: tema.bordeCampo } : pinta(m.clave, tema)),
            }}
          />
          <Text style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>{m.texto}</Text>
        </View>
      ))}
    </View>
  );
}
