/**
 * Respaldo de entrega Clover de una rifa (tableros `Respaldo*`). Antes de publicar: el certificado como va a quedar,
 * el compromiso, la firma con código, el tope y la póliza de una aseguradora. Después: el certificado con su documento
 * y su enlace, y el caso cuando Clover responde.
 *
 * `?paso=` compromiso · contrato · codigo · firmado · tope · persona · poliza · documento · verificar
 * `?variante=` (ejemplo) uso · compra · cerrado · codigo-incorrecto · codigo-vencido · codigo-agotado · codigo-red ·
 * poliza-errores · cargando · error
 */
import {
  agruparMiles,
  ErrorRepositorio,
  escenaRespaldo,
  formatearFecha,
  formatearHora,
  formatearPesos,
  textoArchivosPermitidos,
  type CertificadoRespaldo,
  type CodigoEnviado,
  type Respaldo,
  type RespaldoDeRifa,
  type Rifa,
  type Rifador,
} from "@clover/datos-rifadores";
import { InsigniaVerificado, Logo, Qr } from "@clover/ui-movil";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import { useBajar } from "@/datos/documentos";
import { mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { subirAlServidor } from "@/datos/subir";
import { aDonde, CajaCodigo, useCodigo } from "@/flujos/f4/codigo";
import { ErrorLinea } from "@/flujos/f4/componentes";
import { Archivo, FilaPago } from "@/flujos/f5/componentes";
import type { ArchivoLocal } from "@/flujos/f5/almacen";
import { MESES_VIGENCIA_POLIZA, sumarMeses } from "@/flujos/f5/datos";
import { elegirDocumento } from "@/flujos/f6/archivos";
import { leerFecha, urlDe } from "@/flujos/f6/logica";
import { Silueta, sinCorte, useAtras, useAviso } from "@/flujos/f6/partes";
import { detalleRespaldo, firmanteDe, NO_ES_SEGURO, pasosCaso, pendienteDe, revisarPoliza, type CampoPoliza, type FormularioPoliza } from "@/flujos/respaldo/logica";
import { ComoResponde, TarjetaRespaldo } from "@/flujos/respaldo/piezas";
import { Bloque, Boton, Campo, Datos, Enlace, ErrorCarga, Fila, Grupo, Pantalla, Pasos, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { espacio } from "@/tema";

type Vista = "respaldo" | "compromiso" | "contrato" | "codigo" | "firmado" | "tope" | "persona" | "poliza" | "documento" | "verificar";
const VISTAS: readonly Vista[] = ["compromiso", "contrato", "codigo", "firmado", "tope", "persona", "poliza", "documento", "verificar"];

/** A dónde vuelve cada paso. */
const ATRAS: Partial<Record<Vista, Vista>> = { contrato: "compromiso", codigo: "compromiso", persona: "respaldo" };
const SOPORTE = "/cuenta/historial?segmento=soporte";
const ENVIO_EJEMPLO: CodigoEnviado = { enviadoA: "celular terminado en 00", canal: "celular", cifras: 4, segundosParaReenviar: 45 };

interface Datos {
  rifa: Rifa;
  rifador: Rifador | null;
  /** La firma: antes de publicar. `null`: lleva la póliza de una aseguradora. */
  firma: Respaldo | null;
  /** El certificado y los casos. */
  dado: RespaldoDeRifa | null;
  /** Por qué el servidor dice que esta rifa no lo lleva. */
  sinRespaldo?: string;
  entregado?: string;
}

const enlaceDe = (c: Pick<CertificadoRespaldo, "enlace">) => c.enlace.replace(/^https?:\/\//, "");

export default function RespaldoDeEntrega() {
  const p = useLocalSearchParams<{ id: string; paso?: string; variante?: string }>();
  const id = p.id ?? "";
  const variante = p.variante ?? "";
  const carga = useCarga<Datos>(
    async (r) => {
      let sinRespaldo: string | undefined;
      // Las rifas anteriores al respaldo no lo tienen: el servidor lo dice con un 404 y no es una falla.
      const sin = (e: unknown) => {
        if (!(e instanceof ErrorRepositorio && e.codigoApi === "RESPALDO_NO_ENCONTRADO")) throw e;
        sinRespaldo = e.message;
        return null;
      };
      const [rifa, rifador, firma, dado, entrega] = await Promise.all([
        r.obtenerRifa(id),
        r.obtenerRifador().catch(() => null),
        r.obtenerRespaldo(id).catch(sin),
        r.respaldoDeRifa(id).catch(sin),
        r.obtenerEntrega(id).catch(() => null),
      ]);
      return {
        rifa,
        rifador,
        firma,
        dado: dado && r.origen === "ejemplo" ? escenaRespaldo(variante, dado) : dado,
        ...(sinRespaldo ? { sinRespaldo } : {}),
        ...(entrega?.estado === "Validada" ? { entregado: entrega.fecha } : {}),
      };
    },
    [id, variante],
  );
  const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/rifa/[id]/revision", params: { id } }));

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <ErrorCarga titulo="No pudimos cargar el respaldo" mensaje="Sigue en pie aunque no lo veas. Intenta de nuevo." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || !carga.datos) {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Silueta etiqueta="Cargando el respaldo" bloque={230} filas={3} />
      </Pantalla>
    );
  }
  return <Contenido key={id} datos={carga.datos} inicial={VISTAS.find((v) => v === p.paso)} variante={variante} volver={volver} recargar={carga.recargar} />;
}

function Contenido({ datos, inicial, variante, volver, recargar }: { datos: Datos; inicial?: Vista; variante: string; volver: () => void; recargar: () => void }) {
  const { rifa, rifador, dado } = datos;
  const repo = useRepositorio();
  const { aviso, avisar } = useAviso();
  const { bajando, fallo: falloDescarga, bajar } = useBajar();
  const [vista, setVista] = useState<Vista>(inicial ?? (/^codigo-/.test(variante) ? "codigo" : variante === "poliza-errores" ? "poliza" : "respaldo"));
  const [nuevo, setNuevo] = useState<Respaldo | null>(null);
  const [envio, setEnvio] = useState<CodigoEnviado>(ENVIO_EJEMPLO);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const firma = nuevo ?? datos.firma;
  const c = dado?.certificado;
  const falta = pendienteDe(firma);
  const ir = (v: Vista) => {
    setFallo(null);
    setVista(v);
  };
  /** Si se entró directo a un paso, «atrás» sale; si se llegó desde el respaldo, vuelve a él. */
  const atras = () => (vista === "respaldo" || vista === "firmado" || (vista === inicial && !ATRAS[vista]) ? volver() : ir(ATRAS[vista] ?? "respaldo"));
  useAtras(vista !== "respaldo", atras);
  const cabecera = { atras };
  const publicar = () => router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifa.id, publicar: "1" } });

  const hacer = async (que: () => Promise<void>, sinRed: string) => {
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await que();
    } catch (e) {
      setFallo(mensajeServidor(e) ?? sinRed);
    } finally {
      setOcupado(false);
    }
  };
  const pedirCodigo = () =>
    hacer(async () => {
      setEnvio(await repo.pedirCodigoRespaldo(rifa.id));
      setVista("codigo");
    }, "No pudimos enviar el código. Revisa tu conexión e intenta de nuevo.");
  const pedirPersona = () =>
    hacer(async () => {
      if (firma?.puedePedirTope) setNuevo(await repo.pedirTopeRespaldo(rifa.id));
      setVista("persona");
    }, "No pudimos avisarle al equipo. Revisa tu conexión e intenta de nuevo.");
  const compartir = (x: CertificadoRespaldo) =>
    void Share.share({ message: `${x.premio}: la entrega tiene el respaldo de Clover, ${x.codigo}. Compruébalo en ${urlDe(enlaceDe(x))}` }).catch(() => undefined);
  const descargar = (x: CertificadoRespaldo) =>
    repo.origen === "ejemplo"
      ? avisar("Respaldo descargado")
      : void bajar(x.codigo, async () => ({ nombre: `${x.codigo}.pdf`, tipo: "application/pdf", contenido: (await repo.documentoRespaldo(x.codigo)) as Blob }));

  /* ----- Los pasos de la firma ----- */
  if (vista === "codigo" && firma) {
    return (
      <PasoCodigo
        envio={envio}
        armado={variante.replace(/^codigo-/, "")}
        pedir={() => repo.pedirCodigoRespaldo(rifa.id)}
        usar={async (codigo) => {
          setNuevo(await repo.firmarRespaldo(rifa.id, codigo));
          recargar();
          setVista("firmado");
        }}
        atras={atras}
      />
    );
  }
  if (vista === "firmado") {
    const publicable = rifa.estado === "Aprobada" || rifa.estado === "Autorizada";
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="autorizacion"
          titulo="Compromiso firmado"
          texto="El respaldo se activa solo cuando publiques la rifa."
          accion={
            <>
              {publicable ? <Boton texto="Publicar la rifa" bloque onPress={publicar} /> : <Boton texto="Volver a mi rifa" bloque onPress={volver} />}
              <Boton texto="Ver el compromiso" variante="secundario" bloque onPress={() => ir("compromiso")} />
            </>
          }
        />
      </Pantalla>
    );
  }
  const compromisoVisible = firma?.compromiso ?? dado?.compromiso;
  if ((vista === "compromiso" || vista === "contrato") && compromisoVisible) {
    const compromiso = compromisoVisible;
    const firmado = compromiso.firmado;
    const quien = firma ? firmanteDe(firma, rifador) : compromiso.firmante ? { nombre: compromiso.firmante, calidad: undefined } : null;
    const cubre = firma?.cubreHasta ?? c?.cubreHasta ?? rifa.premio.valor;
    if (vista === "contrato") {
      return (
        <Pantalla cabecera={cabecera} accion={<Boton texto="Volver al compromiso" bloque onPress={() => ir("compromiso")} />}>
          <TituloGrande>El contrato completo</TituloGrande>
          <Tarjeta style={{ padding: 18 }}>
            <Texto selectable>{sinCorte(compromiso.texto)}</Texto>
          </Tarjeta>
          <Grupo>
            <Fila icono="candado" titulo="Guardamos la plata de las ventas" detalle="Se libera cuando quien ganó firma el acta" />
            <Fila icono="premio" titulo={`Si no entregas en ${firma?.diasEntrega ?? 30} días`} detalle="Compramos el premio con esa plata o le damos a quien gane un bien equivalente" />
            <Fila icono="autorizacion" titulo="Tú firmas un compromiso" detalle="Si Clover pone algo de su bolsillo, nos lo devuelves" />
            <Fila icono="escanear" titulo="Queda un código que cualquiera verifica" detalle={`${firma?.codigo ?? dado?.codigo ?? ""} · se activa al publicar`} />
          </Grupo>
          <Texto nivel="pie" tono="secundario">
            {firma?.aviso ?? NO_ES_SEGURO}
          </Texto>
        </Pantalla>
      );
    }
    return (
      <Pantalla
        cabecera={cabecera}
        accion={!firmado && firma?.puedeFirmar ? <Boton texto="Firmar con código" variante="compra" cargando={ocupado} bloque onPress={() => void pedirCodigo()} /> : undefined}
      >
        <TituloGrande>{"Tu compromiso\ncon Clover"}</TituloGrande>
        <Tarjeta style={{ padding: 18 }}>
          <Texto>{sinCorte(compromiso.texto)}</Texto>
        </Tarjeta>
        <Tarjeta style={{ gap: 0, paddingVertical: espacio[1] }}>
          {quien ? <FilaPago etiqueta={firmado ? "Firmó" : "Firma"} valor={quien.calidad ? `${quien.nombre}, representante legal` : quien.nombre} /> : null}
          {firmado ? <FilaPago etiqueta="Fecha" valor={formatearFecha(firmado)} /> : null}
          <FilaPago etiqueta="Cubre hasta" valor={formatearPesos(cubre)} />
          <FilaPago etiqueta="Costo para ti" valor={firma?.costoTexto ?? "Incluido en la comisión"} linea={false} />
        </Tarjeta>
        {fallo ? <ErrorLinea>{fallo}</ErrorLinea> : null}
        {firmado ? null : <Enlace onPress={() => ir("contrato")}>Leer el contrato completo</Enlace>}
      </Pantalla>
    );
  }

  /* ----- El premio pasa el tope, o va con la póliza de una aseguradora ----- */
  if (vista === "tope" && firma) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="poliza"
          titulo="Tu premio pasa el tope"
          texto={sinCorte(firma.topeTexto ?? "Para este premio te pedimos la póliza de una aseguradora, o te acompaña una persona de Clover.")}
          accion={
            <>
              {fallo ? <ErrorLinea>{fallo}</ErrorLinea> : null}
              <Boton texto="Hablar con Clover" cargando={ocupado} bloque onPress={() => void pedirPersona()} />
              {firma.puedeSubirPoliza ? <Boton texto="Subir una póliza" variante="secundario" deshabilitado={ocupado} bloque onPress={() => ir("poliza")} /> : null}
            </>
          }
        />
      </Pantalla>
    );
  }
  if (vista === "persona") {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="mensajes"
          titulo={"Te escribirá una\npersona de Clover"}
          texto={sinCorte(`Recibimos tu pedido para respaldar un premio de ${formatearPesos(rifa.premio.valor)}. Te respondemos en Mensajes y por correo.`)}
          accion={
            <>
              <Boton texto="Entendido" bloque onPress={volver} />
              {firma?.puedeSubirPoliza ? <Boton texto="Subir una póliza" variante="secundario" bloque onPress={() => ir("poliza")} /> : null}
            </>
          }
        />
      </Pantalla>
    );
  }
  if (vista === "poliza") {
    return (
      <PasoPoliza
        rifa={rifa}
        armado={variante === "poliza-errores"}
        atras={atras}
        onSubida={(r) => {
          setNuevo(r);
          setVista("respaldo");
          avisar("Recibimos tu póliza. Te avisamos cuando la revisemos.");
        }}
      />
    );
  }

  /* ----- El documento y lo que ve cualquiera ----- */
  if (vista === "documento" && c) {
    return (
      <Pantalla
        cabecera={{ ...cabecera, titulo: `${c.codigo}.pdf` }}
        encima={aviso}
        accion={
          <>
            {falloDescarga ? <ErrorLinea>{falloDescarga}</ErrorLinea> : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Boton texto="Compartir" icono="compartir" variante="secundario" onPress={() => compartir(c)} style={{ flex: 1 }} />
              <Boton texto="Descargar" icono="descargar" cargando={bajando !== null} onPress={() => descargar(c)} style={{ flex: 1 }} />
            </View>
          </>
        }
      >
        <Documento c={c} />
      </Pantalla>
    );
  }
  if (vista === "verificar" && c) return <Verificador c={c} atras={atras} />;

  /* ----- La rifa no lleva el respaldo ----- */
  if (!firma && !dado) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="poliza"
          titulo={datos.sinRespaldo ? "Esta rifa no\nlleva respaldo" : "Esta rifa lleva\nuna póliza"}
          texto={datos.sinRespaldo ?? "La entrega la cubre la póliza de una aseguradora, no el respaldo de Clover."}
          accion={<Boton texto="Volver a la rifa" bloque onPress={volver} />}
        />
      </Pantalla>
    );
  }

  /* ----- Antes de publicar ----- */
  if (!c) {
    const codigo = firma?.codigo ?? dado?.codigo ?? "";
    const accion =
      falta === "firma" && firma?.puedeFirmar ? (
        <Boton texto="Firmar el compromiso" icono="autorizacion" variante="compra" bloque onPress={() => ir("compromiso")} />
      ) : falta === "tope" ? (
        <Boton texto="Resolver el respaldo" bloque onPress={() => ir(firma?.topePedido ? "persona" : "tope")} />
      ) : !falta && (rifa.estado === "Aprobada" || rifa.estado === "Autorizada") ? (
        <Boton texto="Publicar la rifa" bloque onPress={publicar} />
      ) : undefined;
    return (
      <Pantalla cabecera={cabecera} accion={accion} encima={aviso}>
        <TarjetaRespaldo codigo={codigo} premio={rifa.premio.nombre} cubreHasta={firma?.cubreHasta ?? rifa.premio.valor} estado={firma?.topeSuperado ? "no-aplica" : "al-publicar"} />
        {firma && (falta === "poliza" || firma.cumple === "poliza" || firma.poliza?.estado === "Rechazada") ? (
          <Tarjeta>
            <Texto nivel="cuerpoFuerte">{detalleRespaldo(firma)}</Texto>
            <Texto nivel="pie" tono="secundario">
              {firma.poliza?.estado === "Rechazada" ? "Sube otra, o firma el compromiso para usar el respaldo de Clover." : "Con la póliza de una aseguradora no hace falta el respaldo de Clover."}
            </Texto>
          </Tarjeta>
        ) : null}
        <ComoResponde firmado={Boolean(firma?.compromiso.firmado)} dias={firma?.diasEntrega ?? 30} {...(firma?.topeSuperado ? {} : { onCompromiso: () => ir("compromiso") })} />
        {firma?.puedeSubirPoliza && falta === "firma" ? <Enlace onPress={() => ir("poliza")}>Tengo la póliza de una aseguradora</Enlace> : null}
        <Texto nivel="pie" tono="secundario">
          {NO_ES_SEGURO}
        </Texto>
      </Pantalla>
    );
  }

  /* ----- Ya publicada ----- */
  const caso = dado?.casos.find((x) => x.estado !== "cancelado");
  const documento = <Fila icono="documento" titulo="Ver el documento" detalle="PDF con código QR" onPress={() => ir("documento")} />;
  if (caso && dado && caso.estado !== "entregado") {
    const comprado = caso.estado === "compra_aprobada";
    return (
      <Pantalla
        cabecera={cabecera}
        encima={aviso}
        accion={comprado ? undefined : <Boton texto="Entregar el premio" bloque onPress={() => router.push({ pathname: "/rifa/[id]/entrega", params: { id: rifa.id } })} />}
      >
        <TarjetaRespaldo codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado="en_uso" />
        <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
          <Texto nivel="h2">{comprado ? "Clover ya compró el premio" : "No entregaste a tiempo"}</Texto>
          <Texto>
            {comprado
              ? "Se lo entregamos a quien ganó. Después hacemos la cuenta final contigo."
              : "Clover está comprando el premio con la plata de tus ventas. Todavía puedes entregarlo tú mientras no aprobemos la compra."}
          </Texto>
        </Tarjeta>
        <Tarjeta style={{ padding: 18 }}>
          <Pasos pasos={pasosCaso(dado, caso)} />
        </Tarjeta>
        {caso.cuenta ? <CuentaDelCaso cuenta={caso.cuenta} /> : null}
        <Grupo>
          <Fila icono="mensajes" titulo="Hablar con Clover" onPress={() => router.push(SOPORTE)} />
          {documento}
        </Grupo>
      </Pantalla>
    );
  }
  if (c.estado === "cerrado" || caso?.estado === "entregado") {
    return (
      <Pantalla cabecera={cabecera} encima={aviso}>
        <TarjetaRespaldo codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado={c.estado === "activo" ? "cerrado" : c.estado} />
        {caso ? (
          <>
            <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
              <Texto nivel="h2">Clover entregó el premio</Texto>
              <Texto>Lo compró con la plata de tus ventas.</Texto>
            </Tarjeta>
            {caso.cuenta ? <CuentaDelCaso cuenta={caso.cuenta} /> : null}
          </>
        ) : (
          <Bloque tono="trebol" style={{ gap: espacio[1] }}>
            <Texto nivel="h2">Cumpliste. No se usó.</Texto>
            <Texto nivel="pieFuerte">{datos.entregado ? `El premio se entregó el ${formatearFecha(datos.entregado)}.` : "Entregaste el premio y el respaldo quedó cerrado."}</Texto>
          </Bloque>
        )}
        <Grupo>
          {documento}
          <Fila icono="autorizacion" titulo="Ver el acta de entrega" onPress={() => router.push({ pathname: "/rifa/[id]/entrega", params: { id: rifa.id } })} />
        </Grupo>
      </Pantalla>
    );
  }
  return (
    <Pantalla cabecera={cabecera} encima={aviso} accion={c.estado === "activo" ? <Boton texto="Compartir el respaldo" icono="compartir" bloque onPress={() => compartir(c)} /> : undefined}>
      <TarjetaRespaldo codigo={c.codigo} premio={c.premio} cubreHasta={c.cubreHasta} estado={c.estado} />
      <Grupo>
        {documento}
        {c.estado === "activo" ? (
          <Fila
            icono="copiar"
            titulo="Copiar el enlace"
            detalle={enlaceDe(c)}
            chevron={false}
            onPress={() => void Clipboard.setStringAsync(urlDe(enlaceDe(c))).then(() => avisar("Enlace copiado"), () => avisar("No pudimos copiar el enlace", "alerta"))}
          />
        ) : null}
        <Fila icono="ojo" titulo="Ver como comprador" onPress={() => ir("verificar")} />
      </Grupo>
      <ComoResponde guardado={rifa.vendidos * rifa.precio} firmado={Boolean(dado?.compromiso.firmado)} dias={c.diasEntrega} onCompromiso={() => ir("compromiso")} />
      <Texto nivel="pie" tono="secundario">
        {NO_ES_SEGURO}
      </Texto>
    </Pantalla>
  );
}

