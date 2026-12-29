import { useState } from "react";
import { View } from "react-native";
import { espacio, temas } from "@clover/tokens";
import {
  BarraPasos,
  BarraPestanas,
  BotonIcono,
  Cabecera,
  Chip,
  Chips,
  Negativo,
  Pasos,
  Pestanas,
  Segmentado,
  type ClavePestana,
} from "@clover/ui-movil";
import { Estado, Seccion } from "./comun";

const marco = { borderWidth: 1, borderColor: temas.claro.linea };

export function Navegacion() {
  const [pestanaC, setPestanaC] = useState<ClavePestana>("rifas");
  const [pestanaR, setPestanaR] = useState<ClavePestana>("inicio");
  const [filtro, setFiltro] = useState("todas");
  const [vista, setVista] = useState<"activas" | "pasadas">("activas");
  const [tab, setTab] = useState<"videos" | "activas" | "entregados">("videos");
  return (
    <Seccion
      titulo="Navegación"
      detalle="Cabeceras de 56 con botones de 48. Barra de cinco pestañas: la activa en negro y seminegrita."
    >
      <Estado nombre="Cabecera con logo">
        <View style={marco}>
          <Cabecera
            variante="logo"
            acciones={
              <>
                <BotonIcono icono="buscar" etiqueta="Buscar" />
                <BotonIcono icono="notificaciones" etiqueta="Notificaciones" />
              </>
            }
          />
        </View>
      </Estado>
      <Estado nombre="Con título, atrás y línea">
        <View style={marco}>
          <Cabecera
            titulo="Elige tus números"
            subtitulo="Moto Yamaha MT-03 2027"
            alVolver={() => undefined}
            linea
            acciones={<BotonIcono icono="compartir" etiqueta="Compartir" />}
          />
        </View>
      </Estado>
      <Estado nombre="Grande">
        <View style={marco}>
          <Cabecera
            variante="grande"
            rotulo="Boletos"
            titulo="Tus boletos"
            alVolver={() => undefined}
            acciones={<BotonIcono icono="mas-opciones" etiqueta="Más opciones" />}
          />
        </View>
      </Estado>
      <Estado nombre="En negativo">
        <Negativo>
          <Cabecera
            titulo="Boleto N.º 0427"
            alVolver={() => undefined}
            iconoVolver="cerrar"
            acciones={<BotonIcono icono="descargar" etiqueta="Descargar" />}
          />
        </Negativo>
      </Estado>
      <Estado nombre="Barra inferior · compradores">
        <View style={marco}>
          <BarraPestanas conjunto="compradores" activa={pestanaC} alCambiar={setPestanaC} insignias={{ mensajes: 3 }} style={{ position: "relative" }} />
        </View>
      </Estado>
      <Estado nombre="Rifadores">
        <View style={marco}>
          <BarraPestanas conjunto="rifadores" activa={pestanaR} alCambiar={setPestanaR} style={{ position: "relative" }} />
        </View>
      </Estado>
      <Estado nombre="En negativo · sobre video">
        <Negativo>
          <BarraPestanas conjunto="compradores" activa="descubrir" alCambiar={() => undefined} style={{ position: "relative" }} />
        </Negativo>
      </Estado>
      <Estado nombre="Chips de filtro">
        <Chips etiqueta="Categorías">
          {[
            ["todas", "Todas"],
            ["motos", "Motos"],
            ["tecnologia", "Tecnología"],
            ["hogar", "Hogar"],
          ].map(([k, t]) => (
            <Chip key={k} seleccionado={filtro === k} onPress={() => setFiltro(k ?? "todas")} cuenta={k === "motos" ? 12 : undefined}>
              {t}
            </Chip>
          ))}
        </Chips>
        <Chips etiqueta="Orden">
          <Chip icono="filtro">Filtros</Chip>
          <Chip iconoFinal="abajo">Precio</Chip>
          <Chip iconoFinal="abajo">Fecha del sorteo</Chip>
        </Chips>
        <Chips>
          <Chip deshabilitado>Sin rifas</Chip>
          <Chip discontinuo>¿Cuándo es el sorteo?</Chip>
        </Chips>
      </Estado>
      <Estado nombre="Segmentado">
        <Segmentado
          etiqueta="Rifas"
          activa={vista}
          alCambiar={setVista}
          opciones={[
            { clave: "activas", etiqueta: "Activas" },
            { clave: "pasadas", etiqueta: "Pasadas" },
          ]}
        />
      </Estado>
      <Estado nombre="Pestañas">
        <Pestanas
          etiqueta="Perfil del rifador"
          activa={tab}
          alCambiar={setTab}
          pestanas={[
            { clave: "videos", etiqueta: "Videos" },
            { clave: "activas", etiqueta: "Rifas activas", cuenta: 2 },
            { clave: "entregados", etiqueta: "Entregados" },
          ]}
        />
      </Estado>
      <Estado nombre="Pasos · estado de la revisión">
        <Pasos
          pasos={[
            { titulo: "Enviada a revisión", fecha: "28/11/2026 10:42", estado: "hecho" },
            {
              titulo: "Con observaciones",
              fecha: "29/11/2026 16:05",
              detalle: "La factura no muestra el serial del motor. Súbela de nuevo.",
              estado: "observacion",
            },
            { titulo: "Radicada ante el operador", fecha: "En curso", estado: "actual" },
            { titulo: "Autorizada", fecha: "—", estado: "pendiente" },
          ]}
        />
      </Estado>
      <Estado nombre="Barra de pasos · crear rifa">
        <BarraPasos actual={2} total={6} titulo="Números y precio" />
      </Estado>
      <Estado nombre="Ganaste · tres pasos" style={{ marginTop: espacio[2] }}>
        <Pasos
          pasos={[
            { titulo: "Verificar identidad", fecha: "16/01/2027", estado: "hecho" },
            { titulo: "Coordinar la entrega", detalle: "Motos del Valle S.A.S. te propone fecha y lugar.", estado: "actual" },
            { titulo: "Firmar la declaración", estado: "pendiente" },
          ]}
        />
      </Estado>
    </Seccion>
  );
}
