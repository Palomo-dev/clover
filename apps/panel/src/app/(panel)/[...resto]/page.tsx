import { notFound } from "next/navigation";

/** Cualquier dirección que no existe muestra «No encontramos esta página» dentro del panel, con el menú a la mano. */
export default function SinRuta() {
  notFound();
}
