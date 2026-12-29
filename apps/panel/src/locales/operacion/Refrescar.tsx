"use client";
/** Vuelve a pedir la pantalla cada tantos segundos, para que lo nuevo aparezca solo. No pinta nada. */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function Refrescar({ cada }: { cada: number }) {
  const router = useRouter();
  useEffect(() => {
    const reloj = setInterval(() => {
      // No le borra a nadie lo que está marcando o escribiendo.
      if (document.visibilityState === "visible" && !document.activeElement?.closest("form")) router.refresh();
    }, cada * 1000);
    return () => clearInterval(reloj);
  }, [cada, router]);
  return null;
}
