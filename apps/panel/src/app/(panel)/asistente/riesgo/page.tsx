/** Asistente · qué rifas mirar primero. El asistente solo ordena: decide una persona en Rifas. Estados: ?nivel=alto|medio|bajo · ?id=. */
import { Cifra, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { Sugerencia } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, Cola, Fila, Pagina, Pestanas } from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { ESTADO_RIFA, Etiq, EtiquetaRiesgo } from "@/locales/operacion/piezas";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Riesgo de las rifas" };

const RUTA = "/asistente/riesgo";
const NIVELES = [
  { codigo: "alto", texto: "Riesgo alto" },
  { codigo: "medio", texto: "Riesgo medio" },
  { codigo: "bajo", texto: "Riesgo bajo" },
] as const;
const POR_PAGINA = 8;

export default async function RiesgoRifas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token } = await exigirPantalla("A16", "rifas.ver");
  const x = await obtenerRepositorio().riesgoRifas(token);
  if (!x.ok) return <NoDisponible titulo="Riesgo de las rifas" mensaje={x.mensaje} />;
  const nivel = NIVELES.find((n) => n.codigo === param(p, "nivel"))?.codigo ?? "alto";
  const filas = x.valor.filter((f) => f.nivel === nivel);
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const visibles = filas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const d = filas.find((f) => f.rifa.id === param(p, "id")) ?? visibles[0];
  const altas = x.valor.filter((f) => f.nivel === "alto").length;
  return (
    <Pagina
      titulo="Riesgo de las rifas"
      descripcion={altas === 0 ? "Ninguna con riesgo alto" : `${numero(altas)} para mirar primero`}
      acciones={<BotonEnlace href="/asistente">Volver al asistente</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Nivel de riesgo"
          ruta={RUTA}
          parametros={{}}
          clave="nivel"
          actual={nivel}
          pestanas={NIVELES.map((n) => ({ ...n, conteo: x.valor.filter((f) => f.nivel === n.codigo).length }))}
        />
      }
      cola={
        <Cola
          etiqueta="Rifas por riesgo"
          ruta={RUTA}
          parametros={p}
          rotulos={["Rifa y rifador", "Puntaje"]}
          total={filas.length}
          pagina={pagina}
          porPagina={POR_PAGINA}
          nota="El asistente solo ordena. Nada cambia hasta que una persona decida."
          vacia={<ColaVacia titulo="Ninguna rifa en este nivel" texto="Aquí salen las rifas por revisar y las que están en venta." />}
        >
          {visibles.map((f) => (
            <Fila
              key={f.rifa.id}
              href={urlCon(RUTA, p, { id: f.rifa.id })}
              elegida={f.rifa.id === d?.rifa.id}
              titulo={f.rifa.nombre}
              detalle={`${f.rifa.id} · ${f.rifa.rifador}`}
              dato={`${numero(f.puntaje)} de 100`}
              datoDetalle={ESTADO_RIFA[f.rifa.estado]?.texto ?? ""}
            />
          ))}
        </Cola>
      }
    >
      {!d ? (
        <DetalleVacio titulo="Elige una rifa" texto="Aquí ves qué señales encontró el asistente." />
      ) : (
        <Detalle
          inicio={<MiniPremio nombre={d.rifa.nombre} rifa={d.rifa.id} />}
          titulo={d.rifa.nombre}
          referencia={`${d.rifa.id} · ${d.rifa.rifador}`}
          estado={
            <>
              <EtiquetaRiesgo riesgo={d.nivel} largo />
              <Etiq texto={ESTADO_RIFA[d.rifa.estado]?.texto ?? d.rifa.estado} tono="base" />
            </>
          }
          acciones={
            <BarraDecision responsable="Se decide en Rifas.">
              <BotonEnlace tono="negro" href={`/rifas?pestana=todas&id=${d.rifa.id}`}>
                Abrir la rifa
              </BotonEnlace>
            </BarraDecision>
          }
        >
          <SeccionDetalle>
            <Cifra etiqueta="Puntaje de riesgo" valor={numero(d.puntaje)} detalle="De 100. Suma el peso de cada señal" />
          </SeccionDetalle>
          <SeccionDetalle titulo="Lo que encontró">
            {d.senales.length === 0 ? (
              <p className="pn-tenue">Ninguna señal.</p>
            ) : (
              <ul className="pn-premios">
                {d.senales.map((s) => (
                  <li key={s.texto}>
                    <div>{s.texto}</div>
                    <div className="pn-premios__lado">
                      <b>{numero(s.peso)}</b>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SeccionDetalle>
          {d.sugerencia && (
            <SeccionDetalle>
              {/* Las señales ya van arriba, cada una con su peso. */}
              <Sugerencia sugerencia={{ accion: d.sugerencia.accion, motivo: d.sugerencia.motivo, confianza: d.sugerencia.confianza }} />
            </SeccionDetalle>
          )}
        </Detalle>
      )}
    </Pagina>
  );
}
