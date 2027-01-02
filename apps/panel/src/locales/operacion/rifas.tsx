/** A4 · Revisión de rifas: las secciones del detalle. Sin estado: sirven en componentes de servidor. */
import type { ReactNode } from "react";
import { Cifra, Datos, Documentos, Ilustracion, ListaReglas, Pliegue, SeccionDetalle, Verificado, type DocumentoPanel, type ReglaPanel } from "@clover/ui-web";
import type { NombreCategoria } from "@clover/tokens/categorias";
import type { Parametros } from "@/datos/tipos/comun";
import type { ChequeoRegla, CodigoRegla, DetalleRevision, DetalleTramite, NivelRifa } from "@/datos/tipos/operacion";
import { MOTIVOS_REABRIR_RIFA, MOTIVOS_RECHAZO_REAPERTURA, MOTIVOS_RECHAZO_RIFA, motivosDevolverRifa, PISO_PREMIO } from "@/datos/tipos/operacion";
import { categoriaDe } from "@/locales/MiniPremio";
import { boleto, cuando, fecha, fechaHora, NOMBRE_LOTERIA, numero, pesos, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { Linea, type PasoLinea } from "./documentos";
import { ESTADO_RIFA, minuscula, NOMBRE_PERSONA } from "./piezas";
import { HORA_CIERRE_VENTAS } from "@/reglas/dias-habiles";

export const textoMotivo = (lista: { codigo: string; texto: string }[], codigo: string) => lista.find((m) => m.codigo === codigo)?.texto ?? codigo;
export const nivelDe = (d: { nivel?: NivelRifa }): NivelRifa => d.nivel ?? "autorizada";
/** «30 %», el premio mínimo de todas las rifas, de `repo.parametros()`. */
export const pisoDe = (par: Parametros) => par[PISO_PREMIO.parametro]?.texto ?? PISO_PREMIO.texto;

const dia = (f: string) => fecha(`${f}T12:00:00-05:00`);
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lista = (xs: string[]) => mayuscula(xs.join(", ").replace(/, ([^,]*)$/, " y $1"));

/** Nombres de las reglas; los plazos y porcentajes salen de `repo.parametros()`. */
export function nombresRegla(par: Parametros, nivel: NivelRifa = "autorizada"): Record<CodigoRegla, string> {
  const t = (clave: string, def: string) => par[clave]?.texto ?? def;
  const alMes = par[nivel === "verificada" ? "verificada_max_rifas_mes" : "max_rifas_mes"]?.valor;
  return {
    tamano: "Tamaño de rifa habilitado por la autoridad",
    premio_minimo: `Premio de al menos el ${pisoDe(par)} del total emitido`,
    maximo_rifas_mes: `Máximo ${typeof alMes === "number" ? alMes : 2} rifas al mes por rifador`,
    sorteo_30_dias: `Sorteo a ${t("dias_minimos_sorteo", "30 días desde la solicitud")}`,
    poliza: "Entrega respaldada por el valor del premio",
    factura_rifador: "Premio nuevo con factura a nombre del rifador",
    derechos: `Derechos del ${t("derechos_explotacion_pb", "14 %")} pagados`,
  };
}

const CORTO: Record<CodigoRegla, string> = {
  tamano: "tamaño",
  premio_minimo: "premio",
  maximo_rifas_mes: "rifas al mes",
  sorteo_30_dias: "días hasta el sorteo",
  poliza: "póliza",
  factura_rifador: "factura",
  derechos: "derechos",
};

/** Lo que falta en la fila de «Devueltas». */
const FALTA: Record<string, string> = {
  premio_menor_40: "El valor del premio",
  factura_no_rifador: "La factura",
  falta_factura: "La factura",
  serial_no_coincide: "El serial",
  poliza_no_cubre: "La póliza",
  poliza_vence: "La póliza",
  sorteo_30_dias: "La fecha del sorteo",
  faltan_derechos: "Los derechos",
  fotos_insuficientes: "Las fotos",
  otro: "Otro motivo",
};
export const queFalta = (motivos: string[] = []) => (motivos.length > 1 ? `${motivos.length} cambios` : (FALTA[motivos[0] ?? ""] ?? (motivos[0] ? "1 cambio" : "Por corregir")));

/** La cifra que decide: cuánto vale el premio frente a lo que se emite. */
export function CifraPremio({ d, parametros }: { d: DetalleRevision; parametros: Parametros }) {
  const { pb, parametro } = PISO_PREMIO;
  const valor = parametros[parametro]?.valor;
  const limite = (typeof valor === "number" ? valor : pb) / 100;
  const faltan = Math.ceil((d.rifa.total * limite) / 100) - d.rifa.premio;
  const cumple = faltan <= 0;
  return (
    <SeccionDetalle>
      <Cifra
        etiqueta="Premio frente al total emitido"
        valor={porcentaje(d.rifa.porcentaje, 1)}
        detalle={
          cumple ? (
            `El mínimo es ${pisoDe(parametros)}`
          ) : (
            <>
              El mínimo es {pisoDe(parametros)}.
              <br />
              Faltan {pesos(faltan, d.rifa.moneda)}.
            </>
          )
        }
        medida={{ valor: d.rifa.porcentaje, limite, cumple }}
      />
    </SeccionDetalle>
  );
}

export function Reglas({ d, parametros }: { d: DetalleRevision; parametros: Parametros }) {
  const nivel = nivelDe(d);
  const nombres = nombresRegla(parametros, nivel);
  const regla = (c: ChequeoRegla): ReglaPanel => ({
    clave: c.codigo,
    texto: d.servidor?.reglas.find((x) => x.detalle === c.dato && x.cumple === c.cumple)?.texto ?? nombres[c.codigo] ?? c.codigo,
    detalle: c.codigo === "poliza" && c.dato.startsWith("$") ? `Póliza por ${c.dato}` : c.dato,
    estado: c.porConfirmar ? "falta" : c.cumple ? "cumple" : c.tipo === "riesgo" ? "falta" : "no-cumple",
    ...(c.porConfirmar ? { dice: "Por confirmar" } : !c.cumple && c.tipo === "riesgo" ? { dice: "Punto de riesgo" } : {}),
  });
  const reglas = d.chequeo.filter((c) => c.tipo === "regla");
  /* Lo que falta confirmar todavía no cumple: va arriba, a la vista. */
  const cumple = (c: ChequeoRegla) => c.cumple && !c.porConfirmar;
  const mal = d.chequeo.filter((c) => !cumple(c));
  const bien = d.chequeo.filter(cumple);
  const todas = mal.length === 0 && nivel === "autorizada" && d.estado === "por_revisar";
  return (
    <SeccionDetalle titulo="Reglas" accion={<span className="pn-tenue">{`${reglas.filter(cumple).length} de ${reglas.length} cumplen`}</span>}>
      {mal.length > 0 && <ListaReglas reglas={mal.map(regla)} />}
      {bien.length > 0 && (
        <Pliegue
          abierto={todas}
          titulo={`${bien.length} ${bien.length === 1 ? "regla cumple" : "reglas cumplen"}`}
          detalle={todas ? "Ver cada una" : bien.some((c) => !CORTO[c.codigo]) ? "Ver cada una" : lista(bien.map((c) => CORTO[c.codigo]))}
        >
          <ListaReglas reglas={bien.map(regla)} />
        </Pliegue>
      )}
      {nivel === "verificada" && (
        <p className="pn-nota pn-tras-lista" role="note">
          <Icono nombre="info" />
          <span>
            Es una rifa Verificada por Clover: no lleva derechos ni autorización, y así se lo dice al comprador. La entrega la respalda Clover. La aprueba el equipo a mano.
          </span>
        </p>
      )}
    </SeccionDetalle>
  );
}

function SeccionRifa({ d, parametros }: { d: DetalleRevision; parametros: Parametros }) {
  const r = d.rifa;
  const v = r.venta;
  const verificada = nivelDe(d) === "verificada";
  const regla = parametros.cierre_ventas_regla?.texto ?? "El día hábil anterior al sorteo";
  return (
    <SeccionDetalle titulo="Rifa">
      <Datos
        filas={[
          { etiqueta: "Boletos", valor: `${numero(r.boletos)} · del ${boleto(0, r.boletos)} al ${boleto(r.boletos - 1, r.boletos)}` },
          { etiqueta: "Valor del boleto", valor: pesos(r.precio, r.moneda) },
          { etiqueta: "Total emitido", valor: pesos(r.total, r.moneda) },
          { etiqueta: "Premio declarado", valor: pesos(r.premio, r.moneda) },
          { etiqueta: "Sorteo", valor: `${NOMBRE_LOTERIA[r.loteria].replace(/^Lotería del? /, "")} · ${fechaHora(r.sorteo)}` },
          { etiqueta: "Gana", valor: r.tamano.regla, ...(r.tamano.porValidar ? { nota: "Tamaño por validar con la autoridad" } : {}) },
          {
            etiqueta: "Empieza la venta",
            valor: verificada ? "Cuando el rifador la publique" : v?.inicio ? `Sola, el ${fechaHora(v.inicio)}` : "Sola, al cargar la autorización",
          },
          ...(v ? [{ etiqueta: "Cierran las ventas", valor: fechaHora(v.cierre) }] : []),
          { etiqueta: "Creada", valor: fechaHora(r.creada) },
        ]}
      />
      <Pliegue className="pn-tras-datos" icono="reloj" titulo="Cómo corre la venta" detalle="Fecha pedida, cierre y estado de los números">
        <Datos
          columnas={1}
          filas={[
            ...(v
              ? [
                  {
                    etiqueta: "Fecha que pidió el rifador",
                    valor: fechaHora(v.inicioPedido),
                    ...(verificada
                      ? {}
                      : {
                          nota: `La venta empieza en la última entre esta fecha y el cargue del acto${v.acto ? ` (${fechaHora(v.acto)})` : ", que todavía no llega"}. No hay que publicarla.`,
                        }),
                  },
                  { etiqueta: "Cierre de ventas", valor: `${regla}, a las ${HORA_CIERRE_VENTAS}`, nota: "El día del sorteo no se vende." },
                ]
              : []),
            {
              etiqueta: "Estado de los números",
              valor: verificada
                ? `Los ${numero(r.boletos)} quedan en «Disponible» (D) cuando empieza la venta.`
                : `Se crean al autorizar la rifa: los ${numero(r.boletos)} quedan en «Autorizada» (A) y pasan solos a «Disponible» (D) cuando empieza la venta.`,
              ...(verificada ? {} : { nota: "Autorizada, disponible, reservada, vendida, no vendida y ganadora, como los nombra Coljuegos." }),
            },
          ]}
        />
      </Pliegue>
    </SeccionDetalle>
  );
}

const CATEGORIA: Record<string, NombreCategoria> = {
  Tecnología: "tecnologia",
  Hogar: "hogar",
  Deportes: "deportes",
  Electrodomésticos: "electrodomesticos",
  Herramientas: "herramientas",
  Vehículos: "carros",
};

function SeccionPremio({ d }: { d: DetalleRevision }) {
  const p = d.premioDetalle;
  const f = d.propiedad;
  const categoria = categoriaDe(d.nombre) ?? CATEGORIA[p.categoria];
  return (
    <SeccionDetalle titulo="Premio">
      <ul className="pn-fotos">
        {p.fotos.map((foto, i) => {
          const texto = mayuscula(foto.replace(/^Foto \d+ de \d+ · /, ""));
          return (
            <li key={foto} className={i === 0 ? "is-premio" : undefined}>
              {i === 0 && categoria ? <Ilustracion categoria={categoria} /> : <Icono nombre={i === 0 ? "premio" : /factura/i.test(foto) ? "factura" : "imagen"} />}
              <span className={i === 0 ? "cl-oculto" : undefined}>{texto}</span>
            </li>
          );
        })}
      </ul>
      <Datos
        filas={[
          { etiqueta: "Descripción", valor: p.descripcion },
          { etiqueta: "Categoría", valor: p.categoria },
          ...(p.precioReferencia ? [{ etiqueta: "Precio de referencia", valor: pesos(p.precioReferencia.valor, d.rifa.moneda), nota: p.precioReferencia.nota }] : []),
          {
            etiqueta: "Serial",
            valor: (
              <>
                {f.serial} · {f.serialEnFoto ? "coincide con la foto" : <span className="pn-rojo">no coincide con la foto</span>}
              </>
            ),
          },
          ...(p.estadoDeclarado ? [{ etiqueta: "Estado", valor: p.estadoDeclarado }] : []),
        ]}
      />
    </SeccionDetalle>
  );
}

export const NOMBRE_PAGO = { conciliado: "conciliado", por_verificar: "por verificar", incompleto: "pago incompleto" } as const;

/** `ref`: el archivo guardado, si lo hay. */
type HrefDocumento = (clave: string, ref?: string) => string;

function SeccionPropiedad({ d, hrefDocumento }: { d: DetalleRevision; hrefDocumento: HrefDocumento }) {
  const f = d.propiedad;
  const p = d.poliza?.archivo.nombre ? d.poliza : undefined;
  // Con el servidor la factura va con su premio; aquí quedan la póliza y los pagos.
  const conPremios = !!d.servidor;
  const items: DocumentoPanel[] = [
    ...(conPremios ? [] : [{ clave: "factura", nombre: f.archivo.nombre, detalle: `a nombre de ${f.aNombreDe} · ${pesos(f.valor, d.rifa.moneda)}`, icono: "factura" as const, href: hrefDocumento("factura", f.archivo.nombre) }]),
    ...(p
      ? [
          {
            clave: "poliza",
            nombre: /^ARC-/.test(p.archivo.nombre) ? "Póliza" : p.archivo.nombre,
            detalle: `cubre ${pesos(p.valorAsegurado, d.rifa.moneda)}${p.vigenciaHasta ? ` · hasta ${dia(p.vigenciaHasta)}` : ""}`,
            icono: "documento" as const,
            href: hrefDocumento("poliza", p.archivo.nombre),
          },
        ]
      : []),
    ...d.pagos.map((x) => ({
      clave: x.movimiento,
      nombre: x.concepto.replace(/^Derechos de explotación/, "Derechos del"),
      detalle: `${pesos(x.valor, d.rifa.moneda)} · ${x.movimiento} · ${NOMBRE_PAGO[x.estado]}`,
      icono: "banco" as const,
      href: hrefDocumento(x.movimiento),
    })),
  ];
  if (items.length === 0) return null;
  return (
    <SeccionDetalle titulo={conPremios ? (p ? "Póliza y pagos" : "Pagos") : p ? "Propiedad y póliza" : "Propiedad"}>
      <Documentos items={items} />
      {(!conPremios || p) && <Pliegue className="pn-tras-lista" icono="info" titulo={conPremios ? "Datos de la póliza" : p ? "Datos de la factura y la póliza" : "Datos de la factura"} detalle={p ? "Números, emisor, tomador y vigencia" : "Número, emisor y fecha"}>
        <Datos
          filas={[
            ...(conPremios ? [] : [{ etiqueta: "Factura", valor: f.numero, ...(f.fecha ? { nota: dia(f.fecha) } : {}) },
            { etiqueta: "Emisor", valor: f.emisor },
            {
              etiqueta: "A nombre de",
              valor: f.aNombreDelRifador ? f.aNombreDe : <span className="pn-rojo">{f.aNombreDe} (no es el rifador)</span>,
              ...(f.nit ? { nota: `NIT ${f.nit}` } : {}),
            }]),
            ...(p
              ? [
                  { etiqueta: "Póliza", valor: p.numero },
                  { etiqueta: "Tomador", valor: p.tomador },
                  { etiqueta: "Vigencia", valor: `${p.vigenciaDesde ? `${dia(p.vigenciaDesde)} a ` : "Hasta "}${p.vigenciaHasta ? dia(p.vigenciaHasta) : "—"}` },
                  { etiqueta: "Beneficiarios", valor: `Compradores de la ${d.id}` },
                ]
              : []),
          ]}
        />
      </Pliegue>}
    </SeccionDetalle>
  );
}

function SeccionRifador({ d }: { d: DetalleRevision }) {
  const r = d.rifadorDetalle;
  const mes = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "America/Bogota" }).format(new Date(d.rifa.creada));
  return (
    <SeccionDetalle titulo="Rifador">
      <Datos
        filas={[
          {
            etiqueta: "Nombre",
            valor: (
              <>
                {r.nombre} {r.verificado && <Verificado soloIcono etiqueta="Rifador verificado" />}
              </>
            ),
            nota: r.id,
          },
          { etiqueta: "Tipo", valor: [r.tipoPersona === "persona jurídica" ? "Empresa" : "Persona natural", r.ciudad].filter(Boolean).join(" · ") },
          { etiqueta: "Verificado", valor: r.verificado ? dia(r.verificado) : "Sin verificar" },
          { etiqueta: "Rifas realizadas", valor: numero(r.rifasRealizadas) },
          { etiqueta: `Rifas en ${mes}`, valor: r.rifasEnElMes > 2 ? <span className="pn-rojo">{r.rifasEnElMes} de 2</span> : `${r.rifasEnElMes} de 2` },
          ...(r.sanciones ? [{ etiqueta: "Sanciones", valor: r.sanciones }] : []),
        ]}
      />
    </SeccionDetalle>
  );
}

