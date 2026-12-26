/** Configuración · Juego responsable: las reglas de «Tu control» y los montos de cada país en su moneda. */
import type { OpcionMotivo, Resultado } from "@/datos/tipos/comun";
import type { ReglaJuego } from "@/datos/tipos/servidor";
import { proponerRegla } from "@/acciones/juego";
import { DetalleVacio } from "@/locales/estados";
import { numero } from "@/locales/formato";
import { BotonEnlace, Pestanas } from "@/locales/marco";
import { Nota } from "@/locales/dinero/piezas";
import { DialogoServidor, type CampoServidor } from "./DialogoServidor";
import { defRegla, FACTOR, PAISES_JUEGO, paisJuego, rangoRegla, REGLAS_PAIS, REGLAS_TIEMPOS, sePuedeCambiar, UNIDAD, valorRegla } from "./juego-reglas";

type Con = (cambios: Record<string, string | undefined>) => string;

function Tabla({ titulo, defs, reglas, pais, moneda, puede, con }: { titulo: string; defs: typeof REGLAS_PAIS; reglas: ReglaJuego[]; pais?: string; moneda: string; puede: boolean; con: Con }) {
  return (
    <table className="cl-tabla cl-tabla--estatica pn-reglas">
      <caption className="cl-oculto">{titulo}</caption>
      <thead>
        <tr>
          <th scope="col">Regla</th>
          <th scope="col">Hoy</th>
          <th scope="col">Se puede poner</th>
          {puede && (
            <th scope="col">
              <span className="cl-oculto">Acción</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {defs.map((d) => {
          const r = reglas.find((x) => x.base === d.base && x.pais === pais);
          if (!r) return null;
          return (
            <tr key={r.clave}>
              <td>
                <span className="cl-tabla__principal">{d.nombre}</span>
                {d.ayuda && <span className="cl-tabla__sub">{d.ayuda}</span>}
              </td>
              <td>{valorRegla(r, d.forma, moneda)}</td>
              <td>{rangoRegla(r, d.forma, moneda)}</td>
              {puede && (
                <td>
                  {r.pendiente ? (
                    <span className="pn-tenue">Con un cambio en curso</span>
                  ) : (
                    sePuedeCambiar(r) && (
                      <BotonEnlace compacto href={con({ accion: "regla", regla: r.clave })} aria-label={`Cambiar «${d.nombre}»`}>
                        Cambiar
                      </BotonEnlace>
                    )
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function SeccionReglasJuego({ r, pais: codigo, puede, con, ruta }: { r: Resultado<ReglaJuego[]>; pais?: string | undefined; puede: boolean; con: Con; ruta: string }) {
  if (!r.ok) return <DetalleVacio titulo="No pudimos cargar las reglas" texto={r.mensaje} />;
  const pais = paisJuego(codigo);
  return (
    <>
      <section className="pn-tarjeta" aria-labelledby="t-reglas">
        <div className="pn-tarjeta__cabeza">
          <h2 className="cl-h3" id="t-reglas">
            Reglas de Tu control
          </h2>
        </div>
        <Tabla titulo="Reglas de Tu control" defs={REGLAS_TIEMPOS} reglas={r.valor} moneda="COP" puede={puede} con={con} />
      </section>
      <section className="pn-tarjeta" aria-labelledby="t-montos">
        <div className="pn-tarjeta__cabeza">
          <h2 className="cl-h3" id="t-montos">
            Montos por país
          </h2>
          <span className="pn-tenue">{`${pais.nombre}, en ${pais.moneda}`}</span>
        </div>
        <div className="pn-reglas__paises">
          <Pestanas etiqueta="País" ruta={ruta} parametros={{ pestana: "juego" }} clave="pais" actual={pais.codigo} pestanas={PAISES_JUEGO.map((p) => ({ codigo: p.codigo, texto: p.nombre }))} />
        </div>
        <Tabla titulo={`Montos de ${pais.nombre}`} defs={REGLAS_PAIS} reglas={r.valor} {...(pais.codigo === "CO" ? {} : { pais: pais.codigo })} moneda={pais.moneda} puede={puede} con={con} />
      </section>
      <Nota icono="alerta">Un cambio solo rige para lo que empiece después. Lo que ya eligió cada persona no se toca.</Nota>
    </>
  );
}

export function DialogoRegla({ regla, volver, motivos }: { regla: ReglaJuego; volver: string; motivos: OpcionMotivo[] }) {
  const d = defRegla(regla.base);
  if (!d) return null;
  const pais = paisJuego(regla.pais);
  const factor = FACTOR[d.forma] ?? 1;
  const esLista = Array.isArray(regla.valor);
  const valores = Array.isArray(regla.valor) ? regla.valor : [regla.valor];
  const escrito = (v: number | string) => (typeof v === "number" ? numero(v / factor) : v);
  const campos: CampoServidor[] = valores.map((v, i) => ({
    nombre: `valor_${i}`,
    etiqueta: esLista ? `Valor ${i + 1}` : d.forma === "telefono" ? "Número" : "Nuevo valor",
    valor: escrito(v),
    ...(d.forma === "telefono" ? { tipo: "texto" as const, maximo: 40 } : { tipo: "numero" as const, unidad: d.forma === "dinero" ? pais.moneda : UNIDAD[d.forma] }),
  }));
  return (
    <DialogoServidor
      key={regla.clave}
      titulo={REGLAS_PAIS.includes(d) ? `${d.nombre} · ${pais.nombre}` : d.nombre}
      detalle={`Hoy: ${valorRegla(regla, d.forma, pais.moneda)}. ${regla.rango ? `Se puede poner: ${rangoRegla(regla, d.forma, pais.moneda)}. ` : ""}Lo aprueba otra persona.`}
      abierto
      hrefCerrar={volver}
      accion={proponerRegla}
      ocultos={{ id: regla.clave, base: regla.base, cuantos: String(valores.length), lista: esLista ? "si" : "no" }}
      textoBoton="Proponer"
      campos={campos}
      motivo={{ opciones: motivos }}
    />
  );
}
