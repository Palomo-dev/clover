import { Redirect } from "expo-router";
import { useApp } from "@/estado/app";

/** Entrada: al primer ingreso, C18 Intereses; después, C17 Descubrir. */
export default function Entrada() {
  const { primerIngreso } = useApp();
  return <Redirect href={primerIngreso ? "/intereses" : "/descubrir"} />;
}
