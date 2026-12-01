import { cx, Icono, Logo, Texto } from "@clover/ui-web";
import type { NombreIcono } from "@clover/tokens/iconos";
import { C, Escenario, Item, Seccion } from "./Seccion";
import { iconosGaleria } from "./iconos";

const muestras = [
  { nombre: "Papel", hex: "#FFFFFF", nota: "--cl-color-marca-papel · fondo", estilo: { background: "#fff", borderBottom: "1px solid var(--cl-linea)" } },
  { nombre: "Tinta", hex: "#000000", nota: "--cl-color-marca-tinta · texto, acción principal", estilo: { background: "#000" } },
  { nombre: "Verde Trébol", hex: "#00B86B", nota: "--cl-color-marca-verde-trebol · progreso, ganador, compra", estilo: { background: "#00B86B" } },
  { nombre: "Verde Texto", hex: "#00804A", nota: "--cl-color-texto-verde-texto · texto verde sobre blanco", estilo: { background: "#00804A" } },
];

const grises = [
  ["50", "F5F5F5", false],
  ["100", "EBEBEB", false],
  ["200", "DCDCDC", false],
  ["300 *", "BFBFBF", false],
  ["400", "A3A3A3", false],
  ["500 *", "808080", true],
  ["600", "5E5E5E", true],
  ["700 *", "3D3D3D", true],
  ["900", "121212", true],
] as const;

const contrastes = [
  { aa: "Aa", fondo: "#fff", color: "#000", borde: undefined, combinacion: "Texto sobre papel", colores: "#000 / #FFF", valor: "21,00:1", uso: "Todo el texto" },
  { aa: "Aa", fondo: "#000", color: "#00B86B", borde: "#000", combinacion: "Verde sobre tinta", colores: "#00B86B / #000", valor: "8,07:1", uso: "Texto y gráficos verdes en negativo" },
  { aa: "Aa", fondo: "#00B86B", color: "#000", borde: "#00B86B", combinacion: "Tinta sobre verde", colores: "#000 / #00B86B", valor: "8,07:1", uso: "Botón de compra, etiqueta ganador" },
  { aa: "Aa", fondo: "#fff", color: "#00804A", borde: undefined, combinacion: "Verde Texto sobre papel", colores: "#00804A / #FFF", valor: "5,02:1", uso: "Enlaces, «verificado», íconos verdes" },
  { aa: "Aa", fondo: "#fff", color: "#5E5E5E", borde: undefined, combinacion: "Texto secundario", colores: "#5E5E5E / #FFF", valor: "6,48:1", uso: "Datos de apoyo" },
  { aa: "—", fondo: "#fff", color: "#808080", borde: undefined, combinacion: "Borde de control", colores: "#808080 / #FFF", valor: "3,95:1", uso: "Campos y casillas (mínimo 3:1)" },
  { aa: "✕", fondo: "#fff", color: "#00B86B", borde: undefined, combinacion: "Verde Trébol sobre papel", colores: "#00B86B / #FFF", valor: "2,60:1", uso: "Nunca como texto ni ícono" },
  { aa: "✕", fondo: "#00B86B", color: "#fff", borde: "#00B86B", combinacion: "Blanco sobre verde", colores: "#FFF / #00B86B", valor: "2,60:1", uso: "Nunca" },
];

