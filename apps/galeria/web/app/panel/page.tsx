"use client";

import { useState, type ReactNode } from "react";
import {
  Acciones,
  AreaPanel,
  Boton,
  Campo,
  Cifra,
  ColaPanel,
  Datos,
  Detalle,
  Documentos,
  Entrada,
  Etiqueta,
  GraficaBarras,
  Icono,
  MenuLateral,
  MesaPanel,
  Paginacion,
  Selector,
  SoloLectura,
  Tabla,
  formatoPesos,
  type ColumnaTabla,
  type FilaTabla,
  type SeccionMenu,
} from "@clover/ui-web";
import "./panel.css";

/* Menú de operaciones (A2–A11). */
const secciones: SeccionMenu[] = [
  { clave: "tablero", etiqueta: "Tablero", icono: "tablero" },
  { clave: "perfiles", etiqueta: "Perfiles", icono: "usuarios", cuenta: 23, grupo: "Operación" },
  { clave: "rifas", etiqueta: "Revisión de rifas", icono: "rifas", cuenta: 14, grupo: "Operación" },
  { clave: "autorizaciones", etiqueta: "Autorizaciones", icono: "autorizacion", cuenta: 9, grupo: "Operación" },
  { clave: "sorteos", etiqueta: "Sorteos", icono: "sorteo", cuenta: 3, grupo: "Operación" },
  { clave: "finanzas", etiqueta: "Finanzas", icono: "finanzas", cuenta: 18, grupo: "Dinero" },
  { clave: "entregas", etiqueta: "Entregas", icono: "entregas", cuenta: 6, grupo: "Dinero" },
  { clave: "reclamos", etiqueta: "Reclamos y fraude", icono: "alerta", cuenta: 11, grupo: "Dinero" },
  { clave: "videos", etiqueta: "Videos", icono: "video-revisado", cuenta: 37, grupo: "Moderación" },
  { clave: "reportes", etiqueta: "Reportes", icono: "reportar", cuenta: 21, grupo: "Moderación" },
  { clave: "sanciones", etiqueta: "Sanciones", icono: "bloquear", cuenta: 5, grupo: "Moderación" },
  { clave: "asistente", etiqueta: "Calidad del asistente", icono: "asistente", cuenta: 12, grupo: "Moderación" },
  { clave: "bitacora", etiqueta: "Bitácora", icono: "bitacora", grupo: "Control" },
  { clave: "configuracion", etiqueta: "Configuración", icono: "ajustes", grupo: "Control" },
  { clave: "fiscalizacion", etiqueta: "Fiscalización", icono: "auditar", grupo: "Control" },
];

/* Menú de la autoridad (A12). */
const seccionesFiscal: SeccionMenu[] = [
  { clave: "rifas", etiqueta: "Rifas", icono: "rifas", grupo: "Fiscalización" },
  { clave: "ventas", etiqueta: "Ventas", icono: "finanzas", grupo: "Fiscalización" },
  { clave: "resultados", etiqueta: "Resultados", icono: "sorteo", grupo: "Fiscalización" },
  { clave: "derechos", etiqueta: "Derechos", icono: "derechos-pagados", grupo: "Fiscalización" },
  { clave: "bitacora", etiqueta: "Bitácora", icono: "bitacora", grupo: "Fiscalización" },
];

const columnas: ColumnaTabla[] = [
  { clave: "codigo", titulo: "Código", mono: true },
  { clave: "rifa", titulo: "Rifa", principal: true },
  { clave: "premio", titulo: "Premio", alineacion: "fin", mono: true },
  { clave: "riesgo", titulo: "Riesgo" },
  { clave: "estado", titulo: "Estado" },
];

interface Rifa extends FilaTabla {
  titulo: string;
  rifador: string;
}

