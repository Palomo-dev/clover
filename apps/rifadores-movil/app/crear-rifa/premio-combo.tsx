/**
 * Un premio del combo (tableros `ComboCarro`, `ComboMoto`, `ComboApto`): sus fotos y sus datos.
 * `?categoria=` agrega uno nuevo; `?id=` edita. Variantes: carro, moto, apto, error.
 */
import type { ImagePickerAsset } from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { View, type ScrollViewInstance } from "react-native";
import {
  INCLUYE_VEHICULO,
  agruparMiles,
  claseDe,
  datosDeFicha,
  fichaDe,
  revisarPremio,
  tituloPremio,
  type BorradorRifa,
  type CampoFicha,
  type ErroresPremio,
  type FichaPremio,
  type NuevoPremioCombo,
  type PremioCombo,
} from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Boton, Campo, Cargando, Casilla, Pantalla, Texto, TituloGrande, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { archivoLista, nuevoIdArchivo, subir, type ArchivoLocal } from "@/flujos/f5/almacen";
import { CampoSeleccion, ErrorCampo, HojaOpciones, Nota, useIrAError } from "@/flujos/f5/componentes";
import { LIMITES } from "@/flujos/f5/datos";
import { nombreDe, revisarFoto, useMedios } from "@/flujos/f5/medios";
import { Fotos } from "@/flujos/f5/PremioUnico";
import { useSembrar } from "@/flujos/f5/variante";
import { comboEjemplo } from "@/flujos/combo/ejemplo";
import { DibujoPremio } from "@/flujos/combo/piezas";

const volver = () => (router.canGoBack() ? router.back() : router.replace("/crear-rifa/premio"));
const DE_VARIANTE: Record<string, string> = { carro: "PR-CARRO", moto: "PR-MOTO", apto: "PR-APTO", error: "PR-CARRO" };

export default function PremioDelCombo() {
  const p = useLocalSearchParams<{ id?: string; categoria?: string; variante?: string }>();
  const { borrador } = useBorrador();
  useSembrar(p.variante, ({ ejemplo }) => ejemplo(comboEjemplo() as Partial<BorradorRifa>));
  if (!borrador || (p.variante && !borrador.combo)) {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Cargando />
      </Pantalla>
    );
  }
  const id = p.id ?? DE_VARIANTE[p.variante ?? ""];
  const premio = borrador.combo?.premios.find((x) => x.id === id) ?? null;
  if (!borrador.combo || (!premio && !p.categoria)) {
    return (
      <Pantalla cabecera={{ atras: volver }}>
        <Vacio icono="premio" titulo="No encontramos ese premio" texto="Puede que ya no esté en el combo." accion={<Boton bloque texto="Ver el combo" onPress={() => router.replace("/crear-rifa/premio")} />} />
      </Pantalla>
    );
  }
  return <Formulario key={premio?.id ?? "nuevo"} premio={premio} categoria={premio?.categoria ?? p.categoria ?? ""} conError={p.variante === "error"} />;
}

