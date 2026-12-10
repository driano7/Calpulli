/**
 * Metadatos públicos de redes cripto para la interfaz (UI).
 *
 * Este módulo es deliberadamente LIBRE DE VARIABLES PRIVADAS: no lee
 * CRYPTO_CHAIN_MODE, CRYPTO_WALLET_EVM ni ninguna otra variable del
 * servidor, así que es seguro importarlo desde componentes del navegador.
 * La configuración real del servidor vive en ./addresses.ts (solo servidor).
 *
 * - Las etiquetas y hints dependen SOLO de la bandera pública de display
 *   NEXT_PUBLIC_CRYPTO_UI_MODE ('MAINNET' para mainnet; cualquier otro
 *   valor —o ausente— muestra testnet). Esta bandera es solo cosmética:
 *   el servidor nunca la lee; el modo real lo decide CRYPTO_CHAIN_MODE.
 *   Al pasar a mainnet hay que poner NEXT_PUBLIC_CRYPTO_UI_MODE=MAINNET
 *   en Vercel, o la interfaz seguirá mostrando etiquetas de testnet.
 * - Las direcciones que se muestran aquí son las de RECEPCIÓN PÚBLICA de
 *   Calpulli (una dirección de recepción está hecha para compartirse).
 *   La dirección autoritativa de cada pago es siempre la que devuelve
 *   la cotización del servidor, no esta lista.
 */

export type NetworkKey = 'ETHEREUM' | 'BASE' | 'ARBITRUM' | 'OPTIMISM' | 'LIGHTNING' | 'BITCOIN'

export type EvmNetworkKey = 'ETHEREUM' | 'BASE' | 'ARBITRUM' | 'OPTIMISM'

export interface WalletConfig {
  network: NetworkKey
  label: string
  address: string
  icon: string
  hint: string
  pending?: boolean
}

/** Chain IDs canónicos (Circle / docs oficiales de cada red). */
export const CHAIN_IDS: Record<EvmNetworkKey, { mainnet: number; testnet: number }> = {
  ETHEREUM: { mainnet: 1, testnet: 11155111 },
  BASE: { mainnet: 8453, testnet: 84532 },
  ARBITRUM: { mainnet: 42161, testnet: 421614 },
  OPTIMISM: { mainnet: 10, testnet: 11155420 },
}

/**
 * Bandera pública SOLO para la interfaz. No es un secreto ni configura
 * nada del servidor: solo decide si la UI muestra etiquetas de testnet.
 */
export const UI_TESTNET_MODE = process.env.NEXT_PUBLIC_CRYPTO_UI_MODE !== 'MAINNET'

/** Direcciones públicas de recepción de Calpulli (solo display). */
export const PUBLIC_EVM_WALLET = '0xD717D02a2434f8506b14143F60d998337D6F5649'
export const PUBLIC_LIGHTNING_WALLET = 'calpulli@walletofsatoshi.com'

interface NetworkDisplay {
  icon: string
  labelTestnet: string
  labelMainnet: string
  hintTestnet: string
  hintMainnet: string
}

const NETWORK_DISPLAY: Record<NetworkKey, NetworkDisplay> = {
  ETHEREUM: {
    icon: '⟠',
    labelTestnet: 'Ethereum Sepolia',
    labelMainnet: 'Ethereum (EVM)',
    hintTestnet: 'ETH de prueba y USDC de Circle (Sepolia).',
    hintMainnet: 'ETH y stablecoins USDT / USDC (ERC-20) en mainnet',
  },
  BASE: {
    icon: '🔵',
    labelTestnet: 'Base Sepolia',
    labelMainnet: 'Base',
    hintTestnet: 'ETH de prueba y USDC de Circle (Base Sepolia).',
    hintMainnet: 'Comisiones mínimas, ideal para montos pequeños. USDT / USDC soportados.',
  },
  ARBITRUM: {
    icon: '🔷',
    labelTestnet: 'Arbitrum Sepolia',
    labelMainnet: 'Arbitrum',
    hintTestnet: 'ETH de prueba y USDC de Circle (Arbitrum Sepolia).',
    hintMainnet: 'ETH y stablecoins USDT / USDC en Arbitrum One',
  },
  OPTIMISM: {
    icon: '🔴',
    labelTestnet: 'Optimism Sepolia',
    labelMainnet: 'Optimism',
    hintTestnet: 'ETH de prueba y USDC de Circle (OP Sepolia).',
    hintMainnet: 'ETH y stablecoins USDT / USDC en Optimism',
  },
  LIGHTNING: {
    icon: '⚡',
    labelTestnet: 'Lightning Network (BTC)',
    labelMainnet: 'Lightning Network (BTC)',
    hintTestnet: 'Pagos instantáneos con Bitcoin, casi sin comisión',
    hintMainnet: 'Pagos instantáneos con Bitcoin, casi sin comisión',
  },
  BITCOIN: {
    icon: '₿',
    labelTestnet: 'Bitcoin (on-chain)',
    labelMainnet: 'Bitcoin (on-chain)',
    hintTestnet: 'Muy pronto: estamos activando los pagos directos en Bitcoin.',
    hintMainnet: 'Muy pronto: estamos activando los pagos directos en Bitcoin.',
  },
}

