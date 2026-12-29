/** Piezas del respaldo de Clover: el detalle de cada uno, el caso que se está atendiendo y el fondo. */
import { Bloque, Cifra, Datos, Documentos, ListaReglas, Pliegue, SeccionDetalle } from "@clover/ui-web";
import type { CasoRespaldo, DetalleRespaldo, EstadoCasoRespaldo, FondoRespaldo, LlamadaRespaldo } from "@/datos/tipos/servidor";
import { boleto, fecha, fechaHora, numero, pesos } from "@/locales/formato";
import { EnlaceTexto } from "@/locales/marco";
import { Linea, type PasoLinea } from "@/locales/operacion/documentos";
import { NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { PedidosPendientes } from "./automatica";

export const ESTADO_CASO: Record<EstadoCasoRespaldo, string> = {
  por_llamar: "Por llamar", por_cotizar: "Falta la cotización", espera_ganador: "Espera a quien ganó", por_aprobar: "Falta aprobar la compra",
  compra_aprobada: "Falta entregarlo", entregado: "Entregado", cancelado: "Cancelado",
};
const LLAMADA: Record<LlamadaRespaldo["resultado"], string> = { va_a_entregar: "Contestó y va a entregar", no_va_a_entregar: "Contestó y no va a entregar", no_contesto: "No contestó" };
const MOTIVO: Record<string, string> = { no_entregado: "Venció el plazo y no entregó", otra_cosa: "Le entregaron otra cosa", danado: "Llegó dañado" };
const quien = (x: string) => (NOMBRE_PERSONA as Record<string, string>)[x] ?? x;
const dia = (f: string) => fecha(`${f}T12:00:00-05:00`);

/** Días completos entre dos fechas. */
export const dias = (desde: string, hasta: string) => Math.max(0, Math.floor((Date.parse(hasta) - Date.parse(desde)) / 86_400_000));

function pasosCaso(c: CasoRespaldo): PasoLinea[] {
  const orden: EstadoCasoRespaldo[] = ["por_llamar", "por_cotizar", "espera_ganador", "por_aprobar", "compra_aprobada", "entregado"];
  const va = orden.indexOf(c.estado);
  const en = (n: EstadoCasoRespaldo): PasoLinea["estado"] => (orden.indexOf(n) < va || c.estado === "entregado" ? "hecho" : orden.indexOf(n) === va ? "ahora" : "falta");
  const paso = (titulo: string, estado: PasoLinea["estado"], detalle?: string): PasoLinea => ({ titulo, estado, ...(detalle ? { detalle } : {}) });
  const n = c.llamadas.length;
  const compra = c.compra;
  return [
    paso("Quien ganó pidió el respaldo", "hecho", fechaHora(c.pedido)),
    paso("Llamar al rifador", en("por_llamar"), `${n} ${n === 1 ? "llamada" : "llamadas"}${c.llamadasMinimas ? ` · mínimo ${c.llamadasMinimas}` : ""}`),
    paso("Cotizar el premio", en("por_cotizar"), c.cotizacion ? `${c.cotizacion.proveedor} · ${pesos(c.cotizacion.valor)}` : undefined),
    ...(c.estado === "espera_ganador" || (c.cotizacion && !c.cotizacion.mismoPremio) ? [paso("Quien ganó acepta el equivalente", en("espera_ganador"), c.respuestaGanador)] : []),
    paso("Aprobar la compra dos personas", en("por_aprobar"), compra?.segunda ? `${quien(compra.primera ?? "")} y ${quien(compra.segunda)}` : compra?.primera ? `Aprobó ${quien(compra.primera)}. Falta la segunda.` : undefined),
    paso("Comprar y entregar", en("compra_aprobada"), c.entregado ? fechaHora(c.entregado) : c.cita ? `Agendada para el ${dia(c.cita.fecha)}, ${c.cita.franja.replace("-", " a ")}` : undefined),
  ];
}

export function SeccionesCasoRespaldo({ d, c, ahora }: { d: DetalleRespaldo; c: CasoRespaldo; ahora: string }) {
  const compra = c.compra;
  return (
    <>
      {c.vencio && c.estado !== "entregado" && c.estado !== "cancelado" && (
        <SeccionDetalle>
          <Cifra etiqueta="Días de mora" valor={numero(dias(c.vencio, ahora))} detalle={`El plazo venció el ${fechaHora(c.vencio)}`} />
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Cómo va">
        <Linea etiqueta="Pasos del respaldo" pasos={pasosCaso(c)} />
      </SeccionDetalle>
      {compra ? (
        <SeccionDetalle titulo="De dónde sale la plata">
          <Datos
            filas={[
              { etiqueta: "La compra", valor: pesos(compra.valor) },
              { etiqueta: "De las ventas guardadas", valor: pesos(compra.deVentas) },
              { etiqueta: "Del fondo de Clover", valor: pesos(compra.deFondo), ...(compra.deFondo === 0 ? { nota: "No hizo falta" } : {}) },
              ...(compra.quedaParaElRifador !== undefined ? [{ etiqueta: "Queda para el rifador", valor: pesos(compra.quedaParaElRifador) }] : []),
            ]}
          />
        </SeccionDetalle>
      ) : (
        <SeUsaraHoy d={d} />
      )}
      {c.cotizacion && (
        <SeccionDetalle titulo="Cotización">
          <ListaReglas
            reglas={[
              { clave: "mismo", texto: c.cotizacion.mismoPremio ? "Es el mismo premio" : "Es un premio equivalente", detalle: c.cotizacion.porQue ?? c.cotizacion.descripcion, estado: c.cotizacion.mismoPremio ? "cumple" : "falta", ...(c.cotizacion.mismoPremio ? {} : { dice: "Equivalente" }) },
              ...(c.cotizacion.valorComercial !== undefined
                ? [{ clave: "comercial", texto: "Valor comercial del equivalente", detalle: "Nunca menos que el valor declarado", estado: "cumple" as const, dice: pesos(c.cotizacion.valorComercial) }]
                : []),
              ...(c.cotizacion.declarado !== undefined
                ? [{ clave: "precio", texto: "Precio frente al valor declarado", detalle: `Declarado: ${pesos(c.cotizacion.declarado)}`, estado: c.cotizacion.valor <= c.cotizacion.declarado ? ("cumple" as const) : ("falta" as const), dice: pesos(c.cotizacion.valor) }]
                : []),
            ]}
          />
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Quien ganó">
        <Datos
          filas={[
            { etiqueta: "Nombre", valor: c.ganador },
            ...(c.boleto !== undefined ? [{ etiqueta: "Boleto", valor: boleto(c.boleto) }] : []),
            { etiqueta: "Premio", valor: c.premio.nombre, nota: pesos(c.premio.valor) },
            { etiqueta: "Por qué lo pidió", valor: MOTIVO[c.motivo] ?? c.motivo.replace(/_/g, " ") },
            ...(c.direccion ? [{ etiqueta: "Dirección", valor: c.direccion }] : []),
          ]}
        />
        {c.detalle && <p className="pn-tras-datos">«{c.detalle}»</p>}
      </SeccionDetalle>
      {c.llamadas.length > 0 && (
        <SeccionDetalle titulo="Llamadas al rifador">
          <ul className="pn-dichos" role="list">
            {c.llamadas.map((l) => (
              <li key={l.cuando}>
                <div>
                  <span>
                    <b>{LLAMADA[l.resultado]}</b> <span className="pn-tenue">· {quien(l.quien)}</span>
                  </span>
                  <time dateTime={l.cuando}>{fechaHora(l.cuando)}</time>
                </div>
                {l.nota && <p>«{l.nota}»</p>}
              </li>
            ))}
          </ul>
        </SeccionDetalle>
      )}
      {c.cobro.debia > 0 && (
        <SeccionDetalle titulo="Lo que el rifador debe">
          <Datos filas={[{ etiqueta: "Debía", valor: pesos(c.cobro.debia) }, { etiqueta: "Pagó", valor: pesos(c.cobro.pago) }, { etiqueta: "Debe", valor: pesos(c.cobro.debe) }]} />
        </SeccionDetalle>
      )}
    </>
  );
}

function SeUsaraHoy({ d }: { d: DetalleRespaldo }) {
  const k = d.cuentas;
  return (
    <SeccionDetalle titulo="Si se usara hoy">
      <Datos
        filas={[
          { etiqueta: "Vendido", valor: pesos(k.vendido) },
          { etiqueta: "Comisión y pasarela", valor: `− ${pesos(k.comision + k.pasarela)}` },
          { etiqueta: "Ventas guardadas", valor: pesos(k.guardado) },
          { etiqueta: "Pondría el fondo de Clover", valor: pesos(k.pondriaElFondo) },
        ]}
      />
    </SeccionDetalle>
  );
}

export function SeccionesRespaldo({ d, conCaso }: { d: DetalleRespaldo; conCaso: boolean }) {
  const tope = d.tope.aprobado ?? d.tope.general;
  return (
    <>
      {d.tope.superado && (
        <SeccionDetalle>
          <Cifra
            etiqueta="Valor de los premios"
            valor={pesos(d.cubreHasta)}
            detalle={`El respaldo cubre hasta ${pesos(tope)}`}
            medida={{ valor: 100, limite: Math.min(100, Math.round((tope / Math.max(1, d.cubreHasta)) * 100)), cumple: false }}
          />
        </SeccionDetalle>
      )}
      {d.poliza && (
        <SeccionDetalle titulo="Póliza de la aseguradora">
          <Datos
            filas={[
              { etiqueta: "Aseguradora", valor: d.poliza.aseguradora },
              { etiqueta: "Número", valor: d.poliza.numero },
              { etiqueta: "Valor asegurado", valor: pesos(d.poliza.valor) },
              ...(d.poliza.hasta ? [{ etiqueta: "Vigente hasta", valor: dia(d.poliza.hasta) }] : []),
            ]}
          />
        </SeccionDetalle>
      )}
      {!conCaso && <SeUsaraHoy d={d} />}
      <SeccionDetalle titulo="Rifa y rifador" accion={<EnlaceTexto href={`/rifas?id=${d.rifa.id}`}>Abrir la rifa</EnlaceTexto>}>
        <Datos
          filas={[
            { etiqueta: "Rifa", valor: d.rifa.id, ...(d.rifa.combo ? { nota: "Combo" } : {}) },
            { etiqueta: "Rifador", valor: d.rifador.nombre },
            { etiqueta: "Cubre hasta", valor: pesos(d.cubreHasta) },
            ...(d.activado ? [{ etiqueta: "Activado", valor: fechaHora(d.activado) }] : []),
            ...(d.motivoFinal ? [{ etiqueta: "Cómo terminó", valor: d.motivoFinal }] : []),
          ]}
        />
      </SeccionDetalle>
      {d.compromiso && (
        <SeccionDetalle>
          <Pliegue icono="firma" titulo="Compromiso firmado" detalle={[d.compromiso.firmante, d.compromiso.firmado && fechaHora(d.compromiso.firmado)].filter(Boolean).join(" · ")}>
            <p>{d.compromiso.texto}</p>
            <p className="pn-pequeno pn-tenue">Huella {d.compromiso.huella}</p>
          </Pliegue>
        </SeccionDetalle>
      )}
      {d.otrosCasos.length > 0 && (
        <SeccionDetalle titulo="Otros casos">
          <Documentos items={d.otrosCasos.map((x) => ({ clave: x.codigo, nombre: x.codigo, detalle: ESTADO_CASO[x.estado as EstadoCasoRespaldo] ?? x.estado }))} />
        </SeccionDetalle>
      )}
    </>
  );
}

export function Fondo({ f, con }: { f: FondoRespaldo; con: (accion: string, extra?: Record<string, string>) => string }) {
  return (
    <div className="pn-hoja-servidor">
      <Bloque tono="negro" aria-label="El fondo de Clover">
        <div className="pn-panorama">
          <p className="pn-panorama__cifra">
            <b>{pesos(f.saldo)}</b>
            <span>en el fondo</span>
          </p>
          <p className="pn-panorama__pie">{f.bajoElMinimo ? `Está por debajo del mínimo de ${pesos(f.minimo)}` : `El mínimo es ${pesos(f.minimo)}`}</p>
        </div>
        <dl className="pn-panorama__datos">
          <div>
            <dt>Respaldos activos</dt>
            <dd>{numero(f.activos)}</dd>
          </div>
          <div>
            <dt>Premios cubiertos</dt>
            <dd>{pesos(f.premiosCubiertos)}</dd>
          </div>
          <div>
            <dt>Ventas guardadas</dt>
            <dd>{pesos(f.ventasGuardadas)}</dd>
          </div>
          <div>
            <dt>Por cobrar a rifadores</dt>
            <dd>{pesos(f.porCobrar)}</dd>
          </div>
        </dl>
      </Bloque>
      <PedidosPendientes pedidos={f.pedidos} con={con} />
      <div className="pn-cifras pn-cifras--media">
        <Cifra etiqueta="Tendría que poner el fondo hoy" valor={pesos(f.tendriaQuePoner)} detalle={f.alcanza ? "Alcanza para los casos de hoy" : "No alcanza para los casos de hoy"} />
        <Cifra etiqueta="Tope por premio" valor={pesos(f.tope)} detalle="Por encima, póliza o dos personas" />
        <Cifra etiqueta="Entra al fondo" valor={`${numero(f.porcentaje)} %`} detalle="De las ventas de cada rifa, y sale de la comisión de Clover" />
        <Cifra etiqueta="Casos abiertos" valor={numero(f.casosAbiertos)} />
      </div>
      {f.nota && <p className="pn-tenue">{f.nota}</p>}
      <section className="pn-tarjeta" aria-labelledby="rc-movimientos">
        <div className="pn-tarjeta__cabeza">
          <h2 className="cl-h3" id="rc-movimientos">
            Lo que entró y salió
          </h2>
        </div>
        {f.movimientos.length === 0 ? (
          <p className="pn-tarjeta__vacia">El fondo no se ha movido.</p>
        ) : (
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-solo-lector">Movimientos del fondo</caption>
            <thead>
              <tr>
                <th scope="col">Cuándo</th>
                <th scope="col">Qué</th>
                <th scope="col">Rifa</th>
                <th scope="col" className="cl-tabla__num">Valor</th>
              </tr>
            </thead>
            <tbody>
              {f.movimientos.map((m, i) => (
                <tr key={i}>
                  <td>{fechaHora(m.cuando)}</td>
                  <td>{m.que}</td>
                  <td>{m.rifa ?? "Sin rifa"}</td>
                  <td className="cl-tabla__num">{m.valor < 0 ? `− ${pesos(-m.valor)}` : pesos(m.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
