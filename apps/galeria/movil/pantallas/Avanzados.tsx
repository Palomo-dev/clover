import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import {
  Boton,
  Calendario,
  GraficaBarras,
  GraficaLinea,
  MapaNumeros,
  MarcoCamara,
  Pasarela,
  Simulador,
  Texto,
  formatoPesos,
  type ClaveMedio,
  type EstadoMapa,
  type MedioPago,
} from "@clover/ui-movil";
import { color, espacio, temas } from "@clover/tokens";

/* ---------- Datos de ejemplo (rifa «Moto Yamaha MT-03 2027») ---------- */

/** Solo viernes (día 5 en getUTCDay), como la Lotería de Medellín. */
const soloViernes = (iso: string): string | null => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a ?? 0, (m ?? 1) - 1, d ?? 1)).getUTCDay() === 5 ? null : "no juega la Lotería de Medellín";
};

const ventasSemana = [
  { etiqueta: "lu", valor: 22 },
  { etiqueta: "ma", valor: 31 },
  { etiqueta: "mi", valor: 27 },
  { etiqueta: "ju", valor: 35 },
  { etiqueta: "vi", valor: 64 },
  { etiqueta: "sá", valor: 48 },
  { etiqueta: "do", valor: 38 },
];

const avance = [
  {
    nombre: "Vendidos",
    resaltada: true,
    puntos: [
      { etiqueta: "20/11", valor: 40 },
      { etiqueta: "27/11", valor: 180 },
      { etiqueta: "04/12", valor: 330 },
      { etiqueta: "11/12", valor: 470 },
      { etiqueta: "18/12", valor: 640 },
    ],
  },
  {
    nombre: "Meta",
    puntos: [
      { etiqueta: "20/11", valor: 100 },
      { etiqueta: "27/11", valor: 250 },
      { etiqueta: "04/12", valor: 400 },
      { etiqueta: "11/12", valor: 550 },
      { etiqueta: "18/12", valor: 700 },
    ],
  },
];

const recaudo = [
  {
    nombre: "Recaudo",
    puntos: [
      { etiqueta: "20/11", valor: 3_200_000 },
      { etiqueta: "27/11", valor: 14_400_000 },
      { etiqueta: "04/12", valor: 26_400_000 },
      { etiqueta: "11/12", valor: 37_600_000 },
      { etiqueta: "18/12", valor: 51_200_000 },
    ],
  },
];

const costosR8 = [
  { etiqueta: "Derechos de explotación", detalle: "14 % del total emitido", valor: 11_200_000 },
  { etiqueta: "Comisión Clover", detalle: "8 % del total emitido", valor: 6_400_000 },
  { etiqueta: "Póliza", detalle: "2 % del valor del premio", valor: 640_000 },
  { etiqueta: "Premio", detalle: "Moto Yamaha MT-03 2027", valor: 32_000_000 },
];

/** 1.000 números: 640 vendidos, 12 reservados y 348 libres, repartidos de forma fija. */
const mapaMil = (conGanador: boolean): Record<string, EstadoMapa> => {
  const e: Record<string, EstadoMapa> = {};
  for (let i = 0; i < 640; i++) e[String((i * 389) % 1000).padStart(4, "0")] = "vendido";
  let reservados = 0;
  for (let i = 0; reservados < 12; i++) {
    const k = String((i * 211 + 7) % 1000).padStart(4, "0");
    if (!e[k]) {
      e[k] = "reservado";
      reservados++;
    }
  }
  if (conGanador) e["0427"] = "ganador";
  return e;
};
const MAPA_MIL = mapaMil(false);
const MAPA_MIL_GANADOR = mapaMil(true);
const MAPA_CIEN: Record<string, EstadoMapa> = Object.fromEntries(
  Array.from({ length: 100 }, (_, i) => [String(i).padStart(2, "0"), i % 3 === 0 ? "vendido" : i % 17 === 0 ? "reservado" : null]).filter(
    (p): p is [string, EstadoMapa] => p[1] !== null,
  ),
);

const medios: MedioPago[] = [
  { clave: "pse", etiqueta: "PSE" },
  { clave: "tarjeta", etiqueta: "Tarjeta débito o crédito" },
  { clave: "nequi", etiqueta: "Nequi" },
  { clave: "daviplata", etiqueta: "Daviplata" },
];

/* ---------- Galería ---------- */

