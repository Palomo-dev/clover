/** Lo que la persona buscó, guardado solo en este teléfono. */
import { conReciente, leerRecientes, sinReciente } from "@clover/datos-compradores";
import { useSyncExternalStore } from "react";
import { guardarPreferencia, leerPreferencia, suscribirPreferencias } from "@/datos/preferencias";

const leer = () => leerPreferencia("busquedas");
const guardar = (lista: string[]) => guardarPreferencia("busquedas", JSON.stringify(lista));

export const useRecientes = (): string[] => leerRecientes(useSyncExternalStore(suscribirPreferencias, leer, leer));
export const recordarBusqueda = (q: string): void => guardar(conReciente(leerRecientes(leer()), q));
export const quitarBusqueda = (q: string): void => guardar(sinReciente(leerRecientes(leer()), q));
export const borrarBusquedas = (): void => guardar([]);
