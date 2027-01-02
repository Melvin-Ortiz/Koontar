// El impuesto a cheques y transferencias, como lo imprimen los bancos: "COBRO 0.20%",
// "Reten.ley 288-04 .15% DGII". Era 0.15 % hasta el 2 de julio de 2026 y es 0.20 % desde el 3
// (Ley 30-26, art. 40); los estados viejos siguen trayendo el 0.15.

/** Antes de la tasa no puede haber otro número: "3.15" o "10.20" son montos, no la tasa. */
const TASA = String.raw`(?:^|[^\d.,])0?[.,](?:15|20?)0? ?%|(?:^|[^\d.,])0?[.,]15(?!\d)`;
/** Sin el signo de por ciento, ".20" solo vale junto a una palabra del impuesto. */
const SIN_SIGNO = String.raw`(?:\bimp|cobro|transf|\bley\b|dgii|reten)[a-z .:-]{0,14}[^\d.,]0?[.,]20(?!\d)`;

export const RE_IMPUESTO_TRANSFERENCIA = new RegExp(`${TASA}|${SIN_SIGNO}`);
