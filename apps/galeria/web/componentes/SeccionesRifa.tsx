"use client";
import { useState } from "react";
import {
  Boleto,
  Boton,
  BotonIcono,
  Chip,
  Chips,
  CuadriculaNumeros,
  Etiqueta,
  Garantias,
  LeyendaNumeros,
  Numero,
  Pestanas,
  Progreso,
  Segmentado,
  SelloGarantias,
  TarjetaRifa,
  Verificado,
  type ItemGarantia,
  type NumeroCuadricula,
} from "@clover/ui-web";
import { C, Escenario, Item, Nota, Seccion } from "./Seccion";

export function SeccionBotones() {
  return (
    <Seccion
      id="botones"
      titulo="Botones"
      texto="Píldora de 48 px de alto como mínimo. La acción principal en negro; la compra, en verde con texto negro, una por pantalla. Verbo primero, sin signos de exclamación."
      clases={
        <>
          <C>Boton</C> · <C>variante=&quot;compra | secundario | texto&quot;</C> · <C>bloque</C> · <C>deshabilitado</C> · <C>cargando</C> ·{" "}
          <C>BotonIcono</C> (<C>relleno</C>, <C>tinta</C>)
        </>
      }
    >
      <Escenario tono="blanco">
        <Item nota="Principal">
          <Boton>Ver la rifa</Boton>
        </Item>
        <Item nota="Compra">
          <Boton variante="compra">Elegir números</Boton>
        </Item>
        <Item nota="Compra con total">
          <Boton variante="compra" dato="$ 160.000">
            Pagar
          </Boton>
        </Item>
        <Item nota="Secundario">
          <Boton variante="secundario" icono="compartir">
            Compartir
          </Boton>
        </Item>
        <Item nota="De texto">
          <Boton variante="texto">Ver las reglas</Boton>
        </Item>
        <Item nota="Deshabilitado">
          <Boton deshabilitado>Reservar</Boton>
        </Item>
        <Item nota="Ícono">
          <div className="cl-fila">
            <BotonIcono icono="atras" etiqueta="Volver" />
            <BotonIcono icono="guardar" etiqueta="Guardar" variante="relleno" />
            <BotonIcono icono="enviar" etiqueta="Enviar" variante="tinta" />
          </div>
        </Item>
        <Item nota="De bloque, apilados" movil>
          <div className="cl-grupo-botones cl-grupo-botones--apilado">
            <Boton variante="compra" bloque>
              Reservar 2 números
            </Boton>
            <Boton variante="texto" bloque>
              Elegir al azar
            </Boton>
          </div>
        </Item>
        <Item nota="Cargando (código)">
          <Boton variante="compra" cargando dato="$ 160.000">
            Pagar
          </Boton>
        </Item>
      </Escenario>
      <Escenario tono="tinta" negativo>
        <Item nota="En negativo · principal">
          <Boton>Crear cuenta</Boton>
        </Item>
        <Item nota="Compra">
          <Boton variante="compra">Elegir números</Boton>
        </Item>
        <Item nota="Secundario">
          <Boton variante="secundario">Ya tengo cuenta</Boton>
        </Item>
        <Item nota="Texto">
          <Boton variante="texto">Ver requisitos</Boton>
        </Item>
        <Item nota="Deshabilitado">
          <Boton deshabilitado>Continuar</Boton>
        </Item>
      </Escenario>
    </Seccion>
  );
}

export function SeccionRifa() {
  return (
    <Seccion
      id="rifa"
      titulo="Tarjeta de rifa"
      texto="Siempre con precio por boleto, fecha del sorteo, porcentaje vendido y sello. La destacada va en negativo y solo hay una por pantalla."
      clases={
        <>
          <C>TarjetaRifa</C> (lista) · <C>destacada</C> · <C>FotoPremio</C> (marcador del premio)
        </>
      }
    >
      <Escenario tono="blanco">
        <Item nota="Lista" movil>
          <div className="cl-pila">
            <TarjetaRifa titulo="Moto Yamaha MT-03 2027" precio="$ 80.000" fechaSorteo="15/01/2027" vendidos={640} total={1000} href="#rifa" />
            <TarjetaRifa
              titulo="Nevera Samsung 400 L"
              precio="$ 60.000"
              fechaSorteo="02/02/2027"
              vendidos={28}
              total={100}
              href="#rifa"
              etiqueta={<Etiqueta tono="neutra">Lotería de Bogotá</Etiqueta>}
            />
          </div>
        </Item>
        <Item nota="Destacada" movil>
          <TarjetaRifa
            destacada
            titulo="Moto Yamaha MT-03 2027"
            precio="$ 80.000"
            fechaSorteo="15/01/2027"
            premio="$ 32.000.000"
            vendidos={640}
            total={1000}
            alPresionar={() => undefined}
          />
        </Item>
      </Escenario>
    </Seccion>
  );
}

