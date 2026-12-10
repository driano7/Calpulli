// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Stateless MCP over Streamable HTTP (JSON responses).
// This first release is intentionally read-only: discovery, search and catalog data.
// Booking/payment tools are not exposed until live availability and explicit-consent
// handoff are implemented and tested end-to-end.

import { ENTITY_BUILDERS, getGraphMeta } from '@/lib/knowledge/graph'
import { searchEntities } from '@/lib/knowledge/service'

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
  },
}

const PROTOCOL_VERSION = '2025-06-18'
const VALID_ENTITIES = new Set([
  'journeys',
  'tours',
  'guides',
  'maps',
  'local-picks',
  'neighborhoods',
  'categories',
  'places',
])
const VALID_LANGUAGES = new Set(['es', 'en', 'all'])

const TOOLS = [
  {
    name: 'search_calpulli',
    title: 'Search Calpulli',
    description:
      'Search Calpulli CDMX knowledge for published editorial Journeys, self-guided walks, maps and local picks. Legacy tour fixtures are excluded because they are not a verified active offer. Returns source-backed records and explicit warnings for unknown data. This tool does not reserve or purchase anything.',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Search terms, place, topic or interest.' },
        type: {
          type: 'string',
          enum: ['Journey', 'Tour', 'Itinerary', 'Map', 'LocalPick'],
        },
        neighborhood: {
          type: 'array',
          items: { type: 'string' },
          description: 'Canonical neighborhood IDs or names.',
        },
        language: { type: 'string', enum: ['es', 'en'] },
        interests: { type: 'array', items: { type: 'string' } },
        maxDurationMinutes: { type: 'number', minimum: 1 },
        maxPriceMXN: { type: 'number', minimum: 0 },
        freeOnly: { type: 'boolean' },
        bookableOnly: { type: 'boolean' },
        limit: { type: 'integer', minimum: 1, maximum: 20 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'list_calpulli_knowledge',
    title: 'List Calpulli knowledge',
    description:
      'List one public knowledge collection. Editorial Journeys are independent-exploration content and are not bookable. Legacy tour fixtures are not an active, verified commercial catalog.',
    inputSchema: {
      type: 'object',
      required: ['entity'],
      properties: {
        entity: { type: 'string', enum: [...VALID_ENTITIES] },
        language: { type: 'string', enum: ['es', 'en', 'all'], default: 'all' },
        q: { type: 'string' },
        neighborhood: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'get_calpulli_agent_policy',
    title: 'Get Calpulli agent policy',
    description:
      'Return current data semantics, agent safety rules and available integration capabilities. Use this before guiding a user toward a booking.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  },
]

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result }
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function toolResult(value, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(value) }],
    structuredContent: value,
    isError,
  }
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function runTool(name, args = {}) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('Tool arguments must be an object.')
  }

  if (name === 'search_calpulli') {
    const maxDurationMinutes = numberOrNull(args.maxDurationMinutes)
    const maxPriceMXN = numberOrNull(args.maxPriceMXN)
    const limit = Math.min(20, Math.max(1, Number.parseInt(args.limit, 10) || 10))
    const result = searchEntities({
      q: typeof args.q === 'string' ? args.q.slice(0, 200) : null,
      type: typeof args.type === 'string' ? args.type : null,
      neighborhood: Array.isArray(args.neighborhood)
        ? args.neighborhood.filter((item) => typeof item === 'string').slice(0, 10)
        : null,
      language: args.language === 'es' || args.language === 'en' ? args.language : null,
      interests: Array.isArray(args.interests)
        ? args.interests.filter((item) => typeof item === 'string').slice(0, 10)
        : [],
      maxDurationMinutes:
        maxDurationMinutes !== null && maxDurationMinutes > 0 ? maxDurationMinutes : null,
      maxPriceMXN: maxPriceMXN !== null && maxPriceMXN >= 0 ? maxPriceMXN : null,
      freeOnly: args.freeOnly === true,
      bookableOnly: args.bookableOnly === true,
      limit,
    })
    return {
      ...result,
      policy: 'Read-only discovery. Search results are not a booking or availability confirmation.',
    }
  }

  if (name === 'list_calpulli_knowledge') {
    const entity = String(args.entity || '')
    if (!VALID_ENTITIES.has(entity) || typeof ENTITY_BUILDERS[entity] !== 'function') {
      throw new Error('Unknown knowledge collection.')
    }
    const language = args.language || 'all'
    if (!VALID_LANGUAGES.has(language)) throw new Error('language must be es, en or all')

    let data =
      entity === 'places' || entity === 'categories'
        ? ENTITY_BUILDERS[entity]()
        : ENTITY_BUILDERS[entity](language)

    if (typeof args.q === 'string' && args.q.trim()) {
      const query = args.q.trim().toLowerCase()
      data = data.filter((item) => JSON.stringify(item).toLowerCase().includes(query))
    }
    if (typeof args.neighborhood === 'string' && args.neighborhood.trim()) {
      const neighborhood = args.neighborhood.trim().toLowerCase()
      data = data.filter((item) =>
        (item.relations?.neighborhoods || []).some(
          (value) => String(value).toLowerCase() === neighborhood
        )
      )
    }

    const limit = Math.min(50, Math.max(1, Number.parseInt(args.limit, 10) || 25))
    return {
      entity,
      total: data.length,
      count: Math.min(data.length, limit),
      data: data.slice(0, limit),
      meta: getGraphMeta(),
    }
  }

  if (name === 'get_calpulli_agent_policy') {
    return {
      service: 'Calpulli CDMX',
      policyVersion: '1.0.0',
      languages: ['es', 'en'],
      dataSemantics: {
        journeys: 'Editorial walking routes for independent exploration; not bookable products.',
        tours:
          'No verified public commercial tour catalog is currently exposed. Legacy data/toursData.js fixtures are mock content and must not be offered, priced or booked.',
        unknown:
          'Unknown values must remain unknown. Never infer price, schedule, availability, ratings or accessibility.',
        provenance: 'Use each record’s provenance and verification metadata when present.',
      },
      agentRules: [
        'Use official Calpulli endpoints as the source of truth.',
        'Clearly distinguish editorial Journeys from any future verified commercial catalog.',
        'Never present legacy data/toursData.js fixtures as real offers or use their prices.',
        'Never invent prices, availability, meeting points, schedules or ratings.',
        'Do not claim a reservation is confirmed unless the booking system confirms it.',
        'Never request or process card numbers, CVV, passwords, seed phrases or one-time security codes.',
        'The user must review details and explicitly authorize any booking or payment.',
      ],
      capabilities: {
        discovery: true,
        search: true,
        liveAvailability: false,
        prepareCheckout: false,
        confirmBooking: false,
        payment: 'User completes payment on the official checkout provider page.',
      },
      endpoints: {
        knowledgeIndex: '/api/knowledge/index',
        search: '/api/v1/search',
        tours: '/api/v1/tours',
        itineraries: '/api/v1/itineraries',
        metadata: '/api/v1/metadata',
        checkout: '/checkout',
        openApi: '/openapi.json',
        llms: '/llms.txt',
      },
      meta: getGraphMeta(),
    }
  }

  throw new Error('Unknown tool.')
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version'
  )
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const message = req.body
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return res.status(400).json(rpcError(null, -32600, 'Invalid JSON-RPC request.'))
  }

  const { id = null, method, params = {} } = message
  if (message.jsonrpc !== '2.0' || typeof method !== 'string') {
    return res.status(400).json(rpcError(id, -32600, 'Invalid JSON-RPC request.'))
  }

  // Notifications do not receive a JSON-RPC response.
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return res.status(202).end()
  }

  if (method === 'initialize') {
    return res.status(200).json(
      rpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'calpulli-cdmx', version: '1.0.0' },
        instructions:
          'Calpulli CDMX provides read-only discovery tools. Read get_calpulli_agent_policy before making recommendations. Booking and payment tools are intentionally not exposed yet.',
      })
    )
  }

  if (method === 'ping') return res.status(200).json(rpcResult(id, {}))
  if (method === 'tools/list') return res.status(200).json(rpcResult(id, { tools: TOOLS }))

  if (method === 'tools/call') {
    const name = params?.name
    try {
      const value = runTool(name, params?.arguments || {})
      return res.status(200).json(rpcResult(id, toolResult(value)))
    } catch (error) {
      return res
        .status(200)
        .json(rpcResult(id, toolResult({ error: error.message || 'Tool execution failed.' }, true)))
    }
  }

  return res.status(200).json(rpcError(id, -32601, 'Method not found.'))
}
