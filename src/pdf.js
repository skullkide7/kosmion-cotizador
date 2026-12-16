// Genera el PDF de una cotización.
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");

const CLP_FMT = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const clp = (n) => "$ " + CLP_FMT.format(Math.round(n));
const DATE_FMT = new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });

const INK = "#0b0b14";
const BODY = "#3f3f46";
const BRAND = "#3a06c9";
const BORDER = "#d8d5e0";
const SOFT_BG = "#f4f1fb";

const PAGE_MARGIN = 40;

function drawTableRow(doc, x, y, columns, values, { bold = false, fill = null, align = null } = {}) {
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);

  // Alto dinámico: si la descripción (u otra celda) ocupa más de una
  // línea —p. ej. con "— Entrega: X días" en cotizaciones de varios
  // productos—, la fila crece en vez de que el texto se desborde
  // sobre la fila de abajo.
  let rowHeight = 20;
  columns.forEach((col, i) => {
    const text = values[i] == null ? "" : String(values[i]);
    const h = doc.heightOfString(text, { width: col.width - 8 });
    rowHeight = Math.max(rowHeight, h + 10);
  });

  let cx = x;
  columns.forEach((col, i) => {
    if (fill) {
      doc.rect(cx, y, col.width, rowHeight).fill(fill);
    }
    doc.fillColor(INK);
    doc.rect(cx, y, col.width, rowHeight).strokeColor(BORDER).lineWidth(0.5).stroke();
    const text = values[i] == null ? "" : String(values[i]);
    doc.text(text, cx + 4, y + 6, {
      width: col.width - 8,
      align: align ? align[i] || "left" : col.align || "left",
    });
    cx += col.width;
  });
  return y + rowHeight;
}

