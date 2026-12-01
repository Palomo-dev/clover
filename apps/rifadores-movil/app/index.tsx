import { Redirect } from "expo-router";
import { useApp } from "@/estado/app";

/** Sin alta terminada → R1; con alta → Inicio (R6). */
export default function Entrada() {
  const { altaHecha } = useApp();
  return <Redirect href={altaHecha ? "/inicio" : "/alta/bienvenida"} />;
}
