const fs = require("fs");
const { Resend } = require("resend");

function getClient() {
  if (!process.env.RESEND_API_KEY) {
    throw new Error(
      "Falta RESEND_API_KEY en el entorno. Define la variable en .env (ver .env.example) antes de enviar correos."
    );
  }
  return new Resend(process.env.RESEND_API_KEY);
}

async function sendQuoteEmail(quote, pdfPath) {
  const resend = getClient();
  const pdfBuffer = fs.readFileSync(pdfPath);
  const from = process.env.QUOTE_FROM_EMAIL;
  if (!from) throw new Error("Falta QUOTE_FROM_EMAIL en el entorno (ver .env.example).");

  const itemsLine =
    quote.items.length === 1
      ? `para <strong>${escapeHtml(quote.items[0].description)}</strong>`
      : `para los ${quote.items.length} productos de su carrito de cotización`;

  return resend.emails.send({
    from,
    to: quote.client.email,
    subject: `Cotización N° ${quote.number} — ${quote.company.legalName}`,
    html: `
      <p>Estimado(a) ${escapeHtml(quote.client.contactName || quote.client.name)},</p>
      <p>Adjuntamos la cotización N° ${quote.number} solicitada ${itemsLine}.</p>
      <p>Cualquier consulta, quedamos atentos.</p>
      <p>Saludos,<br/>${escapeHtml(quote.company.salesperson.name)}<br/>${escapeHtml(quote.company.legalName)}</p>
    `,
    attachments: [
      {
        filename: `Cotizacion-${quote.number}.pdf`,
        content: pdfBuffer.toString("base64"),
      },
    ],
  });
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

module.exports = { sendQuoteEmail };
