import { createContext } from "react";

/** `true` dentro del hueco de foto de una TarjetaRifa: la FotoPremio lo llena, sin proporción ni esquinas propias. */
export const ContextoMarcoFoto = createContext(false);

/** `true` encima de la foto de una TarjetaRifa: el sello va en cápsula blanca para leerse siempre. */
export const ContextoSobreFoto = createContext(false);
