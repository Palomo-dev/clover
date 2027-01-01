/**
 * Los comentarios del en vivo y el campo para escribir. Todo es texto de personas: se pinta como texto y no se traduce.
 * La lista sigue lo último solo si quien mira está abajo; si subió a leer, lo que lee no se mueve.
 */
import { LARGO_COMENTARIO_VIVO, type ComentarioVivo } from "@clover/datos-compradores";
import { Pressable, TextInput, useEtiqueta } from "@clover/ui-movil";
import { useRef, useState, type ComponentRef } from "react";
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type TextStyle, type ViewStyle } from "react-native";
import { SinTraducir } from "@/idiomas";
import { Avatar, BotonIcono, Icono, ProveedorTema, Texto } from "@/locales";
import { claro, color, estiloFamilia } from "@/tema";
import { IconoFijar } from "./iconos";
import { AvatarRifador, ganadora, SOMBRA_LETRA } from "./piezas";
import type { ComentarioEnLista } from "./usar-en-vivo";

/** A menos de esto del final, todavía está siguiendo lo último. */
const CERCA = 48;
const INSIGNIA = { rifador: "Rifador", clover: "Equipo" } as const;
const LETRA: TextStyle = { fontSize: 15, lineHeight: 20 };

function Cara({ c }: { c: ComentarioVivo }) {
  if (c.autor === "clover")
    return (
      <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }}>
        <Icono nombre="verificado" tamano={16} color={color.sobreProtagonista} />
      </View>
    );
  if (c.autor === "rifador") return <AvatarRifador rifador={{ nombre: c.alias, ...(c.foto ? { foto: c.foto } : {}) }} tamano={32} />;
  return <Avatar iniciales={c.alias.slice(0, 2).toUpperCase()} foto={c.foto} tamano={32} />;
}

export function PreguntaFijada({ comentario: c }: { comentario: ComentarioVivo }) {
  return (
    <ProveedorTema nombre="claro">
      <View style={[{ gap: 4, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: claro.superficieElevada }, ganadora(16)]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <IconoFijar tinta={color.autoridad} />
          <Texto nivel="rotulo" tono="verde">
            Pregunta fijada
          </Texto>
        </View>
        <SinTraducir>
          <Texto numberOfLines={4} style={LETRA}>
            <Texto style={[LETRA, estiloFamilia(700)]}>{c.alias}</Texto>
            {`  ${c.texto}`}
          </Texto>
        </SinTraducir>
      </View>
    </ProveedorTema>
  );
}

function Comentario({ c }: { c: ComentarioEnLista }) {
  const alias = <Texto style={[LETRA, SOMBRA_LETRA, estiloFamilia(700)]}>{c.alias}</Texto>;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 9 }}>
      <Cara c={c} />
      <View style={{ flex: 1, paddingTop: 4 }}>
        {c.autor === "comprador" ? (
          <SinTraducir>
            <Texto style={[LETRA, SOMBRA_LETRA]}>
              {alias}
              {`  ${c.texto}`}
            </Texto>
          </SinTraducir>
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6 }}>
              <SinTraducir>{alias}</SinTraducir>
              <View style={{ paddingHorizontal: 7, borderRadius: 10, backgroundColor: color.energia }}>
                <Texto style={[estiloFamilia(700), { fontSize: 12, lineHeight: 19, color: color.sobreEnergia }]}>{INSIGNIA[c.autor]}</Texto>
              </View>
            </View>
            <SinTraducir>
              <Texto style={[LETRA, SOMBRA_LETRA]}>{c.texto}</Texto>
            </SinTraducir>
          </>
        )}
      </View>
    </View>
  );
}

export function ListaComentarios({ comentarios, style }: { comentarios: ComentarioEnLista[]; style?: ViewStyle }) {
  const decir = useEtiqueta();
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const abajo = useRef(true);
  if (comentarios.length === 0) return <Texto style={[LETRA, SOMBRA_LETRA]}>Todavía no hay comentarios.</Texto>;
  return (
    <ScrollView
      ref={lista}
      role="log"
      accessibilityLabel={decir("Comentarios")}
      testID="comentarios"
      style={[{ flexGrow: 0, flexShrink: 1 }, style]}
      contentContainerStyle={{ gap: 10 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={64}
      // Si arriba salen los más viejos, lo que está leyendo se queda quieto.
      maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }: NativeSyntheticEvent<NativeScrollEvent>) => {
        abajo.current = contentSize.height - contentOffset.y - layoutMeasurement.height < CERCA;
      }}
      onContentSizeChange={() => abajo.current && lista.current?.scrollToEnd({ animated: false })}
      onLayout={() => abajo.current && lista.current?.scrollToEnd({ animated: false })}
    >
      {comentarios.map((c) => (
        <Comentario key={c.clave} c={c} />
      ))}
    </ScrollView>
  );
}

const CAMPO: ViewStyle = { minHeight: 48, justifyContent: "center", paddingHorizontal: 18, borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,255,255,0.24)", backgroundColor: "rgba(12,18,16,0.6)" };

/**
 * Escribir un comentario. Sin cuenta, tocarlo abre la hoja para entrar. Al enviar se limpia de una; si no quedó, vuelve
 * el texto con el motivo.
 */
export function CampoComentario({ conCuenta, puede, alEnviar, alPedirCuenta }: { conCuenta: boolean; puede: boolean; alEnviar: (texto: string) => Promise<string | null>; alPedirCuenta: () => void }) {
  const [texto, setTexto] = useState("");
  const [motivo, setMotivo] = useState<string | null>(null);
  if (conCuenta && !puede) return <Texto nivel="pieFuerte">No puedes comentar en este en vivo. Puedes seguir viéndolo.</Texto>;

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio) return;
    setTexto("");
    setMotivo(null);
    const fallo = await alEnviar(limpio);
    if (!fallo) return;
    setMotivo(fallo);
    // Si ya empezó a escribir otro, no se lo borra.
    setTexto((t) => t || limpio);
  };
  if (!conCuenta)
    return (
      <Pressable onPress={alPedirCuenta} accessibilityRole="button" style={CAMPO}>
        <Texto>Escribe un comentario</Texto>
      </Pressable>
    );
  return (
    <View style={{ gap: 8 }}>
      {motivo ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[{ flexDirection: "row", gap: 6, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: claro.alertaSuave }, ganadora(12)]}>
          <View style={{ marginTop: 2 }}>
            <Icono nombre="alerta" tamano={16} color={claro.alertaTexto} />
          </View>
          <Texto nivel="pieFuerte" style={{ flex: 1, color: claro.alertaTexto }}>
            {motivo}
          </Texto>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <TextInput
          style={[CAMPO, estiloFamilia(500), { flex: 1, height: 48, fontSize: 16, color: color.lienzo }]}
          accessibilityLabel="Escribe un comentario"
          placeholder="Escribe un comentario"
          placeholderTextColor={color.lienzo}
          selectionColor={color.protagonista}
          keyboardAppearance="dark"
          returnKeyType="send"
          autoComplete="off"
          maxLength={LARGO_COMENTARIO_VIVO}
          maxFontSizeMultiplier={1.4}
          value={texto}
          onChangeText={(v) => {
            setTexto(v);
            setMotivo(null);
          }}
          onSubmitEditing={() => void enviar()}
        />
        {texto.trim() ? (
          <ProveedorTema nombre="claro">
            <BotonIcono variante="relleno" icono="enviar" etiqueta="Enviar comentario" onPress={() => void enviar()} />
          </ProveedorTema>
        ) : null}
      </View>
    </View>
  );
}
