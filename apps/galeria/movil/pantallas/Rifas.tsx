import { useState } from "react";
import { ScrollView, View } from "react-native";
import { espacio } from "@clover/tokens";
import {
  BloqueCombo,
  Boleto,
  BotonIcono,
  CantidadBoletos,
  CuadriculaNumeros,
  Etiqueta,
  FotoPremio,
  Garantias,
  LeyendaNumeros,
  ListaPremios,
  Logo,
  Numero,
  NumerosElegidos,
  Progreso,
  SelloGarantias,
  TarjetaRifa,
  Texto,
  Verificado,
  Video,
  type EstadoNumero,
} from "@clover/ui-movil";
import { EnNegativo, Estado, RIFA, Seccion } from "./comun";

export function Tarjetas() {
  return (
    <Seccion titulo="Tarjeta de rifa" detalle="Siempre con precio por boleto, fecha del sorteo y sello. La destacada va en Trébol, una por pantalla.">
      <Estado nombre="Catálogo">
        <TarjetaRifa
          formato="vertical"
          titulo={RIFA.titulo}
          precio={RIFA.precio}
          fechaSorteo={RIFA.fecha}
          faltan="Sortea en 23 días"
          alcance="Todo el país"
          loteria={RIFA.loteria}
          rifador={RIFA.rifador}
          verificado
          vendidos={RIFA.vendidos}
          total={RIFA.total}
          guardar={<BotonIcono icono="guardar" etiqueta="Guardar" variante="relleno" />}
          onPress={() => undefined}
        />
        <TarjetaRifa
          formato="vertical"
          titulo="Moto, casco y chaqueta"
          precio="$ 2.000"
          fechaSorteo="02/02/2027"
          minimo="Desde 5: $ 10.000"
          alcance="Solo Medellín"
          nivel="cinco"
          etiqueta={<Etiqueta tono="exito">3 premios</Etiqueta>}
          rifador={RIFA.rifador}
          vendidos={28}
          total={1000}
          onPress={() => undefined}
        />
      </Estado>
      <Estado nombre="Lista">
        <View style={{ gap: espacio[3] }}>
          <TarjetaRifa
            titulo={RIFA.titulo}
            precio={RIFA.precio}
            fechaSorteo={RIFA.fecha}
            boletos={RIFA.boletos}
            vendidos={RIFA.vendidos}
            total={RIFA.total}
            onPress={() => undefined}
          />
          <TarjetaRifa
            titulo="Nevera Samsung 400 L"
            precio="$ 60.000"
            fechaSorteo="02/02/2027"
            boletos="100 boletos"
            vendidos={28}
            total={100}
            rifador={RIFA.rifador}
            verificado
            loteria="Lotería de Bogotá"
            onPress={() => undefined}
          />
          <TarjetaRifa titulo="Portátil 14 pulgadas" precio="$ 20.000" fechaSorteo="20/02/2027" boletos="500 boletos" />
        </View>
      </Estado>
      <Estado nombre="Destacada">
        <TarjetaRifa
          destacada
          titulo={RIFA.titulo}
          precio={RIFA.precio}
          fechaSorteo={RIFA.fecha}
          boletos={RIFA.boletos}
          premio={RIFA.premio}
          vendidos={RIFA.vendidos}
          total={RIFA.total}
          onPress={() => undefined}
        />
      </Estado>
      <Estado nombre="Foto del premio · 4:3, 1:1 y 16:9">
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }}>
          <FotoPremio proporcion="4:3" style={{ width: 160 }} />
          <FotoPremio proporcion="1:1" style={{ width: 96 }} />
          <FotoPremio proporcion="16:9" style={{ width: 120 }} tamanoIcono={24} />
        </View>
      </Estado>
    </Seccion>
  );
}

