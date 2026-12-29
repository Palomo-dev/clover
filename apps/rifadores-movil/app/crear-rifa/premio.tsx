/** Paso 1 · Lo que se rifa: primero si es un premio o un combo, y después el premio o la lista del combo. */
import { useState } from "react";
import type { BorradorRifa } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { Cargando } from "@/locales";
import { MarcoPaso } from "@/flujos/f5/componentes";
import { PremioUnico } from "@/flujos/f5/PremioUnico";
import { useParametrosF5 } from "@/flujos/f5/variante";
import { ComboLista } from "@/flujos/combo/ComboLista";
import { ComboTipo } from "@/flujos/combo/ComboTipo";

/** Nada escrito todavía: se pregunta si es un premio o un combo. */
const sinPremio = (b: BorradorRifa) => !b.combo && !b.premio.nombre?.trim() && !b.premio.categoria && !b.premio.valor && !b.premio.fotos;

/** Variantes de combo: tipo, combo, combo-vacio, combo-uno, combo-cinco, combo-editar, combo-quitar, combo-agregar, combo-orden. */
export default function Premio() {
  const { variante, foco } = useParametrosF5();
  const { borrador, reglas, tipoElegido } = useBorrador();
  const [pasada, setPasada] = useState(false);
  if (!borrador || !reglas)
    return (
      <MarcoPaso paso="premio">
        <Cargando />
      </MarcoPaso>
    );
  if (variante?.startsWith("combo")) return <ComboLista />;
  // Las demás variantes son del premio único.
  const directo = Boolean(foco) || (Boolean(variante) && variante !== "tipo");
  const preguntar = tipoElegido === false || (tipoElegido === null && !directo && (sinPremio(borrador) || (variante === "tipo" && !pasada)));
  if (preguntar) return <ComboTipo onElegido={() => setPasada(true)} />;
  return borrador.combo ? <ComboLista /> : <PremioUnico />;
}
