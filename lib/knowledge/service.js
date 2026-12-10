// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Capa de servicios: única puerta de consulta al knowledge graph.
// La usan por igual frontend, knowledge exports, API v1 y MCP. No duplica reglas.
// Orden explicable (sin scores opacos):
//  1. restricciones obligatorias → 2. eliminar incompatibles → 3. intereses →
//  4. tiempo → 5. proximidad (solo nivel barrio: no hay coordenadas) →
//  6. idioma/accesibilidad → 7. vigencia → 8. opciones + alternativas → 9. explicación.
import {
  getTourEntities,
  getJourneyEntities,
  getGuideEntities,
  getMapEntities,
  getLocalPickEntities,
  getNeighborhoodEntities,
  getCategoryEntities,
  getPlaceEntities,
  detectNeighborhoods,
  normalizeNeighborhoodId,
  getGraphMeta,
} from './graph'
import { withProvenance, mdxDate, areAdjacent, GRAPH_SCHEMA_VERSION } from './provenance'
export { GRAPH_SCHEMA_VERSION }
import { INTERESTS, THEMES, normalizeList, normalizeTerm, CATEGORY_INTERESTS } from './taxonomy'
import path from 'path'
import fs from 'fs'

function root() {
  return process.cwd()
}

function norm(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasWord(haystackNorm, term) {
  const t = norm(term).trim()
  if (!t) return false
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(t)}(?=$|[^a-z0-9])`)
  return re.test(haystackNorm)
}

function extractThemes(...texts) {
  const hay = norm(
    texts
      .flat()
      .filter(Boolean)
      .map((v) => (typeof v === 'object' ? `${v.es || ''} ${v.en || ''}` : String(v)))
      .join(' | ')
  )
  const found = new Set()
  for (const vocab of [INTERESTS, THEMES]) {
    for (const [key, entry] of Object.entries(vocab)) {
      if (entry.status === 'deprecated') continue
      if (hasWord(hay, key) || entry.aliases.some((a) => hasWord(hay, a))) {
        found.add(entry.canonical)
      }
    }
  }
  return [...found]
}

function guideMinutes(g) {
  const m = String(g.duration_es || g.duration_en || '').match(/(\d+)\s*min/)
  return m ? parseInt(m[1], 10) : null
}

function guideMdxDate(slugEs) {
  const base = path.join(root(), 'data', 'guides')
  for (const f of [`${slugEs}.mdx`]) {
    const d = mdxDate(path.join(base, f))
    if (d) return d
  }
  return null
}

function mapMdxDate(id) {
  const base = path.join(root(), 'content', 'maps')
  for (const f of [`${id}.mdx`, `${id}.en.mdx`]) {
    const d = mdxDate(path.join(base, f))
    if (d) return d
  }
  return null
}

function localPickDate(slug) {
  const base = path.join(root(), 'data', 'local-picks')
  try {
    for (const f of fs.readdirSync(base)) {
      if (f.startsWith(slug)) {
        const d = mdxDate(path.join(base, f))
        if (d) return d
      }
    }
  } catch {
    /* sin picks en disco */
  }
  return null
}

function priceStatusFor(entity) {
  if (entity.isFree === true || entity.priceMXN === 0) return 'free'
  if (typeof entity.priceMXN === 'number' && entity.priceMXN > 0) return 'paid'
  if (typeof entity.priceUSD === 'number' && entity.priceUSD > 0) return 'paid'
  return 'unknown'
}

function enrichTour(t) {
  return withProvenance(
    {
      ...t,
      durationMinutes: typeof t.durationHours === 'number' ? t.durationHours * 60 : null,
      languages: ['es', 'en'],
      indoorOutdoor: 'unknown',
      accessibility: 'unknown',
      startTimes: 'unknown',
      isBookable: true,
      isFree: t.priceUSD === 0,
      priceStatus: priceStatusFor({ priceUSD: t.priceUSD, isFree: t.priceUSD === 0 }),
      themes: CATEGORY_INTERESTS[t.category] || [],
    },
    { sourceType: 'operatorProvided', verifiedAt: null }
  )
}

function enrichGuide(g) {
  const minutes = guideMinutes({
    duration_es: typeof g.duration === 'object' ? g.duration.es : g.duration,
  })
  const themes = [...new Set(['walking', ...extractThemes(g.name, g.summary, g.highlights)])]
  return withProvenance(
    {
      ...g,
      durationMinutes: minutes,
      languages: ['es', 'en'],
      indoorOutdoor: ['outdoor'],
      accessibility: 'unknown',
      isBookable: false,
      isFree: true,
      priceMXN: 0,
      priceCurrency: 'MXN',
      priceStatus: 'free',
      themes,
    },
    { sourceType: 'editoriallyVerified', verifiedAt: guideMdxDate(g.url.split('/').pop()) }
  )
}

function enrichMap(m) {
  const themes = extractThemes(m.name, m.description, m.topic, m.highlights)
  return withProvenance(
    {
      ...m,
      languages: ['es', 'en'],
      isBookable: false,
      isFree: true,
      priceMXN: 0,
      priceCurrency: 'MXN',
      priceStatus: 'free',
      themes,
    },
    { sourceType: 'editoriallyVerified', verifiedAt: mapMdxDate(m.url.split('/').pop()) }
  )
}

function enrichPick(p) {
  const slug = p.url.split('/').pop()
  const themes = extractThemes(p.name, p.summary, p.tags, p.neighborhood)
  const budgetNorm = norm(String(p.budget || ''))
  const explicitlyFree = budgetNorm === 'free' || budgetNorm === 'gratis' || budgetNorm === '0'
  return withProvenance(
    {
      ...p,
      languages: ['es', 'en'],
      isBookable: false,
      isFree: explicitlyFree,
      priceMXN: explicitlyFree ? 0 : null,
      priceCurrency: 'MXN',
      priceStatus: explicitlyFree ? 'free' : 'unknown',
      themes,
    },
    { sourceType: 'editoriallyVerified', verifiedAt: localPickDate(slug) }
  )
}

function enrichJourney(j) {
  const themes = extractThemes(j.name, j.tagline, j.description, j.momentTitles)
  return withProvenance(
    {
      ...j,
      languages: ['es', 'en'],
      indoorOutdoor: 'unknown',
      accessibility: 'unknown',
      startTimes: 'unknown',
      isBookable: false,
      isFree: j.priceMXN === 0,
      priceStatus: priceStatusFor(j),
      themes,
    },
    { sourceType: 'editoriallyVerified', verifiedAt: j.verifiedAt || null }
  )
}

function allPlannables(lang = 'all') {
  const publishedJourneys = getJourneyEntities(lang)
    .filter((j) => j.editorialStatus === 'publicado')
    .map(enrichJourney)
  return [
    ...publishedJourneys,
    ...getGuideEntities(lang).map(enrichGuide),
    ...getTourEntities(lang).map(enrichTour),
  ]
}

function allSearchable(lang = 'all', { includeDiscovery = false } = {}) {
  const base = allPlannables(lang)
  if (!includeDiscovery) return base
  return [
    ...base,
    ...getMapEntities(lang).map(enrichMap),
    ...getLocalPickEntities(lang).map(enrichPick),
  ]
}

export function getById(id) {
  const [type, ...rest] = String(id || '').split(':')
  const slug = rest.join(':')
  const pools = {
    tour: () => getTourEntities('all').map(enrichTour),
    journey: () => getJourneyEntities('all').map(enrichJourney),
    guide: () => getGuideEntities('all').map(enrichGuide),
    map: () => getMapEntities('all').map(enrichMap),
    localpick: () => getLocalPickEntities('all').map(enrichPick),
    neighborhood: () => getNeighborhoodEntities('all'),
    category: () => getCategoryEntities('all'),
    place: () => getPlaceEntities(),
  }
  const list = (pools[type] || (() => []))()
  return (
    list.find((e) => e.id === id || e.url.split('/').pop() === slug || e.id.endsWith(`:${slug}`)) ||
    null
  )
}

export function getBySlug(type, slug) {
  return getById(`${type}:${slug}`)
}

const STOP_WORDS = new Set([
  'a',
  'al',
  'an',
  'and',
  'are',
  'can',
  'cdmx',
  'con',
  'de',
  'del',
  'do',
  'el',
  'en',
  'es',
  'estoy',
  'for',
  'hacer',
  'hay',
  'i',
  'in',
  'interesa',
  'is',
  'la',
  'las',
  'like',
  'lo',
  'los',
  'me',
  'mi',
  'my',
  'near',
  'o',
  'of',
  'on',
  'or',
  'para',
  'por',
  'puedo',
  'que',
  'quiero',
  'conocer',
  'tengo',
  'the',
  'to',
  'un',
  'una',
  'want',
  'what',
  'with',
  'y',
])

function tokenizeQuery(q) {
  return norm(q)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
}

function entitySearchText(e) {
  const parts = [
    typeof e.name === 'object' ? `${e.name?.es || ''} ${e.name?.en || ''}` : e.name,
    typeof e.tagline === 'object' ? `${e.tagline?.es || ''} ${e.tagline?.en || ''}` : e.tagline,
    typeof e.summary === 'object' ? `${e.summary?.es || ''} ${e.summary?.en || ''}` : e.summary,
    typeof e.description === 'object'
      ? `${e.description?.es || ''} ${e.description?.en || ''}`
      : e.description,
    typeof e.topic === 'object' ? `${e.topic?.es || ''} ${e.topic?.en || ''}` : e.topic,
    ...(Array.isArray(e.highlights?.es) ? e.highlights.es : []),
    ...(Array.isArray(e.highlights?.en) ? e.highlights.en : []),
    ...(Array.isArray(e.momentTitles) ? e.momentTitles : []),
    ...(Array.isArray(e.themes) ? e.themes : []),
    ...(Array.isArray(e.tags) ? e.tags : []),
    e.category,
    e.neighborhood,
    ...(e.relations?.neighborhoods || []),
  ]
  return norm(parts.filter(Boolean).join(' | '))
}

/** Búsqueda con filtros reales (solo los que los datos respaldan). */
export function searchEntities({
  q = null,
  type = null,
  neighborhood = null,
  language = null,
  category = null,
  maxDurationMinutes = null,
  maxPriceMXN = null,
  maxPriceUSD = null,
  freeOnly = false,
  bookableOnly = false,
  includeDiscovery = false,
  interests = [],
  limit = 20,
} = {}) {
  const appliedFilters = {}
  const warnings = []
  const missingData = []

  const tLower = type ? type.toLowerCase() : null
  const wantsDiscoveryType = tLower === 'map' || tLower === 'localpick'
  let pool = allSearchable('all', {
    includeDiscovery: includeDiscovery || wantsDiscoveryType,
  })

  if (type) {
    pool = pool.filter(
      (e) =>
        e.type.toLowerCase() === tLower ||
        (tLower === 'itinerary' && e.type === 'Itinerary') ||
        (tLower === 'guide' && e.type === 'Itinerary')
    )
    appliedFilters.type = type
  }

  if (bookableOnly) {
    pool = pool.filter((e) => e.isBookable === true)
    appliedFilters.bookableOnly = true
  }

  if (category) {
    const cNorm = norm(category)
    pool = pool.filter(
      (e) =>
        norm(e.relations?.category || '') === cNorm ||
        norm(e.category || '') === cNorm ||
        (e.themes || []).includes(cNorm)
    )
    appliedFilters.category = category
  }

  if (neighborhood) {
    const rawList = Array.isArray(neighborhood) ? neighborhood : [neighborhood]
    const normalizedNbs = rawList
      .map((nb) => normalizeNeighborhoodId(nb) || norm(nb))
      .filter(Boolean)
    if (normalizedNbs.length) {
      pool = pool.filter((e) =>
        (e.relations?.neighborhoods || []).some((n) => normalizedNbs.includes(n))
      )
      appliedFilters.neighborhood = normalizedNbs
    } else {
      warnings.push(`unrecognized neighborhood '${neighborhood}'`)
    }
  } else {
    missingData.push('no coordinates available: proximity is neighborhood-level only')
  }

  if (language) {
    const { canonical } = normalizeList('languages', [language])
    const lang = canonical[0]
    if (lang) {
      pool = pool.filter((e) => (e.languages || []).includes(lang))
      appliedFilters.language = lang
    } else {
      warnings.push(`unsupported language '${language}', showing es+en`)
    }
  }

  if (maxDurationMinutes != null) {
    const beforeCount = pool.length
    pool = pool.filter((e) => e.durationMinutes != null && e.durationMinutes <= maxDurationMinutes)
    appliedFilters.maxDurationMinutes = maxDurationMinutes
    if (beforeCount > 0 && pool.length === 0) {
      warnings.push(
        `no entities with known duration <= ${maxDurationMinutes}min; some offerings have unknown duration`
      )
    }
  }

  if (freeOnly) {
    pool = pool.filter((e) => e.isFree === true || e.priceMXN === 0)
    appliedFilters.freeOnly = true
  } else if (maxPriceMXN != null) {
    const unknownPriceDropped = pool.some((e) => e.priceStatus === 'unknown')
    pool = pool.filter(
      (e) => e.isFree === true || (typeof e.priceMXN === 'number' && e.priceMXN <= maxPriceMXN)
    )
    appliedFilters.maxPriceMXN = maxPriceMXN
    if (unknownPriceDropped) {
      warnings.push('entities with unknown price were excluded from strict MXN budget filter')
    }
  } else if (maxPriceUSD != null) {
    warnings.push(
      'Calpulli prices are in MXN; no live USD/MXN exchange rate is applied. Use maxPriceMXN for MXN budget filtering.'
    )
    pool = pool.filter(
      (e) => e.isFree === true || (typeof e.priceUSD === 'number' && e.priceUSD <= maxPriceUSD)
    )
    appliedFilters.maxPriceUSD = maxPriceUSD
  }

  let interestHit = null
  if (interests && interests.length) {
    const { canonical, unknown } = normalizeList('interests', interests)
    if (unknown.length) warnings.push(`unknown interests ignored: ${unknown.join(', ')}`)
    if (canonical.length) {
      interestHit = canonical
      pool = pool.filter((e) => (e.themes || []).some((t) => canonical.includes(t)))
      appliedFilters.interests = canonical
    }
  }

  const tokenHitsById = new Map()
  if (q) {
    const tokens = tokenizeQuery(q)
    const nq = norm(q).trim()
    const queryInterests = tokens
      .map((t) => normalizeTerm('interests', t) || normalizeTerm('themes', t))
      .filter(Boolean)
    const queryNbs = detectNeighborhoods(q)

    pool = pool
      .map((e) => {
        const hay = entitySearchText(e)
        let hits = 0
        if (nq && hay.includes(nq)) hits += 2
        for (const tok of tokens) {
          if (hay.includes(tok)) hits += 1
        }
        for (const qi of queryInterests) {
          if ((e.themes || []).includes(qi)) hits += 1
        }
        for (const qn of queryNbs) {
          if ((e.relations?.neighborhoods || []).includes(qn)) hits += 1
        }
        tokenHitsById.set(e.id, hits)
        return { e, hits }
      })
      .filter(({ hits }) => hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .map(({ e }) => e)

    appliedFilters.q = q
  } else if (interestHit) {
    pool = [...pool].sort((a, b) => {
      const aHits = (a.themes || []).filter((t) => interestHit.includes(t)).length
      const bHits = (b.themes || []).filter((t) => interestHit.includes(t)).length
      return bHits - aHits
    })
  }

  const data = pool.slice(0, Math.min(Math.max(limit, 1), 50)).map((e) => ({
    ...e,
    _match: {
      interestMatch: interestHit ? (e.themes || []).filter((t) => interestHit.includes(t)) : [],
      queryScore: tokenHitsById.get(e.id) || 0,
    },
  }))

  return { data, total: pool.length, appliedFilters, warnings, missingData }
}

/** Qué combinar antes/después de una entidad: mismo barrio (o adyacente como fallback) + cabe en el tiempo. */
export function relatedTo(id, { timeAvailableMinutes = null, language = null } = {}) {
  const entity = getById(id)
  if (!entity)
    return {
      entity: null,
      before: [],
      after: [],
      combineWith: [],
      appliedRules: [],
      warnings: ['entity not found'],
      missingData: [],
    }
  const appliedRules = [
    'same-neighborhood proximity (neighborhood-level only, no coordinates exist)',
  ]
  const missingData = [
    'travelTimeBetween: unknown (no coordinates)',
    'walkingDistance: unknown (no coordinates)',
    'startTimes: unknown, confirm via WhatsApp',
  ]
  const myNbs = entity.relations?.neighborhoods || []
  const myDur = entity.durationMinutes || 0
  const pool = allPlannables('all').filter(
    (e) => e.id !== entity.id && (!language || (e.languages || []).includes(language))
  )

  const sameNb = pool.filter((e) =>
    (e.relations?.neighborhoods || []).some((n) => myNbs.includes(n))
  )
  let cands = sameNb
  let usedAdjacentFallback = false
  if (cands.length === 0 && myNbs.length > 0) {
    cands = pool.filter((e) =>
      (e.relations?.neighborhoods || []).some((n) => myNbs.some((mn) => areAdjacent(mn, n)))
    )
    if (cands.length > 0) {
      usedAdjacentFallback = true
      appliedRules.push('adjacent-neighborhood fallback (no coordinates; travel time unknown)')
    }
  }

  if (language) appliedRules.push(`language=${language}`)
  const fits = (e) =>
    timeAvailableMinutes == null ||
    e.durationMinutes == null ||
    myDur + e.durationMinutes + 60 <= timeAvailableMinutes
  if (timeAvailableMinutes != null)
    appliedRules.push(`combined duration + 60min transfer buffer <= ${timeAvailableMinutes}min`)

  const explain = (e) => {
    const shared = (e.relations?.neighborhoods || []).filter((n) => myNbs.includes(n))
    const adjacent = usedAdjacentFallback
      ? (e.relations?.neighborhoods || []).filter((n) => myNbs.some((mn) => areAdjacent(mn, n)))
      : []
    return {
      ...e,
      _explanation: [
        shared.length
          ? `shares neighborhood: ${shared.join(', ')} (neighborhood-level only, no coordinates)`
          : `adjacent neighborhood: ${adjacent.join(', ')} (no coordinates; travel time unknown)`,
        e.durationMinutes == null
          ? 'duration unknown'
          : fits(e)
          ? 'fits in the available time'
          : 'exceeds the available time together (shown as alternative)',
      ],
    }
  }
  const fitting = cands.filter(fits).map(explain)
  const rest = cands.filter((e) => !fits(e)).map(explain)
  return {
    entity: { id: entity.id, url: entity.canonicalUrl, name: entity.name },
    before: fitting,
    after: fitting,
    combineWith: [...fitting, ...rest].slice(0, 6),
    appliedRules,
    warnings: rest.length
      ? ['some options exceed the available time and are marked as alternatives']
      : [],
    missingData,
  }
}

function formatPriceExplanation(e) {
  if (e.isFree === true || e.priceMXN === 0) return 'free (self-guided walk)'
  if (typeof e.priceMXN === 'number' && e.priceMXN > 0) {
    const req = e.onRequestOnly ? '; on request only — confirm via WhatsApp' : ''
    return `$${e.priceMXN} MXN per person (bookable journey${req})`
  }
  if (typeof e.priceUSD === 'number' && e.priceUSD > 0) return `$${e.priceUSD} USD`
  return 'price unknown'
}

/** Plan explicable: restricciones → incompatibles fuera → vecindad → idioma → vigencia. */
export function buildPlan({
  timeAvailableMinutes = null,
  neighborhood = null,
  language = null,
  interests = [],
  budgetMaxMXN = null,
  budgetMaxUSD = null,
  freeOnly = false,
  bookableOnly = false,
  q = null,
  excludeIds = [],
} = {}) {
  const appliedRules = [
    'published bookable journeys (MXN) and free self-guided walks only (no unpublished or mock items)',
  ]
  const warnings = []
  const missingData = [
    'coordinates, walking distances, transfer times, start times and accessibility are unknown for most entities',
  ]
  if (timeAvailableMinutes == null)
    warnings.push('no timeAvailableMinutes: duration filter not applied')

  const searchRes = searchEntities({
    q,
    neighborhood,
    language,
    interests,
    maxDurationMinutes: timeAvailableMinutes,
    maxPriceMXN: budgetMaxMXN,
    maxPriceUSD: budgetMaxUSD,
    freeOnly,
    bookableOnly,
    limit: 50,
  })
  warnings.push(...searchRes.warnings)

  const filtered = searchRes.data.filter((e) => !excludeIds.includes(e.id))
  const options = filtered.slice(0, 3).map((e) => ({
    ...e,
    _explanation: [
      e.relations?.neighborhoods?.length
        ? `neighborhood: ${e.relations.neighborhoods.join(
            ', '
          )} (neighborhood-level only, no coordinates)`
        : 'neighborhood unknown',
      e.durationMinutes != null ? `takes ~${e.durationMinutes}min` : 'duration unknown',
      formatPriceExplanation(e),
      e._match?.interestMatch?.length
        ? `matches interests: ${e._match.interestMatch.join(', ')}`
        : 'no explicit interest filter matched',
    ],
  }))

  return {
    options,
    alternatives: filtered.slice(3, 6),
    appliedRules: [...appliedRules, 'max 3 options + 3 alternatives, deterministic rules'],
    warnings,
    missingData,
  }
}

export function getGraphIndex() {
  const tours = getTourEntities('all').map(enrichTour)
  const journeys = getJourneyEntities('all').map(enrichJourney)
  const guides = getGuideEntities('all').map(enrichGuide)
  const maps = getMapEntities('all').map(enrichMap)
  const picks = getLocalPickEntities('all').map(enrichPick)
  const neighborhoods = getNeighborhoodEntities('all')
  const categories = getCategoryEntities('all')
  const places = getPlaceEntities()
  const relationships = []
  const link = (from, to, relation, evidence) =>
    relationships.push({ from, to, relation, sourceType: 'derived', evidence })
  for (const t of tours) {
    link(t.id, `category:${t.relations.category}`, 'tourInCategory', 'toursData.category')
    for (const n of t.relations.neighborhoods)
      link(t.id, `neighborhood:${n}`, 'tourLocatedInNeighborhood', 'location/meetingPoint match')
    for (const g of t.relations.guides)
      link(t.id, `guide:${g}`, 'entityCanCombineWith', 'shared neighborhood')
  }
  for (const j of journeys) {
    for (const n of j.relations.neighborhoods)
      link(
        j.id,
        `neighborhood:${n}`,
        'journeyLocatedInNeighborhood',
        'title/subtitle/intro/moments match'
      )
    for (const g of j.relations.guides || [])
      link(j.id, `guide:${g}`, 'entityCanCombineWith', 'shared neighborhood')
  }
  for (const g of guides)
    for (const n of g.relations.neighborhoods)
      link(g.id, `neighborhood:${n}`, 'itineraryInNeighborhood', 'selfGuidesData.neighborhood')
  for (const m of maps)
    for (const n of m.relations.neighborhoods)
      link(m.id, `neighborhood:${n}`, 'mapCoversNeighborhood', 'title/highlights match')
  for (const p of picks)
    for (const n of p.relations.neighborhoods)
      link(p.id, `neighborhood:${n}`, 'localPickInNeighborhood', 'localPicks.neighborhood')
  return {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    counts: {
      tours: tours.length,
      journeys: journeys.length,
      guides: guides.length,
      maps: maps.length,
      localPicks: picks.length,
      neighborhoods: neighborhoods.length,
      categories: categories.length,
      places: places.length,
      relationships: relationships.length,
    },
    relationships,
    meta: getGraphMeta(),
  }
}

export function envelope(
  data,
  { appliedFilters = {}, warnings = [], missingData = [], total = null } = {}
) {
  return {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    retrievedAt: new Date().toISOString(),
    total: total ?? (Array.isArray(data) ? data.length : 1),
    count: Array.isArray(data) ? data.length : 1,
    data,
    appliedFilters,
    warnings,
    missingData,
    attribution:
      'Data: Calpulli CDMX (MIT). Cite canonicalUrl. Prices/availability confirmed via WhatsApp.',
  }
}