function CuentaDelCaso({ cuenta }: { cuenta: { compra: number; deTusVentas: number; teCobramos: number; pagaste: number; debes: number } }) {
  return (
    <Tarjeta style={{ gap: 0, paddingVertical: espacio[1] }}>
      <FilaPago etiqueta="La compra" valor={formatearPesos(cuenta.compra)} />
      <FilaPago etiqueta="Salió de tus ventas" valor={formatearPesos(cuenta.deTusVentas)} />
      <FilaPago etiqueta="La puso Clover" valor={formatearPesos(cuenta.teCobramos)} />
      {cuenta.pagaste ? <FilaPago etiqueta="Ya pagaste" valor={formatearPesos(cuenta.pagaste)} /> : null}
      <FilaPago etiqueta="Debes" valor={formatearPesos(cuenta.debes)} grande linea={false} />
    </Tarjeta>
  );
}

/** La hoja del PDF, con su QR. La descarga trae la del servidor. */
function Documento({ c }: { c: CertificadoRespaldo }) {
  return (
    <Tarjeta style={{ padding: espacio[5], gap: espacio[4] }}>
      <Logo alto={26} />
      <View style={{ gap: 2 }}>
        <Texto nivel="h2">Respaldo de entrega</Texto>
        <Texto nivel="pie">{`Clover S.A.S. responde ante quien gane si el rifador no entrega el premio en ${c.diasEntrega} días.`}</Texto>
      </View>
      <Datos
        pares={[
          { rotulo: "Código", valor: c.codigo },
          { rotulo: "Emitido", valor: formatearFecha(c.emitido) },
          { rotulo: "Cubre hasta", valor: sinCorte(formatearPesos(c.cubreHasta)) },
          { rotulo: "Estado", valor: c.estadoTexto },
          { rotulo: "Premio", valor: c.premio },
          ...(c.rifador ? [{ rotulo: "Rifador", valor: c.rifador }] : []),
        ]}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <Qr valor={urlDe(enlaceDe(c))} />
        <Texto nivel="rotulo" tono="secundario" style={{ flex: 1 }}>{`Escanéalo para comprobar que sigue activo, o entra a ${enlaceDe(c)}`}</Texto>
      </View>
      <Texto nivel="rotulo" tono="secundario">
        {`${NO_ES_SEGURO} ${c.aviso}`}
      </Texto>
    </Tarjeta>
  );
}

