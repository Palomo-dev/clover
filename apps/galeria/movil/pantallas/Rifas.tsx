import { useState } from "react";
import { ScrollView, View } from "react-native";
import { color, espacio } from "@clover/tokens";
import {
  Boleto,
  Boton,
  BotonIcono,
  CuadriculaNumeros,
  Etiqueta,
  FotoPremio,
  Garantias,
  LeyendaNumeros,
  Logo,
  Numero,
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
    <Seccion titulo="Tarjeta de rifa" detalle="Siempre con precio por boleto, fecha del sorteo, porcentaje vendido y sello. La destacada va en negativo, una por pantalla.">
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
            etiqueta={<Etiqueta tono="neutra">Lotería de Bogotá</Etiqueta>}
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
          accion={
            <Boton variante="compra" bloque>
              Elegir números
            </Boton>
          }
        />
      </Estado>
      <Estado nombre="Foto del premio · 4:3, 1:1 y 16:9">
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "flex-start" }}>
          <FotoPremio proporcion="4:3" style={{ width: 160 }} etiqueta="FOTO DEL PREMIO" />
          <FotoPremio proporcion="1:1" style={{ width: 96 }} />
          <FotoPremio proporcion="16:9" style={{ width: 120 }} tamanoIcono={24} />
        </View>
      </Estado>
    </Seccion>
  );
}

export function GarantiasYEtiquetas() {
  return (
    <Seccion titulo="Garantías y etiquetas" detalle="Compacto: cuántas tiene la rifa. Completo: cada una con su comprobante. Las etiquetas dicen el estado con palabra.">
      <Estado nombre="Sello compacto">
        <SelloGarantias />
        <SelloGarantias resolucion={RIFA.resolucion} />
      </Estado>
      <Estado nombre="Completo · ficha">
        <Garantias
          items={[
            { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S. · identidad y RUT", alVer: () => undefined },
            { clave: "premio", titulo: "Premio verificado", detalle: "Factura a su nombre · nuevo", alVer: () => undefined },
            { clave: "autorizacion", titulo: "Autorización", detalle: RIFA.resolucion, alVer: () => undefined },
            { clave: "poliza", titulo: "Póliza vigente", detalle: "$ 32.000.000 · hasta 15/02/2027", alVer: () => undefined },
            { clave: "derechos", titulo: "Derechos pagados", detalle: "14 % · $ 11.200.000 · 01/12/2026", alVer: () => undefined },
          ]}
        />
      </Estado>
      <Estado nombre="Completo · en revisión (rifador)">
        <Garantias
          items={[
            { clave: "rifador", titulo: "Rifador verificado", detalle: "Aprobado 20/11/2026" },
            { clave: "premio", titulo: "Premio verificado", detalle: "Factura revisada" },
            { clave: "autorizacion", titulo: "Autorización", detalle: "Radicada · esperando respuesta", estado: "pendiente" },
            { clave: "poliza", titulo: "Póliza vigente", detalle: "Cargada 28/11/2026" },
            { clave: "derechos", titulo: "Derechos pagados", detalle: "Pendiente de pago", estado: "pendiente" },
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

export function Boletos() {
  return (
    <Seccion titulo="Boleto digital" detalle="Firma en negativo, rifa en Título 2, datos en mono. Talón con número, QR de marcador y código de verificación.">
      <Estado nombre="Vertical · celular">
        <View style={{ backgroundColor: color.neutro[50], padding: espacio[4], borderRadius: 16 }}>
          <Boleto
            numero={RIFA.numero}
            rifa={RIFA.titulo}
            sorteo={RIFA.sorteo}
            valor={RIFA.precio}
            titular={RIFA.compradora}
            loteria="Medellín"
            codigo="CLV-7F3K-0427"
            colorMuesca={color.neutro[50]}
          />
        </View>
      </Estado>
      <Estado nombre="Ganador">
        <View style={{ backgroundColor: color.neutro[50], padding: espacio[4], borderRadius: 16 }}>
          <Boleto
            numero={RIFA.numero}
            rifa={RIFA.titulo}
            sorteo={RIFA.sorteo}
            valor={RIFA.precio}
            titular={RIFA.compradora}
            loteria="Medellín"
            codigo="CLV-7F3K-0427"
            estado="ganador"
            colorMuesca={color.neutro[50]}
          />
        </View>
      </Estado>
      <Estado nombre="Horizontal · desliza de lado">
        <ScrollView horizontal style={{ backgroundColor: color.neutro[50], borderRadius: 16 }} contentContainerStyle={{ padding: espacio[4] }}>
          <Boleto
            orientacion="horizontal"
            numero={RIFA.numero}
            rifa={RIFA.titulo}
            sorteo={RIFA.sorteo}
            valor={RIFA.precio}
            titular={RIFA.compradora}
            loteria="Medellín"
            colorMuesca={color.neutro[50]}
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
    <Seccion titulo="Video vertical" detalle="Ligado a una rifa en venta: rifador, premio, precio, porcentaje vendido, sello, autorización y juego responsable.">
      <View style={{ height: 720, borderRadius: 24, overflow: "hidden" }}>
        <Video
          titulo={RIFA.titulo}
          rifador={RIFA.rifador}
          precio={RIFA.precio}
          fechaSorteo={RIFA.sorteo}
          vendidos={RIFA.vendidos}
          total={RIFA.total}
          loteria={RIFA.loteria}
          resolucion={RIFA.resolucion}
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
