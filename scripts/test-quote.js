// Prueba end-to-end: genera una cotización de ejemplo (Producto A,
// categoría electricidad) y, opcionalmente, la envía por correo.
//
// Uso:
//   npm run test:quote                        -> solo genera el PDF
//   node scripts/test-quote.js --send --to correo@dominio.cl
require("dotenv").config();
const path = require("path");
const { buildQuoteForProduct } = require("../src/quote.js");
const { renderQuotePdf } = require("../src/pdf.js");
const { sendQuoteEmail } = require("../src/email.js");

async function main() {
  const args = process.argv.slice(2);
  const send = args.includes("--send");
  const toArgIndex = args.indexOf("--to");
  const toEmail = toArgIndex !== -1 ? args[toArgIndex + 1] : null;

  const categoryArgIndex = args.indexOf("--category");
  const category = categoryArgIndex !== -1 ? args[categoryArgIndex + 1] : "electricidad";
  const productArgIndex = args.indexOf("--product");
  const productSlug = productArgIndex !== -1 ? args[productArgIndex + 1] : "producto-a";

  const quote = await buildQuoteForProduct({
    category,
    productSlug,
    quantity: 2,
    client: {
      name: "Cliente de Prueba SpA",
      rut: "76.111.222-3",
      address: "Av. Siempre Viva 123, Of. 4",
      city: "Santiago",
      phone: "+56 9 1234 5678",
      email: toEmail || "test@example.com",
      contactName: "Juan Pérez",
    },
  });

  const outPath = path.join(__dirname, "..", "output", `cotizacion-${quote.number}.pdf`);
  await renderQuotePdf(quote, outPath);
  console.log(`PDF generado: ${outPath}`);
  console.log(
    `Cotización N° ${quote.number} — Producto: ${quote.items[0].description} — Total: $${quote.totals.totalConIva.toLocaleString("es-CL")}`
  );

  if (send) {
    if (!toEmail) {
      console.log("Para enviar de verdad, agrega --to correo@dominio.cl además de --send.");
      return;
    }
    const result = await sendQuoteEmail(quote, outPath);
    console.log("Email enviado:", JSON.stringify(result));
  }
}

main().catch((err) => {
  console.error("Error generando la cotización:", err.message);
  process.exit(1);
});
