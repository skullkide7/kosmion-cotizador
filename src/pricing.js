function buildLineItem({ code, description, quantity, unitPrice, discount = 0 }) {
  const totalNeto = quantity * unitPrice - discount;
  return { code, description, quantity, unitPrice, discount, totalNeto };
}

function computeTotals(items, ivaRate) {
  const totalNeto = items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
  const totalDescuento = items.reduce((sum, it) => sum + (it.discount || 0), 0);
  const totalNetoDesc = totalNeto - totalDescuento;
  const iva = Math.round(totalNetoDesc * ivaRate);
  const totalConIva = totalNetoDesc + iva;
  return { totalNeto, totalDescuento, totalNetoDesc, iva, totalConIva };
}

module.exports = { buildLineItem, computeTotals };