function Seccion({ titulo, detalle, children }: { titulo: string; detalle?: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[4], paddingVertical: espacio[6], borderTopWidth: 1, borderTopColor: temas.claro.linea }}>
      <View style={{ gap: espacio[1] }}>
        <Texto nivel="h2">{titulo}</Texto>
        {detalle ? <Texto tono="secundario">{detalle}</Texto> : null}
      </View>
      {children}
    </View>
  );
}

function Estado({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="rotulo">{nombre}</Texto>
      {children}
    </View>
  );
}

/** La «vista de cámara» de ejemplo: en la app real va `CameraView` de expo-camera. */
function CamaraFalsa() {
  return (
    <View style={{ flex: 1, backgroundColor: color.neutro[700], alignItems: "center", justifyContent: "flex-end", padding: espacio[3] }}>
      <Text style={{ color: color.neutro[300], fontSize: 12 }}>Vista de la cámara (la pone la app)</Text>
    </View>
  );
}

export default function Avanzados() {
  const [fecha, setFecha] = useState<string | undefined>("2027-01-15");
  const [hora, setHora] = useState("20:00");
  const [precio, setPrecio] = useState(80_000);
  const [boletos, setBoletos] = useState(1_000);
  const [medio, setMedio] = useState<ClaveMedio | undefined>(undefined);
  const [abriendo, setAbriendo] = useState(false);

  return (
    <View style={{ paddingVertical: espacio[5] }}>
      <View style={{ gap: espacio[2], paddingBottom: espacio[5] }}>
        <Texto nivel="h1">Componentes nuevos</Texto>
        <Texto tono="secundario">
          Lo que el diseño dejó débil y las apps necesitan: calendario, gráficas, simulador, marco de cámara, mapa de números y pasarela.
        </Texto>
      </View>

      <Seccion titulo="Calendario" detalle="R9 · Solo viernes, desde el 11/12/2026. La hora la fija la lotería.">
        <Estado nombre="Con fecha elegida">
          <Calendario
            etiqueta="Calendario del sorteo"
            valor={fecha}
            minimo="2026-12-11"
            motivoNoDisponible={soloViernes}
            alElegir={setFecha}
            conHora
            hora="23:00"
            ayudaHora="La fija la lotería."
          />
        </Estado>
        <Estado nombre="Sin fecha (diciembre)">
          <Calendario etiqueta="Calendario del sorteo" mesInicial="2026-12" minimo="2026-12-11" motivoNoDisponible={soloViernes} alElegir={() => undefined} />
        </Estado>
        <Estado nombre="Con hora para elegir">
          <Calendario
            etiqueta="Calendario de la entrega"
            valor="2027-01-20"
            minimo="2027-01-16"
            maximo="2027-02-28"
            alElegir={() => undefined}
            leyenda={false}
            etiquetaHora="Hora de la entrega"
            conHora
            hora={hora}
            horas={["10:00", "14:00", "20:00"]}
            alElegirHora={setHora}
          />
        </Estado>
      </Seccion>

      <Seccion titulo="Gráficas" detalle="Gris y tinta; verde solo para lo bueno o lo resaltado. Cada gráfica tiene su vista en lista.">
        <Estado nombre="Barras · resaltado el mejor día">
          <GraficaBarras titulo="Boletos vendidos por día" descripcion="Semana del 14 al 20 de diciembre" datos={ventasSemana} resaltada={4} />
        </Estado>
        <Estado nombre="Barras · con la lista visible">
          <GraficaBarras
            titulo="Boletos vendidos por día"
            datos={ventasSemana}
            resaltada={4}
            tabla="visible"
            nombreEje="Día"
            nombreValor="Boletos"
          />
        </Estado>
        <Estado nombre="Línea · vendidos frente a la meta">
          <GraficaLinea titulo="Avance de ventas" series={avance} />
        </Estado>
        <Estado nombre="Línea · recaudo en pesos">
          <GraficaLinea titulo="Recaudo" series={recaudo} formato={formatoPesos} />
        </Estado>
        <Estado nombre="Sin datos">
          <GraficaBarras titulo="Ventas de hoy" datos={[]} />
        </Estado>
      </Seccion>

      <Seccion titulo="Simulador" detalle="R8 · Ingresos = precio × boletos vendidos. Utilidad = ingresos − costos.">
        <Estado nombre="Editable · con escenarios de venta">
          <Simulador
            precio={precio}
            boletos={boletos}
            costos={costosR8}
            escenarios={[100, 60]}
            premio={32_000_000}
            alCambiar={(c) => {
              setPrecio(c.precio);
              setBoletos(c.boletos);
            }}
          />
        </Estado>
        <Estado nombre="Pérdida · si vende el 60 %">
          <Simulador titulo="Si vende el 60 %" precio={80_000} boletos={1_000} escenarios={[60]} costos={costosR8} />
        </Estado>
        <Estado nombre="Premio por debajo del 40 %">
          <Simulador titulo="Premio bajo" precio={80_000} boletos={1_000} costos={[]} premio={20_000_000} minimoPremio={0.4} />
        </Estado>
      </Seccion>

      <Seccion titulo="Marco de cámara" detalle="C13, C15 y R3 · La app pone la cámara. Siempre se puede subir un archivo.">
        <Estado nombre="Pidiendo permiso · QR">
          <MarcoCamara
            modo="qr"
            estado="pidiendo-permiso"
            instruccion="Apunta al QR del talón del boleto"
            alPermitir={() => undefined}
            alUsarArchivo={() => undefined}
          />
        </Estado>
        <Estado nombre="Permiso negado · documento">
          <MarcoCamara
            modo="documento"
            estado="denegado"
            instruccion="Ubica el frente de tu cédula dentro del marco"
            alAbrirAjustes={() => undefined}
            alReintentar={() => undefined}
            alUsarArchivo={() => undefined}
          />
        </Estado>
        <Estado nombre="Listo · QR">
          <MarcoCamara
            modo="qr"
            estado="listo"
            instruccion="Apunta al QR del talón del boleto"
            alUsarArchivo={() => undefined}
            accionAlterna={<Boton variante="texto" icono="editar" onPress={() => undefined}>Escribir el código</Boton>}
          >
            <CamaraFalsa />
          </MarcoCamara>
        </Estado>
        <Estado nombre="Leyendo · documento">
          <MarcoCamara
            modo="documento"
            estado="leyendo"
            instruccion="No muevas el teléfono"
            alUsarArchivo={() => undefined}
          >
            <CamaraFalsa />
          </MarcoCamara>
        </Estado>
        <Estado nombre="Listo · rostro">
          <MarcoCamara modo="rostro" estado="listo" instruccion="Mira de frente y parpadea despacio" alUsarArchivo={() => undefined}>
            <CamaraFalsa />
          </MarcoCamara>
        </Estado>
        <Estado nombre="Error · QR">
          <MarcoCamara
            modo="qr"
            estado="error"
            instruccion="Apunta al QR del talón del boleto"
            mensajeError="El QR está borroso. Acércate un poco y evita los reflejos."
            alReintentar={() => undefined}
            alUsarArchivo={() => undefined}
          >
            <CamaraFalsa />
          </MarcoCamara>
        </Estado>
      </Seccion>

      <Seccion titulo="Mapa de números" detalle="R14 · Mini y denso, en bloques de 100. Un SVG por bloque: nunca 1.000 vistas.">
        <Estado nombre="1.000 números">
          <MapaNumeros total={1000} etiqueta="Mapa de números" estados={MAPA_MIL} />
        </Estado>
        <Estado nombre="1.000 números · con ganador y bloques que se abren">
          <MapaNumeros total={1000} etiqueta="Mapa de números" estados={MAPA_MIL_GANADOR} alElegirBloque={() => undefined} />
        </Estado>
        <Estado nombre="100 números">
          <MapaNumeros total={100} etiqueta="Mapa de números" estados={MAPA_CIEN} />
        </Estado>
      </Seccion>

      <Seccion titulo="Pasarela" detalle="C31 · Dentro del chat. Nunca pide datos de tarjeta: lleva a la pasarela.">
        <Estado nombre="Elegir el medio y pagar">
          <Pasarela
            concepto="Boleto 0427 · Moto Yamaha MT-03 2027"
            total="$ 80.000"
            medios={medios}
            medio={medio}
            alElegirMedio={setMedio}
            alPagar={() => {
              setAbriendo(true);
              setTimeout(() => setAbriendo(false), 2000);
            }}
            cargando={abriendo}
            proveedor="Pasarela de ejemplo"
          />
        </Estado>
        <Estado nombre="Abriendo la pasarela">
          <Pasarela
            concepto="Boletos 0427 y 0428 · Moto Yamaha MT-03 2027"
            total="$ 160.000"
            medios={medios}
            medio="pse"
            alElegirMedio={() => undefined}
            alPagar={() => undefined}
            cargando
            proveedor="Pasarela de ejemplo"
          />
        </Estado>
      </Seccion>
    </View>
  );
}