/** Rifa, premio, propiedad y rifador: lo que se revisa antes de decidir. */
export function LoQueEnvio(p: { d: DetalleRevision; parametros: Parametros; hrefDocumento: HrefDocumento; /** Con el servidor, cada premio trae sus papeles y sus reglas. */ premios?: ReactNode; video?: ReactNode; condiciones?: ReactNode }) {
  return (
    <>
      <SeccionRifa d={p.d} parametros={p.parametros} />
      {p.condiciones}
      {p.premios ?? <SeccionPremio d={p.d} />}
      {p.video}
      <SeccionPropiedad d={p.d} hrefDocumento={p.hrefDocumento} />
      <SeccionRifador d={p.d} />
    </>
  );
}

/** Lo mismo, plegado: ya se decidió y no hace falta leerlo. */
export function LoQueEnvioPlegado(p: { d: DetalleRevision; parametros: Parametros; hrefDocumento: HrefDocumento; premios?: ReactNode; video?: ReactNode; condiciones?: ReactNode }) {
  return (
    <SeccionDetalle>
      <Pliegue className="pn-secciones" icono="documento" titulo="Lo que envió el rifador" detalle="Rifa, premio, documentos y rifador">
        <LoQueEnvio {...p} />
      </Pliegue>
    </SeccionDetalle>
  );
}