function Formulario({ premio, categoria, conError }: { premio: PremioCombo | null; categoria: string; conError: boolean }) {
  const repo = useRepositorio();
  const { enCombo, guardando } = useBorrador();
  const clase = premio?.tipo ?? claseDe(categoria);
  const vivienda = clase === "vivienda";
  const bloqueado = premio ? !premio.puedeEditar : false;
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);
  const [f, setF] = useState<FichaPremio>(() => (conError ? { ...fichaDe(premio), nombre: "", estado: "usado", valor: 0 } : fichaDe(premio)));
  const [fotos, setFotos] = useState<ArchivoLocal[]>(() => (premio?.fotosRef ?? []).slice(0, conError ? 1 : LIMITES.fotosMax).map((referencia, i) => archivoLista(`Foto ${i + 1}`, 0, { referencia })));
  const ahora = useRef(fotos);
  const [errores, setErrores] = useState<ErroresPremio>(() => (conError ? revisarPremio(f, clase, 1, false) : {}));
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [moviendo, setMoviendo] = useState<number | null>(null);
  const [estado, setEstado] = useState(false);
  const visto = useMemo(() => ({ nombre: f.nombre, categoria, tipo: clase }), [f.nombre, categoria, clase]);
  const femenino = /moto|nevera/i.test(categoria);

  const poner = (cambios: Partial<FichaPremio>, campo?: CampoFicha) => {
    setF((x) => ({ ...x, ...cambios }));
    if (campo && errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };
  const ponerFotos = (fn: (x: ArchivoLocal[]) => ArchivoLocal[]) => {
    ahora.current = fn(ahora.current);
    setFotos(ahora.current);
  };
  const medios = useMedios({
    titulo: "Agregar fotos",
    libres: () => LIMITES.fotosMax - ahora.current.length,
    alFallar: (m) => setErrores((e) => ({ ...e, fotos: m })),
    alRecibir: (assets: ImagePickerAsset[]) => {
      for (const asset of assets) {
        const nombre = nombreDe(asset, "foto");
        const mal = revisarFoto(asset, nombre, ahora.current.length + 1);
        const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre, bytes: asset.fileSize ?? 0, uri: asset.uri, estado: mal?.estado ?? "subiendo", progreso: 0 };
        ponerFotos((x) => [...x, base]);
        setErrores((e) => ({ ...e, fotos: mal?.mensaje }));
        if (mal) continue;
        subir(repo, "foto_premio", base, asset.mimeType, (cambio) => {
          ponerFotos((x) => x.map((y) => (y.id === base.id ? { ...y, ...cambio } : y)));
          if (cambio.mensaje) setErrores((e) => ({ ...e, fotos: cambio.mensaje }));
        });
      }
    },
  });
  const mover = (de: number, a: number) =>
    ponerFotos((x) => {
      const y = [...x];
      const [z] = y.splice(de, 1);
      if (z) y.splice(Math.max(0, Math.min(y.length, a)), 0, z);
      return y;
    });

  const guardar = async () => {
    const listas = fotos.filter((x) => x.estado === "lista");
    const e = revisarPremio(f, clase, listas.length, fotos.some((x) => x.estado === "subiendo"));
    setErrores(e);
    const primero = (["fotos", "nombre", "area", "habitaciones", "sitio", "matricula", "color", "estado", "descripcion", "valor", "deudas"] as const).find((k) => e[k]);
    if (primero) return irA(primero);
    const datos: NuevoPremioCombo = {
      nombre: f.nombre.trim(),
      valor: f.valor,
      fotosRef: listas.map((x) => x.referencia ?? x.nombre),
      datos: datosDeFicha(f, clase),
      ...(f.descripcion.trim() ? { descripcion: f.descripcion.trim() } : {}),
      ...(premio ? {} : { categoria }),
    };
    setErrorServidor(null);
    const fallo = await enCombo((r, id) => (premio ? r.guardarPremio(id, premio.id, datos) : r.agregarPremio(id, datos)));
    if (fallo) return setErrorServidor(fallo);
    volver();
  };

  const campo = (k: "nombre" | "color" | "area" | "habitaciones" | "sitio" | "matricula", etiqueta: string, extra: { ayuda?: string; placeholder?: string; numero?: boolean; maximo?: number; sufijo?: string } = {}) => (
    <Campo
      etiqueta={etiqueta}
      placeholder={extra.placeholder}
      ayuda={extra.ayuda}
      sufijo={extra.sufijo}
      deshabilitado={bloqueado}
      maxLength={extra.maximo ?? 80}
      {...(extra.numero ? { keyboardType: "decimal-pad" as const, inputMode: "decimal" as const } : {})}
      value={f[k]}
      onChangeText={(t) => poner({ [k]: extra.numero ? t.replace(/[^\d,.]/g, "") : t }, k)}
      error={errores[k]}
    />
  );

  return (
    <Pantalla
      cabecera={{ atras: volver }}
      scrollProps={{ ref: scroll }}
      accion={
        <>
          {errorServidor ? <ErrorCampo texto={errorServidor} /> : null}
          <Boton bloque variante="compra" texto="Guardar el premio" cargando={guardando} deshabilitado={bloqueado} onPress={() => void guardar()} />
        </>
      }
    >
      <TituloGrande>{tituloPremio({ nombre: premio?.nombre ?? "", categoria, tipo: clase })}</TituloGrande>
      {bloqueado ? <Nota texto="Este premio ya quedó aprobado: no se cambia." /> : null}

      <View onLayout={registrar("fotos")} style={{ gap: espacio[2] }}>
        <Fotos
          fotos={fotos}
          categoria={categoria}
          dibujo={(alto) => <DibujoPremio premio={visto} alto={alto} style={{ width: "100%" }} />}
          cuenta
          moviendo={moviendo}
          conError={Boolean(errores.fotos) && !fotos.length}
          bloqueadas={bloqueado}
          onAgregar={medios.abrir}
          onQuitar={(id) => {
            ponerFotos((x) => x.filter((y) => y.id !== id));
            setErrores((e) => ({ ...e, fotos: undefined }));
          }}
          onMantener={setMoviendo}
          onTocar={(i) => {
            if (moviendo !== null && moviendo !== i) mover(moviendo, i);
            setMoviendo(null);
          }}
          onMover={mover}
        />
        {errores.fotos ? (
          <ErrorCampo texto={errores.fotos} />
        ) : fotos.length ? (
          <Texto nivel="rotulo" tono="secundario" accessibilityLiveRegion="polite">
            {moviendo === null ? `De ${LIMITES.fotosMin} a ${LIMITES.fotosMax}. Mantén una para moverla.` : "Toca el lugar donde va"}
          </Texto>
        ) : null}
      </View>

      <View onLayout={registrar("nombre")}>{campo("nombre", "Nombre", { placeholder: vivienda ? "Apartamento en Bello" : "Marca, modelo y año", maximo: LIMITES.nombreMax })}</View>
      {vivienda ? (
        <>
          <View onLayout={registrar("area")} style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[3] }}>
            <View style={{ flex: 1 }}>{campo("area", "Área", { numero: true, sufijo: "m²", maximo: 7 })}</View>
            <View style={{ flex: 1 }} onLayout={registrar("habitaciones", "area")}>
              {campo("habitaciones", "Habitaciones", { numero: true, maximo: 2 })}
            </View>
          </View>
          <View onLayout={registrar("sitio")}>{campo("sitio", "Dónde queda", { placeholder: "Barrio, ciudad", ayuda: "Los compradores ven el barrio, no la dirección." })}</View>
          <View onLayout={registrar("matricula")}>{campo("matricula", "Matrícula inmobiliaria", { ayuda: "Sale en el certificado de tradición" })}</View>
        </>
      ) : (
        <>
          <View onLayout={registrar("color")} style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[3] }}>
            <View style={{ flex: 1 }}>{campo("color", clase === "vehiculo" ? "Color" : "Color, si aplica", { maximo: 30 })}</View>
            <View style={{ flex: 1 }} onLayout={registrar("estado", "color")}>
              <CampoSeleccion etiqueta="Estado" valor={f.estado ? (f.estado === "nuevo" ? (femenino ? "Nueva" : "Nuevo") : femenino ? "Usada" : "Usado") : null} vacio="Elige" error={errores.estado} onPress={() => (bloqueado ? undefined : setEstado(true))} />
            </View>
          </View>
          {clase === "articulo" ? (
            <View onLayout={registrar("descripcion")}>
              <Campo
                etiqueta="Qué incluye"
                multiline
                numberOfLines={3}
                maxLength={LIMITES.descripcionMax}
                deshabilitado={bloqueado}
                value={f.descripcion}
                onChangeText={(t) => poner({ descripcion: t }, "descripcion")}
                ayuda={/viaje/i.test(categoria) ? "Las fechas, los tiquetes, el hotel y lo que no incluye." : "Lo que recibe quien gane."}
                error={errores.descripcion}
              />
            </View>
          ) : null}
        </>
      )}
      <View onLayout={registrar("valor")}>
        <Campo
          etiqueta="Valor"
          prefijo="$"
          placeholder="0"
          keyboardType="number-pad"
          inputMode="numeric"
          deshabilitado={bloqueado}
          value={f.valor ? agruparMiles(f.valor) : ""}
          onChangeText={(t) => poner({ valor: Number(t.replace(/\D/g, "")) || 0 }, "valor")}
          ayuda={vivienda ? "El del avalúo comercial" : "El de la factura, con IVA"}
          error={errores.valor}
        />
      </View>

      {clase === "vehiculo" ? (
        <View style={{ gap: espacio[1] }}>
          <Texto nivel="h2">Qué incluye</Texto>
          {INCLUYE_VEHICULO.map(([clave, texto]) => (
            <Casilla key={clave} marcada={f.incluye.includes(clave)} onCambiar={(v) => (bloqueado ? undefined : poner({ incluye: v ? [...f.incluye, clave] : f.incluye.filter((x) => x !== clave) }))}>
              {texto}
            </Casilla>
          ))}
        </View>
      ) : null}
      {vivienda ? (
        <>
          <Nota icono="reloj" texto="Tienes 90 días para entregarlo, porque hay que hacer escritura y registro." />
          <View onLayout={registrar("deudas")}>
            <Casilla marcada={f.sinDeudas} error={errores.deudas} onCambiar={(v) => (bloqueado ? undefined : poner({ sinDeudas: v }, "deudas"))}>
              No tiene hipoteca, embargos ni deudas de administración.
            </Casilla>
            <Casilla marcada={f.sinAdministracion} onCambiar={(v) => (bloqueado ? undefined : poner({ sinAdministracion: v }))}>
              No paga administración.
            </Casilla>
          </View>
        </>
      ) : null}

      <HojaOpciones
        visible={estado}
        onCerrar={() => setEstado(false)}
        titulo="Estado"
        elegida={f.estado || null}
        opciones={[
          { valor: "nuevo", texto: femenino ? "Nueva" : "Nuevo" },
          { valor: "usado", texto: femenino ? "Usada" : "Usado" },
        ]}
        onElegir={(o) => {
          poner({ estado: o.valor as FichaPremio["estado"] });
          setErrores((e) => ({ ...e, estado: o.valor === "usado" ? "Debe ser nuevo." : undefined }));
          setEstado(false);
        }}
      />
      {medios.nodo}
    </Pantalla>
  );
}
