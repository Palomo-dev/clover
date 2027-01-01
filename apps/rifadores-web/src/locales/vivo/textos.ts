import { capitalizar, mesEnPalabras, nombreDia } from '@clover/datos-rifadores';

const dos = (n: number) => String(n).padStart(2, '0');

/** 760 → «12:40»; con más de una hora, «1:02:05». */
export function reloj(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${dos(Math.floor((s % 3600) / 60))}:${dos(s % 60)}` : `${Math.floor(s / 60)}:${dos(s % 60)}`;
}

/** «Sábado 9 de enero», o como se diga en el idioma de la app. */
export function diaEnPalabras(fecha: string, idioma: string): string {
  if (idioma === 'es') return `${capitalizar(nombreDia(fecha))} ${Number(fecha.slice(8, 10))} de ${mesEnPalabras(fecha)}`;
  const texto = new Intl.DateTimeFormat(idioma === 'pt' ? 'pt-BR' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${fecha.slice(0, 10)}T00:00:00Z`));
  return capitalizar(texto);
}

/** «19:00» → «7:00 p. m.». */
export function horaEnPalabras(hora: string, idioma: string): string {
  const [h = 0, m = 0] = hora.split(':').map(Number);
  if (idioma === 'pt') return `${dos(h)}:${dos(m)}`;
  const tarde = h >= 12;
  return `${h % 12 || 12}:${dos(m)} ${idioma === 'en' ? (tarde ? 'PM' : 'AM') : tarde ? 'p. m.' : 'a. m.'}`;
}