export function SeccionDevolucion({ d, parametros }: { d: DetalleRevision; parametros: Parametros }) {
  const x = d.devolucion;
  if (!x) return null;
  const nivel = nivelDe(d);
  return (
    <SeccionDetalle titulo="Qué le pedimos corregir">
      <div className="pn-nota">
        <Icono nombre="mensajes" />
        <div>
          <p>{x.mensaje}</p>
          <p className="pn-pequeno pn-tenue pn-firma">
            {[...x.motivos.map((m) => textoMotivo(motivosDevolverRifa(nivel, pisoDe(parametros)), m)), `${NOMBRE_PERSONA[x.quien]} · ${fechaHora(x.cuando)}`].join(" · ")}
          </p>
        </div>
      </div>
    </SeccionDetalle>
  );
}

/** «Lo que sigue» de una rifa aprobada, con lo que ya pasó en su trámite. */
export function pasosAprobada(d: DetalleRevision, tramite: DetalleTramite | null, ahora: string): PasoLinea[] {
  const quien = d.aprobacion ? `${mayuscula(cuando(d.aprobacion.cuando, ahora))} · ${NOMBRE_PERSONA[d.aprobacion.quien]}` : undefined;
  const primero: PasoLinea = { titulo: "Aprobada por el equipo", estado: "hecho", ...(quien ? { detalle: quien } : {}) };
  if (nivelDe(d) === "verificada") {
    const publico = !!d.estadoRifa && d.estadoRifa !== "aprobada";
    if (publico) {
      return [
        primero,
        { titulo: "La publicó el rifador", estado: "hecho" },
        { titulo: "Empezó la venta", detalle: `Hoy está así: ${minuscula(ESTADO_RIFA[d.estadoRifa ?? "en_venta"].texto)}`, estado: "hecho" },
      ];
    }
    return [
      primero,
      { titulo: "La publica el rifador", detalle: "Cuando quiera. No hay nada que radicar", estado: "ahora" },
      { titulo: "Empieza la venta", detalle: "Apenas la publique", estado: "falta" },
    ];
  }
  const radicado = tramite?.radicadoDatos;
  const autorizada = !!d.rifa.venta?.inicio || tramite?.paso === "autorizada";
  return [
    primero,
    {
      titulo: "Radicar ante la autoridad",
      detalle: radicado ? `${radicado.numero} · ${fechaHora(radicado.fecha)}` : tramite?.vence ? `Antes del ${fechaHora(tramite.vence)}` : "Sigue en Autorizaciones",
      estado: radicado || autorizada ? "hecho" : "ahora",
    },
    { titulo: "Respuesta de la autoridad", detalle: "15 días hábiles desde el radicado", estado: autorizada ? "hecho" : radicado ? "ahora" : "falta" },
    { titulo: "Empieza la venta", detalle: "Sola, al cargar la autorización", estado: autorizada ? "ahora" : "falta" },
  ];
}

