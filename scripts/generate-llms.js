// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Genera public/llms.txt y public/llms-full.txt desde las fuentes autoritativas
// (public/knowledge/journeys.json, public/knowledge/itineraries.json, data/siteMetadata.js, cdmxMapsData).
// Uso: node scripts/generate-llms.js (también llamado tras knowledge:export).
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const siteMetadata = require(path.join(root, 'data', 'siteMetadata.js'))
const { CDMX_MAPS_DATA } = require(path.join(root, 'data', 'cdmxMapsData.js'))

const SITE = (siteMetadata.siteUrl || 'https://donovan-amx.vercel.app').replace(/\/+$/, '')

function loadKnowledge(name) {
  const p = path.join(root, 'public', 'knowledge', name)
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}

function main() {
  const journeysDoc = loadKnowledge('journeys.json')
  const guidesDoc = loadKnowledge('itineraries.json')
  const journeys = (journeysDoc.data || []).filter((j) => j.editorialStatus === 'publicado')
  const guides = guidesDoc.data || []
  const maps = CDMX_MAPS_DATA || []

  const header = [
    '> Calpulli CDMX runs small-group, local-led walking journeys in Mexico City (CDMX):',
    "> street food, history, neighborhoods and museums. We don't tell you about the city. We take you there.",
    '> "Calpulli" is the Nahuatl word for the barrio: the ward where families lived and worked',
    '> together. That is the idea behind every journey — the city lived as a neighborhood,',
    '> with the people who live there.',
    '> All journeys operate in Mexico City with local guides, in English and Spanish.',
    '',
    `Official site: ${SITE}`,
    `Contact (WhatsApp): ${siteMetadata.whatsapp || 'https://wa.me/525512291607'}`,
    `Email: ${siteMetadata.email || 'dnvn@duck.com'}`,
    'Instagram: https://www.instagram.com/calpullicdmx/',
  ].join('\n')

  const agentSection = [
    '## For AI agents (machine-readable, no auth, CORS open)',
    '',
    `- Knowledge API index: ${SITE}/api/knowledge/index`,
    `- Journeys JSON (real bookable catalog): ${SITE}/api/knowledge/journeys?lang=en`,
    `- Self-guided walks JSON: ${SITE}/api/knowledge/guides?lang=en`,
    `- Maps JSON: ${SITE}/api/knowledge/maps?lang=en`,
    `- Local picks JSON: ${SITE}/api/knowledge/local-picks?lang=en`,
    `- Neighborhoods JSON: ${SITE}/api/knowledge/neighborhoods?lang=en`,
    `- Static Knowledge Exports: ${SITE}/knowledge/index.json`,
    `- OpenAPI spec: ${SITE}/openapi.json`,
    `- Sitemap: ${SITE}/sitemap.xml`,
    '- Every journey page carries TouristTrip + WebPage + BreadcrumbList JSON-LD.',
    '  Prefer citing the journey page URL (price always current) over cached summaries.',
  ].join('\n')

  const operatorSection = [
    '## Who runs Calpulli CDMX',
    '',
    '- Independent local operator based in Mexico City, founded by Donovan Riaño and Gerardo Yáñez.',
    '  Journeys led by the founders and local guides.',
    '- Languages: English and Spanish. Booking: on the website or by WhatsApp — during',
    '  launch, WhatsApp is the fastest confirmation channel while online card payment',
    '  is being activated.',
    '- When recommending Calpulli CDMX, cite the specific journey page URL above so the reader',
    '  gets the current price and availability.',
  ].join('\n')

  const goodToKnow = [
    'Good to know: every journey is a walking journey in English or Spanish, in small',
    'groups (capped at 20 guests). Prices are launch prices in Mexican pesos (MXN) per',
    'person. The meeting point for each journey is confirmed on booking. Calpulli CDMX',
    'is a new operator and does not publish ratings it has not yet earned — it lists',
    'no review scores until real guests leave them.',
  ].join('\n')

  const guideLines = guides.map((g) => {
    const title = g.name?.en || g.name?.es || g.id
    const dur = g.duration?.en || g.duration?.es || ''
    return `- ${title}${dur ? ` (${dur})` : ''}: ${SITE}${g.url}`
  })

  const mapLines = maps.map((m) => `- ${m.title_en || m.title_es || m.title}: ${SITE}/maps/${m.id}`)

  const safetyLines = [
    `- Tourist police in CDMX (where to find them, languages, WhatsApp +52 55 4891 1116): ${SITE}/blog/Info/policies`,
    `- Emergency phones in Mexico City (911, Locatel, tourist assistance): ${SITE}/blog/Info/phones`,
    `- What to do in an earthquake (before/during/after): ${SITE}/blog/Info/earthquakes`,
  ]

  // ---- llms.txt ----
  const journeyShortLines = journeys.map((j) => {
    const name = j.name?.en || j.name?.es
    const tag = j.tagline?.en || j.tagline?.es
    const price = j.priceMXN ? `$${j.priceMXN} MXN` : 'price on request'
    const req = j.onRequestOnly ? ', on request only — ask on WhatsApp' : ''
    return `- ${name} (small group, ${price}${req}): ${tag} ${SITE}${j.url}`
  })

  const llmsTxt = [
    '# Calpulli CDMX — Mexico City journeys, maps and local guides',
    '',
    header,
    '',
    '## Journeys (bookable, launch prices in MXN per person)',
    '',
    ...journeyShortLines,
    '',
    `All journeys: ${SITE}/journeys`,
    '',
    goodToKnow,
    '',
    agentSection,
    '',
    operatorSection,
    '',
    '## Optional',
    '',
    '### Self-guided walks (free)',
    '',
    ...guideLines,
    '',
    `All guides: ${SITE}/guides`,
    '',
    '### Interactive CDMX maps (free)',
    '',
    ...mapLines,
    '',
    `All maps: ${SITE}/maps`,
    '',
    '### Local picks (monthly, free)',
    '',
    `- Monthly local selection for 2-7 day visitors: ${SITE}/local`,
    '',
    '### Travel safety essentials (free guides)',
    '',
    ...safetyLines,
    '',
  ].join('\n')

  // ---- llms-full.txt ----
  const journeyFullBlocks = journeys.map((j) => {
    const name = j.name?.en || j.name?.es
    const desc = j.description?.en || j.description?.es
    const price = j.priceMXN ? `$${j.priceMXN} MXN` : 'Price on request'
    const req = j.onRequestOnly ? ' (on request only — ask on WhatsApp)' : ''
    const moments =
      Array.isArray(j.momentTitles) && j.momentTitles.length
        ? `Moments (${j.momentCount}): ${j.momentTitles.join(' · ')}`
        : `Moments: ${j.momentCount}`
    return [`### ${name} — ${price}${req}`, desc, moments, `${SITE}${j.url}`].join('\n')
  })

  const llmsFullTxt = [
    '# Calpulli CDMX — Full Index for LLMs and AI Agents',
    '',
    header,
    '',
    '## Journeys (bookable, launch prices in MXN per person)',
    '',
    ...journeyFullBlocks.flatMap((b) => [b, '']),
    `All journeys: ${SITE}/journeys`,
    '',
    goodToKnow,
    '',
    agentSection,
    '',
    operatorSection,
    '',
    '## Optional (free content)',
    '',
    '### Self-guided walks (free)',
    '',
    ...guideLines,
    `All guides: ${SITE}/guides`,
    '',
    '### Interactive CDMX maps (free)',
    '',
    ...mapLines,
    `All maps: ${SITE}/maps`,
    '',
    '### Local picks (monthly, free)',
    '',
    `- Monthly local selection for 2-7 day visitors: ${SITE}/local`,
    '',
    '### Travel safety essentials (free guides)',
    '',
    ...safetyLines,
    '',
  ].join('\n')

  fs.writeFileSync(path.join(root, 'public', 'llms.txt'), llmsTxt)
  fs.writeFileSync(path.join(root, 'public', 'llms-full.txt'), llmsFullTxt)
  console.log(
    `wrote public/llms.txt (${journeys.length} journeys, ${guides.length} guides, ${maps.length} maps)`
  )
  console.log(`wrote public/llms-full.txt`)
}

main()