const fila = (codigo: string, fecha: string, titulo: string, rifador: string, premio: string, base: string, riesgo: ReactNode, estado: ReactNode): Rifa => ({
  clave: codigo,
  titulo,
  rifador,
  celdas: { codigo, rifa: titulo, premio, riesgo, estado },
  subs: { codigo: fecha, rifa: rifador, premio: base },
});

const alto = <Etiqueta tono="alerta" icono="alerta">Alto</Etiqueta>;
const medio = <Etiqueta tono="neutra">Medio</Etiqueta>;
const bajo = <Etiqueta tono="neutra">Bajo</Etiqueta>;
const enRevision = <Etiqueta tono="pendiente">En revisión</Etiqueta>;

const rifas: Rifa[] = [
  fila("RF-0001", "28/11/2026", "Moto Yamaha MT-03 2027", "Motos del Valle S.A.S.", "$ 32.000.000", "1.000 × $ 80.000", alto, enRevision),
  fila("RF-0002", "28/11/2026", "iPhone 17 Pro", "Tecno Plaza S.A.S.", "$ 6.200.000", "100 × $ 150.000", medio, <Etiqueta tono="alerta">Con observaciones</Etiqueta>),
  fila("RF-0003", "29/11/2026", "Nevera Samsung 400 L", "Hogar Centro S.A.S.", "$ 2.400.000", "100 × $ 60.000", bajo, enRevision),
  fila("RF-0004", "29/11/2026", "Bicicleta de ruta Specialized", "Ciclo Andes S.A.S.", "$ 9.800.000", "1.000 × $ 25.000", bajo, <Etiqueta tono="exito" icono="check">Aprobada</Etiqueta>),
  fila("RF-0005", "30/11/2026", "Televisor LG 65\"", "Juan Pablo Ortiz", "$ 3.900.000", "100 × $ 100.000", bajo, enRevision),
];

const RIFA_INICIAL: Rifa = rifas[0] ?? (() => {
  throw new Error("Faltan las rifas de ejemplo");
})();