const garantiasCompletas: ItemGarantia[] = [
  { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S. · identidad y RUT", icono: "verificado", comprobante: "#sello" },
  { clave: "premio", titulo: "Premio verificado", detalle: "Factura a su nombre · nuevo", icono: "premio", comprobante: "#sello" },
  { clave: "autorizacion", titulo: "Autorización", detalle: "Res. 0000 de 2026", icono: "autorizacion", comprobante: "#sello" },
  { clave: "poliza", titulo: "Póliza vigente", detalle: "$ 32.000.000 · hasta 15/02/2027", icono: "poliza", comprobante: "#sello" },
  { clave: "derechos", titulo: "Derechos pagados", detalle: "14 % · $ 11.200.000 · 01/12/2026", icono: "derechos-pagados", comprobante: "#sello" },
];

const garantiasRevision: ItemGarantia[] = [
  { clave: "rifador", titulo: "Rifador verificado", detalle: "Aprobado 20/11/2026", icono: "verificado" },
  { clave: "premio", titulo: "Premio verificado", detalle: "Factura revisada", icono: "premio" },
  { clave: "autorizacion", titulo: "Autorización", detalle: "Radicada · esperando respuesta", icono: "autorizacion", estado: "pendiente" },
  { clave: "poliza", titulo: "Póliza vigente", detalle: "Cargada 28/11/2026", icono: "poliza" },
  { clave: "derechos", titulo: "Derechos pagados", detalle: "Pendiente de pago", icono: "derechos-pagados", estado: "pendiente" },
];

export function SeccionSello() {
  return (
    <Seccion
      id="sello"
      titulo="Sello de garantías"
      texto="El mismo componente en tarjeta, ficha y boleto. Compacto: cuántas garantías tiene la rifa. Completo: cada una con su comprobante. Una rifa en venta tiene las cinco; «pendiente» solo aparece del lado del rifador y del panel."
      clases={
        <>
          <C>SelloGarantias</C> · <C>Garantias</C> · <C>estado=&quot;pendiente&quot;</C>
        </>
      }
    >
      <Escenario>
        <Item nota="Compacto">
          <div className="cl-pila">
            <SelloGarantias />
            <SelloGarantias resolucion="Res. 0000 de 2026" />
          </div>
        </Item>
        <Item nota="Completo · ficha" movil>
          <Garantias items={garantiasCompletas} />
        </Item>
        <Item nota="Completo · en revisión (rifador)" movil>
          <Garantias items={garantiasRevision} />
        </Item>
      </Escenario>
    </Seccion>
  );
}

const estadosIniciales: Record<string, NumeroCuadricula["estado"]> = {
  "0400": "vendido", "0402": "vendido", "0403": "vendido", "0405": "reservado", "0409": "vendido", "0410": "vendido",
  "0411": "vendido", "0414": "reservado", "0416": "vendido", "0418": "vendido", "0420": "vendido", "0423": "vendido",
  "0425": "vendido", "0427": "seleccionado", "0428": "seleccionado", "0431": "vendido", "0432": "vendido",
  "0436": "reservado", "0439": "vendido",
};

export function SeccionNumeros() {
  const [elegidos, setElegidos] = useState<string[]>(["0427", "0428"]);
  const numeros: NumeroCuadricula[] = Array.from({ length: 42 }, (_, i) => {
    const numero = String(400 + i).padStart(4, "0");
    const base = estadosIniciales[numero];
    const estado = base === "seleccionado" || base === undefined ? (elegidos.includes(numero) ? "seleccionado" : "libre") : base;
    return { numero, estado };
  });
  const alternar = (n: string) => setElegidos((e) => (e.includes(n) ? e.filter((x) => x !== n) : [...e, n]));
  return (
    <Seccion
      id="numeros"
      titulo="Cuadrícula de números"
      texto="Celdas de 48 px con esquina ganadora. Los estados se distinguen por forma, no solo por color: reservado con borde discontinuo, vendido tachado, seleccionado en verde con borde negro."
      clases={
        <>
          <C>CuadriculaNumeros</C> (role=grid, flechas) · <C>Numero</C> · <C>reservado</C> · <C>vendido</C> · <C>seleccionado</C> · <C>mio</C> ·{" "}
          <C>ganador</C> · <C>LeyendaNumeros</C>
        </>
      }
    >
      <Escenario tono="blanco">
        <Item nota="Selector · 358 px" movil>
          <div className="cl-pila cl-pila--4">
            <CuadriculaNumeros numeros={numeros} alAlternar={alternar} etiqueta="Números de Moto Yamaha MT-03 2027" />
            <LeyendaNumeros />
          </div>
        </Item>
        <Item nota="Estados">
          <div className="cl-pila">
            <div className="cl-fila">
              <Numero numero="0421" style={{ width: 64 }} />
              <span className="cl-pie">Disponible</span>
            </div>
            <div className="cl-fila">
              <Numero numero="0422" estado="reservado" style={{ width: 64 }} />
              <span className="cl-pie">Reservado por otra persona</span>
            </div>
            <div className="cl-fila">
              <Numero numero="0423" estado="vendido" style={{ width: 64 }} />
              <span className="cl-pie">Vendido</span>
            </div>
            <div className="cl-fila">
              <Numero numero="0427" estado="seleccionado" style={{ width: 64 }} />
              <span className="cl-pie">Seleccionado</span>
            </div>
            <div className="cl-fila">
              <Numero numero="0427" estado="mio" estatico style={{ width: 64 }} />
              <span className="cl-pie">Tu boleto (después de pagar)</span>
            </div>
            <div className="cl-fila">
              <Numero numero="0427" estado="ganador" estatico style={{ width: 64 }} />
              <span className="cl-pie">Número ganador</span>
            </div>
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}

const boleto = {
  numero: "0427",
  rifa: "Moto Yamaha MT-03 2027",
  sorteo: "15/01/2027 23:00",
  valor: "$ 80.000",
  titular: "Laura Restrepo",
  loteria: "Medellín",
};

export function SeccionBoleto() {
  return (
    <Seccion
      id="boleto"
      titulo="Boleto digital"
      texto="Página 23 del manual. Identidad: firma horizontal en negativo y rifa en Título 2. Datos en mono. Talón con número, QR y código de verificación (el QR es un marcador gráfico). Línea legal fija. Vertical en el celular; horizontal para compartir y para el escritorio."
      clases={
        <>
          <C>Boleto</C> · <C>orientacion=&quot;horizontal&quot;</C> · <C>estado=&quot;ganador | no-ganador&quot;</C> · <C>colorMuesca</C> = color del fondo
          detrás del boleto
        </>
      }
    >
      <Escenario>
        <Item nota="Vertical · celular">
          <Boleto {...boleto} codigo="CLV-7F3K-0427" />
        </Item>
        <Item nota="Horizontal · versión principal del manual" style={{ flex: 1, minWidth: 0 }}>
          <Boleto {...boleto} orientacion="horizontal" />
        </Item>
      </Escenario>
      <Escenario>
        <Item nota="Ganador y no ganador (solo en código)">
          <Boleto {...boleto} codigo="CLV-7F3K-0427" estado="ganador" />
        </Item>
        <Item nota=" " style={{ flex: 1, minWidth: 0 }}>
          <Boleto {...boleto} orientacion="horizontal" estado="no-ganador" />
        </Item>
      </Escenario>
    </Seccion>
  );
}

export function SeccionProgreso() {
  const [filtro, setFiltro] = useState("todas");
  const [vista, setVista] = useState<"activas" | "pasadas">("activas");
  const [pestana, setPestana] = useState<"videos" | "activas" | "entregados">("videos");
  return (
    <Seccion
      id="progreso"
      titulo="Progreso, chips y etiquetas"
      texto="La barra va en Verde Trébol sobre gris 200. Los chips filtran; el activo va en negro. Las etiquetas dicen el estado con palabra y, cuando hace falta, con ícono; el verde se reserva para «ganador» y «destacada»."
      clases={
        <>
          <C>Progreso</C> (<C>fina</C>) · <C>Chips</C> · <C>Chip</C> · <C>Segmentado</C> · <C>Pestanas</C> ·{" "}
          <C>Etiqueta tono=&quot;activa | ganador | exito | pendiente | neutra | alerta | dato&quot;</C>
        </>
      }
    >
      <Escenario>
        <Item nota="Barra de progreso" movil>
          <div className="cl-pila cl-pila--4">
            <Progreso vendidos={640} total={1000} />
            <Progreso vendidos={120} total={1000} fina texto="Fina, para listas" />
            <Progreso vendidos={1000} total={1000} />
          </div>
        </Item>
        <Item nota="Chips de filtro" movil>
          <Chips etiqueta="Categoría">
            {[
              ["todas", "Todas", undefined],
              ["motos", "Motos", 12],
              ["tecnologia", "Tecnología", undefined],
              ["hogar", "Hogar", undefined],
            ].map(([clave, texto, cuenta]) => (
              <Chip
                key={clave as string}
                seleccionado={filtro === clave ? true : undefined}
                cuenta={cuenta as number | undefined}
                alPresionar={() => setFiltro(clave as string)}
              >
                {texto as string}
              </Chip>
            ))}
          </Chips>
          <Chips etiqueta="Ordenar y filtrar">
            <Chip icono="filtro">Filtros</Chip>
            <Chip iconoFinal="abajo">Precio</Chip>
            <Chip iconoFinal="abajo">Fecha del sorteo</Chip>
          </Chips>
          <Chips>
            <Chip deshabilitado>Sin rifas</Chip>
          </Chips>
          <Nota>Segmentado y pestañas</Nota>
          <Segmentado
            etiqueta="Estado de las rifas"
            opciones={[
              { clave: "activas", etiqueta: "Activas" },
              { clave: "pasadas", etiqueta: "Pasadas" },
            ]}
            activa={vista}
            alCambiar={setVista}
          />
          <Pestanas
            etiqueta="Perfil del rifador"
            pestanas={[
              { clave: "videos", etiqueta: "Videos" },
              { clave: "activas", etiqueta: "Rifas activas" },
              { clave: "entregados", etiqueta: "Entregados" },
            ]}
            activa={pestana}
            alCambiar={setPestana}
          />
        </Item>
        <Item nota="Etiquetas de estado">
          <div className="cl-pila">
            <div className="cl-fila">
              <Etiqueta tono="activa">En venta</Etiqueta>
              <Etiqueta tono="activa">En vivo</Etiqueta>
            </div>
            <div className="cl-fila">
              <Etiqueta tono="ganador" icono="ganador">
                Ganador
              </Etiqueta>
              <Etiqueta tono="ganador">Destacada</Etiqueta>
            </div>
            <div className="cl-fila">
              <Etiqueta tono="exito" icono="check">
                Autorizada
              </Etiqueta>
              <Etiqueta tono="exito" icono="check">
                Pagado
              </Etiqueta>
              <Etiqueta tono="exito" icono="check">
                Publicado
              </Etiqueta>
            </div>
            <div className="cl-fila">
              <Etiqueta tono="pendiente" icono="reloj">
                Sorteo pendiente
              </Etiqueta>
              <Etiqueta tono="pendiente" icono="reloj">
                En revisión
              </Etiqueta>
              <Etiqueta tono="pendiente">Radicada</Etiqueta>
            </div>
            <div className="cl-fila">
              <Etiqueta tono="neutra">No ganador</Etiqueta>
              <Etiqueta tono="neutra">Vencida</Etiqueta>
              <Etiqueta tono="neutra">Retirado</Etiqueta>
            </div>
            <div className="cl-fila">
              <Etiqueta tono="alerta" icono="alerta">
                Con observaciones
              </Etiqueta>
              <Etiqueta tono="alerta" icono="error-circulo">
                Rechazado
              </Etiqueta>
              <Etiqueta tono="alerta">Riesgo alto</Etiqueta>
            </div>
            <div className="cl-fila">
              <Etiqueta tono="dato">Res. 0000 de 2026</Etiqueta>
              <Etiqueta tono="dato">RF-0001</Etiqueta>
            </div>
            <div className="cl-fila">
              <Verificado />
            </div>
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}
