import { ErrorRepositorio } from '../repositorio';
import type { ServiciosEnVivo } from '../servicios/en-vivo';
import type { ContextoApi } from './contexto';

/** El servidor saluda apenas se conecta y late cada 15 s: si calla más que esto, algo retiene el flujo. */
const SALUDO_MS = 10_000;
const LATIDO_MS = 45_000;
const CONSULTA_MS = 10_000;
const ESPERA_MIN = 3_000;
const ESPERA_MAX = 60_000;

const pausa = (ms: number, senal: AbortSignal) =>
  new Promise<void>((listo) => {
    if (senal.aborted) return listo();
    const fin = () => {
      clearTimeout(t);
      senal.removeEventListener('abort', fin);
      listo();
    };
    const t = setTimeout(fin, ms);
    senal.addEventListener('abort', fin);
  });

export interface EventoServidor {
  tipo: string;
  id: string;
  datos: string;
}

/** Los eventos completos de un trozo de `text/event-stream`, y lo que quedó a medias. */
export function partirEventos(texto: string): { eventos: EventoServidor[]; resto: string } {
  const partes = texto.replace(/\r\n/g, '\n').split('\n\n');
  const resto = partes.pop() ?? '';
  const eventos = partes.flatMap((p) => {
    const e: EventoServidor = { tipo: '', id: '', datos: '' };
    for (const linea of p.split('\n')) {
      const [, campo, valor = ''] = /^(event|id|data): ?(.*)$/.exec(linea) ?? [];
      if (campo === 'event') e.tipo = valor;
      else if (campo === 'id') e.id = valor;
      else if (campo === 'data') e.datos += valor;
    }
    return e.tipo ? [e] : [];
  });
  return { eventos, resto };
}

export function crearEnVivoApi({ conSesion, protegida, pedirCrudo, olvidar }: ContextoApi): ServiciosEnVivo {
  return {
    escucharMensajes: async (alLlegar, senal) => {
      let cursor: number | null = null;
      let espera = ESPERA_MIN;
      /** Un proxy que guarda el flujo no lo deja pasar: entonces se pregunta cada tanto. */
      let preguntando = false;
      const llego = () => {
        olvidar();
        alLlegar();
      };

      const seguir = async () => {
        const corte = new AbortController();
        const cortar = () => corte.abort();
        senal.addEventListener('abort', cortar);
        let guardia = setTimeout(cortar, SALUDO_MS);
        let saludo = false;
        try {
          const r = await protegida(() => pedirCrudo(`/mensajes/eventos${cursor === null ? '' : `?despues=${cursor}`}`, { signal: corte.signal }));
          const lector = r.body?.getReader();
          if (!lector) return;
          const letras = new TextDecoder();
          let resto = '';
          for (;;) {
            const { done, value } = await lector.read();
            if (done) return;
            clearTimeout(guardia);
            guardia = setTimeout(cortar, LATIDO_MS);
            const p = partirEventos(resto + letras.decode(value, { stream: true }));
            resto = p.resto;
            for (const e of p.eventos) {
              if (e.id) cursor = Number(e.id);
              if (e.tipo === 'listo') {
                saludo = true;
                espera = ESPERA_MIN;
              } else if (e.tipo === 'mensaje') llego();
              else if (e.tipo === 'fin') return;
            }
          }
        } finally {
          clearTimeout(guardia);
          senal.removeEventListener('abort', cortar);
          if (corte.signal.aborted && !senal.aborted && !saludo) preguntando = true;
        }
      };

      const preguntar = async () => {
        const n: { items: unknown[]; cursor: number } = await conSesion(`/mensajes/novedades?despues=${cursor ?? 0}`);
        // La primera vez solo se toma el punto de partida.
        if (cursor !== null && n.items.length) llego();
        cursor = n.cursor;
        espera = CONSULTA_MS;
      };

      while (!senal.aborted) {
        try {
          await (preguntando ? preguntar() : seguir());
        } catch (e) {
          if (senal.aborted || (e instanceof ErrorRepositorio && e.codigo === 'no-autorizado')) return;
          espera = Math.min(espera * 2, ESPERA_MAX);
        }
        await pausa(espera, senal);
      }
    },
  };
}
