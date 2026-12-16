// Protección anti-spam para /api/cotizar, usando la misma Postgres
// (Neon) ya provisionada — sin agregar otro servicio solo para esto.
//
// Dos capas:
//  1. Por IP: mínimo 2s entre solicitudes, y máx. 10 cada 10 minutos.
//     Bloquea ráfagas automatizadas sin afectar a una persona real
//     llenando el formulario.
//  2. Tope global diario: 90 cotizaciones/día — deja margen bajo el
//     límite gratuito de Resend (100 emails/día) para no exceder la
//     cuota ni arriesgar costos inesperados.
const { neon } = require("@neondatabase/serverless");

const MIN_INTERVAL_MS = 2000;
const WINDOW_MS = 10 * 60 * 1000;
const WINDOW_MAX = 10;
const DAILY_CAP = 90;

class RateLimitError extends Error {}

let sql = null;
function getSql() {
  if (!sql) {
    if (!process.env.DATABASE_URL) {
      throw new Error("Falta DATABASE_URL para el control de spam.");
    }
    sql = neon(process.env.DATABASE_URL);
  }
  return sql;
}

async function ensureTables(db) {
  await db`CREATE TABLE IF NOT EXISTS quote_rate_ip (
    ip TEXT PRIMARY KEY,
    last_at TIMESTAMPTZ NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    window_count INT NOT NULL
  )`;
  await db`CREATE TABLE IF NOT EXISTS quote_daily_cap (
    day DATE PRIMARY KEY,
    count INT NOT NULL
  )`;
}

async function checkAndRecord(ip) {
  const db = getSql();
  await ensureTables(db);
  const now = new Date();

  // --- 1) Límite por IP ---
  const rows = await db`SELECT last_at, window_start, window_count FROM quote_rate_ip WHERE ip = ${ip}`;

  if (rows.length > 0) {
    const row = rows[0];
    const lastAt = new Date(row.last_at).getTime();
    if (now.getTime() - lastAt < MIN_INTERVAL_MS) {
      throw new RateLimitError("Estás enviando solicitudes muy rápido. Espera un momento e inténtalo de nuevo.");
    }

    const windowStart = new Date(row.window_start).getTime();
    const withinWindow = now.getTime() - windowStart < WINDOW_MS;
    const nextCount = withinWindow ? row.window_count + 1 : 1;

    if (withinWindow && nextCount > WINDOW_MAX) {
      throw new RateLimitError("Demasiadas solicitudes de cotización en poco tiempo. Espera unos minutos e inténtalo de nuevo.");
    }

    await db`
      UPDATE quote_rate_ip
      SET last_at = ${now}, window_start = ${withinWindow ? row.window_start : now}, window_count = ${nextCount}
      WHERE ip = ${ip}
    `;
  } else {
    await db`INSERT INTO quote_rate_ip (ip, last_at, window_start, window_count) VALUES (${ip}, ${now}, ${now}, 1)`;
  }

  // --- 2) Tope global diario (solo si pasó el límite por IP) ---
  const today = now.toISOString().slice(0, 10);
  await db`INSERT INTO quote_daily_cap (day, count) VALUES (${today}, 0) ON CONFLICT (day) DO NOTHING`;
  const dailyRows = await db`
    UPDATE quote_daily_cap SET count = count + 1
    WHERE day = ${today} AND count < ${DAILY_CAP}
    RETURNING count
  `;
  if (dailyRows.length === 0) {
    throw new RateLimitError(
      "Alcanzamos el límite de cotizaciones por hoy. Intenta nuevamente mañana."
    );
  }
}

module.exports = { checkAndRecord, RateLimitError, MIN_INTERVAL_MS, WINDOW_MS, WINDOW_MAX, DAILY_CAP };
