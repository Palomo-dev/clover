/**
 * Mensajes al instante. El proxy de `next.config.ts` comprime las respuestas y retiene este flujo hasta juntar un trozo
 * grande; por aquí pasa sin comprimir (`no-transform`), y cada evento llega apenas sale de la API.
 */
const API_INTERNA = process.env.CLOVER_API_INTERNA ?? 'http://127.0.0.1:8000';
const PASAN = ['authorization', 'cookie', 'x-clover-app', 'accept-language', 'last-event-id', 'x-forwarded-for'];

export async function GET(pedido: Request): Promise<Response> {
  const cabeceras = new Headers({ accept: 'text/event-stream' });
  for (const nombre of PASAN) {
    const valor = pedido.headers.get(nombre);
    if (valor) cabeceras.set(nombre, valor);
  }
  try {
    const r = await fetch(`${API_INTERNA}/mensajes/eventos${new URL(pedido.url).search}`, { headers: cabeceras, signal: pedido.signal, cache: 'no-store' });
    return new Response(r.body, {
      status: r.status,
      headers: { 'content-type': r.headers.get('content-type') ?? 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' },
    });
  } catch {
    return Response.json({ error: { codigo: 'SIN_CONEXION', mensaje: 'No pudimos conectar con Clover.' } }, { status: 502 });
  }
}