const TITULO_VERIFICADOR: Record<CertificadoRespaldo["estado"], string> = {
  activo: "Es real y está activo",
  en_uso: "Es real y Clover está respondiendo",
  cerrado: "Es real y ya se cerró",
  anulado: "Este respaldo se anuló",
};

/** Lo que ve cualquiera que abra el enlace: se vuelve a preguntar al servidor. */
function Verificador({ c, atras }: { c: CertificadoRespaldo; atras: () => void }) {
  const carga = useCarga(async (r) => ({ c: await r.verificarRespaldo(c.codigo), cuando: new Date(Date.now() - 5 * 3600 * 1000).toISOString().replace("Z", "-05:00") }), [c.codigo]);
  if (carga.estado === "error") {
    return (
      <Pantalla cabecera={{ titulo: "Verificador", atras }}>
        <ErrorCarga titulo="No pudimos verificarlo" onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (!carga.datos) {
    return (
      <Pantalla cabecera={{ titulo: "Verificador", atras }}>
        <Silueta etiqueta="Verificando el respaldo" bloque={230} filas={2} />
      </Pantalla>
    );
  }
  const v = carga.datos.c;
  return (
    <Pantalla cabecera={{ titulo: "Verificador", atras }} accion={<Boton texto="Volver a mi respaldo" variante="secundario" bloque onPress={atras} />}>
      <View style={{ gap: espacio[3] }}>
        {v.estado === "anulado" ? null : <InsigniaVerificado tamano={40} decorativo />}
        <TituloGrande detalle={`Consultado hoy, ${formatearFecha(carga.datos.cuando)} · ${formatearHora(carga.datos.cuando)}`}>{TITULO_VERIFICADOR[v.estado]}</TituloGrande>
      </View>
      <TarjetaRespaldo codigo={v.codigo} premio={v.premio} cubreHasta={v.cubreHasta} estado={v.estado} />
      <Grupo>
        <Fila icono="premio" titulo={v.premio} />
        {v.rifador ? <Fila icono="perfil" titulo={v.rifador} /> : null}
      </Grupo>
      <Texto nivel="pie" tono="secundario">
        {`${NO_ES_SEGURO} ${v.aviso}`}
      </Texto>
    </Pantalla>
  );
}

function PasoCodigo({ envio, armado, pedir, usar, atras }: { envio: CodigoEnviado; armado: string; pedir: () => Promise<CodigoEnviado>; usar: (codigo: string) => Promise<void>; atras: () => void }) {
  const c = useCodigo({ enviado: envio, pedir, usar, armado });
  return (
    <Pantalla
      cabecera={{ atras }}
      accion={
        c.pideOtro ? (
          <Boton texto="Pedir un código nuevo" variante="compra" cargando={c.pidiendo} bloque onPress={() => void c.reenviar()} />
        ) : (
          <Boton
            texto={c.verificando ? "Firmando…" : c.fallo?.tipo === "red" ? "Reintentar" : "Firmar"}
            variante="compra"
            cargando={c.verificando}
            deshabilitado={!c.completo || c.fallo?.tipo === "no-coincide"}
            bloque
            onPress={() => void c.verificar()}
          />
        )
      }
    >
      <TituloGrande detalle={`${aDonde(c.envio)}. Al escribirlo, firmas el compromiso.`}>Escribe el código</TituloGrande>
      <CajaCodigo c={c} etiqueta="Código para firmar el compromiso" />
    </Pantalla>
  );
}

/** La póliza de una aseguradora en vez del respaldo de Clover: la revisa una persona. */
function PasoPoliza({ rifa, armado, atras, onSubida }: { rifa: Rifa; armado: boolean; atras: () => void; onSubida: (r: Respaldo) => void }) {
  const repo = useRepositorio();
  const premio = rifa.premio.valor;
  const minima = sumarMeses(rifa.fechaSorteo, MESES_VIGENCIA_POLIZA);
  const [f, setF] = useState<FormularioPoliza>({ aseguradora: "", numero: "", valor: armado ? "25000000" : "", vigencia: "" });
  const [archivo, setArchivo] = useState<ArchivoLocal | undefined>();
  const [referencia, setReferencia] = useState<string | null>(null);
  const [errores, setErrores] = useState<Partial<Record<CampoPoliza, string>>>(() => (armado ? revisarPoliza({ aseguradora: "", numero: "", valor: "25000000", vigencia: "" }, "falta", premio, minima) : {}));
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const poner = (k: keyof FormularioPoliza, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrores((x) => ({ ...x, [k]: undefined }));
  };

  const elegir = async () => {
    const r = await elegirDocumento("poliza");
    if (!r) return;
    if ("error" in r) return setErrores((x) => ({ ...x, archivo: r.error }));
    setErrores((x) => ({ ...x, archivo: undefined }));
    setReferencia(null);
    const base: ArchivoLocal = { id: "poliza", nombre: r.nombre, bytes: 0, estado: "subiendo", progreso: 30, uri: r.uri };
    setArchivo(base);
    try {
      setReferencia(await subirAlServidor(repo, "poliza", r));
      setArchivo({ ...base, estado: "lista", progreso: 100 });
    } catch (e) {
      setArchivo(undefined);
      setErrores((x) => ({ ...x, archivo: mensajeServidor(e) ?? "No pudimos subir la póliza. Revisa tu conexión e intenta de nuevo." }));
    }
  };

  const enviar = async () => {
    const e = revisarPoliza(f, !archivo ? "falta" : referencia ? "lista" : "subiendo", premio, minima);
    setErrores(e);
    setFallo(null);
    const hasta = leerFecha(f.vigencia);
    if (Object.keys(e).length > 0 || !hasta || !referencia) return;
    setEnviando(true);
    try {
      onSubida(await repo.subirPolizaRespaldo(rifa.id, { aseguradora: f.aseguradora.trim(), numero: f.numero.trim(), valorAsegurado: Number(f.valor), vigenteHasta: hasta, documentoRef: referencia }));
    } catch (err) {
      setFallo(mensajeServidor(err) ?? "No pudimos enviar la póliza. Revisa tu conexión: lo que escribiste sigue aquí.");
      setEnviando(false);
    }
  };

  return (
    <Pantalla cabecera={{ atras }} accion={<Boton texto={enviando ? "Enviando…" : "Enviar la póliza"} cargando={enviando} bloque onPress={() => void enviar()} />}>
      <TituloGrande detalle={sinCorte(`De una aseguradora, por ${formatearPesos(premio)} o más. La revisamos y te avisamos.`)}>Sube tu póliza</TituloGrande>
      <Tarjeta>
        <Archivo archivo={archivo} textoAgregar="Subir la póliza" nombreAccesible="la póliza" ayuda={textoArchivosPermitidos("poliza")} error={errores.archivo ?? null} onAgregar={() => void elegir()} onCambiar={() => void elegir()} />
      </Tarjeta>
      <Campo etiqueta="Aseguradora" value={f.aseguradora} onChangeText={(v) => poner("aseguradora", v)} error={errores.aseguradora} autoCapitalize="words" />
      <Campo etiqueta="Número de póliza" value={f.numero} onChangeText={(v) => poner("numero", v)} error={errores.numero} autoCapitalize="characters" />
      <Campo
        etiqueta="Cubre hasta"
        prefijo="$"
        value={f.valor ? agruparMiles(Number(f.valor)) : ""}
        onChangeText={(v) => poner("valor", v.replace(/\D/g, "").slice(0, 12))}
        keyboardType="number-pad"
        ayuda={sinCorte(`Al menos ${formatearPesos(premio)}`)}
        error={errores.valor}
      />
      <Campo etiqueta="Vigente hasta" placeholder="DD/MM/AAAA" value={f.vigencia} onChangeText={(v) => poner("vigencia", conBarras(v))} keyboardType="number-pad" ayuda={`Al menos hasta el ${formatearFecha(minima)}`} error={errores.vigencia} />
      {fallo ? <ErrorLinea>{fallo}</ErrorLinea> : null}
    </Pantalla>
  );
}

/** Pone las barras de la fecha mientras se escribe. */
function conBarras(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}
