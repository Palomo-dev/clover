/** Un archivo subido, por la ruta del panel que lo pide con la sesión de quien lo abre. Se abre en otra pestaña. */
export const hrefVideoPremio = (ref: string) => `/rifas/video?ref=${encodeURIComponent(ref)}`;
export const hrefArchivo = (ref: string) => `/rifas/archivo?ref=${encodeURIComponent(ref)}`;
