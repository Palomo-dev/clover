"use client";
import { useEffect, useRef, type RefObject } from "react";

const ENFOCABLES =
  'a[href],area[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

const enfocables = (raiz: HTMLElement): HTMLElement[] =>
  Array.from(raiz.querySelectorAll<HTMLElement>(ENFOCABLES)).filter((el) => !el.hasAttribute("inert") && el.getAttribute("aria-hidden") !== "true");

/**
 * Comportamiento de una capa modal (Dialogo, HojaInferior):
 * - al abrir, guarda el foco y lo lleva al primer control (o a la capa);
 * - Tab y Mayús+Tab quedan atrapados dentro;
 * - Escape cierra;
 * - al cerrar, el foco vuelve a quien abrió la capa;
 * - el fondo no se desplaza mientras está abierta.
 */
export function useCapaModal(ref: RefObject<HTMLElement | null>, abierta: boolean, alCerrar: () => void, activa = true) {
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });

  useEffect(() => {
    if (!abierta || !activa) return;
    const capa = ref.current;
    if (!capa) return;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const primero = capa.querySelector<HTMLElement>("[data-autofoco]") ?? enfocables(capa)[0] ?? capa;
    primero.focus();

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        cerrar.current();
        return;
      }
      if (e.key !== "Tab") return;
      const lista = enfocables(capa);
      if (lista.length === 0) {
        e.preventDefault();
        capa.focus();
        return;
      }
      const inicio = lista[0];
      const fin = lista[lista.length - 1];
      if (!inicio || !fin) return;
      const actual = document.activeElement;
      if (e.shiftKey && (actual === inicio || actual === capa || !capa.contains(actual))) {
        e.preventDefault();
        fin.focus();
      } else if (!e.shiftKey && (actual === fin || !capa.contains(actual))) {
        e.preventDefault();
        inicio.focus();
      }
    };
    document.addEventListener("keydown", alTeclear, true);
    const desbordeAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", alTeclear, true);
      document.body.style.overflow = desbordeAnterior;
      anterior?.focus();
    };
  }, [abierta, activa, ref]);
}
