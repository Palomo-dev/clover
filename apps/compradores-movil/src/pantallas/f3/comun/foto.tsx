/**
 * Elegir una foto (C21, C25, C26, C27): hoja con «Tomar foto» · «Elegir de la galería» · («Quitar foto»),
 * Permiso previo de cámara antes del diálogo del sistema, estado negado con «Abrir ajustes del teléfono»
 * y ajuste en círculo a pantalla completa con «Usar foto» y «Elegir otra». La galería usa el selector del
 * sistema, que no pide permiso.
 */
import { ModalCapa } from "@clover/ui-movil";
import { useState } from "react";
import { Image, View } from "react-native";
import { Boton, Hoja, ProveedorTema, Texto } from "@/locales";
import { PermisoNegado, PermisoPrevio, usePermiso } from "@/permisos/permisos";
import { color, espacio, margen } from "@/tema";
import { MenuHoja, type OpcionMenu } from "./piezas";
import { abrirCamara, abrirGaleria } from "@/datos/selector";

type Paso = "cerrado" | "menu" | "previo" | "negado";
type Origen = "camara" | "galeria";

export interface PropsSelectorFoto {
  visible: boolean;
  onCerrar: () => void;
  /** Título de la hoja: «Foto de perfil», «Foto del grupo», «Adjuntar». */
  titulo: string;
  previo: { titulo: string; texto: string };
  onFoto: (uri: string) => void;
  onQuitar?: () => void;
  /** Sin recorte circular (fotos del chat). */
  sinRecorte?: boolean;
  /** Opciones extra al final del menú (p. ej. «Compartir una rifa»). */
  extra?: OpcionMenu[];
}

export function SelectorFoto({ visible, onCerrar, titulo, previo, onFoto, onQuitar, sinRecorte, extra = [] }: PropsSelectorFoto) {
  const camara = usePermiso("camara");
  const [paso, setPaso] = useState<Paso>("cerrado");
  const [recorte, setRecorte] = useState<{ uri: string; origen: Origen } | null>(null);
  const pasoVisible: Paso = paso !== "cerrado" ? paso : visible ? "menu" : "cerrado";

  const cerrar = () => {
    setPaso("cerrado");
    onCerrar();
  };

  const entregar = (uri: string, origen: Origen) => {
    if (sinRecorte) {
      onFoto(uri);
      cerrar();
    } else {
      setRecorte({ uri, origen });
      setPaso("cerrado");
      onCerrar();
    }
  };

  const abrir = async (origen: Origen) => {
    try {
      const r =
        origen === "camara"
          ? await abrirCamara({ mediaTypes: ["images"], quality: 0.8 })
          : await abrirGaleria({ mediaTypes: ["images"], quality: 0.8 });
      const uri = r.canceled ? undefined : r.assets[0]?.uri;
      if (uri) entregar(uri, origen);
      else cerrar();
    } catch {
      cerrar();
    }
  };

  const tomarFoto = async () => {
    if (camara.estado === "concedido") return abrir("camara");
    if (camara.estado === "negado" || camara.estado === "bloqueado") return setPaso("negado");
    setPaso("previo");
  };

  const continuarPermiso = async () => {
    const r = await camara.solicitar();
    if (r === "concedido") await abrir("camara");
    else setPaso("negado");
  };

  const opciones: OpcionMenu[] = [
    { texto: "Tomar una foto", icono: "camara", onPress: () => void tomarFoto() },
    { texto: "Elegir de la galería", icono: "imagen", onPress: () => void abrir("galeria") },
    ...(onQuitar
      ? [
          {
            texto: "Quitar foto",
            icono: "eliminar" as const,
            onPress: () => {
              onQuitar();
              cerrar();
            },
          },
        ]
      : []),
    ...extra,
  ];

  return (
    <>
      {/* Al tocar una opción, la hoja se cierra y la opción decide el paso siguiente. */}
      <MenuHoja visible={pasoVisible === "menu"} onCerrar={cerrar} titulo={titulo} opciones={opciones} />
      <Hoja visible={pasoVisible === "previo"} onCerrar={cerrar} titulo="Tomar una foto">
        <View style={{ marginHorizontal: -margen }}>
          <PermisoPrevio forma="camara" titulo={previo.titulo} texto={previo.texto} boton="Continuar" onPermitir={() => void continuarPermiso()} onAhoraNo={cerrar} />
        </View>
      </Hoja>
      <Hoja visible={pasoVisible === "negado"} onCerrar={cerrar} titulo="Tomar una foto">
        <View style={{ marginHorizontal: -margen }}>
          <PermisoNegado
            forma="camara"
            titulo="No tenemos acceso a tu cámara"
            texto="Puedes activarlo en los ajustes del teléfono o elegir una foto de tu galería."
            alternativa={{ texto: "Elegir de la galería", onPress: () => void abrir("galeria") }}
          />
        </View>
      </Hoja>
      <Recorte
        uri={recorte?.uri ?? null}
        onUsar={() => {
          if (recorte) onFoto(recorte.uri);
          setRecorte(null);
        }}
        onRepetir={() => {
          const origen = recorte?.origen ?? "galeria";
          setRecorte(null);
          void abrir(origen);
        }}
        onCerrar={() => setRecorte(null)}
      />
    </>
  );
}

/** Así queda tu foto: pantalla negra, recorte en círculo, «Usar foto» y «Elegir otra». */
export function Recorte({ uri, onUsar, onRepetir, onCerrar }: { uri: string | null; onUsar: () => void; onRepetir: () => void; onCerrar: () => void }) {
  const lado = 300;
  return (
    <ModalCapa visible={uri !== null} animationType="fade" onRequestClose={onCerrar}>
      <ProveedorTema nombre="negativo">
        <View style={{ flex: 1, backgroundColor: color.estructura, alignItems: "center", justifyContent: "center", gap: espacio[6], padding: margen }}>
          <View style={{ gap: espacio[1], alignItems: "center" }}>
            <Texto nivel="h2">Así se verá tu foto</Texto>
            <Texto tono="2" alineacion="center">
              La mostramos en círculo.
            </Texto>
          </View>
          <View style={{ width: lado, height: lado, borderRadius: lado / 2, overflow: "hidden" }}>
            {uri ? <Image source={{ uri }} style={{ width: lado, height: lado }} accessibilityLabel="Vista previa de la foto" /> : null}
          </View>
          <View style={{ alignSelf: "stretch", gap: espacio[2] }}>
            <Boton bloque variante="compra" onPress={onUsar}>
              Usar foto
            </Boton>
            <Boton bloque variante="secundario" onPress={onRepetir}>
              Elegir otra
            </Boton>
          </View>
        </View>
      </ProveedorTema>
    </ModalCapa>
  );
}
