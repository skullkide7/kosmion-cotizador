// Función serverless (Vercel, runtime Node.js) que conecta los botones
// "Recibir cotización" del sitio con el cotizador: arma la
// cotización desde el catálogo, genera el PDF y lo envía por correo.
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const { buildQuote, ProductNotFoundError, InvalidClientError, MAX_ITEMS } = require("../src/quote.js");
const { renderQuotePdf } = require("../src/pdf.js");
const { sendQuoteEmail } = require("../src/email.js");
const { nextQuoteNumberDb } = require("../src/counter-db.js");
const { checkAndRecord, RateLimitError } = require("../src/rate-limit.js");

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) {
    return fwd.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_QUANTITY = 1000;
const MAX_STRING = 300;

function clean(value) {
  return typeof value === "string" ? value.trim().slice(0, MAX_STRING) : "";
}

function validatePayload(body) {
  if (!body || typeof body !== "object") {
    throw new InvalidClientError("Cuerpo de solicitud inválido.");
  }
  const { items, client, licitacion } = body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new InvalidClientError("Debes incluir al menos un producto.");
  }
  if (items.length > MAX_ITEMS) {
    throw new InvalidClientError(`No se pueden cotizar más de ${MAX_ITEMS} productos a la vez.`);
  }

  const cleanItems = items.map((it) => {
    const category = clean(it.category);
    const productSlug = clean(it.productSlug);
    const quantity = Number(it.quantity) || 1;
    if (!category || !productSlug) {
      throw new InvalidClientError("Cada producto necesita categoría y slug.");
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
      throw new InvalidClientError(`La cantidad debe ser un número entre 1 y ${MAX_QUANTITY}.`);
    }
    return { category, productSlug, quantity: Math.floor(quantity) };
  });

  if (!client || typeof client !== "object") {
    throw new InvalidClientError("Faltan los datos del cliente.");
  }
  const email = clean(client.email).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw new InvalidClientError("El email del cliente no es válido.");
  }

  const cleanClient = {
    name: clean(client.name) || email,
    email,
    phone: clean(client.phone),
    rut: clean(client.rut),
    contactName: clean(client.contactName),
  };

  return { items: cleanItems, client: cleanClient, licitacion: clean(licitacion) };
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Método no permitido." });
    return;
  }

  let pdfPath = null;
  try {
    const { items, client, licitacion } = validatePayload(req.body);
    await checkAndRecord(getClientIp(req));

    const number = await nextQuoteNumberDb();
    const quote = await buildQuote({ items, client, licitacion, overrides: { number } });

    pdfPath = path.join("/tmp", `cotizacion-${number}-${crypto.randomUUID()}.pdf`);
    await renderQuotePdf(quote, pdfPath);
    await sendQuoteEmail(quote, pdfPath);

    res.status(200).json({ ok: true, number: quote.number });
  } catch (err) {
    if (err instanceof RateLimitError) {
      res.status(429).json({ ok: false, error: err.message });
    } else if (err instanceof InvalidClientError || err instanceof ProductNotFoundError) {
      res.status(400).json({ ok: false, error: err.message });
    } else {
      console.error("Error en /api/cotizar:", err);
      res.status(500).json({ ok: false, error: "No pudimos generar la cotización. Intenta nuevamente en unos minutos." });
    }
  } finally {
    if (pdfPath) {
      fs.unlink(pdfPath, () => {});
    }
  }
};
