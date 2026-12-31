import { useState } from "react";
import { Image, PixelRatio, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, esquina } from "@clover/tokens";
import { fotoEnAncho } from "@clover/tokens/fotos";
import { useNombreTema, useTemaOscuro } from "../base/tema";
import { Texto } from "../base/Texto";
import { estiloFamilia, type NivelTexto } from "../base/tipografia";

export type TamanoAvatar = 32 | 40 | 48 | 64 | 72;

export interface AvatarProps {
  nombre: string;
  /** 72 es un añadido móvil (cl-avatar--l del diseño). */
  tamano?: TamanoAvatar;
  /** URL de la foto; sin ella van las iniciales. */
  imagen?: string;
  /** Rifador o empresa: Esquina Ganadora en Pino. Las personas van en círculo Menta. */
  rifador?: boolean;
  /** Iniciales propias; por defecto salen del nombre. */
  iniciales?: string;
  /** Oculto al lector de pantalla (cuando el nombre ya está escrito al lado). */
  decorativo?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Iniciales: primeras letras de las dos primeras palabras con mayúscula («Motos del Valle S.A.S.» → «MV»). */
export const iniciales = (nombre: string): string =>
  nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑÜ]/.test(p) && !p.includes("."))
    .slice(0, 2)
    .map((p) => p[0])
    .join("") || nombre.slice(0, 1).toUpperCase();

const NIVEL: Record<TamanoAvatar, NivelTexto> = { 32: "metadato", 40: "dato", 48: "dato", 64: "h2", 72: "precio" };

const ESQUINA_32 = { borderRadius: 10, borderTopRightRadius: 0 } as const;

/** Avatar (equivale a cl-avatar): círculo Menta para las personas y Esquina Ganadora en Pino para los rifadores, o la foto. */
export function Avatar({
  nombre,
  tamano = 40,
  imagen,
  rifador = false,
  iniciales: propias,
  decorativo = false,
  style,
  testID,
}: AvatarProps) {
  const oscuro = useTemaOscuro();
  /* Las iniciales están debajo hasta que la foto carga: si tarda o falla, nunca queda un cuadro vacío. */
  const [rota, setRota] = useState<string | null>(null);
  const [lista, setLista] = useState<string | null>(null);
  const enMenta = useNombreTema() === "menta";
  const forma = !rifador ? { borderRadius: tamano / 2 } : tamano >= 64 ? esquina.tarjeta : tamano === 32 ? ESQUINA_32 : esquina.celda;
  // Sobre negro o Pino, el Pino no resalta: pasa a Menta. Sobre Menta, el círculo pasa a blanco.
  const enPino = rifador && !oscuro;
  const fondo = enPino ? color.autoridad : enMenta ? color.lienzo : color.energia;
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible={!decorativo}
      accessibilityRole={decorativo ? undefined : "image"}
      accessibilityLabel={decorativo ? undefined : nombre}
      accessibilityElementsHidden={decorativo}
      importantForAccessibility={decorativo ? "no-hide-descendants" : "yes"}
      style={[
        { width: tamano, height: tamano, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: fondo },
        forma,
        style,
      ]}
    >
      {imagen && imagen === lista && imagen !== rota ? null : (
        <Texto
          nivel={NIVEL[tamano]}
          accessibilityRole="none"
          maxFontSizeMultiplier={1.2}
          style={[estiloFamilia(800, "marca"), { color: enPino ? color.energia : color.sobreEnergia }]}
          importantForAccessibility="no"
        >
          {propias ?? iniciales(nombre)}
        </Texto>
      )}
      {imagen && imagen !== rota ? (
        <Image
          source={{ uri: fotoEnAncho(imagen, PixelRatio.getPixelSizeForLayoutSize(tamano)) }}
          style={{ position: "absolute", top: 0, left: 0, width: tamano, height: tamano }}
          accessibilityIgnoresInvertColors
          onLoad={() => setLista(imagen)}
          onError={() => setRota(imagen)}
        />
      ) : null}
    </VistaConEtiqueta>
  );
}
