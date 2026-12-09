// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
/**
 * GET /api/bookings/crypto/gas?network=BASE
 * Indicative ERC-20 transfer fee. Uses live gasPrice from the selected RPC
 * and a conservative 65k gas limit. L2 L1-data fees are not included.
 */
export const config = { runtime: 'nodejs' }

const RPC = {
  ETHEREUM: {
    test: 'https://ethereum-sepolia-rpc.publicnode.com',
    main: 'https://ethereum-rpc.publicnode.com',
  },
  BASE: {
    test: 'https://sepolia.base.org',
    main: 'https://mainnet.base.org',
  },
  OPTIMISM: {
    test: 'https://sepolia.optimism.io',
    main: 'https://mainnet.optimism.io',
  },
  ARBITRUM: {
    test: 'https://sepolia-rollup.arbitrum.io/rpc',
    main: 'https://arb1.arbitrum.io/rpc',
  },
}

async function rpc(url, method, params = []) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!response.ok) throw new Error(`RPC HTTP ${response.status}`)
  const payload = await response.json()
  if (payload.error) throw new Error(payload.error.message || 'RPC error')
  return payload.result
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const network = String(req.query.network || '').toUpperCase()
  const endpoints = RPC[network]
  if (!endpoints) return res.status(400).json({ error: 'Unsupported network' })

  try {
    const mainnet = process.env.NEXT_PUBLIC_CHAIN_MODE === 'MAINNET'
    const url = mainnet ? endpoints.main : endpoints.test
    const gasPriceHex = await rpc(url, 'eth_gasPrice')
    const gasPrice = BigInt(gasPriceHex)
    // Generic ERC-20 transfer estimate. Rollup L1 data fees may be additional.
    const gasLimit = 65000n
    const wei = gasPrice * gasLimit
    const nativeFee = Number(wei) / 1e18

    let ethUsd = null
    try {
      const priceResponse = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd',
        { headers: { accept: 'application/json' } }
      )
      const priceData = await priceResponse.json()
      ethUsd = Number(priceData?.ethereum?.usd)
      if (!Number.isFinite(ethUsd) || ethUsd <= 0) ethUsd = null
    } catch {
      ethUsd = null
    }

    return res.status(200).json({
      network,
      symbol: 'ETH',
      gasLimit: gasLimit.toString(),
      nativeFee: nativeFee.toFixed(8),
      usdFee: ethUsd ? (nativeFee * ethUsd).toFixed(4) : null,
      indicative: true,
      includesL1DataFee: network === 'BASE' || network === 'OPTIMISM' ? false : null,
      testnet: !mainnet,
    })
  } catch (error) {
    console.error('[crypto.gas] estimate failed:', error)
    return res.status(503).json({ error: 'Gas estimate unavailable' })
  }
}
