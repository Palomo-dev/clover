/**
 * R1 · Bienvenida y requisitos: las cuatro reglas, un ejemplo con números y lo que hay que tener a mano.
 * `?variante=` arriba (por defecto) · reglas · ejemplo (bajan hasta esa parte) · lectura · sin-conexion
 * `?modo=lectura` (desde «Repasa las reglas de una rifa» en R6): sin «Ten a mano» ni dock.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View, type ScrollViewInstance } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, Enlace, ErrorCarga, Esqueleto, Icono, Pantalla, Seccion, Tarjeta, Texto } from "@/locales";
import { claro, espacio } from "@/tema";
import { useAnclas } from "@/flujos/f4/anclas";
import { HojaDocumento, Nota, NOTA_AUTORIZACION } from "@/flujos/f4/componentes";
import { armarReglas, EjemploMoto, ListaReglas, TenAMano } from "@/flujos/f4/reglas";

export default function Bienvenida() {
  const { variante, modo } = useLocalSearchParams<{ variante?: string; modo?: string }>();
  const lectura = modo === "lectura" || variante === "lectura";
  const reglas = useCarga((r) => r.obtenerReglas());
  const [documento, setDocumento] = useState(false);
  const [sinConexion, setSinConexion] = useState(variante === "sin-conexion");
  const scroll = useRef<ScrollViewInstance>(null);
  const { marcar, y } = useAnclas<string>();

  // Solo para revisar la pantalla por partes: baja hasta las reglas o hasta el ejemplo.
  useEffect(() => {
    if (reglas.estado !== "listo" || (variante !== "reglas" && variante !== "ejemplo")) return;
    const t = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y(variante) - espacio[3]), animated: false }), 300);
    return () => clearTimeout(t);
  }, [reglas.estado, variante, y]);

  const reintentar = () => {
    setSinConexion(false);
    reglas.reintentar();
  };

  const falla = sinConexion || reglas.estado === "error";
  const contenido =
    reglas.estado === "cargando" ? (
      <View accessible accessibilityLabel="Cargando las reglas" style={{ gap: espacio[4] }}>
        <Esqueleto alto={24} ancho="60%" />
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} alto={72} />
        ))}
      </View>
    ) : reglas.estado === "error" ? null : (
      <>
        <View {...marcar("reglas")}>
          <Seccion titulo={`${armarReglas(reglas.datos).length} reglas para cada rifa`} style={{ gap: 0 }}>
            <ListaReglas reglas={reglas.datos} />
          </Seccion>
          <Nota style={{ marginTop: 22 }}>{NOTA_AUTORIZACION}</Nota>
        </View>
        <View {...marcar("ejemplo")}>
          <EjemploMoto reglas={reglas.datos} />
        </View>
        {lectura ? null : (
          <View style={{ marginTop: espacio[2] }}>
            <TenAMano />
          </View>
        )}
        <Enlace onPress={() => setDocumento(true)}>Lee las reglas completas</Enlace>
        <Texto nivel="pie" tono="secundario">
          Solo mayores de 18 años pueden crear rifas o comprar boletos.
        </Texto>
      </>
    );
  const hoja = <HojaDocumento cual={documento ? "terminos" : null} onCerrar={() => setDocumento(false)} />;

  if (lectura) {
    return (
      <Pantalla cabecera={{ titulo: "Reglas de una rifa" }}>
        {falla ? <ErrorCarga titulo="No pudimos cargar las reglas" onReintentar={reintentar} /> : contenido}
        {hoja}
      </Pantalla>
    );
  }

  return (
    <Pantalla
      cabecera={{ marca: true, atras: false }}
      scrollProps={{ ref: scroll }}
      accion={
        <>
          <Boton texto="Crear cuenta" variante="compra" bloque onPress={() => router.push("/alta/registro")} />
          <View style={{ paddingVertical: espacio[2] }}>
            <Enlace centrado onPress={() => router.push("/alta/ingresar")}>
              ¿Ya tienes cuenta? Ingresar
            </Enlace>
          </View>
        </>
      }
    >
      <View style={{ marginTop: espacio[4], gap: 14 }}>
        <Texto nivel="display" accessibilityRole="header" style={{ fontSize: 44, lineHeight: 46 }}>
          {"Rifas revisadas.\nReglas claras."}
        </Texto>
        {falla ? null : (
          <Texto tono="secundario" style={{ fontSize: 17, lineHeight: 25 }}>
            Conoce qué revisa Clover y qué te pedimos. Estas reglas te protegen a ti y a quienes te compran.
          </Texto>
        )}
      </View>
      {falla ? (
        <Tarjeta style={{ gap: 0 }}>
          <View accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Icono nombre="sin-red" tamano={24} color={claro.texto} />
            <Texto nivel="h3" style={{ marginTop: espacio[3] }}>
              No pudimos cargar las reglas
            </Texto>
            <Texto nivel="pie" tono="secundario" style={{ marginTop: 2 }}>
              Revisa tu conexión. Puedes crear tu cuenta y leerlas después.
            </Texto>
          </View>
          <Boton texto="Reintentar" variante="secundario" compacto onPress={reintentar} style={{ alignSelf: "flex-start", marginTop: espacio[4] }} />
        </Tarjeta>
      ) : (
        contenido
      )}
      {hoja}
    </Pantalla>
  );
}
