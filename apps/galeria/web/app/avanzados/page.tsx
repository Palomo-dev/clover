"use client";

import { useState } from "react";
import {
  Boton,
  Calendario,
  GraficaBarras,
  GraficaLinea,
  MapaNumeros,
  MarcoCamara,
  Pasarela,
  Simulador,
  formatoPesos,
  type ClaveMedio,
  type CostoSimulador,
  type EstadoCamara,
  type EstadoMapa,
  type MedioPago,
  type ModoCamara,
} from "@clover/ui-web";
import "./avanzados.css";

/* ───── Datos de ejemplo ───── */

/** Viernes de la Lotería de Medellín, a más de 30 días del 30/11/2026. */
const motivoSorteo = (fecha: string): string | null => {
  const [a = 0, m = 1, d = 1] = fecha.split("-").map(Number);
  const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return dia === 5 ? null : "no juega la Lotería de Medellín";
};

const costos: CostoSimulador[] = [
  { etiqueta: "Derechos de explotación", valor: (ingresos) => ingresos * 0.14, detalle: "14 % de lo vendido" },
  { etiqueta: "Comisión de Clover", valor: (ingresos) => ingresos * 0.08, detalle: "8 % de lo vendido" },
  { etiqueta: "Respaldo de la entrega", valor: 400_000 },
  { etiqueta: "Premio", valor: 32_000_000, detalle: "Moto Yamaha MT-03 2027" },
];

/** 640 vendidos, 12 reservados y el resto libre, repartidos como en R14. */
function estadosRifa(total: number, vendidos: number, reservados: number, ganador?: number): Record<string, EstadoMapa> {
  const e: Record<string, EstadoMapa> = {};
  let semilla = 7;
  const azar = () => {
    semilla = (semilla * 9301 + 49297) % 233280;
    return semilla / 233280;
  };
  // Barajado de Fisher–Yates con semilla fija: igual en el servidor y en el navegador.
  const numeros = Array.from({ length: total }, (_, i) => i);
  for (let i = numeros.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    const x = numeros[i];
    const y = numeros[j];
    if (x !== undefined && y !== undefined) {
      numeros[i] = y;
      numeros[j] = x;
    }
  }
  numeros.slice(0, vendidos).forEach((n) => (e[String(n).padStart(4, "0")] = "vendido"));
  numeros.slice(vendidos, vendidos + reservados).forEach((n) => (e[String(n).padStart(4, "0")] = "reservado"));
  if (ganador !== undefined) e[String(ganador).padStart(4, "0")] = "ganador";
  return e;
}
const mapa1000 = estadosRifa(1000, 640, 12);
const mapa100 = estadosRifa(100, 88, 3, 27);

const medios: MedioPago[] = [
  { clave: "pse", etiqueta: "PSE" },
  { clave: "tarjeta", etiqueta: "Tarjeta débito o crédito" },
  { clave: "nequi", etiqueta: "Nequi" },
  { clave: "daviplata", etiqueta: "Daviplata" },
];

const modos: { modo: ModoCamara; instruccion: string }[] = [
  { modo: "qr", instruccion: "Apunta al QR del talón del boleto" },
  { modo: "documento", instruccion: "Ubica el frente de tu cédula dentro del marco" },
  { modo: "rostro", instruccion: "Mira de frente y parpadea despacio" },
];
const estadosCamara: EstadoCamara[] = ["pidiendo-permiso", "listo", "leyendo", "error", "denegado"];

/* ───── Demos con estado ───── */

function DemoCalendario() {
  const [fecha, setFecha] = useState("2027-01-15");
  return (
    <Calendario
      valor={fecha}
      minimo="2026-12-31"
      maximo="2027-05-31"
      alElegir={setFecha}
      motivoNoDisponible={motivoSorteo}
      conHora
      hora="23:00"
    />
  );
}

function DemoCalendarioLibre() {
  const [fecha, setFecha] = useState<string | undefined>(undefined);
  const [hora, setHora] = useState("22:30");
  return (
    <Calendario
      etiqueta="Fecha de entrega"
      etiquetaHora="Hora de entrega"
      valor={fecha}
      minimo="2026-12-01"
      alElegir={setFecha}
      conHora
      hora={hora}
      alElegirHora={setHora}
      leyenda={false}
    />
  );
}

function DemoSimulador({ precioInicial }: { precioInicial: number }) {
  const [v, setV] = useState({ precio: precioInicial, boletos: 1_000 });
  return <Simulador {...v} alCambiar={setV} costos={costos} escenarios={[100, 60]} premio={32_000_000} minimoPremio={0.4} />;
}

