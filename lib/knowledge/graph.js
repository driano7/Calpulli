// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Knowledge Graph de Calpulli CDMX — single source of truth para consumo IA/agentes.
// Deriva entidades + relaciones EXCLUSIVAMENTE de los archivos de datos ya
// existentes (selfGuidesData, cdmxMapsData, journeysData, MDX). No inventa datos:
// todo "place" trae provenance (de qué tour/guía/mapa salió).
// Consumidores: /api/knowledge/*, JSON-LD, llms.txt, servidor MCP.
import { categories } from '@/data/toursData'
// ── SELLADO (auditoría 2026-11-09) ─────────────────────────────────────
// data/toursData.js es el catálogo MOCK heredado: 12 tours con precios en
// USD y ratings/reviewCount inventados. No es oferta real de Calpulli y NO
// debe exponerse a buscadores ni a IAs — este grafo alimenta /api/v1 y el
// servidor MCP. El catálogo real son los journeys editoriales
// (getJourneyEntities, precios de lanzamiento en journeysData). Hasta que
// exista un catálogo de tours conectado a una fuente real, las entidades
// Tour quedan vacías: la API responde listas vacías honestas en vez de
// datos ficticios. Para reactivar: volver a importar `tours` aquí.
const tours = []
import { SELF_GUIDES_DATA } from '@/data/selfGuidesData'
import { CDMX_MAPS_DATA } from '@/data/cdmxMapsData'
import { getAllLocalPicks } from '@/lib/localPicks'
import { JOURNEYS } from '@/data/journeysData'
import { CHAPULTEPEC_JOURNEY } from '@/data/journeys/chapultepec'
import { CENTRO_JOURNEY } from '@/data/journeys/centro'
import { ANTROPOLOGIA_JOURNEY } from '@/data/journeys/antropologia'
import { LUCHAS_JOURNEY } from '@/data/journeys/luchas'
import { ROMA_JOURNEY } from '@/data/journeys/roma'
import { JAMAICA_JOURNEY } from '@/data/journeys/jamaica'
import { COYOACAN_JOURNEY } from '@/data/journeys/coyoacan'

/**
 * Los momentos viven en el modulo de datos de cada journey, no en el
 * registro (que se mantiene ligero para no duplicar el payload de la
 * pagina). Para el grafo solo hace falta el conteo y el estado editorial.
 */
const JOURNEY_DETAIL = {
  [CHAPULTEPEC_JOURNEY.id]: CHAPULTEPEC_JOURNEY,
  [CENTRO_JOURNEY.id]: CENTRO_JOURNEY,
  [ANTROPOLOGIA_JOURNEY.id]: ANTROPOLOGIA_JOURNEY,
  [LUCHAS_JOURNEY.id]: LUCHAS_JOURNEY,
  [ROMA_JOURNEY.id]: ROMA_JOURNEY,
  [JAMAICA_JOURNEY.id]: JAMAICA_JOURNEY,
  [COYOACAN_JOURNEY.id]: COYOACAN_JOURNEY,
}

export const GRAPH_VERSION = '1.0.0'

// Tokens de barrio → id canónico. Determinista y con límites de palabra:
// cualquier mención que contenga el token completo (insensible a acentos/mayúsculas)
// enlaza la entidad con ese neighborhood, evitando falsos positivos por subcadenas.
const NEIGHBORHOOD_TOKENS = {
  condesa: ['condesa', 'hipodromo', 'hipódromo', 'parque mexico', 'parque méxico'],
  'centro-historico': [
    'centro historico',
    'centro histórico',
    'historic center',
    'historic centre',
    'zocalo',
    'zócalo',
    'alameda',
    'madero',
    'bellas artes',
    'templo mayor',
    'palacio postal',
    'lagunilla',
    'arena coliseo',
    'peru 77',
    'perú 77',
  ],
  coyoacan: ['coyoacan', 'coyoacán', 'casa azul'],
  roma: ['roma norte', 'roma sur', 'colonia roma', 'la roma', 'roma'],
  chapultepec: [
    'chapultepec',
    'bosque de chapultepec',
    'castillo de chapultepec',
    'museo nacional de antropologia',
    'museo de antropologia',
    'antropologia',
  ],
  polanco: ['polanco', 'masaryk'],
  xochimilco: ['xochimilco', 'nativitas', 'cuemanco'],
  'cu-unam': ['unam', 'ciudad universitaria', 'university city', 'copilco', 'muac'],
  'san-angel': ['san angel', 'san ángel', 'chimalistac', 'altavista'],
  juarez: ['juarez', 'juárez', 'zona rosa', 'garibaldi'],
  doctores: ['doctores', 'arena mexico', 'arena méxico', 'emilio donde'],
  jamaica: ['jamaica', 'mercado de jamaica'],
  tacubaya: ['tacubaya'],
  narvarte: ['narvarte'],
  'del-valle': ['del valle'],
}

