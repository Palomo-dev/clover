/** Historial · Rifas: tu reputación hecha de hechos, lo que está en venta y lo que ya terminó. */
import { formatearCantidad, formatearFecha, formatearPesos, loteria, type Cumplimiento, type ReglasRifa, type RifaPasada } from "@clover/datos-rifadores";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { FilasEsqueleto } from "@/flujos/f7/comun";
import { FilaRifa, tonoPremio } from "@/flujos/f7/perfil";
import { useCarga } from "@/datos/repositorio";
import { Boton, Chip, Datos, ErrorCarga, FilaChips, Grupo, Hoja, Pantalla, Seccion, Tarjeta, Texto, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { abrir, estadoPasada, leerHistorial, porAnio, textoGanador, volverA, type DatosHistorial } from "./datos";

const deCuantos = (c: Cumplimiento) => `${formatearCantidad(c.cuantos)} de ${formatearCantidad(c.total)}`;

export function SeccionRifas({ d, alAbrir }: { d: DatosHistorial; alAbrir: (r: RifaPasada) => void }) {
  const { rifador, anteriores, reglas } = d;
  const enVenta = d.rifas.filter((r) => r.estado === "En venta");
  if (!enVenta.length && !anteriores.length && !rifador.rifasRealizadas)
    return (
      <Vacio
        icono="rifas"
        titulo="Aquí vas a ver tus rifas"
        texto="Cuando termines la primera, guardamos lo que vendiste, el sorteo y la entrega."
        accion={<Boton texto="Crear una rifa" onPress={() => router.push("/crear")} bloque />}
      />
    );
  return (
    <>
      <Tarjeta style={{ padding: 18, gap: 14 }}>
        <Texto nivel="h3">Tu reputación</Texto>
        <Datos
          pares={[
            { rotulo: "Rifas realizadas", valor: formatearCantidad(rifador.rifasRealizadas) },
            // Solo cuando hay algo que contar: «0 de 0» no dice nada de quien apenas empieza.
            ...(rifador.entregasATiempo ? [{ rotulo: "Entregas a tiempo", valor: deCuantos(rifador.entregasATiempo) }] : []),
            ...(rifador.reclamosResueltos ? [{ rotulo: "Reclamos resueltos", valor: deCuantos(rifador.reclamosResueltos) }] : []),
            rifador.seguidores === null ? { rotulo: "Premios entregados", valor: formatearCantidad(rifador.premiosEntregados) } : { rotulo: "Seguidores", valor: formatearCantidad(rifador.seguidores) },
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Son hechos que Clover comprueba.{rifador.entregasATiempo && reglas.plazoEntregaDias ? ` A tiempo es entregar en los ${reglas.plazoEntregaDias} días siguientes al sorteo.` : ""} No hay calificaciones con estrellas.
        </Texto>
      </Tarjeta>
      <Seccion titulo="En venta">
        {enVenta.length === 0 ? (
          <View style={{ gap: espacio[3], alignItems: "flex-start" }}>
            <Texto nivel="pie" tono="secundario">
              No tienes rifas en venta.
            </Texto>
            <Boton texto="Crear una rifa" compacto onPress={() => router.push("/crear")} />
          </View>
        ) : (
          <Grupo>
            {enVenta.map((r, i) => (
              <FilaRifa
                key={r.id}
                titulo={r.titulo}
                detalle={`Sorteo ${formatearFecha(r.fechaSorteo)} · ${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)}`}
                dato={`${formatearPesos(r.vendidos * r.precio)} vendidos`}
                premio={r.premio}
                tono="pino"
                lado={64}
                linea={i > 0}
                onPress={() => router.push(`/rifa/${r.id}/panel`)}
              />
            ))}
          </Grupo>
        )}
      </Seccion>
      <Seccion titulo="Rifas anteriores">
        {anteriores.length ? (
          <ListaAnteriores rifas={anteriores.slice(0, 3)} onAbrir={alAbrir} />
        ) : (
          <Texto nivel="pie" tono="secundario">
            Aquí queda cada rifa que termines, con su sorteo y su entrega.
          </Texto>
        )}
        {anteriores.length > 3 ? <Boton texto={`Ver las ${formatearCantidad(anteriores.length)} rifas`} variante="secundario" bloque onPress={() => abrir("todas")} /> : null}
      </Seccion>
    </>
  );
}

function ListaAnteriores({ rifas, onAbrir }: { rifas: readonly RifaPasada[]; onAbrir: (r: RifaPasada) => void }) {
  return (
    <Grupo>
      {rifas.map((r, i) => (
        <FilaRifa
          key={r.id}
          titulo={r.titulo}
          detalle={`Sorteo ${formatearFecha(r.fechaSorteo)} · ${estadoPasada(r)}`}
          dato={`${formatearPesos(r.vendidos * r.precio)} vendidos`}
          premio={{ categoria: r.titulo, fotosRef: r.fotosRef }}
          tono={tonoPremio(i)}
          lado={64}
          linea={i > 0}
          onPress={() => onAbrir(r)}
        />
      ))}
    </Grupo>
  );
}

/** Todo lo de una rifa que ya terminó. */
export function HojaRifa({ rifa, reglas, onCerrar }: { rifa: RifaPasada | null; reglas: ReglasRifa; onCerrar: () => void }) {
  return (
    <Hoja
      visible={rifa !== null}
      onCerrar={onCerrar}
      titulo={rifa?.titulo}
      accion={
        rifa ? (
          <View style={{ gap: 10 }}>
            <Boton texto="Ver la rifa" bloque onPress={() => (onCerrar(), router.push(`/rifa/${rifa.id}/panel`))} />
            {rifa.entregado ? <Boton texto="Ver su liquidación" variante="secundario" bloque onPress={() => (onCerrar(), router.push(`/rifa/${rifa.id}/liquidacion`))} /> : null}
          </View>
        ) : null
      }
    >
      {rifa ? (
        <Datos
          pares={[
            { rotulo: "Vendiste", valor: formatearPesos(rifa.vendidos * rifa.precio) },
            { rotulo: "Boletos", valor: `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)}` },
            { rotulo: "Precio del boleto", valor: formatearPesos(rifa.precio) },
            { rotulo: "Sorteo", valor: formatearFecha(rifa.fechaSorteo) },
            { rotulo: "Lotería", valor: loteria(rifa.loteria).nombre },
            { rotulo: "Ganó", valor: textoGanador(rifa, reglas) },
            { rotulo: "Premio entregado", valor: rifa.entregado ? formatearFecha(rifa.entregado) : "Pendiente" },
            { rotulo: "Estado", valor: rifa.estado },
          ]}
        />
      ) : null}
    </Hoja>
  );
}

const DE_A = 6;

export function TodasLasRifas() {
  const datos = useCarga(leerHistorial);
  const [anio, setAnio] = useState("");
  const [cuantas, setCuantas] = useState(DE_A);
  const [detalle, setDetalle] = useState<RifaPasada | null>(null);
  const cabecera = { titulo: "Rifas anteriores", atras: () => volverA("rifas") };
  if (datos.estado !== "listo")
    return (
      <Pantalla cabecera={cabecera}>
        {datos.estado === "error" ? <ErrorCarga titulo="No pudimos cargar tus rifas" mensaje="Revisa tu conexión y vuelve a intentar." onReintentar={datos.reintentar} /> : <FilasEsqueleto filas={5} etiqueta="Cargando tus rifas" />}
      </Pantalla>
    );
  const { anteriores, reglas } = datos.datos;
  const filtradas = anio ? anteriores.filter((r) => r.fechaSorteo.startsWith(anio)) : anteriores;
  const visibles = filtradas.slice(0, cuantas);
  const elegir = (a: string) => (setAnio(a), setCuantas(DE_A));
  return (
    <Pantalla cabecera={cabecera} onActualizar={datos.recargar} actualizando={datos.actualizando}>
      <FilaChips corrida>
        <Chip texto={`Todas ${anteriores.length}`} activo={!anio} onPress={() => elegir("")} />
        {porAnio(anteriores).map((a) => (
          <Chip key={a.anio} texto={`${a.anio} · ${a.cuantas}`} activo={anio === a.anio} onPress={() => elegir(a.anio)} />
        ))}
      </FilaChips>
      <ListaAnteriores rifas={visibles} onAbrir={setDetalle} />
      <Texto nivel="pie" tono="secundario" centrado accessibilityLiveRegion="polite">
        {visibles.length} de {formatearCantidad(filtradas.length)}
      </Texto>
      {filtradas.length > visibles.length ? <Boton texto="Ver más" variante="secundario" bloque onPress={() => setCuantas((n) => n + DE_A)} /> : null}
      <HojaRifa rifa={detalle} reglas={reglas} onCerrar={() => setDetalle(null)} />
    </Pantalla>
  );
}
