import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Icono } from "../base/Icono";
import { Vidrio } from "../base/Vidrio";
import { useIdioma } from "../idiomas/Idioma";
import { FotoPremio } from "./FotoPremio";
import { Progreso } from "./Progreso";
import { SelloGarantias, type NivelGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface TarjetaRifaProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  titulo: string;
  /** Precio por boleto, ya formateado: «$ 80.000». */
  precio: string;
  /** Fecha del sorteo, ya formateada: «15/01/2027». */
  fechaSorteo: string;
  /** Sobre la foto, en vez de la fecha: «Sortea en 23 días». */
  faltan?: string;
  /** Compra mínima, bajo el precio: «Desde 5: $ 10.000». Solo si la rifa la tiene. */
  minimo?: string;
  /** Dónde se vende: «Todo el país», «Solo Medellín». */
  alcance?: string;
  /** Texto del botón de la destacada; en un combo, «Elegir número». */
  textoElegir?: string;
  /** «Lotería de Medellín», junto al rifador. */
  loteria?: string;
  /** Cuántos boletos tiene la rifa: «1.000 boletos». */
  boletos?: string;
  vendidos?: number;
  total?: number;
  /** Los que quedan por comprar. Pásalo si hay números en reserva; si no, total menos vendidos. */
  disponibles?: number;
  /** Valor del premio (solo en la destacada): «$ 32.000.000». */
  premio?: string;
  rifador?: string;
  verificado?: boolean;
  /**
   * «fila» (por defecto) con la foto a la izquierda; «vertical», la de las apps, con la foto arriba; «catalogo», la de
   * las webs desde 768 px: más compacta, con el sello al pie. Destacada, «catalogo» va a lo ancho: foto y bloque Trébol.
   */
  formato?: "vertical" | "fila" | "catalogo";
  /** Bloque Trébol, una por pantalla (cl-rifa--destacada). En «fila» y «vertical» siempre es vertical. */
  destacada?: boolean;
  /** Etiqueta extra junto al sello: <Etiqueta tono="exito">3 premios</Etiqueta>. */
  etiqueta?: ReactNode;
  /** Nivel del sello. Por defecto «verificada», el que menos promete. */
  nivel?: NivelGarantias;
  /** Sello propio; null para quitarlo. */
  sello?: ReactNode;
  /**
   * Foto: <FotoPremio imagen="…" alt="…" />, un <img>, <picture>, <svg> o <Image fill> de Next. Por defecto, el
   * marcador de la categoría. El hueco impone la proporción y recorta lo que sobra.
   */
  foto?: ReactNode;
  /** Ícono de la categoría para el marcador, cuando la rifa no tiene foto. */
  categoria?: NombreIcono;
  /**
   * Botón de guardar, sobre la foto: <BotonIcono icono="guardar" etiqueta="Guardar" variante="sobre-video" />.
   * Con él la tarjeta es un <article> y el enlace (o el botón) queda en el título, extendido a toda la tarjeta.
   */
  guardar?: ReactNode;
  /** Acción propia, en el lugar de «Elegir». Responde aparte de la tarjeta. */
  accion?: ReactNode;
  /** La tarjeta es un enlace. */
  href?: string;
  /** Sin href, la tarjeta es un botón. */
  alPresionar?: () => void;
  /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
  comoEnlace?: ElementType;
  /** Nivel del título. Por defecto h3. */
  nivelTitulo?: 2 | 3 | 4;
}

