/**
 * Datos que C15 muestra de un boleto anulado (Resultado C). Vienen de `repo.verificarBoleto`
 * (`boleto.estado: "anulado"` y `anulacion`).
 */
export interface BoletoAnulado {
  rifaId: string;
  numero: string;
  anuladoEl: string;
  motivo: string;
}
