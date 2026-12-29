import type { HTMLAttributes, ReactNode } from "react";
import type { NombreLogo } from "@clover/tokens/logos";
import { cx } from "../utilidades/cx";
import { BotonIcono } from "../base/BotonIcono";
import { Logo } from "../base/Logo";
import { InsigniaVerificado } from "../base/InsigniaVerificado";

export type VarianteCabecera = "logo" | "titulo" | "grande";

export interface CabeceraProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** «logo» firma de Clover; «titulo» volver + título; «grande» barra arriba y título en H1 debajo. */
  variante?: VarianteCabecera;
  titulo?: string;
  /** Segunda línea del título (variante «titulo»): «Moto Yamaha MT-03 2027». */
  subtitulo?: string;
  /** Insignia de rifador verificado junto al título (cabecera del chat con un rifador). */
  verificado?: boolean;
  /** Rótulo sobre el título grande: «Boletos». */
  rotulo?: string;
  /** Muestra el botón de volver. */
  alVolver?: () => void;
  /** Ícono del botón de volver: «atras» (por defecto) o «cerrar». */
  iconoVolver?: "atras" | "cerrar";
  /** Texto accesible del botón de volver. Por defecto «Volver» o «Cerrar». */
  etiquetaVolver?: string;
  /** Algo entre volver y el título (por ejemplo, el avatar en el chat). */
  inicio?: ReactNode;
  /** Botones de la derecha (BotonIcono). */
  acciones?: ReactNode;
  /** Línea inferior (cl-cabecera--linea). */
  linea?: boolean;
  /** Sin fondo, sobre video o foto. Es el reposo de toda cabecera; se conserva por compatibilidad. */
  transparente?: boolean;
  /**
   * Con esta prop la cabecera se queda pegada arriba: false, transparente sobre el lienzo;
   * true, en vidrio claro. Pásala en true cuando ya haya contenido debajo (la página se desplazó).
   */
  vidrio?: boolean;
  /** Logo de la variante «logo». En negativo usa «horizontal_negativo_sinfondo». */
  logo?: NombreLogo;
}

/** Cabecera móvil de 56 px (cl-cabecera, cl-cabecera-grande). */
export function Cabecera({
  variante = "titulo",
  titulo,
  subtitulo,
  verificado,
  rotulo,
  alVolver,
  iconoVolver = "atras",
  etiquetaVolver,
  inicio,
  acciones,
  linea,
  transparente,
  vidrio,
  logo = "horizontal_positivo_sinfondo",
  className,
  ...resto
}: CabeceraProps) {
  const clase = cx(
    "cl-cabecera",
    variante === "logo" && "cl-cabecera--marca",
    linea && "cl-cabecera--linea",
    transparente && !vidrio && "cl-cabecera--transparente",
    vidrio !== undefined && "cl-cabecera--fija",
    vidrio && "cl-vidrio cl-vidrio--claro cl-vidrio--barra",
    className,
  );
  const volver = alVolver && (
    <BotonIcono
      icono={iconoVolver}
      etiqueta={etiquetaVolver ?? (iconoVolver === "cerrar" ? "Cerrar" : "Volver")}
      onClick={alVolver}
    />
  );
  const derecha = acciones && <div className="cl-cabecera__acciones">{acciones}</div>;

  if (variante === "logo") {
    return (
      <header className={clase} {...resto}>
        <Logo variante={logo} alto={44} className="cl-cabecera__logo" />
        {derecha}
      </header>
    );
  }
  if (variante === "grande") {
    return (
      <>
        <header className={clase} {...resto}>
          {volver}
          {inicio}
          {derecha}
        </header>
        <div className="cl-cabecera-grande">
          {rotulo && <span className="cl-rotulo">{rotulo}</span>}
          <h1 className="cl-h1">{titulo}</h1>
        </div>
      </>
    );
  }
  return (
    <header className={clase} {...resto}>
      {volver}
      {inicio}
      {titulo && (
        <h1 className="cl-cabecera__titulo">
          {titulo}
          {verificado && <InsigniaVerificado tamano={16} decorativo={/verificad/i.test(subtitulo ?? "")} />}
          {subtitulo && <small>{subtitulo}</small>}
        </h1>
      )}
      {derecha}
    </header>
  );
}