const NEIGHBORHOOD_NAMES = {
  condesa: { es: 'Condesa', en: 'Condesa' },
  'centro-historico': { es: 'Centro Histórico', en: 'Historic Center' },
  coyoacan: { es: 'Coyoacán', en: 'Coyoacán' },
  roma: { es: 'Roma', en: 'Roma' },
  chapultepec: { es: 'Chapultepec', en: 'Chapultepec' },
  polanco: { es: 'Polanco', en: 'Polanco' },
  xochimilco: { es: 'Xochimilco', en: 'Xochimilco' },
  'cu-unam': { es: 'Ciudad Universitaria (UNAM)', en: 'University City (UNAM)' },
  'san-angel': { es: 'San Ángel', en: 'San Ángel' },
  juarez: { es: 'Juárez', en: 'Juárez' },
  doctores: { es: 'Doctores', en: 'Doctores' },
  jamaica: { es: 'Jamaica', en: 'Jamaica' },
  tacubaya: { es: 'Tacubaya', en: 'Tacubaya' },
  narvarte: { es: 'Narvarte', en: 'Narvarte' },
  'del-valle': { es: 'Del Valle', en: 'Del Valle' },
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

function hasToken(haystackNorm, token) {
  const t = norm(token).trim()
  if (!t) return false
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(t)}(?=$|[^a-z0-9])`)
  return re.test(haystackNorm)
}

export function detectNeighborhoods(...texts) {
  const hay = norm(texts.filter(Boolean).join(' | '))
  const found = []
  for (const [id, tokens] of Object.entries(NEIGHBORHOOD_TOKENS)) {
    if (tokens.some((t) => hasToken(hay, t))) found.push(id)
  }
  return [...new Set(found)]
}

export function normalizeNeighborhoodId(input) {
  if (!input) return null
  const n = norm(String(input)).trim()
  if (NEIGHBORHOOD_NAMES[n]) return n
  const dashed = n.replace(/\s+/g, '-')
  if (NEIGHBORHOOD_NAMES[dashed]) return dashed
  const detected = detectNeighborhoods(input)
  return detected[0] || null
}

function pick(obj, base, locale) {
  if (locale === 'all') return { es: obj[`${base}Es`] ?? obj[base], en: obj[base] }
  if (locale === 'es') return obj[`${base}Es`] ?? obj[base]
  return obj[base]
}

function siteUrl() {
  // Debe coincidir con el issuer de OAuth (lib/mcp/oauth.js: serverOrigin).
  // Si divergen, el MCP devuelve URLs que no existen.
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.OAUTH_ISSUER_ORIGIN ||
    'https://donovan-amx.vercel.app'
  ).replace(/\/+$/, '')
}

// ---------- Tours ----------
export function getTourEntities(locale = 'all') {
  return tours.map((t) => {
    const title = pick(t, 'title', locale)
    const tagline = pick(t, 'tagline', locale)
    const description = pick(t, 'description', locale)
    const neighborhoods = detectNeighborhoods(
      t.location,
      t.locationEs,
      t.meetingPoint,
      t.meetingPointEs,
      t.title,
      t.titleEs
    )
    return {
      id: `tour:${t.id}`,
      type: 'Tour',
      url: `/tours/${t.id}`,
      absoluteUrl: `${siteUrl()}/tours/${t.id}`,
      name: locale === 'all' ? { es: t.titleEs || t.title, en: t.title } : title,
      tagline: locale === 'all' ? { es: t.taglineEs || t.tagline, en: t.tagline } : tagline,
      description:
        locale === 'all'
          ? { es: t.descriptionEs || t.description, en: t.description }
          : description,
      priceUSD: t.price,
      durationHours: t.duration,
      maxGuests: t.maxGuests,
      rating: t.rating,
      reviewCount: t.reviewCount,
      image: t.imageUrl,
      category: t.category,
      isFeatured: !!t.isFeatured,
      hasFaq: Array.isArray(t.faq) && t.faq.length > 0,
      relations: { category: t.category, neighborhoods, guides: guidesForTour(t), maps: [] },
    }
  })
}

function guidesForTour(tour) {
  const hay = norm([tour.location, tour.meetingPoint, tour.title].join(' '))
  return SELF_GUIDES_DATA.filter((g) =>
    detectNeighborhoods(g.neighborhood_es, g.title_es).some((n) =>
      hay.includes(n.replace(/-/g, ' '))
    )
  ).map((g) => g.slug_es)
}

// ---------- Guides (= Itineraries autoguiados) ----------
export function getGuideEntities(locale = 'all') {
  return SELF_GUIDES_DATA.map((g) => {
    const L = (es, en) => (locale === 'all' ? { es, en } : locale === 'es' ? es : en)
    const explicitNbs = detectNeighborhoods(g.neighborhood_es, g.neighborhood_en)
    const neighborhoods = explicitNbs.length
      ? explicitNbs
      : detectNeighborhoods(g.title_es, g.title_en)
    return {
      id: `guide:${g.slug_es}`,
      type: 'Itinerary',
      url: `/guides/${g.slug_es}`,
      alternateUrl: `/guides/${g.slug_en}`,
      absoluteUrl: `${siteUrl()}/guides/${g.slug_es}`,
      name: L(g.title_es, g.title_en),
      summary: L(g.summary_es, g.summary_en),
      highlights: L(g.highlights_es || [], g.highlights_en || []),
      duration: L(g.duration_es, g.duration_en),
      priceMXN: 0,
      priceCurrency: 'MXN',
      isFree: true,
      isBookable: false,
      image: g.image,
      accentColor: g.accentColor,
      relations: {
        neighborhoods,
        tours: tours
          .filter((t) =>
            detectNeighborhoods(t.location, t.meetingPoint, t.title).some((n) =>
              neighborhoods.includes(n)
            )
          )
          .map((t) => t.id),
      },
    }
  })
}

// ---------- Maps ----------
export function getMapEntities(locale = 'all') {
  return CDMX_MAPS_DATA.map((m) => {
    const L = (es, en) => (locale === 'all' ? { es, en } : locale === 'es' ? es : en)
    const neighborhoods = detectNeighborhoods(
      m.title,
      m.title_es,
      m.title_en,
      ...(m.highlights || []),
      ...(m.highlights_es || [])
    )
    return {
      id: `map:${m.id}`,
      type: 'Map',
      url: `/maps/${m.id}`,
      absoluteUrl: `${siteUrl()}/maps/${m.id}`,
      name: L(m.title_es || m.title, m.title_en || m.title),
      description: L(
        m.cardDescription_es || m.cardDescription,
        m.cardDescription_en || m.cardDescription
      ),
      topic: L(m.eyebrow_es || m.eyebrow, m.eyebrow_en || m.eyebrow),
      highlights: L(m.highlights_es || m.highlights || [], m.highlights || m.highlights_es || []),
      priceMXN: 0,
      priceCurrency: 'MXN',
      isFree: true,
      isBookable: false,
      embedUrl: m.embedUrl,
      relations: { neighborhoods },
    }
  })
}

// ---------- Local picks (merged es+en por slug) ----------
export function getLocalPickEntities(locale = 'all') {
  const bySlug = new Map()
  for (const lang of ['es', 'en']) {
    for (const p of getAllLocalPicks(lang)) {
      if (!bySlug.has(p.slug)) bySlug.set(p.slug, { slug: p.slug })
      bySlug.get(p.slug)[lang] = p
    }
  }
  return [...bySlug.values()].map(({ slug, es, en }) => {
    const base = es || en
    const L = (field) =>
      locale === 'all'
        ? { es: es?.[field] ?? null, en: en?.[field] ?? null }
        : locale === 'es'
        ? es?.[field] ?? en?.[field]
        : en?.[field] ?? es?.[field]
    return {
      id: `localpick:${slug}`,
      type: 'LocalPick',
      url: `/local/${slug}`,
      absoluteUrl: `${siteUrl()}/local/${slug}`,
      name: L('title'),
      summary: L('summary'),
      image: base?.images?.[0] || null,
      neighborhood: base?.neighborhood || null,
      budget: base?.budget || null,
      tags: base?.tags || [],
      date: base?.date || null,
      relations: {
        neighborhoods: detectNeighborhoods(base?.neighborhood, base?.title, base?.summary),
      },
    }
  })
}

// ---------- Neighborhoods (derivados de guides + journeys + maps + localPicks + tours) ----------
export function getNeighborhoodEntities(locale = 'all') {
  const guides = getGuideEntities('all')
  const tourEnts = getTourEntities('all')
  const journeyEnts = getJourneyEntities('all')
  const mapEnts = getMapEntities('all')
  const pickEnts = getLocalPickEntities('all')
  return Object.keys(NEIGHBORHOOD_NAMES)
    .map((id) => {
      const gids = guides
        .filter((g) => g.relations.neighborhoods.includes(id))
        .map((g) => g.id.replace('guide:', ''))
      const tids = tourEnts
        .filter((t) => t.relations.neighborhoods.includes(id))
        .map((t) => t.id.replace('tour:', ''))
      const jids = journeyEnts
        .filter((j) => j.relations.neighborhoods.includes(id))
        .map((j) => j.id.replace('journey:', ''))
      const mids = mapEnts
        .filter((m) => m.relations.neighborhoods.includes(id))
        .map((m) => m.id.replace('map:', ''))
      const pids = pickEnts
        .filter((p) => p.relations.neighborhoods.includes(id))
        .map((p) => p.id.replace('localpick:', ''))
      const firstGuide = guides.find((g) => g.relations.neighborhoods.includes(id))
      const firstJourney = journeyEnts.find((j) => j.relations.neighborhoods.includes(id))
      const L = (es, en) => (locale === 'all' ? { es, en } : locale === 'es' ? es : en)
      const desc = firstGuide
        ? firstGuide.summary
        : firstJourney
        ? firstJourney.tagline
        : L(null, null)
      return {
        id: `neighborhood:${id}`,
        type: 'Neighborhood',
        url: `/guides`,
        name: L(NEIGHBORHOOD_NAMES[id].es, NEIGHBORHOOD_NAMES[id].en),
        description: desc,
        relations: {
          tours: tids,
          guides: gids,
          journeys: jids,
          maps: mids,
          localPicks: pids,
        },
      }
    })
    .filter(
      (n) =>
        n.relations.tours.length > 0 ||
        n.relations.guides.length > 0 ||
        n.relations.journeys.length > 0 ||
        n.relations.maps.length > 0 ||
        n.relations.localPicks.length > 0
    )
}

// ---------- Categories ----------
export function getCategoryEntities(locale = 'all') {
  const labels = {
    gastronomy: { es: 'Submundo Culinario', en: 'Culinary Underworld' },
    history: { es: 'Historia Sin Censura', en: 'Uncensored History' },
    neighborhoods: { es: 'Inmersiones en Barrios', en: 'Neighborhood Deep Dives' },
    museums: { es: 'Arte y Museos', en: 'Art & Museums' },
  }
  return categories
    .filter((c) => c.id !== 'all')
    .map((c) => {
      const L = (es, en) => (locale === 'all' ? { es, en } : locale === 'es' ? es : en)
      return {
        id: `category:${c.id}`,
        type: 'Category',
        url: `/journeys`,
        name: L(labels[c.id]?.es || c.id, labels[c.id]?.en || c.id),
        relations: { tours: tours.filter((t) => t.category === c.id).map((t) => t.id) },
      }
    })
}

// ---------- Places (menciones con provenance: meeting points de tours) ----------
export function getPlaceEntities() {
  const seen = new Map()
  for (const t of tours) {
    for (const label of [t.meetingPoint, t.meetingPointEs]) {
      if (!label || seen.has(label)) continue
      seen.set(label, {
        id: `place:${seen.size + 1}`,
        type: 'Place',
        name: label,
        relations: { tours: [t.id], neighborhoods: detectNeighborhoods(label) },
        provenance: {
          source: 'tour',
          sourceType: 'operatorProvided',
          sourceUrl: `/tours/${t.id}`,
          field: 'meetingPoint',
          freshnessStatus: 'unknown',
        },
      })
    }
  }
  return [...seen.values()]
}

// ---------- Journeys (editorial) ----------
/**
 * Los journeys editoriales son recorridos de lectura, no tours reservables:
 * no tienen precio de venta, no se compran y no aparecen en /tours. Se
 * exponen aparte para que el MCP y el agente puedan encontrarlos, con su
 * numero de momentos, su ruta y su estado editorial.
 */
export function getJourneyEntities(locale = 'all') {
  return JOURNEYS.map((j) => {
    const L = (es, en) => (locale === 'all' ? { es, en } : locale === 'es' ? es : en)
    const detail = JOURNEY_DETAIL[j.id]
    const variantMoments = Array.isArray(detail?.variants) ? detail.variants[0]?.momentos || [] : []
    const moments = Array.isArray(detail?.moments)
      ? detail.moments
      : variantMoments.length
      ? variantMoments
      : Array.isArray(j.moments)
      ? j.moments
      : []
    const momentCount = moments.length
    const routeStops = Array.isArray(detail?.route)
      ? detail.route.length
      : Array.isArray(detail?.route?.variants)
      ? detail.route.variants.reduce((sum, v) => sum + (v.stops?.length || 0), 0)
      : momentCount
    const momentTitles = moments
      .map((m) =>
        typeof m.title === 'string'
          ? m.title
          : locale === 'en'
          ? m.title_en || m.title_es
          : m.title_es || m.title_en
      )
      .filter(Boolean)
    const momentTitlesAll = moments
      .flatMap((m) =>
        typeof m.title === 'string' ? [m.title] : [m.title_es, m.title_en].filter(Boolean)
      )
      .filter(Boolean)
    const timedMoments = moments.filter((m) => typeof m.duration_min === 'number')
    const durationMinutes = timedMoments.length
      ? timedMoments.reduce((sum, m) => sum + m.duration_min, 0)
      : null
    const neighborhoods = detectNeighborhoods(
      j.title_es,
      j.title_en,
      j.subtitle_es,
      j.subtitle_en,
      j.intro_es,
      j.intro_en,
      ...momentTitlesAll
    )
    const relatedGuides = SELF_GUIDES_DATA.filter((g) => {
      const gNbs = detectNeighborhoods(g.neighborhood_es, g.neighborhood_en, g.title_es)
      return gNbs.some((n) => neighborhoods.includes(n))
    }).map((g) => g.slug_es)
    // Editorial Journeys are not bookable products: no price or offer is exported.
    const rawPrice = null
    return {
      id: `journey:${j.id}`,
      type: 'Journey',
      url: `/journeys/${j.slug}`,
      absoluteUrl: `${siteUrl()}/journeys/${j.slug}`,
      name: L(j.title_es, j.title_en),
      tagline: L(j.subtitle_es, j.subtitle_en),
      description: L(j.intro_es, j.intro_en),
      priceMXN: rawPrice,
      priceCurrency: 'MXN',
      isFree: rawPrice === 0,
      isBookable: false,
      durationMinutes,
      onRequestOnly: j.slug === 'antropologia',
      rating: null,
      reviewCount: 0,
      momentCount,
      hasMoments: momentCount > 0,
      // Los journeys se publican de forma progresiva: se dice si el recorrido
      // tiene contenido o esta en construccion.
      editorialStatus: momentCount > 0 ? 'publicado' : 'en construccion',
      // Cuantos momentos hay y cuantas paradas tiene la ruta, para que el
      // agente pueda describir el recorrido sin abrir la pagina.
      routeStops,
      momentTitles,
      verifiedAt: detail?.verified_on || null,
      relations: { neighborhoods, guides: relatedGuides },
    }
  })
}

export const ENTITY_BUILDERS = {
  tours: getTourEntities,
  journeys: getJourneyEntities,
  guides: getGuideEntities,
  maps: getMapEntities,
  'local-picks': getLocalPickEntities,
  neighborhoods: getNeighborhoodEntities,
  categories: getCategoryEntities,
  places: getPlaceEntities,
}

export function getGraphMeta() {
  return {
    version: GRAPH_VERSION,
    source:
      'Calpulli CDMX authoritative data files (journeysData, selfGuidesData, cdmxMapsData, MDX)',
    license: 'MIT — ver LICENSE del repositorio',
    generatedAt: new Date().toISOString(),
  }
}