function MesaRevision() {
  const [activa, setActiva] = useState("rifas");
  const [elegida, setElegida] = useState<Rifa>(RIFA_INICIAL);
  const [motivo, setMotivo] = useState("serial");

  return (
    <MesaPanel
      etiqueta="A4 Revisión de rifas"
      menu={
        <MenuLateral
          secciones={secciones}
          activa={activa}
          alCambiar={setActiva}
          usuario={{ nombre: "Andrea Mejía", rol: "Revisora de rifas" }}
        />
      }
    >
      <AreaPanel
        detalle={
          <Detalle
            referencia={`${elegida.clave} · ${elegida.rifador}`}
            titulo={elegida.titulo}
            estado={
              <>
                <Etiqueta tono="alerta" icono="alerta">Riesgo alto</Etiqueta>
                <Etiqueta tono="pendiente">En revisión</Etiqueta>
              </>
            }
            acciones={
              <Acciones
                campo={
                  <Campo etiqueta="Motivo (obligatorio para devolver o rechazar)">
                    <Selector
                      valor={motivo}
                      alCambiar={setMotivo}
                      opciones={[
                        { valor: "serial", etiqueta: "Falta el serial en la factura" },
                        { valor: "factura", etiqueta: "La factura no está a nombre del rifador" },
                        { valor: "premio", etiqueta: "El premio no llega al 40 % del total" },
                      ]}
                    />
                  </Campo>
                }
              >
                <Boton>Aprobar</Boton>
                <Boton variante="secundario">Devolver</Boton>
                <Boton variante="secundario">Rechazar</Boton>
              </Acciones>
            }
          >
            <div className="cl-aviso cl-aviso--alerta">
              <Icono nombre="asistente" />
              <p>
                <b>El asistente marcó esta rifa.</b> La factura no muestra el serial del motor.
              </p>
            </div>
            <Datos
              filas={[
                { etiqueta: "Valor del premio", valor: "$ 32.000.000", mono: true },
                { etiqueta: "Total de boletos", valor: "$ 80.000.000", mono: true },
                { etiqueta: "Premio / total", valor: "40 %", mono: true },
                { etiqueta: "Derechos (14 %)", valor: "$ 11.200.000", mono: true },
                { etiqueta: "Sorteo", valor: "15/01/2027 23:00", mono: true },
                { etiqueta: "Lotería", valor: "Lotería de Medellín" },
              ]}
            />
            <div className="cl-seccion">
              <h3 className="cl-cuerpo-fuerte">Evidencias</h3>
              <Documentos
                items={[
                  { clave: "factura", nombre: "Factura", icono: "factura", alAbrir: () => {} },
                  { clave: "fotos", nombre: "Fotos (6)", icono: "imagen", alAbrir: () => {} },
                  { clave: "poliza", nombre: "Póliza", icono: "poliza", alAbrir: () => {} },
                ]}
              />
            </div>
          </Detalle>
        }
      >
        <ColaPanel
          rotulo="Cola"
          titulo="Revisión de rifas"
          acciones={
            <>
              <span className="cl-dato cl-texto-2">14 pendientes</span>
              <Boton variante="secundario" icono="descargar">
                Exportar
              </Boton>
            </>
          }
          herramientas={
            <>
              <Entrada tipo="buscar" icono="buscar" placeholder="Buscar rifa o código" aria-label="Buscar rifa o código" />
              <button type="button" className="cl-chip" aria-pressed="true">Riesgo primero</button>
              <button type="button" className="cl-chip" aria-pressed="false">Motos</button>
              <button type="button" className="cl-chip" aria-pressed="false">Con observaciones</button>
              <button type="button" className="cl-chip">
                <Icono nombre="filtro" tamano={16} />
                Más filtros
              </button>
            </>
          }
          pie={<Paginacion texto="1–5 de 14" alSiguiente={() => {}} />}
        >
          <Tabla etiqueta="Rifas por revisar" columnas={columnas} filas={rifas} seleccionada={elegida.clave} alElegir={setElegida} />
        </ColaPanel>
      </AreaPanel>
    </MesaPanel>
  );
}

function MesaTablero() {
  return (
    <MesaPanel
      etiqueta="A2 Tablero"
      menu={<MenuLateral secciones={secciones} activa="tablero" usuario={{ nombre: "Andrea Gómez", rol: "Operaciones" }} />}
    >
      <div className="g-tablero">
        <div className="cl-panel-cabecera g-tablero__cabecera">
          <div className="cl-pila">
            <h1 className="cl-h2">Tablero</h1>
            <p className="cl-dato cl-texto-2">Viernes 04/12/2026 · 10:42 · 159 pendientes en 11 colas · 37 vencen hoy</p>
          </div>
          <Boton variante="texto">Actualizar</Boton>
        </div>
        <div className="g-tablero__cifras">
          <Cifra valor="159" etiqueta="Pendientes" detalle="en 11 colas" />
          <Cifra valor="37" etiqueta="Vencen hoy" detalle="el primero a las 10:55" />
          <Cifra valor="1" etiqueta="Sorteos de hoy" detalle="Lotería de Medellín · 23:00" />
          <Cifra valor="$ 51.200.000" etiqueta="Ventas de la semana" cambio={"+12 % frente a la semana pasada"} cambioBueno />
        </div>
        <div className="g-tablero__cols">
          <section className="g-tarjeta">
            <GraficaBarras
              titulo="Ventas por día"
              descripcion="28/11/2026 – 04/12/2026"
              nombreEje="Día"
              formato={formatoPesos}
              resaltada={6}
              datos={[
                { etiqueta: "28/11", valor: 5_200_000 },
                { etiqueta: "29/11", valor: 6_800_000 },
                { etiqueta: "30/11", valor: 7_400_000 },
                { etiqueta: "01/12", valor: 6_100_000 },
                { etiqueta: "02/12", valor: 8_200_000 },
                { etiqueta: "03/12", valor: 7_900_000 },
                { etiqueta: "04/12", valor: 9_600_000 },
              ]}
            />
          </section>
          <section className="g-tarjeta">
            <Tabla
              etiqueta="Pendientes por cola"
              envoltura={false}
              columnas={[
                { clave: "cola", titulo: "Cola", principal: true },
                { clave: "pendientes", titulo: "Pendientes", alineacion: "fin", mono: true },
                { clave: "hoy", titulo: "Vencen hoy", alineacion: "fin", mono: true },
              ]}
              filas={[
                { clave: "perfiles", celdas: { cola: "Perfiles", pendientes: "23", hoy: "4" } },
                { clave: "rifas", celdas: { cola: "Revisión de rifas", pendientes: "14", hoy: "3" } },
                { clave: "finanzas", celdas: { cola: "Finanzas", pendientes: "18", hoy: "5" } },
                { clave: "videos", celdas: { cola: "Videos", pendientes: "37", hoy: "9" } },
              ]}
              alElegir={() => {}}
            />
          </section>
        </div>
      </div>
    </MesaPanel>
  );
}

