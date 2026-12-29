import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { haySesionGuardada } from "@/datos/api";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Cargando, ErrorCarga, Pantalla } from "@/locales";

/**
 * Al abrir la app: con la sesión guardada en este celular → Inicio (R6), o R3 si todavía no ha enviado su identidad;
 * sin ella, o si ya no sirve → R1.
 * Sin conexión no se sabe si todavía sirve: se ofrece reintentar, sin borrarla.
 */
export default function Entrada() {
  const repo = useRepositorio();
  const { altaHecha, setAltaHecha } = useApp();
  const [estado, setEstado] = useState<"buscando" | "sin-sesion" | "sin-verificar" | "sin-red">(() => (repo.origen === "api" && !altaHecha && haySesionGuardada() ? "buscando" : "sin-sesion"));

  useEffect(() => {
    if (estado !== "buscando") return;
    let vivo = true;
    repo.obtenerSesion().then(
      (s) => {
        if (!vivo) return;
        if (!s) setEstado("sin-sesion");
        else if (s.rifador.verificacion || s.rifador.verificado) setAltaHecha(true);
        else setEstado("sin-verificar");
      },
      () => vivo && setEstado("sin-red"),
    );
    return () => {
      vivo = false;
    };
  }, [estado, repo, setAltaHecha]);

  if (altaHecha) return <Redirect href="/inicio" />;
  // «Más tarde», en esa pantalla, deja entrar a Inicio.
  if (estado === "sin-verificar") return <Redirect href="/alta/verificacion" />;
  if (estado === "sin-sesion") return <Redirect href="/alta/bienvenida" />;
  return (
    <Pantalla cabecera={{ marca: true, atras: false }}>
      {estado === "sin-red" ? <ErrorCarga titulo="No pudimos abrir tu cuenta" onReintentar={() => setEstado("buscando")} /> : <Cargando texto="Abriendo tu cuenta…" />}
    </Pantalla>
  );
}