function DemoPasarela({ inicial, cargando = false }: { inicial?: ClaveMedio; cargando?: boolean }) {
  const [medio, setMedio] = useState<ClaveMedio | undefined>(inicial);
  return (
    <Pasarela
      concepto="Boleto 0427 · Moto Yamaha MT-03 2027"
      total="$ 80.000"
      medios={medios}
      medio={medio}
      alElegirMedio={setMedio}
      alPagar={() => {}}
      cargando={cargando}
      proveedor="Wompi"
    />
  );
}

/** Vista de cámara de mentira: un rectángulo gris con un QR o una cédula dibujados, nunca una foto real. */
function VistaFalsa({ modo }: { modo: ModoCamara }) {
  return <div className={`g-vista g-vista--${modo}`} aria-hidden="true" />;
}

export default function PaginaAvanzados() {
  return (
    <>
      <section className="g-sec" id="calendario">
        <header>
          <h2 className="cl-h2">Calendario</h2>
          <p>
            R9. Solo ofrece fechas válidas y dice por qué las otras no. Flechas, Inicio/Fin, RePág/AvPág (con Mayús, año) y Enter.
            Los días con sorteo en Menta; la fecha elegida en Trébol.
          </p>
        </header>
        <p className="g-clases">
          <code>Calendario</code> · <code>role=&quot;grid&quot;</code> · <code>.cl-calendario</code>
        </p>
        <div className="g-esc">
          <div className="g-item g-movil">
            <span className="g-nota">Sorteo · solo viernes · hora fija</span>
            <DemoCalendario />
          </div>
          <div className="g-item g-movil">
            <span className="g-nota">Sin elegir · hora editable</span>
            <DemoCalendarioLibre />
          </div>
        </div>
      </section>

      <section className="g-sec" id="graficas">
        <header>
          <h2 className="cl-h2">Gráficas</h2>
          <p>
            A2, A7 y R14. SVG propio, textos de 12. Gris para todo; el Trébol solo para lo resaltado. Cada una
            trae su tabla equivalente.
          </p>
        </header>
        <p className="g-clases">
          <code>GraficaBarras</code> · <code>GraficaLinea</code> · <code>.cl-grafica</code>
        </p>
        <div className="g-esc g-esc--blanco">
          <div className="g-item g-ancho">
            <span className="g-nota">Barras · hoy resaltado · tabla a pedido</span>
            <GraficaBarras
              titulo="Ventas por día"
              descripcion="24/11/2026 – 30/11/2026"
              nombreEje="Día"
              formato={formatoPesos}
              resaltada={6}
              datos={[
                { etiqueta: "24/11", valor: 2_400_000 },
                { etiqueta: "25/11", valor: 3_200_000 },
                { etiqueta: "26/11", valor: 6_400_000 },
                { etiqueta: "27/11", valor: 1_600_000 },
                { etiqueta: "28/11", valor: 4_800_000 },
                { etiqueta: "29/11", valor: 5_600_000 },
                { etiqueta: "30/11", valor: 7_200_000 },
              ]}
            />
          </div>
          <div className="g-item g-ancho">
            <span className="g-nota">Línea · dos series · tabla visible</span>
            <GraficaLinea
              titulo="Boletos vendidos frente a la meta"
              descripcion="Moto Yamaha MT-03 2027 · 1.000 boletos"
              nombreEje="Semana"
              tabla="visible"
              series={[
                {
                  nombre: "Vendidos",
                  resaltada: true,
                  puntos: [
                    { etiqueta: "Sem 1", valor: 120 },
                    { etiqueta: "Sem 2", valor: 260 },
                    { etiqueta: "Sem 3", valor: 380 },
                    { etiqueta: "Sem 4", valor: 510 },
                    { etiqueta: "Sem 5", valor: 640 },
                  ],
                },
                {
                  nombre: "Meta",
                  puntos: [
                    { etiqueta: "Sem 1", valor: 150 },
                    { etiqueta: "Sem 2", valor: 300 },
                    { etiqueta: "Sem 3", valor: 450 },
                    { etiqueta: "Sem 4", valor: 600 },
                    { etiqueta: "Sem 5", valor: 750 },
                  ],
                },
              ]}
            />
          </div>
          <div className="g-item g-movil">
            <span className="g-nota">Barras en el celular · 30 días</span>
            <GraficaBarras
              titulo="Boletos por día"
              nombreEje="Día"
              alto={200}
              resaltada={29}
              datos={Array.from({ length: 30 }, (_, i) => ({
                etiqueta: `${String(i + 1).padStart(2, "0")}/11`,
                valor: Math.round(10 + 30 * Math.abs(Math.sin(i / 3)) + i),
              }))}
            />
          </div>
        </div>
      </section>

      <section className="g-sec" id="simulador">
        <header>
          <h2 className="cl-h2">Simulador</h2>
          <p>
            R8. Ingresos (precio × boletos), costos y utilidad en vivo, con escenarios. Si la utilidad sale negativa, el aviso va
            en negro con ícono, no en rojo.
          </p>
        </header>
        <p className="g-clases">
          <code>Simulador</code> · <code>.cl-simulador</code> · <code>.cl-resumen</code> · <code>.cl-aviso--tinta</code>
        </p>
        <div className="g-esc g-esc--blanco">
          <div className="g-item g-movil">
            <span className="g-nota">Con utilidad</span>
            <DemoSimulador precioInicial={80_000} />
          </div>
          <div className="g-item g-movil">
            <span className="g-nota">Con pérdida</span>
            <DemoSimulador precioInicial={35_000} />
          </div>
          <div className="g-item g-movil">
            <span className="g-nota">Solo lectura · premio bajo el 40 %</span>
            <Simulador precio={80_000} boletos={1_000} costos={[...costos.slice(0, 3), { etiqueta: "Premio", valor: 30_000_000 }]} premio={30_000_000} minimoPremio={0.4} titulo="Así te queda" />
          </div>
        </div>
      </section>

      <section className="g-sec" id="camara">
        <header>
          <h2 className="cl-h2">Marco de cámara</h2>
          <p>
            C13, C15 y R3. La app pone la vista de la cámara; el marco, la guía con la esquina ganadora y la instrucción son del
            componente. Siempre se puede subir un archivo. El barrido de «leyendo» se apaga con «reducir movimiento».
          </p>
        </header>
        <p className="g-clases">
          <code>MarcoCamara</code> · <code>.cl-camara</code> · <code>--qr</code> · <code>--documento</code> · <code>--rostro</code>
        </p>
        {modos.map(({ modo, instruccion }) => (
          <div key={modo} className="g-esc g-esc--tinta">
            {estadosCamara.map((estado) => (
              <div key={estado} className="g-item g-camara">
                <span className="g-nota">
                  {modo} · {estado}
                </span>
                <MarcoCamara
                  modo={modo}
                  estado={estado}
                  instruccion={instruccion}
                  alPermitir={() => {}}
                  alReintentar={() => {}}
                  alUsarArchivo={() => {}}
                  mensajeError={modo === "qr" ? "El QR está borroso. Acércate un poco." : undefined}
                  accionAlterna={modo === "qr" ? <Boton variante="texto">Escribir el código</Boton> : undefined}
                >
                  <VistaFalsa modo={modo} />
                </MarcoCamara>
              </div>
            ))}
          </div>
        ))}
      </section>

      <section className="g-sec" id="mapa">
        <header>
          <h2 className="cl-h2">Mapa de números</h2>
          <p>
            R14. Variante mini y densa para 100 a 1.000 números, en bloques de 100. Las celdas no se tocan una por una: el resumen
            en texto y la leyenda dicen lo mismo.
          </p>
        </header>
        <p className="g-clases">
          <code>MapaNumeros</code> · <code>.cl-mapa</code>
        </p>
        <div className="g-esc g-esc--blanco">
          <div className="g-item g-movil">
            <span className="g-nota">1.000 números · bloques que se abren</span>
            <MapaNumeros total={1000} estados={mapa1000} etiqueta="Mapa de números de Moto Yamaha MT-03 2027" alElegirBloque={() => {}} />
          </div>
          <div className="g-item g-ancho">
            <span className="g-nota">1.000 números · escritorio</span>
            <MapaNumeros total={1000} estados={mapa1000} etiqueta="Mapa de números en escritorio" />
          </div>
          <div className="g-item">
            <span className="g-nota">100 números · con ganador</span>
            <MapaNumeros total={100} estados={mapa100} etiqueta="Mapa de números de iPhone 17 Pro" />
          </div>
        </div>
      </section>

      <section className="g-sec" id="pasarela">
        <header>
          <h2 className="cl-h2">Pasarela</h2>
          <p>
            C31. Resumen y medio de pago dentro del chat. Nunca pide datos de tarjeta: lleva a la pasarela. Dice quién procesa el
            pago y lleva la línea de juego responsable.
          </p>
        </header>
        <p className="g-clases">
          <code>Pasarela</code> · <code>.cl-pasarela</code>
        </p>
        <div className="g-esc">
          <div className="g-item g-movil">
            <span className="g-nota">Sin medio elegido</span>
            <DemoPasarela />
          </div>
          <div className="g-item g-movil">
            <span className="g-nota">Medio elegido</span>
            <DemoPasarela inicial="nequi" />
          </div>
          <div className="g-item g-movil">
            <span className="g-nota">Abriendo la pasarela</span>
            <DemoPasarela inicial="pse" cargando />
          </div>
        </div>
      </section>
    </>
  );
}
