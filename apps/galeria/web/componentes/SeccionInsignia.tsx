"use client";

import {
  Cabecera,
  ElementoLista,
  Garantias,
  InsigniaVerificado,
  Lista,
  Negativo,
  Verificado,
} from "@clover/ui-web";
import { tamanosInsignia } from "@clover/tokens/insignia";
import { C, Escenario, Item, Seccion } from "./Seccion";

const fondos = [
  { nota: "Sobre papel", estilo: { background: "#FFFFFF" } },
  { nota: "Sobre gris 100", estilo: { background: "var(--cl-color-neutro-100)" } },
] as const;

function Tamanos() {
  return (
    <div className="cl-fila" style={{ gap: 24, alignItems: "flex-end" }}>
      {tamanosInsignia.map((t) => (
        <div key={t} className="cl-pila" style={{ gap: 8, alignItems: "center" }}>
          <InsigniaVerificado tamano={t} />
          <span className="cl-pie cl-mono">{t}</span>
        </div>
      ))}
    </div>
  );
}

/** Insignia de rifador verificado: sello ondulado (decisión del usuario del 01/12/2026). */
export function SeccionInsignia() {
  return (
    <Seccion
      id="insignia"
      titulo="Insignia de rifador verificado"
      texto="Sello ondulado en Verde Trébol con el chulo en tinta. Es el único ícono relleno y a dos colores fijos: no hereda el color del texto y se ve igual sobre papel, gris y negativo. Reemplaza al escudo del manual por decisión del usuario del 01/12/2026. A 16 px usa una variante afinada."
      clases={
        <>
          <C>InsigniaVerificado</C> (<C>tamano</C> 16 · 18 · 20 · 24 · 40, <C>decorativo</C>) · <C>Verificado</C> ·{" "}
          <C>Cabecera verificado</C> · <C>ElementoLista verificado</C> · <C>Garantias</C> (fila «rifador»)
        </>
      }
    >
      <Escenario tono="blanco">
        {fondos.map((f) => (
          <Item key={f.nota} nota={f.nota} style={{ ...f.estilo, padding: 24 }}>
            <Tamanos />
          </Item>
        ))}
      </Escenario>
      <Escenario tono="tinta" negativo>
        <Item nota="En negativo">
          <Tamanos />
        </Item>
        <Item nota="Junto al nombre, en negativo">
          <Negativo>
            <div className="cl-fila" style={{ gap: 8, alignItems: "center" }}>
              <span className="cl-cuerpo-fuerte">Motos del Valle S.A.S.</span>
              <Verificado soloIcono />
            </div>
          </Negativo>
        </Item>
      </Escenario>
      <Escenario>
        <Item nota="Con texto (decorativa)">
          <div className="cl-pila">
            <Verificado etiqueta="Rifador verificado" />
            <Verificado />
          </div>
        </Item>
        <Item nota="Cabecera del chat" movil>
          <Cabecera titulo="Motos del Valle S.A.S." subtitulo="Rifador verificado" verificado alVolver={() => undefined} />
        </Item>
        <Item nota="Lista de mensajes" movil>
          <Lista>
            <ElementoLista titulo="Motos del Valle S.A.S." detalle="¿Ya tienes tus números?" verificado href="#insignia" />
            <ElementoLista titulo="Laura Restrepo" detalle="Gracias, ya pagué" href="#insignia" />
          </Lista>
        </Item>
        <Item nota="Garantías: solo cambia la fila del rifador" movil>
          <Garantias
            items={[
              { clave: "rifador", titulo: "Rifador verificado", detalle: "Motos del Valle S.A.S. · identidad y RUT", icono: "verificado" },
              { clave: "premio", titulo: "Premio verificado", detalle: "Factura a su nombre · nuevo", icono: "premio" },
              { clave: "autorizacion", titulo: "Autorización", detalle: "Res. 0000 de 2026", icono: "autorizacion" },
            ]}
          />
        </Item>
        <Item nota="Perfil público · «Lo pone Clover»" movil>
          <div className="cl-fila" style={{ gap: 12, alignItems: "center" }}>
            <InsigniaVerificado tamano={24} decorativo />
            <span className="cl-cuerpo-fuerte">Insignia de rifador verificado</span>
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}
