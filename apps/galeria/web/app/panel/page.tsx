"use client";

import { useState, type ReactNode } from "react";
import {
  Acciones,
  AreaPanel,
  BarraLote,
  Boton,
  Buscador,
  CabeceraPanel,
  Campo,
  Cifra,
  ColaPanel,
  Datos,
  Detalle,
  Documentos,
  Etiqueta,
  FilaCola,
  GraficaBarras,
  ListaReglas,
  MenuLateral,
  MesaPanel,
  Paginacion,
  Pestanas,
  SeccionDetalle,
  Selector,
  SoloLectura,
  SugerenciaAsistente,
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

const vence: Record<string, [string, string, boolean?]> = {
  "RF-0001": ["Venció ayer", "Andrea Gómez", true],
  "RF-0002": ["Hoy, 16:00", "Andrea Gómez"],
  "RF-0003": ["Mañana", "Sin asignar"],
  "RF-0004": ["En 2 días", "Julián Torres"],
  "RF-0005": ["En 3 días", "Sin asignar"],
};

function MesaRevision() {
  const [activa, setActiva] = useState("rifas");
  const [contraido, setContraido] = useState(false);
  const [elegida, setElegida] = useState<Rifa>(RIFA_INICIAL);
  const [motivo, setMotivo] = useState("serial");
  const [busca, setBusca] = useState("");
  const [estado, setEstado] = useState<"revision" | "observaciones" | "aprobadas">("revision");

  return (
    <MesaPanel
      etiqueta="Revisión de rifas"
      menu={
        <MenuLateral
          secciones={secciones}
          activa={activa}
          alCambiar={setActiva}
          contraido={contraido}
          alContraer={setContraido}
          usuario={{ nombre: "Andrea Gómez", rol: "Operaciones" }}
          alSalir={() => {}}
        />
      }
    >
      <AreaPanel
        cabecera={
          <CabeceraPanel
            titulo="Revisión de rifas"
            marcas={
              <>
                <Etiqueta tono="activa">14 por revisar</Etiqueta>
                <Etiqueta tono="neutra">3 vencen hoy</Etiqueta>
              </>
            }
            acciones={
              <Boton compacto variante="secundario" icono="descargar">
                Exportar
              </Boton>
            }
            alertas={5}
            alVerAlertas={() => {}}
          />
        }
        pestanas={
          <Pestanas
            etiqueta="Estado"
            activa={estado}
            alCambiar={setEstado}
            pestanas={[
              { clave: "revision", etiqueta: "Por revisar" },
              { clave: "observaciones", etiqueta: "Con observaciones" },
              { clave: "aprobadas", etiqueta: "Aprobadas" },
            ]}
          />
        }
        cola={
          <ColaPanel
            etiqueta="Rifas por revisar"
            herramientas={<Buscador etiqueta="Buscar rifa o código" valor={busca} alCambiar={setBusca} alFiltrar={() => {}} filtros={1} />}
            rotulos={["Rifa", "Vence"]}
            pie={<Paginacion texto="1 a 5 de 14" alSiguiente={() => {}} />}
          >
            {rifas.map((r) => (
              <FilaCola
                key={r.clave}
                titulo={r.titulo}
                detalle={`${r.clave} · ${r.rifador}`}
                dato={vence[r.clave]?.[0]}
                datoDetalle={vence[r.clave]?.[1]}
                vencida={vence[r.clave]?.[2]}
                elegida={r.clave === elegida.clave}
                alElegir={() => setElegida(r)}
              />
            ))}
          </ColaPanel>
        }
      >
        <Detalle
          titulo={elegida.titulo}
          referencia={`${elegida.clave} · ${elegida.rifador}`}
          vence={{ etiqueta: "Vence", valor: vence[elegida.clave]?.[0] ?? "" }}
          estado={
            <>
              <Etiqueta tono="pendiente">En revisión</Etiqueta>
              <Etiqueta tono="alerta">Riesgo alto</Etiqueta>
            </>
          }
          acciones={
            <Acciones
              responsable="Responsable: Andrea Gómez"
              campo={
                <Campo etiqueta="Motivo (obligatorio para devolver o rechazar)">
                  <Selector
                    valor={motivo}
                    alCambiar={setMotivo}
                    opciones={[
                      { valor: "serial", etiqueta: "Falta el serial en la factura" },
                      { valor: "factura", etiqueta: "La factura no está a nombre del rifador" },
                      { valor: "premio", etiqueta: "El premio no llega al 30 % del total" },
                    ]}
                  />
                </Campo>
              }
            >
              <Boton variante="texto">Rechazar</Boton>
              <Boton variante="secundario">Devolver</Boton>
              <Boton>Aprobar</Boton>
            </Acciones>
          }
        >
          <SeccionDetalle>
            <Cifra etiqueta="Premio frente al total de boletos" valor="40 %" detalle="Mínimo 30 %: $ 24.000.000 de $ 80.000.000" medida={{ valor: 40, limite: 30 }} />
          </SeccionDetalle>
          <SeccionDetalle titulo="Reglas">
            <ListaReglas
              reglas={[
                { clave: "premio", texto: "El premio vale al menos el 30 %", detalle: "Comparado con el total de boletos", estado: "cumple" },
                { clave: "serial", texto: "La factura muestra el serial del motor", detalle: "No aparece en la página 1 ni en la 2", estado: "no-cumple" },
                { clave: "derechos", texto: "Derechos pagados", detalle: "Se pagan al autorizar la rifa", estado: "falta" },
              ]}
            />
          </SeccionDetalle>
          <SeccionDetalle>
            <SugerenciaAsistente titulo="Pedir la factura completa" confianza={82}>
              <p>La factura no muestra el serial del motor. Sin él no se puede comprobar que sea la misma moto.</p>
            </SugerenciaAsistente>
          </SeccionDetalle>
          <SeccionDetalle titulo="Datos">
            <Datos
              filas={[
                { etiqueta: "Boletos", valor: "1.000 de $ 80.000", mono: true },
                { etiqueta: "Derechos (14 %)", valor: "$ 11.200.000", mono: true },
                { etiqueta: "Dónde se vende", valor: "Solo Medellín" },
                { etiqueta: "Sorteo", valor: "15/01/2027, 23:00", mono: true },
                { etiqueta: "Lotería", valor: "Lotería de Medellín" },
                { etiqueta: "Compra mínima", valor: "Sin mínimo" },
              ]}
            />
          </SeccionDetalle>
          <SeccionDetalle titulo="Documentos">
            <Documentos
              items={[
                { clave: "factura", nombre: "Factura", detalle: "PDF, 2 páginas", icono: "factura", alAbrir: () => {} },
                { clave: "fotos", nombre: "Fotos", detalle: "6", icono: "imagen", alAbrir: () => {} },
              ]}
            />
          </SeccionDetalle>
        </Detalle>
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
      <AreaPanel
        cabecera={
          <CabeceraPanel
            titulo="Tablero"
            descripcion="Viernes 04/12/2026, 10:42"
            acciones={
              <Boton compacto variante="secundario">
                Actualizar
              </Boton>
            }
            alertas={5}
            alVerAlertas={() => {}}
          />
        }
      >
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
        <BarraLote texto="2 cambios sin guardar">
          <Boton compacto variante="texto">
            Descartar
          </Boton>
          <Boton compacto variante="compra">
            Guardar
          </Boton>
        </BarraLote>
      </AreaPanel>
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
          apariencia="autoridad"
          activa="rifas"
          usuario={{ nombre: "fiscal.01", iniciales: "F1", rol: "Fiscalización · solo lectura" }}
        />
      }
    >
      <AreaPanel
        cabecera={
          <CabeceraPanel
            titulo="Rifas"
            marcas={<SoloLectura />}
            descripcion="Datos al 04/12/2026, 10:42"
            acciones={
              <Boton compacto icono="descargar">
                Exportar reporte
              </Boton>
            }
          />
        }
      >
        <div className="g-fiscal">
          <Tabla
            etiqueta="Rifas autorizadas"
            columnas={columnasFiscal}
            filas={filasFiscal}
            seleccionada={elegida}
            alElegir={(f) => setElegida(f.clave)}
          />
          <Detalle
            titulo={"Televisor LG OLED 65\""}
            referencia="RF-00144 · Electro Antioquia S.A.S."
            estado={
              <Etiqueta tono="exito" icono="check">
                Premio entregado
              </Etiqueta>
            }
          >
            <SeccionDetalle titulo="Datos">
            <Datos
              filas={[
                { etiqueta: "Autorización", valor: "Res. 0000 de 2026" },
                { etiqueta: "Lotería", valor: "Lotería de Medellín" },
                { etiqueta: "Fecha del sorteo", valor: "27/11/2026 23:00", mono: true },
                { etiqueta: "Valor del boleto", valor: "$ 25.000", mono: true },
                { etiqueta: "Premio", valor: "$ 10.990.000", mono: true, nota: "43,96 % del total emitido" },
                { etiqueta: "Entrega respaldada", valor: "Hasta $ 10.990.000" },
              ]}
            />
            </SeccionDetalle>
          </Detalle>
        </div>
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
            Mesa de 1440 × 900. Menú que se contrae, cola con su detalle y decisión al pie.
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
          <p>Cifras, ventas por día con la de hoy resaltada, colas resumidas y la barra de cambios sin guardar.</p>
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
          <p>La autoridad ve todo con el menú claro, «Solo lectura» y sin acciones.</p>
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
