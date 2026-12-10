# Flujo aislado de pagos cripto QA

## Alcance y aislamiento

- Endpoint: `POST /api/qa/crypto`.
- Solo EVM testnets: Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia y Optimism Sepolia.
- Activos: ETH y USDC nativos de cada testnet.
- Importe fijo: **$10 MXN por cotización**, sin importar personas o carrito.
- Los resultados se guardan únicamente en `qa_crypto_payments`.
- No crea reservas, tickets, conversiones, comisiones, eventos de partner ni notificaciones.
- No acepta hashes mock; la confirmación usa la verificación on-chain del servidor.

## Activación exclusiva en el entorno QA

Configurar únicamente en el proyecto/entorno QA de Vercel:

- `CRYPTO_QA_ENABLED=true`
- `CRYPTO_CHAIN_MODE=TESTNET`
- Vercel debe desplegarlo como **Preview** (`VERCEL_ENV=preview`), condición que el endpoint también valida automáticamente.
- `CRYPTO_WALLET_EVM`: wallet controlada por Calpulli, compatible con las cuatro testnets.

No configurar `CRYPTO_QA_ENABLED` en Production. El endpoint exige `VERCEL_ENV=preview` (o ejecución local fuera de producción) y `CRYPTO_CHAIN_MODE=TESTNET`; por tanto responde 404 en Production aunque se active accidentalmente el flag.

## Solicitar cotización

```bash
curl -X POST "$QA_URL/api/qa/crypto" \
  -H "Content-Type: application/json" \
  -d '{"action":"quote","network":"BASE","asset":"ETH"}'
```

La respuesta incluye `quoteId`, `cryptoAmount`, `wallet` y `expiresAt`. Enviar exactamente ese activo y monto a la wallet en la red indicada.

## Confirmar pago

```bash
curl -X POST "$QA_URL/api/qa/crypto" \
  -H "Content-Type: application/json" \
  -d '{"action":"confirm","quoteId":"UUID_DE_COTIZACION","txHash":"0xHASH_REAL"}'
```

La confirmación valida hash, red, wallet destino, contrato del token (si aplica), monto mínimo con tolerancia de 3%, fecha y recibo exitoso. La cotización vence en 30 minutos y solo se consume una vez.

## Criterios de aceptación

1. Sin flags QA: 404.
2. Con modo MAINNET: 404.
3. Redes fuera de las cuatro EVM testnets: 400.
4. Activos distintos de ETH/USDC: 400.
5. Toda cotización devuelve exactamente `fiatTotal: 10`.
6. Hash inválido, pago insuficiente, token equivocado o pago a otra wallet: no confirma.
7. Pago real válido: marca únicamente la fila QA como CONFIRMED.
8. Repetir el mismo hash/cotización: respuesta idempotente.
9. Confirmar que no se insertó ningún registro en las tablas de reservas, tickets, referrals o partners.

## Límite operativo

El endpoint debe desplegarse primero en un entorno QA de Vercel con las variables anteriores. No se debe habilitar en Production ni ejecutar pagos hasta comprobar que el deployment apunta al proyecto QA y que la wallet configurada es la correcta.
