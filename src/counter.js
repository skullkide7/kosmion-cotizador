// Numeración correlativa de cotizaciones, persistida en un archivo local.
// Suficiente mientras la app corre standalone; al integrarla al sitio
// conviene migrar esto a la misma base de datos que use el resto del
// proyecto (para evitar colisiones entre instancias/despliegues).
const fs = require("fs");
const path = require("path");

const COUNTER_FILE = path.join(__dirname, "..", "data", "counter.json");

function readNext() {
  try {
    const raw = fs.readFileSync(COUNTER_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Number.isInteger(parsed.next) ? parsed.next : 1;
  } catch {
    return 1;
  }
}

function nextQuoteNumber() {
  const current = readNext();
  fs.mkdirSync(path.dirname(COUNTER_FILE), { recursive: true });
  fs.writeFileSync(COUNTER_FILE, JSON.stringify({ next: current + 1 }, null, 2));
  return current;
}

module.exports = { nextQuoteNumber };
