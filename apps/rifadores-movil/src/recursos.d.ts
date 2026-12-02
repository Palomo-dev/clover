/** Fuentes e imágenes importadas como recurso de Metro (devuelve el id del recurso). */
declare module "*.ttf" {
  const recurso: number;
  export default recurso;
}
declare module "*.png" {
  const recurso: number;
  export default recurso;
}

/**
 * `FormData.append(nombre, archivo, nombreArchivo)`: el tercer argumento existe en el navegador (Expo para web)
 * y en React Native se ignora. Los tipos de React Native solo declaran dos argumentos, y la subida de archivos de
 * `@clover/datos-rifadores` usa tres; esta declaración deja compilar la app sin tocar el paquete compartido.
 */
interface FormData {
  append(name: string, value: unknown, fileName?: string): void;
}
