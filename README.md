# Cotizador automático

Genera cotizaciones en PDF (ítems, descuentos, IVA, datos de pago, código QR y términos) y las envía por correo al cliente.

## Probar

    npm install
    npm run test:quote

El PDF queda en `output/`. Funciona sin configurar nada, con datos ficticios.

Para enviarlo por correo, copia `.env.example` a `.env`, completa `RESEND_API_KEY` y `QUOTE_FROM_EMAIL`, y ejecuta:

    node scripts/test-quote.js --send --to correo@example.com

## Estructura

- `src/`: armado de la cotización, precios, PDF y correo
- `data/catalog.json`: catálogo de ejemplo
- `api/cotizar.js`: función para Vercel (`POST /api/cotizar`); requiere `DATABASE_URL` y las variables de correo

Ejemplo de solicitud:

    {
      "items": [{ "category": "electricidad", "productSlug": "producto-a", "quantity": 2 }],
      "client": { "name": "Cliente SpA", "email": "cliente@example.com" }
    }

## Seguridad

Las claves y los datos bancarios se configuran solo con variables de entorno. `.env` está excluido de git.
