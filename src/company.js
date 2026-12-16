// Datos de la empresa que aparecen en cada cotización. Se leen desde
// variables de entorno (ver .env.example). Los valores por defecto son
// FICTICIOS: nunca escribas aquí datos bancarios ni claves reales.
const path = require("path");
const env = (name, fallback) => process.env[name] || fallback;

module.exports = {
  legalName: env("COMPANY_LEGAL_NAME", "EMPRESA DE EJEMPLO SpA"),
  rut: env("COMPANY_RUT", "11.111.111-1"),
  giro: env("COMPANY_GIRO", "Comercialización de productos industriales"),
  phone: env("COMPANY_PHONE", "+56 9 0000 0000"),
  email: env("COMPANY_EMAIL", "contacto@example.com"),
  website: env("COMPANY_WEBSITE", "https://example.com"),
  // Opcional: si no existe, el PDF se genera sin logo.
  logoPath: path.resolve(__dirname, "..", env("COMPANY_LOGO_PATH", "assets/logo.png")),

  bank: {
    main: {
      label: "Cuenta principal",
      bankName: env("BANK_NAME", "Banco de Ejemplo"),
      accountType: env("BANK_ACCOUNT_TYPE", "Cta. Corriente CLP"),
      accountNumber: env("BANK_ACCOUNT_NUMBER", "000000000000"),
    },
  },

  salesperson: {
    name: env("SALES_NAME", "Nombre Vendedor"),
    email: env("SALES_EMAIL", "ventas@example.com"),
    phone: env("SALES_PHONE", "+56 9 0000 0000"),
  },

  defaultTerms: {
    packaging: "Caja",
    paymentConditions: "50% al iniciar y 50% antes de la entrega",
    deliveryTime: "Según ficha del producto",
    deliveryTerms: "Despacho a domicilio o retiro en bodega",
    additionalConditions: "Entrega según indicación del cliente",
    warranty: "30 días contra defectos de fabricación",
    validityDays: 30,
  },

  ivaRate: 0.19,
};
