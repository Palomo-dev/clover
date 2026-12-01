/** Recursos que Metro empaqueta: un `require` de estos archivos devuelve un número de recurso. */
declare module "*.ttf" {
  const recurso: number;
  export default recurso;
}