const columnasFiscal: ColumnaTabla[] = [
  { clave: "rifa", titulo: "Rifa", principal: true },
  { clave: "sorteo", titulo: "Sorteo", mono: true, subMono: false },
  { clave: "valor", titulo: "Valor", alineacion: "fin", mono: true },
  { clave: "estado", titulo: "Estado" },
];

const filasFiscal: FilaTabla[] = [
  {
    clave: "RF-00142",
    celdas: { rifa: "Moto Yamaha MT-03 2027", sorteo: "15/01/2027 23:00", valor: "$ 80.000.000", estado: <Etiqueta tono="activa">En venta</Etiqueta> },
    subs: { rifa: "RF-00142 · Motos del Valle S.A.S.", sorteo: "Lotería de Medellín", valor: "640 de 1.000" },
  },
  {
    clave: "RF-00144",
    celdas: { rifa: "Televisor LG OLED 65\"", sorteo: "27/11/2026 23:00", valor: "$ 25.000.000", estado: <Etiqueta tono="exito" icono="check">Premio entregado</Etiqueta> },
    subs: { rifa: "RF-00144 · Electro Antioquia S.A.S.", sorteo: "Lotería de Medellín", valor: "1.000 de 1.000" },
  },
];

function MesaFiscalizacion() {
  const [elegida, setElegida] = useState("RF-00144");
  return (
    <MesaPanel
      etiqueta="A12 Fiscalización"
      menu={
        <MenuLateral
          secciones={seccionesFiscal}
          activa="rifas"
          encabezado={<SoloLectura />}
          usuario={{ nombre: "fiscal.01", iniciales: "F1", rol: "Fiscalización · solo lectura" }}
        />
      }
    >
      <AreaPanel
        detalle={
          <Detalle
            referencia="RF-00144 · Electro Antioquia S.A.S."
            titulo={"Televisor LG OLED 65\""}
            estado={
              <>
                <Etiqueta tono="exito" icono="check">Premio entregado</Etiqueta>
                <SoloLectura />
              </>
            }
          >
            <Datos
              filas={[
                { etiqueta: "Autorización", valor: "Res. 0000 de 2026" },
                { etiqueta: "Lotería", valor: "Lotería de Medellín" },
                { etiqueta: "Fecha del sorteo", valor: "27/11/2026 23:00", mono: true },
                { etiqueta: "Valor del boleto", valor: "$ 25.000", mono: true },
                { etiqueta: "Premio", valor: "$ 10.990.000", mono: true, nota: "43,96 % del total emitido" },
                { etiqueta: "Póliza", valor: "Vigente hasta 27/01/2027" },
              ]}
            />
          </Detalle>
        }
      >
        <ColaPanel
          rotulo="Rifas"
          titulo="Fiscalización"
          resumen="Datos al 04/12/2026 10:42 · 13 rifas autorizadas · Ventas $ 131.450.000"
          acciones={<Boton icono="descargar">Exportar reporte</Boton>}
          pie={<Paginacion texto="Mostrando 2 de 13 rifas · Página 1 de 7" alSiguiente={() => {}} />}
        >
          <Tabla
            etiqueta="Rifas autorizadas"
            columnas={columnasFiscal}
            filas={filasFiscal}
            seleccionada={elegida}
            alElegir={(f) => setElegida(f.clave)}
          />
        </ColaPanel>
      </AreaPanel>
    </MesaPanel>
  );
}

