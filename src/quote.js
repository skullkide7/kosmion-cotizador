// Arma el objeto "cotización" a partir de uno o varios productos del
// catálogo (ver catalog.js). Si un
// producto fue eliminado o renombrado, esto falla con un error claro
// en vez de cotizar algo inexistente o desincronizado.
const { getProduct, getCategory } = require("./catalog.js");
const company = require("./company.js");
const { buildLineItem, computeTotals } = require("./pricing.js");
const { nextQuoteNumber } = require("./counter.js");

class ProductNotFoundError extends Error {}
class InvalidClientError extends Error {}

const MAX_ITEMS = 50; // resguardo básico contra payloads abusivos

// items: [{ category, productSlug, quantity, discount }]
async function buildQuote({ items, client, licitacion = "", overrides = {} }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new InvalidClientError("La cotización necesita al menos un producto.");
  }
  if (items.length > MAX_ITEMS) {
    throw new InvalidClientError(`No se pueden cotizar más de ${MAX_ITEMS} productos a la vez.`);
  }
  if (!client || !client.email) {
    throw new InvalidClientError("Falta el email del cliente: no se puede enviar la cotización sin un destinatario.");
  }

  const multi = items.length > 1;

  const lineItems = [];
  for (const { category, productSlug, quantity = 1, discount = 0 } of items) {
    const product = await getProduct(category, productSlug);
    if (!product) {
      throw new ProductNotFoundError(
        `No existe un producto "${productSlug}" en la categoría "${category}". ` +
          `Puede haber sido eliminado o movido en el catálogo.`
      );
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new InvalidClientError(`La cantidad cotizada para "${product.title}" debe ser un número mayor a 0.`);
    }

    const meta = await getCategory(category);
    // Con más de un producto, el tiempo de entrega de cada uno se detalla
    // en su propia línea (pueden ser distintos entre sí).
    const deliverySuffix = multi ? ` — Entrega: ${product.delivery_time}` : "";
    const lineItem = buildLineItem({
      code: product.code,
      description: `${product.title} (${meta ? meta.label : category})${deliverySuffix}`,
      quantity,
      unitPrice: product.price,
      discount,
    });
    lineItems.push({ ...lineItem, product, category, productSlug });
  }

  const totals = computeTotals(lineItems, company.ivaRate);
  const number = overrides.number != null ? overrides.number : nextQuoteNumber();

  const deliveryTimes = [...new Set(lineItems.map((it) => it.product.delivery_time))];
  const deliveryTimeNote = multi ? (deliveryTimes.length === 1 ? deliveryTimes[0] : "Ver detalle por producto, arriba") : deliveryTimes[0];

  return {
    number,
    date: overrides.date || new Date(),
    licitacion,
    client,
    items: lineItems,
    totals,
    notes: {
      ...company.defaultTerms,
      deliveryTime: deliveryTimeNote || company.defaultTerms.deliveryTime,
      ...(overrides.notes || {}),
    },
    company,
    products: lineItems.map((it) => it.product),
    productUrl: multi ? company.website : `${company.website}/${items[0].category}/${items[0].productSlug}`,
  };
}

// Atajo para cotizar un único producto (usado por el botón "Recibir
// cotización" en la ficha de producto, y por el script de prueba local).
async function buildQuoteForProduct({ category, productSlug, quantity = 1, discount = 0, client, licitacion, overrides }) {
  return buildQuote({ items: [{ category, productSlug, quantity, discount }], client, licitacion, overrides });
}

module.exports = { buildQuote, buildQuoteForProduct, ProductNotFoundError, InvalidClientError, MAX_ITEMS };
