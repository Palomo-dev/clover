/**
 * A4 · lo que el servidor sabe de una rifa: los premios de un combo con sus papeles y reglas, la compra
 * mínima, dónde se vende, y los documentos que se pueden bajar.
 */
import { Datos, Documentos, ListaReglas, Pliegue, SeccionDetalle, type ReglaPanel } from "@clover/ui-web";
import type { DocumentoServidor, PedidoAprobacion, PremioRevision, RifaServidor } from "@/datos/tipos/servidor";
import { dia } from "@/locales/dinero/piezas";
import { pesos } from "@/locales/formato";
import { BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { hrefArchivo, hrefVideoPremio } from "./enlaces";
import { EtiquetaColor, SemaforoRevision } from "./Semaforo";

export { hrefArchivo };

function reglaDe(x: PremioRevision["reglas"][number]): ReglaPanel {
  return {
    clave: x.clave,
    texto: x.texto,
    detalle: x.aceptada ? `${x.detalle} · Lo aceptaron dos personas` : x.detalle,
    estado: x.porConfirmar ? "falta" : x.cumple || x.aceptada ? "cumple" : "no-cumple",
    ...(x.porConfirmar ? { dice: "Por confirmar" } : {}),
  };
}

/** El video que subió con el premio, tal como lo verán los compradores. */
export function VideoDelPremio({ s }: { s: RifaServidor }) {
  const v = s.video;
  if (!v && s.videoSinEnviar) {
    return (
      <SeccionDetalle titulo="Video del premio">
        <p className="pn-pequeno">Ya subió un video. Lo preparamos cuando envíe la rifa a revisión, y aquí lo podrás ver.</p>
      </SeccionDetalle>
    );
  }
  if (!v) return null;
  return (
    <SeccionDetalle titulo="Video del premio">
      {v.estado === "listo" && v.archivo ? (
        <div className="pn-video">
          <div className="pn-video__cuadro" role="group" aria-label="Video del premio">
            <video className="pn-video__archivo pn-video__archivo--entero" src={hrefVideoPremio(v.archivo)} controls playsInline preload="metadata" />
          </div>
          <p className="pn-pequeno pn-tenue">Así lo verán los compradores{v.duracion ? ` · ${v.duracion} s` : ""}</p>
        </div>
      ) : (
        <p className="pn-pequeno">
          {v.estado === "no_se_pudo"
            ? "El video que subió está dañado o no se puede abrir, y los compradores no lo verán. Si hace falta, devuelve la rifa para que suba otro."
            : "Estamos preparando el video. Vuelve a cargar la página en unos minutos."}
        </p>
      )}
    </SeccionDetalle>
  );
}

/** Las fotos que subió el rifador, en grande al tocarlas: sin verlas no se puede decir que el premio es real. */
export function FotosDelPremio({ premios, conNombre }: { premios: readonly Pick<PremioRevision, "id" | "nombre" | "fotos">[]; conNombre?: boolean }) {
  // Las rifas de ejemplo nombran fotos que nunca se subieron: solo lo guardado tiene referencia.
  const abribles = premios.map((p) => ({ ...p, hubo: p.fotos.length > 0, fotos: p.fotos.filter((x) => x.startsWith("ARC-")) }));
  return abribles.map((p) => (
    <div key={p.id} className="pn-premio-fotos">
      {conNombre && <p className="cl-campo__etiqueta">{p.nombre}</p>}
      {p.fotos.length === 0 ? (
        <p className="pn-pequeno pn-tenue">{p.hubo ? "Las fotos de este premio no se pueden abrir." : "No subió fotos de este premio."}</p>
      ) : (
        <ul>
          {p.fotos.map((ref, i) => (
            <li key={ref}>
              <a href={hrefArchivo(ref)} target="_blank" rel="noopener noreferrer" aria-label={`Abrir la foto ${i + 1} de ${p.nombre}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- la sirve el servidor con la sesión de quien revisa */}
                <img src={hrefArchivo(ref)} alt={`Foto ${i + 1} de ${p.fotos.length} de ${p.nombre}`} loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  ));
}

function Premio({ p, con, puede, combo, moneda }: { moneda?: string | undefined; p: PremioRevision; con: (accion: string, extra?: Record<string, string>) => string; puede: boolean; combo: boolean }) {
  const mal = p.reglas.filter((x) => !x.cumple && !x.aceptada);
  // Lo que no se alcanzó a leer no frena, pero quien revisa lo confirma mirando el papel.
  const porConfirmar = p.reglas.filter((x) => x.cumple && x.porConfirmar);
  const bien = p.reglas.filter((x) => (x.cumple || x.aceptada) && !porConfirmar.includes(x));
  const f = p.factura;
  const abierto = p.estado === "por_revisar";
  return (
    <SeccionDetalle
      titulo={combo ? `${p.orden}. ${p.nombre}` : "Premio"}
      accion={<Etiq texto={p.estadoTexto} tono={p.estado === "aprobado" ? "exito" : p.estado === "devuelto" ? "alerta" : "neutra"} {...(p.estado === "aprobado" ? { icono: "check" as const } : {})} />}
    >
      <Datos
        filas={[
          { etiqueta: "Valor", valor: pesos(p.valor, moneda) },
          ...(p.categoria ? [{ etiqueta: "Categoría", valor: p.categoria }] : []),
          ...(p.detalle ? [{ etiqueta: "Descripción", valor: p.detalle }] : []),
        ]}
      />
      <FotosDelPremio premios={[p]} />
      {mal.length + porConfirmar.length > 0 && <ListaReglas className="pn-tras-datos" reglas={[...mal, ...porConfirmar].map(reglaDe)} />}
      {bien.length > 0 && (
        <Pliegue className="pn-tras-lista" titulo={bien.length === 1 ? "1 regla cumple" : `${bien.length} reglas cumplen`} detalle="Factura, serial, propiedad y fotos">
          <ListaReglas reglas={bien.map(reglaDe)} />
        </Pliegue>
      )}
      {f && (
        <Pliegue className="pn-tras-lista" icono="factura" titulo="Lo que dice la factura" detalle={[f.numero, f.total !== undefined ? pesos(f.total, moneda) : ""].filter(Boolean).join(" · ") || "Leído del archivo"}>
          <Datos
            filas={[
              ...(f.numero ? [{ etiqueta: "Factura", valor: f.numero, ...(f.fecha ? { nota: dia(f.fecha) } : {}) }] : []),
              ...(f.vendedor ? [{ etiqueta: "Vendedor", valor: f.vendedor, ...(f.vendedorNit ? { nota: `NIT ${f.vendedorNit}` } : {}) }] : []),
              ...(f.total !== undefined ? [{ etiqueta: "Total", valor: pesos(f.total, moneda) }] : []),
              ...(f.serial ? [{ etiqueta: "Serial", valor: f.serial }] : []),
              ...(f.motor ? [{ etiqueta: "Motor", valor: f.motor }] : []),
              ...(f.enlaceDian
                ? [
                    {
                      etiqueta: "DIAN",
                      valor: (
                        <a className="cl-enlace" href={f.enlaceDian} target="_blank" rel="noopener noreferrer">
                          Comprobarla en la DIAN
                        </a>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </Pliegue>
      )}
      {p.papeles.length > 0 && (
        <Documentos
          className="pn-tras-lista"
          items={p.papeles.map((x, i) => ({
            clave: `${p.id}-${i}`,
            nombre: x.nombre,
            detalle: x.listo ? (x.archivo ?? "Listo") : "Falta",
            icono: "documento" as const,
            ...(x.archivo ? { href: hrefArchivo(x.archivo) } : {}),
          }))}
        />
      )}
      {p.revision && (
        <p className="pn-semaforo pn-tras-lista">
          <EtiquetaColor color={p.revision.color} texto={p.revision.texto} />
          <span className="pn-tenue">{p.revision.razones.map((x) => x.titulo).join(" · ")}</span>
        </p>
      )}
      {puede && abierto && (
        <p className="pn-enlaces pn-tras-lista">
          {combo && mal.length === 0 && <EnlaceTexto href={con("premio-aprobar", { premio: p.id })}>Aprobar este premio</EnlaceTexto>}
          {combo && mal.length === 0 && " · "}
          {combo && <EnlaceTexto href={con("premio-devolver", { premio: p.id })}>Devolver solo este premio</EnlaceTexto>}
          {mal.filter((x) => x.aceptable).map((x) => (
            <span key={x.clave}>
              {combo && " · "}
              <EnlaceTexto href={con("papel", { premio: p.id, regla: x.clave })}>Aceptar: {x.texto.toLowerCase()}</EnlaceTexto>
            </span>
          ))}
        </p>
      )}
    </SeccionDetalle>
  );
}

export function PremiosServidor({ s, con, puede, moneda }: { moneda?: string | undefined; s: RifaServidor; con: (accion: string, extra?: Record<string, string>) => string; puede: boolean }) {
  return s.premios.map((p) => <Premio key={p.id} p={p} con={con} puede={puede} combo={s.combo} moneda={moneda} />);
}

/** Un papel que no cumple del todo lo aceptan dos personas distintas. */
export function PedidosDePapel({ pedidos, con }: { pedidos: PedidoAprobacion[]; con: (accion: string, extra?: Record<string, string>) => string }) {
  if (pedidos.length === 0) return null;
  return (
    <SeccionDetalle titulo="Falta la segunda persona">
      <ul className="pn-premios">
        {pedidos.map((x) => (
          <li key={x.codigo}>
            <div>
              <b>{x.titulo}</b>
              <p>{x.motivo ?? x.razon}</p>
            </div>
            <div className="pn-premios__lado">
              {x.puedeRechazar && (
                <BotonEnlace compacto tono="rechazar" href={con("pedido-no", { pedido: x.codigo })}>
                  No aceptar
                </BotonEnlace>
              )}
              {x.puedeAprobar ? (
                <BotonEnlace compacto tono="negro" href={con("pedido-si", { pedido: x.codigo })}>
                  Aceptar
                </BotonEnlace>
              ) : (
                <span className="pn-tenue">{x.razon ?? "Lo decide otra persona"}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </SeccionDetalle>
  );
}

export function CondicionesRifa({ s, moneda }: { s: RifaServidor; moneda?: string | undefined }) {
  const filas = [
    ...(s.suma ? [{ etiqueta: "Los premios juntos", valor: s.suma }] : []),
    ...(s.lugar ? [{ etiqueta: "Dónde se vende", valor: s.lugar }] : []),
    ...(s.compraMinima
      ? [
          {
            etiqueta: "Compra mínima",
            valor: s.compraMinima.cumple ? s.compraMinima.texto : <span className="pn-rojo">{s.compraMinima.texto}</span>,
            ...(s.compraMinima.mensaje ? { nota: s.compraMinima.mensaje } : s.compraMinima.pago ? { nota: `Desde ${pesos(s.compraMinima.pago, moneda)}` } : {}),
          },
        ]
      : []),
    ...(s.gastos ? [{ etiqueta: "Impuestos y gastos", valor: s.gastos }] : []),
    ...(s.numeroAlAzar ? [{ etiqueta: "Cómo se elige", valor: "Con número aleatorio, a la vista de todos" }] : []),
  ];
  if (filas.length === 0) return null;
  return (
    <SeccionDetalle titulo="Cómo se vende">
      <Datos filas={filas} />
    </SeccionDetalle>
  );
}

export function DocumentosServidor({ rifa, documentos, premio }: { rifa: string; documentos: DocumentoServidor[]; /** El premio de un combo. */ premio?: string }) {
  if (documentos.length === 0) return null;
  const listos = documentos.filter((d) => d.disponible);
  return (
    <SeccionDetalle>
      <Pliegue icono="documento" titulo="Documentos para bajar" detalle={listos.length ? `${listos.length} ${listos.length === 1 ? "listo" : "listos"}` : "Todavía no hay ninguno"}>
        <ul className="pn-premios">
          {documentos.map((d) => (
            <li key={d.clave}>
              <div>
                <b>{d.titulo}</b>
                <p>{d.detalle}</p>
              </div>
              <div className="pn-premios__lado">
                {d.disponible
                  ? d.formatos.map((f) => (
                      <a key={f} className="cl-enlace" href={`/rifas/documento?rifa=${rifa}&clave=${encodeURIComponent(d.clave)}&formato=${f}${premio ? `&premio=${encodeURIComponent(premio)}` : ""}`} download aria-label={`${d.titulo} en ${f.toUpperCase()}`}>
                        {f === "xlsx" ? "Excel" : f.toUpperCase()}
                      </a>
                    ))
                  : null}
              </div>
            </li>
          ))}
        </ul>
      </Pliegue>
    </SeccionDetalle>
  );
}

export function SemaforoRifa({ s, enlace }: { s: RifaServidor; enlace: boolean }) {
  return <SemaforoRevision {...(s.revision ? { revision: s.revision } : {})} enlace={enlace} />;
}
