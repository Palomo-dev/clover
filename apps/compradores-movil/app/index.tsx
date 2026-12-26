import { Redirect } from "expo-router";
import { useApp } from "@/estado/app";
import { yaEligioIdioma } from "@/idiomas";

/** Entrada: la primera vez, idioma y país, y C18 Intereses; después, C17 Descubrir. */
export default function Entrada() {
  const { primerIngreso } = useApp();
  return <Redirect href={!primerIngreso ? "/descubrir" : yaEligioIdioma() ? "/intereses" : "/bienvenida"} />;
}