export function GarantiasYEtiquetas() {
  return (
    <Seccion titulo="Garantías y etiquetas" detalle="El sello dice el nivel de la rifa. El bloque completo, cada garantía con su comprobante. Las etiquetas dicen el estado con palabra.">
      <Estado nombre="Sello compacto">
        <SelloGarantias />
        <SelloGarantias nivel="cinco" />
        <SelloGarantias nivel="cinco" resolucion={RIFA.resolucion} />
      </Estado>
      <Estado nombre="Con las cinco">
        <Garantias
          nivel="cinco"
          items={[
            { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S.", alVer: () => undefined },
            { clave: "premio", titulo: "Premio verificado", detalle: "Factura revisada", alVer: () => undefined },
            { clave: "autorizacion", titulo: "Autorización", detalle: RIFA.resolucion, alVer: () => undefined },
            { clave: "entrega", titulo: "Entrega respaldada", detalle: "Hasta $ 32.000.000", alVer: () => undefined },
            { clave: "derechos", titulo: "Derechos pagados", detalle: "$ 11.200.000, el 01/12/2026", alVer: () => undefined },
          ]}
        />
      </Estado>
      <Estado nombre="Verificada por Clover">
        <Garantias
          nivel="verificada"
          items={[
            { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S." },
            { clave: "premio", titulo: "Premio verificado", detalle: "Factura revisada" },
            { clave: "autorizacion", titulo: "Autorización", detalle: "Todavía no. Aquí saldrá el número cuando exista.", estado: "pendiente" },
            { clave: "entrega", titulo: "Entrega respaldada", detalle: "Hasta $ 32.000.000" },
            { clave: "derechos", titulo: "Derechos pagados", detalle: "Todavía no. Se pagan al autorizar la rifa.", estado: "pendiente" },
          ]}
        />
      </Estado>
      <Estado nombre="Etiquetas de estado">
        <View style={{ gap: espacio[2] }}>
          <View style={{ flexDirection: "row", gap: espacio[2], flexWrap: "wrap" }}>
            <Etiqueta tono="activa">En venta</Etiqueta>
            <Etiqueta tono="activa">En vivo</Etiqueta>
            <Etiqueta tono="ganador" icono="ganador">
              Ganador
            </Etiqueta>
            <Etiqueta tono="ganador">Destacada</Etiqueta>
          </View>
          <View style={{ flexDirection: "row", gap: espacio[2], flexWrap: "wrap" }}>
            <Etiqueta tono="exito" icono="check">
              Autorizada
            </Etiqueta>
            <Etiqueta tono="exito" icono="check">
              Pagado
            </Etiqueta>
            <Etiqueta tono="pendiente" icono="reloj">
              Sorteo pendiente
            </Etiqueta>
            <Etiqueta tono="pendiente">Radicada</Etiqueta>
          </View>
          <View style={{ flexDirection: "row", gap: espacio[2], flexWrap: "wrap" }}>
            <Etiqueta tono="neutra">No ganador</Etiqueta>
            <Etiqueta tono="neutra">Vencida</Etiqueta>
            <Etiqueta tono="alerta" icono="alerta">
              Con observaciones
            </Etiqueta>
            <Etiqueta tono="alerta" icono="error-circulo">
              Rechazado
            </Etiqueta>
          </View>
          <View style={{ flexDirection: "row", gap: espacio[2], flexWrap: "wrap" }}>
            <Etiqueta tono="dato">{RIFA.resolucion}</Etiqueta>
            <Etiqueta tono="dato">RF-0001</Etiqueta>
          </View>
          <Verificado />
          <Verificado etiqueta="Rifador verificado" />
        </View>
      </Estado>
      <EnNegativo>
        <Texto nivel="rotulo">En negativo</Texto>
        <SelloGarantias />
        <View style={{ flexDirection: "row", gap: espacio[2], flexWrap: "wrap" }}>
          <Etiqueta tono="activa">En vivo</Etiqueta>
          <Etiqueta tono="ganador">Ganador</Etiqueta>
          <Etiqueta tono="exito" icono="check">
            Pagado
          </Etiqueta>
        </View>
        <Verificado />
      </EnNegativo>
    </Seccion>
  );
}

const ESTADOS_INICIALES: Record<string, EstadoNumero> = {
  "0400": "vendido",
  "0402": "vendido",
  "0403": "vendido",
  "0405": "reservado",
  "0408": "vendido",
  "0411": "reservado",
  "0413": "vendido",
  "0414": "vendido",
  "0419": "vendido",
  "0420": "vendido",
  "0422": "reservado",
  "0423": "vendido",
  "0427": "seleccionado",
  "0428": "seleccionado",
};

export function Numeros() {
  const [estados, setEstados] = useState(ESTADOS_INICIALES);
  const numeros = Array.from({ length: 30 }, (_, i) => {
    const n = String(400 + i).padStart(4, "0");
    return { numero: n, estado: estados[n] ?? ("libre" as EstadoNumero) };
  });
  const alternar = (n: string) =>
    setEstados((e) => ({ ...e, [n]: e[n] === "seleccionado" ? "libre" : "seleccionado" }));
  return (
    <Seccion titulo="Números y progreso" detalle="Celdas de 48 con esquina ganadora. Los estados se distinguen por forma: reservado discontinuo, vendido tachado.">
      <Estado nombre="Selector · toca un número libre">
        <CuadriculaNumeros numeros={numeros} alAlternar={alternar} etiqueta={`Números de ${RIFA.titulo}`} />
        <LeyendaNumeros style={{ marginTop: espacio[2] }} />
      </Estado>
      <Estado nombre="Estados">
        <View style={{ gap: espacio[3] }}>
          {(
            [
              ["libre", "Disponible"],
              ["reservado", "Reservado por otra persona"],
              ["vendido", "Vendido"],
              ["seleccionado", "Seleccionado"],
              ["mio", "Tu boleto (después de pagar)"],
              ["ganador", "Número ganador"],
            ] as [EstadoNumero, string][]
          ).map(([e, t]) => (
            <View key={e} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
              <Numero numero={e === "libre" ? "0421" : e === "reservado" ? "0422" : e === "vendido" ? "0423" : "0427"} estado={e} ancho={64} />
              <Texto nivel="pie">{t}</Texto>
            </View>
          ))}
        </View>
      </Estado>
      <Estado nombre="Barra de progreso">
        <View style={{ gap: espacio[4] }}>
          <Progreso vendidos={640} total={1000} />
          <Progreso vendidos={12} total={100} fina texto="Fina, para listas" />
          <Progreso vendidos={1000} total={1000} />
        </View>
      </Estado>
    </Seccion>
  );
}

export function Compra() {
  const [cantidad, setCantidad] = useState(5);
  const [elegidos, setElegidos] = useState(["0427", "0912", "1204"]);
  return (
    <Seccion titulo="Compra mínima y combos" detalle="El mínimo lo pone el rifador, si quiere. En un combo, un solo boleto gana todos los premios.">
      <Estado nombre="Cuántos boletos">
        <CantidadBoletos cantidad={cantidad} alCambiar={setCantidad} minimo={5} maximo={100} />
      </Estado>
      <Estado nombre="Números elegidos a mano">
        <NumerosElegidos
          numeros={elegidos}
          minimo={5}
          alQuitar={(n) => setElegidos((e) => e.filter((x) => x !== n))}
          alCompletar={() => setElegidos((e) => [...e, "0003", "0077", "0501", "0815", "0999"].slice(0, 5))}
        />
      </Estado>
      <Estado nombre="Combo de tres premios">
        <BloqueCombo cantidad={3} />
        <ListaPremios
          premios={[
            { clave: "moto", nombre: "Moto Yamaha MT-03", detalle: "Modelo 2027, 0 km", valor: "$ 32.000.000", estado: <Verificado etiqueta="Revisado" /> },
            { clave: "casco", nombre: "Casco integral", detalle: "Talla a elegir", valor: "$ 900.000" },
            { clave: "chaqueta", nombre: "Chaqueta de cuero", valor: "$ 700.000" },
          ]}
        />
      </Estado>
    </Seccion>
  );
}

export function Boletos() {
  return (
    <Seccion titulo="Boleto digital" detalle="El número manda: Trébol mientras juega, negro si gana, gris cuando vence. Talón con el código para verificarlo.">
      <Estado nombre="Vertical · celular">
        <View>
          <Boleto
            numero={RIFA.numero}
            rifa={RIFA.titulo}
            rifador="Motos del Valle S.A.S."
            nivel="verificada"
            sorteo={RIFA.sorteo}
            valor={RIFA.precio}
            titular={RIFA.compradora}
            loteria="Medellín"
            codigo="CLV-7F3K-0427"
          />
        </View>
      </Estado>
      <Estado nombre="Ganador">
        <View>
          <Boleto
            numero={RIFA.numero}
            rifa={RIFA.titulo}
            rifador="Motos del Valle S.A.S."
            nivel="verificada"
            sorteo={RIFA.sorteo}
            valor={RIFA.precio}
            titular={RIFA.compradora}
            loteria="Medellín"
            codigo="CLV-7F3K-0427"
            estado="ganador"
          />
        </View>
      </Estado>
      <Estado nombre="Horizontal · desliza de lado">
        <ScrollView horizontal contentContainerStyle={{ paddingVertical: espacio[2] }}>
          <Boleto
            orientacion="horizontal"
            numero={RIFA.numero}
            rifa={RIFA.titulo}
            rifador="Motos del Valle S.A.S."
            nivel="verificada"
            sorteo={RIFA.sorteo}
            valor={RIFA.precio}
            titular={RIFA.compradora}
            loteria="Medellín"
          />
        </ScrollView>
      </Estado>
    </Seccion>
  );
}

export function Videos() {
  const [seguido, setSeguido] = useState(false);
  const [guardado, setGuardado] = useState(true);
  return (
    <Seccion titulo="Video vertical" detalle="Lo mínimo sobre el video: quién, qué, cuándo, y la barra de compra con el precio.">
      <View style={{ height: 720, borderRadius: 24, overflow: "hidden" }}>
        <Video
          titulo={RIFA.titulo}
          rifador={RIFA.rifador}
          precio={RIFA.precio}
          fechaSorteo={RIFA.fecha}
          vendidos={RIFA.vendidos}
          total={RIFA.total}
          fichas={["Todo el país"]}
          seguido={seguido}
          alSeguir={() => setSeguido((s) => !s)}
          guardado={guardado}
          alGuardar={() => setGuardado((g) => !g)}
          guardados={1204}
          alCompartir={() => undefined}
          compartidos={318}
          alPreguntar={() => undefined}
          preguntas={47}
          alElegir={() => undefined}
          arriba={
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: espacio[2], paddingLeft: espacio[2] }}>
              <Logo variante="horizontal_negativo_sinfondo" alto={41} />
              <View style={{ flexDirection: "row" }}>
                <BotonIcono icono="silencio" etiqueta="Sin sonido" />
                <BotonIcono icono="buscar" etiqueta="Buscar" />
              </View>
            </View>
          }
        />
      </View>
    </Seccion>
  );
}
