/**
 * Pone en Geist Mono los datos que aparecen dentro de un texto: ids, montos,
 * fechas, horas, porcentajes y números de boleto («Todo número en Mono»).
 */
const DATO =
  /(RF-\d{5}|(?:VD|RP|SN|AP|AS)-\d{5}|BT-\d{7}|RAD-\d{4}-\d{5}|MV-\d{6}|US-\d{6}|CS-\d{4}|IDV-\d{4}-\d{6}|FE-\d{5}|\d{2}\/\d{2}\/\d{4}|\b\d{2}:\d{2}\b|\$ \d{1,3}(?:\.\d{3})*|\d+(?:,\d+)? %|\b\d{4}\b(?= y | o |, serie|$|\.| →))/g;

export function ConMono({ texto }: { texto: string }) {
  const partes = texto.split(DATO);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="cl-mono">
            {p.replace(/ %$/, " %")}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}