/** Tarjeta de rifa (cl-rifa): el precio por boleto manda; siempre dice cuándo se sortea, cuánto va vendido y el sello. */
export function TarjetaRifa({
  titulo,
  precio,
  fechaSorteo,
  faltan,
  minimo,
  alcance,
  textoElegir = "Elegir números",
  loteria,
  boletos,
  vendidos,
  total,
  disponibles,
  premio,
  rifador,
  verificado,
  formato = "fila",
  destacada = false,
  etiqueta,
  nivel,
  sello = <SelloGarantias nivel={nivel} />,
  foto,
  categoria,
  guardar,
  accion,
  href,
  alPresionar,
  comoEnlace,
  nivelTitulo = 3,
  className,
  ...resto
}: TarjetaRifaProps) {
  const { t } = useIdioma();
  const hay = (n: ReactNode) => n !== undefined && n !== null && n !== false;
  const hayProgreso = vendidos !== undefined && total !== undefined;
  const esEnlace = href !== undefined;
  const esBoton = !esEnlace && alPresionar !== undefined;
  // Un botón no puede ir dentro de un enlace ni de otro botón: con guardar o acción propia, el enlace pasa al título.
  const enTitulo = (hay(guardar) || hay(accion)) && (esEnlace || esBoton);
  // Dentro de un <button> solo vale contenido en línea: título y datos van en <span>.
  const enLinea = esBoton && !enTitulo;
  const catalogo = formato === "catalogo";
  const vertical = !catalogo && (destacada || formato === "vertical");
  const Enlace = comoEnlace ?? "a";
  const Titulo = (enLinea ? "span" : `h${nivelTitulo}`) as ElementType;
  const Datos = enLinea ? "span" : "p";
  const Caja = enLinea ? "span" : "div";
  const clase = cx(
    "cl-rifa",
    vertical && "cl-rifa--vertical",
    catalogo && "cl-rifa--catalogo",
    // A lo ancho, el Trébol va solo en el bloque de la derecha.
    destacada && (catalogo ? "cl-rifa--ancha" : "cl-rifa--destacada cl-bloque--trebol"),
    enTitulo && "cl-rifa--con-guardar",
    className,
  );

  let tituloFinal: ReactNode = titulo;
  if (enTitulo) {
    tituloFinal = esEnlace ? (
      <Enlace className="cl-rifa__enlace" href={href}>
        {titulo}
      </Enlace>
    ) : (
      <button type="button" className="cl-rifa__enlace" onClick={alPresionar}>
        {titulo}
      </button>
    );
  }

  const lineaRifador = (rifador || loteria) && (
    <span className="cl-rifa__rifador">
      {rifador && (
        <span className="cl-rifa__firma">
          <span className="cl-rifa__quien">{rifador}</span>
          {verificado && <Verificado soloIcono />}
        </span>
      )}
      {rifador && loteria && (vertical || (catalogo && destacada)) && <span aria-hidden="true">·</span>}
      {loteria && <span className="cl-rifa__quien">{t(loteria)}</span>}
    </span>
  );
  const libres = disponibles ?? (hayProgreso ? Math.max(0, total - vendidos) : 0);
  const quedan = t(`${formatearEntero(libres)} ${libres === 1 ? "disponible" : "disponibles"}`);

  const cuerpoCatalogo = () => {
    const chapaSello = (hay(sello) || hay(etiqueta)) && (
      <Caja className="cl-rifa__pie">
        {sello}
        {etiqueta}
      </Caja>
    );
    const cifra = (
      <Caja className="cl-rifa__cifra">
        <span className={`cl-rifa__valor${/^[A-Z]|.{10}/.test(t(precio)) ? " cl-rifa__valor--largo" : ""}`}>{t(precio)}</span>
        <span className="cl-rifa__rotulo">{t("por boleto")}</span>
        {minimo && <span className="cl-rifa__minimo">{t(minimo)}</span>}
      </Caja>
    );
    const progreso = hayProgreso ? (
      <Progreso vendidos={vendidos} total={total} fina texto={quedan} />
    ) : (
      boletos && <Datos className="cl-rifa__rotulo">{boletos}</Datos>
    );
    // Toda la tarjeta es el enlace: el botón solo lo dibuja.
    const elegir = hay(accion) ? (
      <div className="cl-rifa__accion">{accion}</div>
    ) : (
      (esEnlace || esBoton) && (
        <span className={cx("cl-btn cl-rifa__elegir", !destacada && "cl-btn--compacto")} aria-hidden="true">
          {t(destacada ? textoElegir : "Elegir")}
          {destacada && <Icono nombre="adelante" tamano={20} />}
        </span>
      )
    );
    return (
      <>
        <Caja className="cl-rifa__foto">{foto ?? <FotoPremio categoria={categoria} tamanoIcono={48} />}</Caja>
        <Vidrio modo="oscuro" como="span" className="cl-rifa__chapa cl-rifa__chapa--fecha">
          {t(faltan ?? `Sortea el ${fechaSorteo}`)}
        </Vidrio>
        {alcance && (
          <Vidrio modo="oscuro" como="span" className="cl-rifa__chapa cl-rifa__chapa--alcance">
            <Icono nombre="ubicacion" tamano={16} />
            {t(alcance)}
          </Vidrio>
        )}
        {hay(guardar) && <div className="cl-rifa__guardar">{guardar}</div>}
        <Caja className={cx("cl-rifa__cuerpo", destacada && "cl-rifa--destacada cl-bloque--trebol")}>
          {destacada && chapaSello}
          <Titulo className="cl-rifa__nombre">{tituloFinal}</Titulo>
          {lineaRifador}
          {destacada && premio && <Datos className="cl-rifa__premio">{t(`Premio de ${premio}`)}</Datos>}
          {destacada ? (
            <>
              {cifra}
              {progreso}
              {elegir}
            </>
          ) : (
            <>
              <Caja className="cl-rifa__venta">
                {cifra}
                {elegir}
              </Caja>
              {progreso}
              {chapaSello}
            </>
          )}
        </Caja>
      </>
    );
  };

  const cuerpo = catalogo ? cuerpoCatalogo() : vertical ? (
    <>
      <Caja className="cl-rifa__foto">{foto ?? <FotoPremio categoria={categoria} tamanoIcono={48} />}</Caja>
      <Vidrio modo="oscuro" como="span" className="cl-rifa__chapa cl-rifa__chapa--fecha">
        {t(faltan ?? `Sortea el ${fechaSorteo}`)}
      </Vidrio>
      {alcance && (
        <Vidrio modo="oscuro" como="span" className="cl-rifa__chapa cl-rifa__chapa--alcance">
          <Icono nombre="ubicacion" tamano={16} />
          {t(alcance)}
        </Vidrio>
      )}
      {(hay(sello) || hay(etiqueta)) && (
        <Caja className="cl-rifa__sellos">
          {sello}
          {etiqueta}
        </Caja>
      )}
      {hay(guardar) && <div className="cl-rifa__guardar">{guardar}</div>}
      <Caja className="cl-rifa__cuerpo">
        <Titulo className="cl-rifa__nombre">{tituloFinal}</Titulo>
        {lineaRifador}
        {destacada && premio && <Datos className="cl-rifa__premio">{t(`Premio de ${premio}`)}</Datos>}
        <Caja className="cl-rifa__venta">
          <Caja className="cl-rifa__cifra">
            <span className={`cl-rifa__valor${/^[A-Z]|.{10}/.test(t(precio)) ? " cl-rifa__valor--largo" : ""}`}>{t(precio)}</span>
            <span className="cl-rifa__rotulo">{t("por boleto")}</span>
            {minimo && <span className="cl-rifa__minimo">{t(minimo)}</span>}
          </Caja>
          {hay(accion) ? (
            <div className="cl-rifa__accion">{accion}</div>
          ) : (
            (esEnlace || esBoton) && (
              // Toda la tarjeta es el enlace: esto solo lo dibuja.
              <span className="cl-btn cl-rifa__elegir" aria-hidden="true">
                {t("Elegir")}
                <Icono nombre="adelante" tamano={20} />
              </span>
            )
          )}
        </Caja>
        {hayProgreso ? <Progreso vendidos={vendidos} total={total} fina texto={quedan} /> : boletos && <Datos className="cl-rifa__rotulo">{boletos}</Datos>}
      </Caja>
    </>
  ) : (
    <>
      <Caja className="cl-rifa__foto">{foto ?? <FotoPremio categoria={categoria} tamanoIcono={32} />}</Caja>
      {hay(guardar) && <div className="cl-rifa__guardar">{guardar}</div>}
      <Caja className="cl-rifa__cuerpo">
        <Titulo className="cl-rifa__nombre">{tituloFinal}</Titulo>
        <Datos className="cl-rifa__datos">
          <span className="cl-rifa__precio">{t(precio)}</span>
          <span>{t(faltan ?? fechaSorteo)}</span>
          {boletos && <span>{boletos}</span>}
        </Datos>
        {minimo && <Datos className="cl-rifa__minimo">{t(minimo)}</Datos>}
        {lineaRifador}
        {hayProgreso && <Progreso vendidos={vendidos} total={total} fina />}
        {(hay(sello) || hay(etiqueta)) && (
          <Caja className="cl-rifa__pie">
            {sello}
            {etiqueta}
          </Caja>
        )}
        {hay(accion) && <div className="cl-rifa__accion">{accion}</div>}
      </Caja>
    </>
  );
  if (esEnlace && !enTitulo) {
    return (
      <Enlace className={clase} href={href} {...resto}>
        {cuerpo}
      </Enlace>
    );
  }
  if (enLinea) {
    return (
      <button type="button" className={clase} onClick={alPresionar} {...resto}>
        {cuerpo}
      </button>
    );
  }
  return (
    <article className={clase} {...resto}>
      {cuerpo}
    </article>
  );
}
