import type { CSSProperties } from "react";
import {
  color,
  contraste,
  esquinaCss,
  espacio,
  movimiento,
  paresContraste,
  radio,
  tipo,
  tipoEscritorio,
  variablesObsoletas,
  type NivelTipo,
} from "@clover/tokens";
import { Bloque, Boton, BotonIcono, CifraMonumental, cx, Icono, Logo, PatronGiro, Texto, Vidrio } from "@clover/ui-web";
import type { NombreIcono } from "@clover/tokens/iconos";
import { C, Escenario, Item, Seccion } from "./Seccion";
import { FotoPrueba } from "./FotoPrueba";
import { iconosGaleria } from "./iconos";

const papeles = [
  ["Lienzo", color.lienzo, "--cl-lienzo", "Fondo base y tarjetas"],
  ["Superficie", color.superficie, "--cl-superficie", "Fondo de listas y catálogos"],
  ["Superficie hundida", color.superficieHundida, "--cl-superficie-hundida", "Campos, agrupados, vendido"],
  ["Estructura", color.estructura, "--cl-estructura", "Bloques, seleccionado, acción principal"],
  ["Protagonista", color.protagonista, "--cl-protagonista", "Compra, avance y ganador"],
  ["Energía", color.energia, "--cl-energia", "Chips, sellos y estados verificados"],
  ["Autoridad", color.autoridad, "--cl-autoridad", "Confianza, panel y «tuyo»"],
  ["Reserva", color.reserva, "--cl-reserva", "Solo el tiempo de la reserva"],
  ["Alerta", color.alerta, "--cl-alerta", "Errores y acciones destructivas"],
] as const;

const cifra = (n: number): string => `${n.toFixed(2).replace(".", ",")}:1`;