async function renderQuotePdf(quote, outputPath) {
  const { company, client, items, totals, notes } = quote;

  const doc = new PDFDocument({ size: "LETTER", margin: PAGE_MARGIN });
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const stream = fs.createWriteStream(outputPath);
  doc.pipe(stream);

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - PAGE_MARGIN * 2;

  function drawHeader() {
    doc.font("Helvetica-Bold").fontSize(24).fillColor(INK).text("COTIZACIÓN", PAGE_MARGIN, 40);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(BODY)
      .text(`N° ${quote.number}`, PAGE_MARGIN, 70)
      .text(`Ref. Licitación: ${quote.licitacion || ""}`, PAGE_MARGIN, 83);

    // Logo (top right) — solo el isotipo, sin el subtítulo/tagline.
    try {
      doc.image(company.logoPath, pageWidth - PAGE_MARGIN - 130, 44, { width: 130 });
    } catch {
      // Logo no disponible: se omite sin romper el documento.
    }

    doc
      .moveTo(PAGE_MARGIN, 105)
      .lineTo(pageWidth - PAGE_MARGIN, 105)
      .strokeColor(BORDER)
      .lineWidth(1)
      .stroke();
  }

  drawHeader();

  // --- QR: enlaza directo al producto cotizado en el sitio ---
  try {
    const qrDataUrl = await QRCode.toDataURL(quote.productUrl, { margin: 0, width: 200 });
    const qrBuffer = Buffer.from(qrDataUrl.split(",")[1], "base64");
    doc.image(qrBuffer, pageWidth - PAGE_MARGIN - 64, 112, { width: 64 });
  } catch {
    // Si falla la generación del QR, seguimos sin bloquear el PDF.
  }

  // --- Datos del cliente (empresa, RUT, teléfono, correo, contacto) ---
  let y = 120;
  doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(client.name, PAGE_MARGIN, y);
  y += 14;
  doc.font("Helvetica").fontSize(9).fillColor(BODY);
  [`Rut. ${client.rut || "-"}`, `Tel. ${client.phone || "-"}`, `Email. ${client.email}`, client.contactName || ""].forEach((line) => {
    doc.text(line, PAGE_MARGIN, y);
    y += 13;
  });
  y += 10;

  // --- Tabla de ítems ---
  const columns = [
    { key: "item", width: 26, align: "center" },
    { key: "cod", width: 78 },
    { key: "cant", width: 34, align: "center" },
    { key: "desc", width: contentWidth - (26 + 78 + 34 + 70 + 60 + 80) },
    { key: "unit", width: 70, align: "right" },
    { key: "desc_pct", width: 60, align: "right" },
    { key: "total", width: 80, align: "right" },
  ];

  const tableHeaderValues = ["item", "COD.", "CANT.", "DESCRIPCIÓN", "P. UNITARIO", "DESC.", "TOTAL NETO"];
  y = drawTableRow(doc, PAGE_MARGIN, y, columns, tableHeaderValues, { bold: true, fill: SOFT_BG });

  items.forEach((item, i) => {
    // Resguardo: si el carrito trae muchos ítems, salta de página antes de
    // chocar con el pie (totales/notas/banco), repitiendo encabezado y tabla.
    if (y + 20 > doc.page.height - PAGE_MARGIN - 220) {
      doc.addPage();
      drawHeader();
      y = 120;
      y = drawTableRow(doc, PAGE_MARGIN, y, columns, tableHeaderValues, { bold: true, fill: SOFT_BG });
    }
    y = drawTableRow(doc, PAGE_MARGIN, y, columns, [
      i + 1,
      item.code,
      item.quantity,
      item.description,
      clp(item.unitPrice),
      item.discount ? clp(item.discount) : "$ -",
      clp(item.totalNeto),
    ]);
  });

  y += 14;

  // --- Totales ---
  const totalsX = pageWidth - PAGE_MARGIN - 220;
  function totalLine(label, value, { bold = false } = {}) {
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(9.5)
      .fillColor(INK)
      .text(label, totalsX, y, { width: 130, align: "left" })
      .text(value, totalsX + 130, y, { width: 90, align: "right" });
    y += 15;
  }
  totalLine("TOTAL NETO", clp(totals.totalNeto));
  totalLine("DESCUENTO", totals.totalDescuento ? `- ${clp(totals.totalDescuento)}` : "- $ -");
  totalLine("TOTAL NETO DESC.", clp(totals.totalNetoDesc), { bold: true });
  totalLine("IVA (19%)", clp(totals.iva));
  totalLine("TOTAL IVA INCLUIDO", clp(totals.totalConIva), { bold: true });

  y += 12;

  // --- Notas de cotización ---
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text("NOTAS COTIZACIÓN:", PAGE_MARGIN, y);
  y += 16;
  const noteLines = [
    ["Formato de embalaje", notes.packaging],
    ["Condiciones de Pago", notes.paymentConditions],
    ["Tiempo de Entrega", notes.deliveryTime],
    ["Términos de Entrega", notes.deliveryTerms],
    ["Condiciones adicionales", notes.additionalConditions],
    ["Garantía", notes.warranty],
    ["Validez de la oferta", `${notes.validityDays} días`],
  ];
  doc.font("Helvetica").fontSize(9).fillColor(BODY);
  noteLines.forEach(([label, value], i) => {
    doc.text(`${i + 1}. ${label}: ${value}`, PAGE_MARGIN, y, { width: contentWidth });
    y += 13;
  });

  y += 10;

  // --- Información bancaria (empresa + hasta 3 cuentas en columnas) ---
  const bankBoxY = y;
  const pad = 10;
  const colCompanyW = 210;
  const accounts = [company.bank.main, company.bank.secondary, company.bank.usd].filter(Boolean);
  const colAccW = (contentWidth - colCompanyW) / Math.max(accounts.length, 1);

  doc.font("Helvetica").fontSize(7.5);
  const giroHeight = doc.heightOfString(`Giro: ${company.giro}`, { width: colCompanyW - pad });
  const bankBoxHeight = Math.max(95, 46 + giroHeight);

  doc.rect(PAGE_MARGIN, bankBoxY, contentWidth, bankBoxHeight).fillColor(INK).fill();
  doc.fillColor("#fff").font("Helvetica-Bold").fontSize(8.5).text("INFORMACIÓN BANCARIA", PAGE_MARGIN + pad, bankBoxY + 8);

  const companyX = PAGE_MARGIN + pad;
  doc.font("Helvetica-Bold").fontSize(8).text(company.legalName, companyX, bankBoxY + 24, { width: colCompanyW - pad });
  doc.font("Helvetica").fontSize(7.5).text(`Giro: ${company.giro}`, companyX, doc.y + 2, { width: colCompanyW - pad });
  doc.text(`RUT: ${company.rut}`, companyX, doc.y + 2, { width: colCompanyW - pad });
  doc.text(company.email, companyX, doc.y + 2, { width: colCompanyW - pad });

  accounts.forEach((acc, i) => {
    const x = companyX + colCompanyW + i * colAccW;
    doc.font("Helvetica-Bold").fontSize(8).text(acc.label, x, bankBoxY + 24, { width: colAccW - pad });
    doc.font("Helvetica").fontSize(7.5).text(acc.bankName, x, bankBoxY + 36, { width: colAccW - pad });
    doc.text(acc.accountType, x, doc.y + 1, { width: colAccW - pad });
    doc.text(`N° ${acc.accountNumber}`, x, doc.y + 1, { width: colAccW - pad });
    if (acc.note) doc.text(acc.note, x, doc.y + 1, { width: colAccW - pad });
  });

  y = bankBoxY + bankBoxHeight + 16;

  // --- Vendedor ---
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(9).text(company.salesperson.name, PAGE_MARGIN, y);
  y += 12;
  doc.font("Helvetica").fontSize(8.5).fillColor(BODY).text(company.salesperson.email, PAGE_MARGIN, y);
  y += 12;
  doc.text(`Cel. ${company.salesperson.phone}`, PAGE_MARGIN, y);

  // --- Página 2: Términos y condiciones ---
  doc.addPage();
  drawHeader();
  let ty = 125;
  doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text("Términos y Condiciones de Cotización y Venta", PAGE_MARGIN, ty);
  ty += 22;
  doc.font("Helvetica").fontSize(8.5).fillColor(BODY);
  TERMS.forEach(([title, body]) => {
    doc.font("Helvetica-Bold").text(title, PAGE_MARGIN, ty, { width: contentWidth });
    ty = doc.y + 2;
    doc.font("Helvetica").text(body, PAGE_MARGIN, ty, { width: contentWidth, align: "justify" });
    ty = doc.y + 8;
    if (ty > doc.page.height - PAGE_MARGIN - 40) {
      doc.addPage();
      drawHeader();
      ty = 125;
    }
  });

  // --- Página final: carta de cierre + datos para pagar el anticipo ---
  doc.addPage();
  let cy = 110;

  doc.font("Helvetica-BoldOblique").fontSize(10.5).fillColor(INK).text("Estimado cliente,", PAGE_MARGIN, cy);
  cy = doc.y + 20;

  doc.font("Helvetica").fontSize(9.5).fillColor(BODY);
  doc.text(
    `De aceptar las condiciones de la cotización, favor realizar el pago del anticipo acordado (${notes.paymentConditions}) a la cuenta de banco:`,
    PAGE_MARGIN,
    cy,
    { width: contentWidth }
  );
  cy = doc.y + 14;

  const mainAccount = company.bank.main;
  const bankLines = [
    company.legalName,
    `Rut: ${company.rut}`,
    mainAccount.bankName,
    `${mainAccount.accountType}: ${mainAccount.accountNumber}`,
    company.email,
  ];
  doc.font("Helvetica").fontSize(9.5).fillColor(INK);
  bankLines.forEach((line) => {
    doc.text(`- ${line}`, PAGE_MARGIN, cy, { width: contentWidth });
    cy = doc.y + 3;
  });
  cy += 16;

  doc.font("Helvetica").fontSize(9.5).fillColor(BODY);
  doc.text(
    "Aceptada por su empresa la cotización y los términos que anteceden, y con el solo depósito se entenderá que las partes suscriben en forma automática el contrato de servicios señalado precedentemente, de acuerdo a las cláusulas y condiciones detalladas anteriormente, y que ambas partes declaran suscribir y aceptar expresamente.",
    PAGE_MARGIN,
    cy,
    { width: contentWidth, align: "justify" }
  );
  cy = doc.y + 14;

  doc.text("En espera de que nuestra propuesta sea de su conveniencia, quedamos atentos a sus comentarios.", PAGE_MARGIN, cy, {
    width: contentWidth,
  });
  cy = doc.y + 14;

  doc.text("Sin otro particular, saluda muy cordialmente a usted.", PAGE_MARGIN, cy, { width: contentWidth });
  cy = doc.y + 60;

  const sigWidth = 220;
  const sigX = pageWidth - PAGE_MARGIN - sigWidth;
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text(company.salesperson.name, sigX, cy, { width: sigWidth, align: "center" });
  cy = doc.y + 2;
  doc.font("Helvetica").fontSize(9).fillColor(BRAND).text(company.salesperson.email, sigX, cy, { width: sigWidth, align: "center" });
  cy = doc.y + 2;
  doc.fillColor(INK).text(`C: ${company.salesperson.phone}`, sigX, cy, { width: sigWidth, align: "center" });
  cy = doc.y + 2;
  doc.fillColor(BRAND).text(company.website, sigX, cy, { width: sigWidth, align: "center" });
  cy = doc.y + 24;

  try {
    doc.image(company.logoPath, sigX + (sigWidth - 130) / 2, cy, { width: 130 });
  } catch {
    // Logo no disponible: se omite sin romper el documento.
  }

  doc.end();
  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

// Términos de ejemplo: hazlos revisar por un abogado antes de usarlos.
const TERMS = [
  [
    "1. Aceptación y prioridad documental",
    "La aceptación de estos T&C ocurre por cualquiera de: (i) emisión de OC, (ii) pago de anticipo o (iii) recepción de bienes. Salvo pacto escrito distinto, prevalecen esta cotización y estos T&C sobre condiciones de la OC del Cliente. En compras públicas regidas por Ley 19.886 y su reglamento, prevalecen las Bases; estos T&C aplican supletoriamente.",
  ],
  [
    "2. Validez, precios e impuestos",
    "La oferta es válida por el plazo indicado en la cotización. Precios netos en CLP, más IVA (19%) y otros tributos aplicables.",
  ],
  [
    "3. Modalidades de entrega",
    "Entrega según plazo indicado en la cotización, una vez cumplidas las condiciones de pago acordadas.",
  ],
  [
    "4. Retrasos logísticos y fuerza mayor",
    "Retrasos por causas no imputables al Vendedor (transportistas, huelgas, eventos climáticos, casos fortuitos o de fuerza mayor) no generan multas ni indemnizaciones, y habilitan la reprogramación razonable de plazos.",
  ],
  [
    "5. Pagos y mora",
    "Condiciones de pago según cotización. La mora se devenga de pleno derecho con interés máximo convencional y gastos de cobranza. La falta de pago habilita a suspender entregas pendientes.",
  ],
  [
    "6. Cancelación por incumplimiento del Cliente",
    "El Vendedor podrá cancelar la orden de compra si el Cliente no paga el anticipo convenido o no proporciona la documentación necesaria para la entrega.",
  ],
  [
    "7. Propiedad y riesgo",
    "La propiedad se transfiere con el pago íntegro; el riesgo de pérdida o daño se transfiere con la entrega al transportista o al Cliente, según corresponda.",
  ],
  [
    "8. Inspección, conformidad y devoluciones",
    "El Cliente debe inspeccionar al recibir y notificar faltas o daños dentro de 5 días hábiles. No se aceptan devoluciones sin autorización escrita y RMA.",
  ],
  [
    "9. Garantía comercial",
    "Salvo que se indique otro plazo en la cotización, garantía según lo indicado en notas de cotización por defecto de fabricación. No cubre uso indebido, instalación incorrecta ni desgaste normal.",
  ],
  [
    "10. Especificaciones y cambios",
    "Las especificaciones técnicas y certificaciones serán las indicadas en la cotización/ficha del producto. El Vendedor podrá proponer equivalencias técnicas; cualquier sustitución requiere aprobación previa del Cliente.",
  ],
  [
    "11. Limitación de responsabilidad",
    "La responsabilidad total del Vendedor por cualquier reclamo no excederá el monto efectivamente pagado por los bienes que dieron origen al reclamo. En ningún caso responde por lucro cesante ni daños indirectos.",
  ],
  [
    "12. Cumplimiento legal",
    "Las partes declaran cumplir con la normativa chilena aplicable. En ventas B2B no aplica la Ley 19.496. Para compras públicas rige la Ley 19.886 en lo pertinente.",
  ],
  [
    "13. Ley aplicable y resolución de controversias",
    "Se aplica la ley chilena. Cualquier disputa se somete, a elección del Vendedor, a (i) arbitraje en CAM Santiago conforme a su Reglamento, o (ii) a los Tribunales Ordinarios de Justicia del domicilio del Vendedor.",
  ],
];

module.exports = { renderQuotePdf };
