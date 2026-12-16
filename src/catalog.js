// Catálogo leído desde data/catalog.json. Para usar una base de datos,
// reemplaza estas dos funciones manteniendo la misma forma de respuesta.
const { categories, products } = require("../data/catalog.json");

async function getCategory(slug) {
  return categories.find((c) => c.slug === slug) || null;
}

async function getProduct(categorySlug, productSlug) {
  return products.find((p) => p.category === categorySlug && p.slug === productSlug) || null;
}

module.exports = { getCategory, getProduct };
