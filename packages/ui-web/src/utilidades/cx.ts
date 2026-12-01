/** Une nombres de clase, ignorando los falsos. */
export const cx = (...clases: (string | false | null | undefined)[]): string => clases.filter(Boolean).join(" ");
