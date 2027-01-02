/** Un archivo subido, por la ruta del panel que lo pide con la sesión de quien lo abre. Se abre en otra pestaña. */
export const hrefVideoPremio = (ref: string) => `/rifas/video?ref=${encodeURIComponent(ref)}`;
export const hrefArchivo = (ref: string) => `/rifas/archivo?ref=${encodeURIComponent(ref)}`;
/** Solo lo guardado tiene referencia: sin ella no hay nada que abrir y el botón «Ver» no sale. */
export const hrefGuardado = (ref: string | undefined) => (ref?.startsWith("ARC-") ? hrefArchivo(ref) : undefined);
/** Un documento de la rifa que arma el servidor, en PDF, para verlo en otra pestaña. */
export const hrefDocumentoRifa = (rifa: string, clave: string) => `/rifas/documento?rifa=${encodeURIComponent(rifa)}&clave=${encodeURIComponent(clave)}&formato=pdf&ver=1`;
