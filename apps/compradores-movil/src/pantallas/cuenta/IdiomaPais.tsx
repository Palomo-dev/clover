/** Perfil → Idioma y país (tableros IdiomaPais, IdiomaCambiado y PaisCambiar). Sin cuenta también se elige: queda en el teléfono. */
import { nombrePais, type CodigoIdioma } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Traducida, fijarIdioma, fijarPais, idiomaActual, traductorDe, useIdioma, useIdiomaApp, usePaisApp } from "@/idiomas";
import { Boton, Enlace, Fila, Grupo, Hoja, Seccion, TituloGrande } from "@/locales";
import { espacio } from "@/tema";
import { Aparte, MarcoCuenta, useAvisoPropio } from "./piezas";
import { ListaPaises, OpcionesIdioma, useGuardarRegion } from "./region";

const AHORA: Record<CodigoIdioma, string> = { es: "Clover ya está en español.", en: "Clover ya está en inglés.", pt: "Clover ya está en portugués." };

function Contenido() {
  const { cambiar } = useLocalSearchParams<{ cambiar?: string }>();
  const { t } = useIdioma();
  const idioma = useIdiomaApp();
  const pais = usePaisApp();
  const guardar = useGuardarRegion();
  const aviso = useAvisoPropio();
  const c = useCarga((r) => r.paises(), []);
  const [abierta, setAbierta] = useState(cambiar === "pais");
  const [buscando, setBuscando] = useState(false);
  const [elegido, setElegido] = useState(pais);
  const datos = c.estado === "listo" ? c.datos.find((p) => p.codigo === pais) : undefined;

  const poner = (nuevo: CodigoIdioma, conDeshacer = true) => {
    const antes = idiomaActual();
    if (nuevo === antes) return;
    fijarIdioma(nuevo);
    guardar({ idioma: nuevo });
    // El aviso sale ya en el idioma nuevo.
    const decir = traductorDe(nuevo);
    aviso.mostrar(decir(AHORA[nuevo]), conDeshacer ? { texto: decir("Deshacer"), onPress: () => poner(antes, false) } : undefined);
  };
  const apoyo = datos?.disponible ? [datos.moneda?.nombre, `hora de ${datos.nombre}`].filter(Boolean).join(" · ") : pais === "CO" ? "Pesos colombianos" : "Todavía no disponible";
  const cerrar = () => {
    setAbierta(false);
    setBuscando(false);
  };
  const abrir = () => {
    setElegido(pais);
    setAbierta(true);
  };

  return (
    <MarcoCuenta
      testID="idioma-pais"
      capas={
        <>
          <Hoja
            visible={abierta}
            onCerrar={cerrar}
            titulo={t("Dónde participas")}
            acciones={
              <Boton
                bloque
                onPress={() => {
                  cerrar();
                  if (elegido === pais) return;
                  fijarPais(elegido);
                  guardar({ pais: elegido });
                  aviso.mostrar(t(`Ahora participas en ${nombrePais(elegido)}.`));
                }}
              >
                Listo
              </Boton>
            }
          >
            <View style={{ gap: espacio[2] }}>
              <ListaPaises
                suelta
                buscando={buscando}
                onBuscar={() => setBuscando(true)}
                elegido={elegido}
                onElegir={setElegido}
                onSinAbrir={(p) => {
                  cerrar();
                  fijarPais(p);
                  router.push(`/pais/${p}`);
                }}
              />
              <Aparte>Si te mudaste, cambia tu país y confirma tu celular de allá.</Aparte>
            </View>
          </Hoja>
          {aviso.nodo}
        </>
      }
    >
      <TituloGrande>Idioma y país</TituloGrande>
      <Seccion titulo="Idioma de la app">
        <OpcionesIdioma valor={idioma} onElegir={(x) => poner(x)} />
        <Aparte>Los mensajes y videos de otras personas siguen en el idioma en que los publicaron.</Aparte>
        {idioma !== "es" ? <Aparte>Vamos traduciendo Clover por partes. Lo que falta sale en español y te lo decimos arriba.</Aparte> : null}
      </Seccion>
      <Seccion titulo="Dónde participas">
        <Grupo>
          <Fila icono="ubicacion" titulo={nombrePais(pais)} detalle={apoyo} linea={false} derecha={<Enlace enFila onPress={abrir}>Cambiar</Enlace>} />
        </Grupo>
        <Aparte>Tus boletos no cambian si cambias de idioma o de país.</Aparte>
      </Seccion>
    </MarcoCuenta>
  );
}

export default function PantallaIdiomaPais() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}