export function networkDisplay(
  network: NetworkKey,
  testnet: boolean
): { label: string; hint: string; icon: string } {
  const meta = NETWORK_DISPLAY[network]
  return {
    label: testnet ? meta.labelTestnet : meta.labelMainnet,
    hint: testnet ? meta.hintTestnet : meta.hintMainnet,
    icon: meta.icon,
  }
}

function publicWallet(network: NetworkKey, address: string, pending = false): WalletConfig {
  const { label, hint, icon } = networkDisplay(network, UI_TESTNET_MODE)
  return { network, label, address, icon, hint, ...(pending ? { pending: true } : {}) }
}

/** Lista pública para la interfaz (las direcciones reales las da la cotización). */
export const PUBLIC_WALLETS: WalletConfig[] = [
  publicWallet('ETHEREUM', PUBLIC_EVM_WALLET),
  publicWallet('BASE', PUBLIC_EVM_WALLET),
  publicWallet('ARBITRUM', PUBLIC_EVM_WALLET),
  publicWallet('OPTIMISM', PUBLIC_EVM_WALLET),
  publicWallet('LIGHTNING', PUBLIC_LIGHTNING_WALLET),
  publicWallet('BITCOIN', '', true),
]

export const PUBLIC_MOCK_WALLETS: WalletConfig[] = [
  {
    network: 'ETHEREUM',
    label: 'Ethereum (MOCK TEST)',
    address: '0x1111111111111111111111111111111111111111',
    icon: '🧪',
    hint: 'Dirección mock — cualquier hash con prefijo mock/test confirma al instante',
  },
  {
    network: 'BASE',
    label: 'Base Sepolia (MOCK)',
    address: '0x2222222222222222222222222222222222222222',
    icon: '🧪',
    hint: 'Testnet Base Sepolia — usa hash mock para simular',
  },
  {
    network: 'ARBITRUM',
    label: 'Arbitrum Sepolia (MOCK)',
    address: '0x3333333333333333333333333333333333333333',
    icon: '🧪',
    hint: 'Testnet Arbitrum — usa hash mock para simular',
  },
  {
    network: 'OPTIMISM',
    label: 'Optimism Sepolia (MOCK)',
    address: '0x4444444444444444444444444444444444444444',
    icon: '🧪',
    hint: 'Testnet Optimism — usa hash mock para simular',
  },
  {
    network: 'LIGHTNING',
    label: 'Lightning (MOCK)',
    address: 'lnbc1mock_calpulli_test_invoice',
    icon: '🧪',
    hint: 'Invoice mock — pega cualquier lnbc mock y se confirma',
  },
  {
    network: 'BITCOIN',
    label: 'Bitcoin Testnet (MOCK)',
    address: 'tb1qmockcalpullitestnet',
    icon: '🧪',
    hint: 'Dirección mock — cualquier txid con "mock" confirma al instante',
  },
]

/** Todas las direcciones mock conocidas (las cuatro EVM). */
export const MOCK_ADDRESSES = [
  '0x1111111111111111111111111111111111111111',
  '0x2222222222222222222222222222222222222222',
  '0x3333333333333333333333333333333333333333',
  '0x4444444444444444444444444444444444444444',
]

export const isMockAddress = (address: string): boolean =>
  MOCK_ADDRESSES.some((a) => a.toLowerCase() === address.toLowerCase()) ||
  address.toLowerCase().includes('mock') ||
  address.toLowerCase().includes('test')

// ---------- Validación de referencias (puras, sin variables de entorno) ----------

export function looksLikeEvmAddress(value: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(value.trim())
}

export function looksLikeEnsName(value: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(eth|xyz|luxe)$/i.test(value.trim())
}

export function looksLikeLightningInvoice(value: string): boolean {
  const v = value.trim().toLowerCase()
  return v.startsWith('lnbc') || v.startsWith('lntb') || v.startsWith('lnurl')
}

export function looksLikeTxHash(value: string): boolean {
  return /^0x[a-fA-F0-9]{64}$/.test(value.trim())
}

export function classifyPaymentReference(
  value: string
): 'evm_address' | 'ens_name' | 'lightning_invoice' | 'tx_hash' | 'unknown' {
  if (looksLikeTxHash(value)) return 'tx_hash'
  if (looksLikeEvmAddress(value)) return 'evm_address'
  if (looksLikeEnsName(value)) return 'ens_name'
  if (looksLikeLightningInvoice(value)) return 'lightning_invoice'
  return 'unknown'
}
