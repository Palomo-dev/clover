/** Primera vez (tableros IdiomaInicio, PaisInicio y PaisBuscar): en qué idioma y desde qué país. */
import type { CodigoIdioma } from "@clover/datos-compradores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useApp } from "@/estado/app";
import { Traducida, fijarIdioma, fijarPais, idiomaDelTelefono, useIdioma, usePaisApp } from "@/idiomas";
import { Boton, Cabecera, Desplazable, Pantalla, PieFijo, Texto, useAtrasAndroid } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { espacio } from "@/tema";
import { ListaPaises, OpcionesIdioma, useGuardarRegion } from "./region";

const NOMBRE: Record<CodigoIdioma, string> = { es: "español", en: "inglés", pt: "portugués" };

function Titulo({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={{ gap: espacio[1] }}>
      <Texto nivel="h1">{titulo}</Texto>
      <Texto tono="2">{texto}</Texto>
    </View>
  );
}

function PasoIdioma() {
  const { t } = useIdioma();
  const guardar = useGuardarRegion();
  const [delTelefono] = useState(idiomaDelTelefono);
  const [idioma, setIdioma] = useState<CodigoIdioma>(delTelefono);
  return (
    <Pantalla sinZonaInferior testID="bienvenida">
      <Cabecera marca />
      <Desplazable contentContainerStyle={{ gap: espacio[4] }}>
        <Titulo titulo="¿En qué idioma te hablamos?" texto={`Tu celular está en ${NOMBRE[delTelefono]}. Lo puedes cambiar cuando quieras.`} />
        <OpcionesIdioma
          valor={idioma}
          onElegir={(c) => {
            setIdioma(c);
            fijarIdioma(c);
          }}
        />
      </Desplazable>
      <PieFijo>
        <Boton
          bloque
          etiqueta={t("Continuar")}
          onPress={() => {
            fijarIdioma(idioma);
            guardar({ idioma });
            router.push("/bienvenida?paso=pais");
          }}
        >
          Continuar
        </Boton>
      </PieFijo>
    </Pantalla>
  );
}

function PasoPais() {
  const { t } = useIdioma();
  const { primerIngreso } = useApp();
  const guardar = useGuardarRegion();
  const [elegido, setElegido] = useState(usePaisApp());
  const [buscando, setBuscando] = useState(false);
  const seguir: Href = primerIngreso ? "/intereses" : "/descubrir";
  const atras = () => (buscando ? setBuscando(false) : volverAtras("/bienvenida"));
  useAtrasAndroid(() => {
    setBuscando(false);
    return true;
  }, buscando);
  const listo = () => {
    fijarPais(elegido);
    guardar({ pais: elegido });
    router.replace(seguir);
  };
  return (
    <Pantalla sinZonaInferior={!buscando} testID="bienvenida-pais">
      <Cabecera onAtras={atras} titulo={buscando ? t("Otro país") : undefined} />
      <Desplazable contentContainerStyle={{ gap: espacio[4] }} keyboardShouldPersistTaps="handled">
        {buscando ? null : <Titulo titulo="¿En qué país vives?" texto="Cada país tiene sus propias rifas, su moneda y sus reglas." />}
        <ListaPaises
          buscando={buscando}
          onBuscar={() => setBuscando(true)}
          elegido={elegido}
          onElegir={(p) => {
            setElegido(p);
            setBuscando(false);
          }}
          onSinAbrir={(p) => {
            fijarPais(p);
            router.push(`/pais/${p}`);
          }}
        />
      </Desplazable>
      {buscando ? null : (
        <PieFijo>
          <Boton bloque onPress={listo}>
            Continuar
          </Boton>
        </PieFijo>
      )}
    </Pantalla>
  );
}

export default function PantallaBienvenida() {
  const { paso } = useLocalSearchParams<{ paso?: string }>();
  return <Traducida>{paso === "pais" ? <PasoPais /> : <PasoIdioma />}</Traducida>;
}
