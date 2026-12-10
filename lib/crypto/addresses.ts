/**
 * Business crypto wallets for receiving payments (SOLO SERVIDOR).
 *
 * ⚠️ No importar este módulo desde componentes del navegador: lee variables
 * privadas (CRYPTO_CHAIN_MODE, CRYPTO_WALLET_EVM, ...) que no existen en el
 * cliente. La interfaz usa ./networks.ts (módulo público sin variables
 * privadas) y la dirección autoritativa de cada pago la devuelve la
 * cotización del servidor.
 *
 * Addresses come from env vars (user will provide API keys/addresses later).
 * Graceful fallbacks for demo mode.
 */
import {
  networkDisplay,
  PUBLIC_EVM_WALLET,
  PUBLIC_LIGHTNING_WALLET,
  PUBLIC_MOCK_WALLETS,
  type NetworkKey,
  type WalletConfig,
} from './networks'

export type { NetworkKey, WalletConfig } from './networks'
export {
  isMockAddress,
  looksLikeEvmAddress,
  looksLikeEnsName,
  looksLikeLightningInvoice,
  looksLikeTxHash,
  classifyPaymentReference,
} from './networks'

const TESTNET_MODE = process.env.CRYPTO_CHAIN_MODE !== 'MAINNET'

/**
 * Si falta CRYPTO_WALLET_EVM en un entorno desplegado, se usa la wallet
 * pública por defecto pero se grita en los logs: un fallback silencioso
 * esconde un error de configuración. En local (sin VERCEL_ENV) no se
 * registra nada para no ensuciar la consola de desarrollo.
 */
function resolveEvmWallet(): string {
  const configured = process.env.CRYPTO_WALLET_EVM
  if (configured) return configured
  if (process.env.VERCEL_ENV) {
    console.error(
      '[crypto.addresses] CRYPTO_WALLET_EVM no configurada; usando wallet pública por defecto 0xD717…'
    )
  }
  return PUBLIC_EVM_WALLET
}

const EVM_WALLET = resolveEvmWallet()
const LIGHTNING_WALLET = process.env.CRYPTO_WALLET_LIGHTNING || PUBLIC_LIGHTNING_WALLET
// Sin fallback a propósito: una dirección BTC inventada podría ser de
// alguien más. La red solo aparece cuando la variable está configurada.
const BTC_WALLET = process.env.CRYPTO_WALLET_BTC || ''

function serverWallet(network: NetworkKey, address: string, pending = false): WalletConfig {
  const { label, hint, icon } = networkDisplay(network, TESTNET_MODE)
  return { network, label, address, icon, hint, ...(pending ? { pending: true } : {}) }
}

export const WALLETS: WalletConfig[] = [
  serverWallet('ETHEREUM', EVM_WALLET),
  serverWallet('BASE', EVM_WALLET),
  serverWallet('ARBITRUM', EVM_WALLET),
  serverWallet('OPTIMISM', EVM_WALLET),
  serverWallet('LIGHTNING', LIGHTNING_WALLET),
  {
    ...serverWallet('BITCOIN', BTC_WALLET, !BTC_WALLET),
    hint: BTC_WALLET
      ? 'BTC directo en la cadena. Requiere 1 confirmación (~10 min).'
      : 'Muy pronto: estamos activando los pagos directos en Bitcoin.',
  },
]

export const MOCK_WALLETS: WalletConfig[] = PUBLIC_MOCK_WALLETS