export default function PaginaPanel() {
  return (
    <>
      <section className="g-sec" id="panel">
        <header>
          <h2 className="cl-h2">Panel de administración</h2>
          <p>
            Mesa de 1440 × 900. Menú lateral, cola con su detalle y barra de acciones fija abajo. Elige una fila con clic o con
            las flechas y Enter.
          </p>
        </header>
        <p className="g-clases">
          <code>MesaPanel</code> · <code>MenuLateral</code> · <code>AreaPanel</code> · <code>ColaPanel</code> · <code>Tabla</code> ·{" "}
          <code>Paginacion</code> · <code>Detalle</code> · <code>Datos</code> · <code>Documentos</code> · <code>Acciones</code>
        </p>
        <div className="g-desborde g-mesa-ancha">
          <MesaRevision />
        </div>
      </section>

      <section className="g-sec" id="tablero">
        <header>
          <h2 className="cl-h2">Tablero</h2>
          <p>A2. Cifras del tablero, gráfica de ventas con la barra de hoy resaltada y colas resumidas, sin detalle.</p>
        </header>
        <p className="g-clases">
          <code>Cifra</code> · <code>GraficaBarras</code> · <code>Tabla</code> sin envoltura
        </p>
        <div className="g-desborde g-mesa-ancha">
          <MesaTablero />
        </div>
      </section>

      <section className="g-sec" id="fiscalizacion">
        <header>
          <h2 className="cl-h2">Fiscalización</h2>
          <p>A12. La autoridad ve todo con «Solo lectura» y sin barra de acciones.</p>
        </header>
        <p className="g-clases">
          <code>SoloLectura</code> · <code>Detalle</code> sin <code>Acciones</code>
        </p>
        <div className="g-desborde g-mesa-ancha">
          <MesaFiscalizacion />
        </div>
      </section>

      <section className="g-sec" id="estados-panel">
        <header>
          <h2 className="cl-h2">Estados</h2>
          <p>Tabla vacía, tabla estática (sin elegir filas) y cifras sueltas.</p>
        </header>
        <div className="g-esc g-esc--col">
          <div className="g-item" style={{ width: "100%" }}>
            <span className="g-nota">Tabla vacía</span>
            <div className="g-tarjeta">
              <Tabla
                etiqueta="Rifas por revisar"
                envoltura={false}
                columnas={columnas}
                filas={[]}
                vacio={<p className="cl-cuerpo cl-texto-2">No hay rifas por revisar. Buen trabajo.</p>}
              />
            </div>
          </div>
          <div className="g-item" style={{ width: "100%" }}>
            <span className="g-nota">Cifras · solo lectura</span>
            <div className="g-tablero__cifras">
              <Cifra valor="14" etiqueta="Rifas por revisar" />
              <Cifra valor="2" etiqueta="Sorteos hoy · 30/11/2026" />
              <Cifra valor="$ 51.200.000" etiqueta="Ventas de la semana" />
              <Cifra valor="21" etiqueta="Videos por moderar" cambio="+3 desde ayer" />
            </div>
            <SoloLectura className="g-inicio">Solo lectura · Autoridad de fiscalización</SoloLectura>
          </div>
        </div>
      </section>
    </>
  );
}