export function DetalleRechazada({ d, hrefDocumento }: { d: DetalleRevision; hrefDocumento: HrefDocumento }) {
  const re = d.reapertura;
  const r = d.rechazo;
  const enCurso = re && !re.segunda && !re.rechazo;
  const apelacion = d.apelacion && (
    <Documentos
      className="pn-tras-lista"
      items={[{ clave: "apelacion", nombre: d.apelacion.archivo.nombre, detalle: fechaHora(d.apelacion.cuando), href: hrefDocumento("apelacion", d.apelacion.archivo.nombre) }]}
    />
  );
  if (!re) {
    return (
      r && (
        <SeccionDetalle titulo="Por qué se rechazó">
          <p>
            {textoMotivo(MOTIVOS_RECHAZO_RIFA, r.motivo.codigo)}: {minuscula(r.motivo.detalle)}
          </p>
          <p className="pn-pequeno pn-tenue pn-firma">
            {NOMBRE_PERSONA[r.quien]} · {fechaHora(r.cuando)}
          </p>
          {apelacion}
        </SeccionDetalle>
      )
    );
  }
  return (
    <>
      <SeccionDetalle titulo="Doble aprobación">
        <Linea
          etiqueta="Doble aprobación"
          pasos={[
            {
              titulo: `${NOMBRE_PERSONA[re.primera.quien]} pidió reabrirla`,
              detalle: `${fechaHora(re.primera.cuando)} · ${textoMotivo(MOTIVOS_REABRIR_RIFA, re.motivo.codigo)}`,
              estado: "hecho",
            },
            re.segunda
              ? { titulo: `${NOMBRE_PERSONA[re.segunda.quien]} dio la segunda aprobación`, detalle: fechaHora(re.segunda.cuando), estado: "hecho" }
              : re.rechazo
                ? {
                    titulo: `${NOMBRE_PERSONA[re.rechazo.quien]} rechazó la reapertura`,
                    detalle: `${fechaHora(re.rechazo.cuando)} · ${textoMotivo(MOTIVOS_RECHAZO_REAPERTURA, re.rechazo.motivo.codigo)}: ${minuscula(re.rechazo.motivo.detalle)}`,
                    estado: "falla",
                  }
                : {
                    titulo: "Falta la segunda aprobación",
                    detalle: `Alguien de Operaciones, Cumplimiento o Superadministrador que no sea ${NOMBRE_PERSONA[re.primera.quien]}${r ? ` ni ${NOMBRE_PERSONA[r.quien]}` : ""}`,
                    estado: "ahora",
                  },
          ]}
        />
        {re.motivo.detalle && (
          <div className="pn-nota pn-tras-datos">
            <Icono nombre="mensajes" />
            <div>
              <p>«{re.motivo.detalle}»</p>
              <p className="pn-pequeno pn-tenue pn-firma">Explicación de {NOMBRE_PERSONA[re.primera.quien]}</p>
            </div>
          </div>
        )}
      </SeccionDetalle>
      {r && (
        <SeccionDetalle titulo="Rechazo original">
          <p>
            {textoMotivo(MOTIVOS_RECHAZO_RIFA, r.motivo.codigo)}: {minuscula(r.motivo.detalle)}
          </p>
          {apelacion}
        </SeccionDetalle>
      )}
      {enCurso && (
        <SeccionDetalle titulo="Si se aprueba">
          <p>
            La rifa vuelve a En revisión con un plazo nuevo de 72 horas y la revisa alguien que no la rechazó.
            {d.derechosPagados ? ` La devolución de los derechos (${pesos(d.derechosPagados, d.rifa.moneda)}) queda en pausa mientras se decide.` : ""}
          </p>
        </SeccionDetalle>
      )}
    </>
  );
}
