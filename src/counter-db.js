// Numeración de cotizaciones para producción (API serverless en Vercel).
// El archivo local (counter.js) no sirve ahí: el sistema de archivos de
// una función serverless es efímero y no persiste entre invocaciones.
// Usa la misma base de datos Postgres (Neon) ya provisionada para el
// proyecto, con un UPDATE atómico para evitar números repetidos si
// llegan cotizaciones en paralelo.
const { neon } = require("@neondatabase/serverless");

let sql = null;
function getSql() {
  if (!sql) {
    if (!process.env.DATABASE_URL) {
      throw new Error("Falta DATABASE_URL: no se puede numerar la cotización en producción.");
    }
    sql = neon(process.env.DATABASE_URL);
  }
  return sql;
}

async function nextQuoteNumberDb() {
  const db = getSql();
  await db`CREATE TABLE IF NOT EXISTS quote_counter (id INT PRIMARY KEY, next INT NOT NULL)`;
  await db`INSERT INTO quote_counter (id, next) VALUES (1, 1) ON CONFLICT (id) DO NOTHING`;
  const rows = await db`UPDATE quote_counter SET next = next + 1 WHERE id = 1 RETURNING next - 1 AS current`;
  return rows[0].current;
}

module.exports = { nextQuoteNumberDb };