export function SeccionColor() {
  return (
    <Seccion
      id="color"
      titulo="Color"
      texto="Se pide el papel, no el color. Blanco y grises sostienen la pantalla; un solo bloque a color pleno lleva lo más importante. Amarillo solo para el tiempo de la reserva."
    >
      <Escenario tono="blanco">
        <div className="g-muestras">
          {papeles.map(([nombre, hex, variable, uso]) => (
            <div className="g-muestra" key={variable}>
              <i style={{ background: hex }} />
              <div>
                <b>{nombre}</b>
                <span className="cl-dato">{hex}</span>
                <code className="g-nota2">{variable}</code>
                <span className="cl-compacto cl-texto-2">{uso}</span>
              </div>
            </div>
          ))}
        </div>
      </Escenario>
      <Item nota="Bloque protagonista: uno por pantalla. Los textos y botones de adentro cambian de color solos">
        <div className="g-bloques">
          {(["trebol", "negro", "pino", "menta"] as const).map((tono) => (
            <Bloque tono={tono} key={tono}>
              <Texto nivel="rotulo">{{ trebol: "Trébol", negro: "Negro", pino: "Pino", menta: "Menta" }[tono]}</Texto>
              <Texto nivel="h2" como="p">Moto Yamaha MT-03 2027</Texto>
              <Texto nivel="compacto" tono="secundario">Lotería de Medellín, 15/01/2027</Texto>
              <Boton variante="compra">Elegir números</Boton>
            </Bloque>
          ))}
        </div>
      </Item>
      <Item nota={`Contraste medido de los ${paresContraste.length} pares del sistema. Las muestras de vidrio usan el peor fondo posible`}>
        <div className="g-desborde">
          <table className="g-contraste">
            <thead>
              <tr>
                <th>Muestra</th>
                <th>Par</th>
                <th>Texto y fondo</th>
                <th>Contraste</th>
                <th>Mínimo</th>
              </tr>
            </thead>
            <tbody>
              {paresContraste.map((p) => (
                <tr key={p.nombre}>
                  <td>
                    <span className="g-aa" style={{ background: p.fondo, color: p.texto }}>
                      Aa
                    </span>
                  </td>
                  <td>{p.nombre}</td>
                  <td className="cl-sin-partir">
                    {p.texto} / {p.fondo}
                  </td>
                  <td className="cl-dato">{cifra(p.razon)}</td>
                  <td>{cifra(p.minimo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Item>
      <Item nota="No pasan: nunca como texto">
        <p className="cl-compacto cl-texto-2">
          Trébol sobre blanco {cifra(contraste(color.protagonista, "#FFFFFF"))}. Blanco sobre Trébol {cifra(contraste("#FFFFFF", color.protagonista))}. La
          barra de avance va siempre con su porcentaje escrito.
        </p>
      </Item>
    </Seccion>
  );
}

const niveles: readonly [NivelTipo, string][] = [
  ["monumental", "0427"],
  ["h1", "Elige tus números"],
  ["h2", "Moto Yamaha MT-03 2027"],
  ["precio", "$ 80.000"],
  ["cuerpo", "El ganador sale de las últimas cifras del premio mayor de la lotería."],
  ["compacto", "Tablas, filas densas y textos de ayuda del panel."],
  ["metadato", "Boleto · Sorteo · Boletos"],
  ["legal", "Juega con responsabilidad. +18. Aplican condiciones."],
  ["dato", "$ 80.000 · 15/01/2027 · 342 disponibles"],
];
const medidaDe = (n: NivelTipo): string => {
  const m = tipo[n];
  const e = tipoEscritorio[n];
  const uno = `${m.tamano}/${m.alturaLinea}`;
  const dos = `${e.tamano}/${e.alturaLinea}`;
  return `${uno === dos ? uno : `${uno}, escritorio ${dos}`}, ${m.peso}`;
};

export function SeccionTipografia() {
  return (
    <Seccion
      id="tipografia"
      titulo="Tipografía"
      texto="Plus Jakarta Sans para titulares, precios y números; Inter para leer. Siempre cifras tabulares. Los tamaños van en rem: crecen con el ajuste del navegador."
    >
      <Escenario tono="blanco">
        <div className="g-escala">
          {niveles.map(([n, ejemplo]) => (
            <div key={n}>
              <span className="g-nota2">
                <b>{n}</b>
                <br />
                {medidaDe(n)}
              </span>
              <Texto nivel={n} como="span">{ejemplo}</Texto>
            </div>
          ))}
          <div>
            <span className="g-nota2">
              <b>tecnico</b>
              <br />
              solo huellas y códigos largos
            </span>
            <Texto nivel="tecnico" como="span">9f2c41d07ab3e5586e1bb0c2a47d91f3</Texto>
          </div>
        </div>
      </Escenario>
      <Item nota="Cifras tabulares: las columnas no bailan">
        <div className="g-cifras cl-precio">
          {["1.111.111", "8.080.808", "4.271.739"].map((n) => (
            <span key={n}>$ {n}</span>
          ))}
        </div>
      </Item>
      <Item nota="Cifra monumental: llena el ancho, nunca se parte ni se abrevia">
        <div className="g-monumentales">
          <Bloque tono="trebol">
            <CifraMonumental tamano="numero" etiqueta="Tu número" valor="0427" />
          </Bloque>
          <Bloque tono="pino">
            <CifraMonumental etiqueta="Recaudo" valor="$ 32.000.000" detalle="400 de 1.000 boletos" />
          </Bloque>
          <Bloque tono="negro">
            <CifraMonumental etiqueta="Premios entregados" valor="$ 1.284.500.000" />
          </Bloque>
        </div>
      </Item>
    </Seccion>
  );
}

const formas = [
  ["celda", esquinaCss.celda],
  ["chica", esquinaCss.chica],
  ["tarjeta", esquinaCss.tarjeta],
  ["bloque", esquinaCss.bloque],
  ["hoja", esquinaCss.hoja],
  ["pildora", `${radio.pildora}px`],
] as const;

export function SeccionForma() {
  return (
    <Seccion
      id="forma"
      titulo="Forma y elevación"
      texto="Esquina Ganadora en tarjetas, bloques, boletos y celdas: tres esquinas redondas y la superior derecha recta. Píldora en botones y chips. Radio parejo en campos."
    >
      <Escenario>
        <Item nota="Radios">
          <div className="g-radios">
            {formas.map(([n, r]) => (
              <div key={n}>
                <i style={{ borderRadius: r, ...(n === "pildora" ? { height: 48 } : null) }} />
                {n}
                <br />
                {r.replaceAll("px", "")}
              </div>
            ))}
          </div>
        </Item>
        <Item nota="Dos elevaciones">
          <div className="g-radios g-radios--claro">
            <div>
              <i style={{ borderRadius: esquinaCss.tarjeta, boxShadow: "var(--cl-elevacion-tarjeta)" }} />
              tarjeta
            </div>
            <div>
              <i style={{ borderRadius: esquinaCss.tarjeta, boxShadow: "var(--cl-elevacion-flotante)" }} />
              flotante
            </div>
          </div>
        </Item>
        <Item nota="Espacios">
          <div className="g-espacios">
            {Object.values(espacio).map((n) => (
              <div key={n}>
                <i style={{ width: n, height: n }} />
                {n}
              </div>
            ))}
          </div>
        </Item>
      </Escenario>
      <Item nota="Patrón Giro: hojas del tono hundido y una sola en verde. Nunca detrás de texto">
        <div className="g-bloques">
          {(["trebol", "negro", "pino", "menta"] as const).map((tono) => (
            <Bloque tono={tono} key={tono} como="div" patron style={{ height: 160 }} />
          ))}
        </div>
      </Item>
    </Seccion>
  );
}

function MuestraVidrio({ modo }: { modo: "oscuro" | "claro" }) {
  return (
    <div className="g-vidrios">
      <Vidrio modo={modo} className="g-vidrio-texto">
        <Icono nombre="buscar" tamano={20} />
        <span className="cl-cuerpo-fuerte">Buscar rifas</span>
      </Vidrio>
      <Vidrio modo={modo} forma="circulo" className="g-vidrio-circulo">
        <Icono nombre="compartir" />
      </Vidrio>
      <Vidrio modo={modo} forma="dock" className="g-vidrio-dock">
        <Boton variante="compra" grande bloque dato="$ 160.000">
          Reservar 2
        </Boton>
      </Vidrio>
    </div>
  );
}

export function SeccionVidrio() {
  return (
    <Seccion
      id="vidrio"
      titulo="Vidrio"
      texto="Solo para navegación y controles que flotan. Con «reducir transparencia», «aumentar contraste» o un navegador que no desenfoca, pasa a sólido con borde."
    >
      {([false, true] as const).map((reducida) => (
        <Item key={String(reducida)} nota={reducida ? "Con transparencia reducida" : "Normal"}>
          <div className="g-foto-vidrios" data-cl-transparencia={reducida ? "reducida" : undefined}>
            <div className="g-foto">
              <FotoPrueba />
              <MuestraVidrio modo="oscuro" />
            </div>
            <div className="g-foto g-foto--clara">
              <PatronGiro ancho={480} alto={300} />
              <MuestraVidrio modo="claro" />
            </div>
          </div>
        </Item>
      ))}
      <Item nota="Botones sobre video">
        <div className="g-foto g-foto--baja">
          <FotoPrueba />
          <div className="cl-fila g-vidrios">
            <BotonIcono icono="guardar" etiqueta="Guardar" variante="sobre-video" />
            <BotonIcono icono="compartir" etiqueta="Compartir" variante="sobre-video" />
            <BotonIcono icono="guardar" etiqueta="Guardado" variante="sobre-video" presionado />
          </div>
        </div>
      </Item>
    </Seccion>
  );
}

const tiempos = [
  ["Pulsación", movimiento.pulsacionMs, `Escala al ${String(movimiento.escalaPulsado * 100).replace(".", ",")} %`],
  ["Cambio pequeño", movimiento.microMs, "Color y estado"],
  ["Entrada y transición", movimiento.transicionMs, `Opacidad y ${movimiento.entradaPx} px de recorrido`],
  ["Confirmación", movimiento.confirmacionMs, "Reserva o pago listo"],
  ["Celebración", movimiento.celebracionMs, `El Giro: ${movimiento.giro.anguloGrados}°. Solo al ganar o confirmar`],
] as const;

export function SeccionMovimiento() {
  return (
    <Seccion
      id="movimiento"
      titulo="Movimiento"
      texto="Una sola curva y tiempos cortos. Con «reducir movimiento» no hay giro, escala ni recorrido: solo opacidad en 150 ms. Pasa el cursor sobre una barra para verla."
    >
      <Escenario tono="blanco" columna>
        {tiempos.map(([nombre, ms, uso]) => (
          <div className="g-tiempo" key={nombre} tabIndex={0} style={{ "--g-ms": `${ms}ms` } as CSSProperties}>
            <span>
              <b>{nombre}</b>
              <br />
              <span className="cl-compacto cl-texto-2">{uso}</span>
            </span>
            <span className="cl-dato">{ms} ms</span>
            <i aria-hidden="true" />
          </div>
        ))}
      </Escenario>
    </Seccion>
  );
}

export function SeccionObsoletos() {
  return (
    <Seccion
      id="obsoletos"
      titulo="Nombres de 2025"
      texto="Siguen funcionando como alias mientras migran las apps. No los uses en código nuevo: la tabla de equivalencias está en docs-ui/SISTEMA-2026.md."
    >
      <details className="g-obsoletos">
        <summary>{variablesObsoletas.length} variables obsoletas</summary>
        <p>
          {variablesObsoletas.map((n) => (
            <code key={n}>{n}</code>
          ))}
        </p>
      </details>
    </Seccion>
  );
}

const logosGaleria = [
  { variante: "horizontal_positivo_sinfondo", fondo: "", pie: "clover_horizontal_positivo_sinfondo.svg", alt: "Clover, firma horizontal positiva" },
  { variante: "horizontal_negativo_sinfondo", fondo: "n", pie: "clover_horizontal_negativo_sinfondo.svg", alt: "Clover, firma horizontal negativa" },
  { variante: "horizontal_mono_negro", fondo: "v", pie: "clover_horizontal_mono_negro.svg sobre verde", alt: "Clover, monocromo negro sobre verde" },
  { variante: "simbolo_positivo_sinfondo", fondo: "", pie: "clover_simbolo_positivo_sinfondo.svg", alt: "Símbolo de Clover" },
  { variante: "vertical_negativo_sinfondo", fondo: "n", pie: "clover_vertical_negativo_sinfondo.svg · bienvenida y carga", alt: "Clover, firma vertical negativa" },
  { variante: "appicon_1024_negativo", fondo: "", pie: "clover_appicon_1024_negativo.svg", alt: "Ícono de la app" },
] as const;

export function SeccionLogos() {
  return (
    <Seccion
      id="logos"
      titulo="Logos"
      texto={
        <>
          Archivos maestros de <code>marca/logo/</code>, tal cual. Firma horizontal por defecto, con un ancho mínimo de 96 px; solo el
          símbolo si no cabe. El verde lleva el monocromo negro, nunca el logo blanco.
        </>
      }
    >
      <Escenario tono="blanco">
        <div className="g-logos">
          {logosGaleria.map((l) => {
            const icono = l.variante === "appicon_1024_negativo";
            return (
              <figure key={l.variante}>
                <div className={l.fondo || undefined}>
                  <Logo
                    variante={l.variante}
                    alto={icono ? 96 : 112}
                    alt={l.alt}
                    style={icono ? { borderRadius: 22 } : { maxWidth: "80%", height: "auto" }}
                  />
                </div>
                <figcaption>{l.pie}</figcaption>
              </figure>
            );
          })}
        </div>
      </Escenario>
    </Seccion>
  );
}

export function SeccionIconos() {
  return (
    <Seccion
      id="iconos"
      titulo="Íconos"
      texto="Retícula de 24, trazo de 2 px, extremos y uniones redondeados; los contenedores llevan la esquina superior derecha recta. Resaltados: los ocho oficiales. Tamaños: 24 en interfaz, 20 en listas densas, 16 dentro de etiquetas."
    >
      <p className="g-clases">
        Uso: <C>{'<Icono nombre="boleto" />'}</C>; decorativo por defecto, <C>etiqueta</C> lo vuelve imagen accesible. Datos en{" "}
        <C>@clover/tokens/iconos</C>.
      </p>
      <Escenario tono="blanco">
        <div className="g-iconos">
          {iconosGaleria.map((i) => (
            <div className={cx("g-icono", i.oficial && "is-oficial")} key={i.nombre}>
              <Icono nombre={i.nombre as NombreIcono} />
              <b>{i.nombre}</b>
              <span>{i.uso}</span>
            </div>
          ))}
        </div>
        <Item nota="Tamaños y contenedores">
          <div className="cl-fila" style={{ gap: 20 }}>
            <Icono nombre="premio" />
            <Icono nombre="premio" tamano={20} />
            <Icono nombre="premio" tamano={32} />
            <Icono nombre="premio" tamano={48} />
            <span className="cl-icono-caja">
              <Icono nombre="poliza" />
            </span>
            <span className="cl-icono-caja cl-icono-caja--tinta">
              <Icono nombre="boleto" />
            </span>
            <span className="cl-icono-caja cl-icono-caja--verde">
              <Icono nombre="ganador" />
            </span>
            <span className="cl-icono-caja cl-icono-caja--l">
              <Icono nombre="premio" tamano={32} />
            </span>
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}