export function SeccionColor() {
  return (
    <Seccion
      id="color"
      titulo="Color"
      texto="Tres colores. Papel 60 %, tinta 30 %, verde como máximo 10 % de cualquier pantalla. Grises solo para superficies, bordes y texto secundario. El rojo existe únicamente para errores de formulario."
    >
      <Escenario tono="blanco">
        <div className="g-muestras">
          {muestras.map((m) => (
            <div className="g-muestra" key={m.nombre}>
              <i style={m.estilo} />
              <div>
                <b>{m.nombre}</b>
                <span className="cl-dato">{m.hex}</span>
                <span className="cl-pie cl-texto-2">{m.nota}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="g-grises">
          {grises.map(([n, hex, claro]) => (
            <div key={n} style={{ background: `#${hex}`, color: claro ? "#fff" : undefined }}>
              {n}
              <br />
              {hex}
            </div>
          ))}
        </div>
        <p className="cl-pie cl-texto-2">
          * 300, 500 y 700 son añadidos de esta base (los tokens oficiales traen 50, 100, 200, 400, 600, 800 y 900). 800 = #1F1F1F. Rojo
          funcional #C62828 y #FF6B6B sobre negro, solo para errores de formulario.
        </p>
        <table className="g-contraste">
          <thead>
            <tr>
              <th>Muestra</th>
              <th>Combinación</th>
              <th>Colores</th>
              <th>Contraste</th>
              <th>Uso</th>
            </tr>
          </thead>
          <tbody>
            {contrastes.map((c) => (
              <tr key={c.combinacion}>
                <td>
                  <span className="g-aa" style={{ background: c.fondo, color: c.color, borderColor: c.borde }}>
                    {c.aa}
                  </span>
                </td>
                <td>{c.combinacion}</td>
                <td>{c.colores}</td>
                <td>{c.valor}</td>
                <td>{c.uso}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Escenario>
    </Seccion>
  );
}

const escala = [
  { nota: [".cl-display", "64/64 · −3,5 % · 600"], el: <Texto nivel="display" como="span">Un premio.</Texto> },
  { nota: [".cl-h1", "40/43 · −3 % · 600"], el: <Texto nivel="h1" como="span">Reglas claras.</Texto> },
  { nota: [".cl-h2", "28/32 · −2 % · 600"], el: <Texto nivel="h2" como="span">Moto Yamaha MT-03 2027</Texto> },
  { nota: [".cl-h3", "20/25 · −1 % · 600"], el: <Texto nivel="h3" como="span">Garantías de esta rifa</Texto> },
  {
    nota: [".cl-cuerpo", "16/24 · 0 · 400"],
    el: (
      <Texto como="span">
        El ganador se elige con las últimas cifras del premio mayor de la Lotería de Medellín y el resultado se publica en la app.
      </Texto>
    ),
  },
  { nota: [".cl-pie", "12/17 · +1 % · 500"], el: <Texto nivel="pie" como="span">Etiquetas de campo, notas al pie y textos de apoyo</Texto> },
  { nota: [".cl-dato (Mono)", "14/18 · +2 % · 500"], el: <Texto nivel="dato" como="span">$ 80.000 · 15/01/2027 23:00 · N.º 0427</Texto> },
  { nota: [".cl-rotulo (Mono)", "12/17 · +6 % · mayúsculas"], el: <Texto nivel="rotulo" como="span">Sorteo · Valor · Titular</Texto> },
  { nota: [".cl-h2.cl-mono", "mono a tamaño de escala"], el: <Texto nivel="h2" mono como="span">$ 32.000.000</Texto> },
];

export function SeccionTipografia() {
  return (
    <Seccion
      id="tipografia"
      titulo="Tipografía"
      texto="Geist para hablar, Geist Mono para los datos. Precios, fechas, números de boleto, conteos y códigos siempre en mono y sin abreviar. Máximo dos pesos de Geist por pantalla: 600 para titular, 400 para leer."
    >
      <Escenario tono="blanco">
        <div className="g-escala">
          {escala.map((e) => (
            <div key={e.nota[0]}>
              <span className="g-nota2">
                {e.nota[0]}
                <br />
                {e.nota[1]}
              </span>
              {e.el}
            </div>
          ))}
        </div>
      </Escenario>
    </Seccion>
  );
}

export function SeccionForma() {
  return (
    <Seccion
      id="forma"
      titulo="Espacio y forma"
      texto="Espacios de 4 en 4 hasta 64. Esquina ganadora en tarjetas, boletos, etiquetas, celdas y contenedores de íconos; píldora en botones y chips. Manda el token: 16 px, no los 14 px que menciona la página 22 del manual."
    >
      <Escenario tono="blanco">
        <Item nota="Espacios · --cl-espacio-1 a 8">
          <div className="g-espacios">
            {[4, 8, 12, 16, 24, 32, 48, 64].map((n) => (
              <div key={n}>
                <i style={{ width: n, height: n }} />
                {n}
              </div>
            ))}
          </div>
        </Item>
        <Item nota="Radios">
          <div className="g-radios">
            <div>
              <i style={{ borderRadius: "8px 0 8px 8px" }} />
              esquina-s · 8 0 8 8
            </div>
            <div>
              <i style={{ borderRadius: "16px 0 16px 16px" }} />
              esquina-m · 16 0 16 16
            </div>
            <div>
              <i style={{ borderRadius: "24px 0 24px 24px" }} />
              esquina-l · 24 0 24 24
            </div>
            <div>
              <i style={{ borderRadius: 8 }} />
              radio-s · campos
            </div>
            <div>
              <i style={{ borderRadius: 999, height: 48 }} />
              píldora · botones
            </div>
          </div>
        </Item>
      </Escenario>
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
      texto="Retícula de 24, trazo de 2 px, extremos y uniones redondeados; los contenedores llevan la esquina superior derecha recta. Borde negro: los ocho oficiales. El resto, dibujados con la misma lógica para las 75 pantallas. Tamaños: 24 en interfaz, 20 en listas densas, 16 dentro de etiquetas."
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
