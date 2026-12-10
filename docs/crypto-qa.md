# Crypto QA — testnet de $10 MXN

Este flujo valida una transferencia real en testnet sin crear una reserva comercial.

## Aislamiento y seguridad

- Endpoint: `POST /api/qa/crypto`.
- Solo funciona con `CRYPTO_QA_ENABLED=true`, `CRYPTO_QA_TOKEN` configurado y en Vercel Preview o desarrollo local.
- Se bloquea si `NEXT_PUBLIC_CHAIN_MODE=MAINNET` o si el despliegue es Vercel Production.
- Usa una cotización fija de **$10 MXN por operación**, no por persona.
- Solo acepta ETH nativo en Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia u Optimism Sepolia.
- Verifica en el explorador que la transacción llegó a la wallet y cubre el monto cotizado.
- Registra el resultado en `crypto_qa_payments`.
- No llama al endpoint comercial de confirmación y no crea bookings, tickets, conversiones, atribuciones, comisiones ni correos.

## Variables de entorno

Configurar únicamente en el entorno **Preview** de Vercel (no Production):

- `CRYPTO_QA_ENABLED=true`
- `CRYPTO_QA_TOKEN`: secreto aleatorio largo, privado y distinto de cualquier otro token.
- `NEXT_PUBLIC_CHAIN_MODE`: dejar sin valor `MAINNET` (por ejemplo `TESTNET`).

El endpoint usa `CRYPTO_WALLET_EVM` como dirección receptora. Nunca colocar el token QA en una variable `NEXT_PUBLIC_*`, en el navegador, en el repositorio o en una URL.

## Secuencia de prueba

Usa la URL única del deployment Preview de esta rama. No uses el dominio de producción.

1. Crear cotización:

```bash
curl -sS -X POST "https://<PREVIEW-URL>/api/qa/crypto" \
  -H "Authorization: Bearer <CRYPTO_QA_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"action":"quote","network":"BASE"}'
```

2. Enviar desde una wallet compatible la cantidad exacta de ETH indicada por `cryptoAmount`, a `wallet`, en **Base Sepolia**. La cotización vence en 30 minutos. Se necesita ETH de prueba para el pago y para cubrir el gas.

3. Confirmar con el hash real de la transacción:

```bash
curl -sS -X POST "https://<PREVIEW-URL>/api/qa/crypto" \
  -H "Authorization: Bearer <CRYPTO_QA_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"action":"confirm","quoteId":"<QUOTE_ID>","txHash":"0x<TRANSACTION_HASH>"}'
```

4. Consultar el registro QA:

```bash
curl -sS -X POST "https://<PREVIEW-URL>/api/qa/crypto" \
  -H "Authorization: Bearer <CRYPTO_QA_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"action":"status","quoteId":"<QUOTE_ID>"}'
```

## Criterios de aceptación

- La cotización indica exactamente `fiatTotal: 10` y una wallet de testnet.
- Una transacción inexistente, de otra red, a otra wallet, con activo incorrecto o por debajo del importe requerido no se confirma.
- Una transacción real y confirmada se registra con `status: CONFIRMED`.
- Repetir la confirmación del mismo quote devuelve el mismo registro (idempotencia).
- El número de filas nuevas en bookings no cambia; tampoco se emiten tickets ni correos.
- El endpoint devuelve 404 en producción incluso si se intenta invocar directamente.

**No enviar fondos reales.** Esta prueba requiere exclusivamente activos de testnet sin valor monetario. El paso a producción se evaluará por separado, después de aprobar QA y definir un producto comercial real.
