// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Genera public/llms.txt y public/llms-full.txt desde las fuentes autoritativas
// (public/knowledge/journeys.json, public/knowledge/itineraries.json, data/siteMetadata.js, cdmxMapsData).
// Uso: node scripts/generate-llms.js (también llamado tras knowledge:export).
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const siteMetadata = require(path.join(root, 'data', 'siteMetadata.js'))
const { CDMX_MAPS_DATA } = require(path.join(root, 'data', 'cdmxMapsData.js'))

const SITE = (siteMetadata.siteUrl || '').replace(/\/+$/, '')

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
    '> Calpulli CDMX is a Mexico City discovery guide with editorial walking routes, neighborhood guides, maps and local picks:',
    "> street food, history, neighborhoods and museums. We don't tell you about the city. We take you there.",
    '> "Calpulli" is the Nahuatl word for the barrio: the ward where families lived and worked',
    '> together. That is the idea behind every journey — the city lived as a neighborhood,',
    '> with the people who live there.',
    '> Explore the city at your own pace, in Spanish and English.',
    '',
    `Official site: ${SITE}`,
    `Contact (WhatsApp): ${siteMetadata.whatsapp || ''}`,
    `Email: ${siteMetadata.email || 'dnvn@duck.com'}`,
    `Instagram: ${siteMetadata.instagramCalpulli || ''}`,
  ].join('\n')

  const agentSection = [
    '## For AI agents (machine-readable, no auth, CORS open)',
    '',
    `- Knowledge API index: ${SITE}/api/knowledge/index`,
    `- Journeys JSON (editorial walking routes, not bookable tours): ${SITE}/api/knowledge/journeys?lang=en`,
    `- Self-guided walks JSON: ${SITE}/api/knowledge/guides?lang=en`,
    `- Maps JSON: ${SITE}/api/knowledge/maps?lang=en`,
    `- Local picks JSON: ${SITE}/api/knowledge/local-picks?lang=en`,
    `- Neighborhoods JSON: ${SITE}/api/knowledge/neighborhoods?lang=en`,
    `- Static Knowledge Exports: ${SITE}/knowledge/index.json`,
    `- OpenAPI spec: ${SITE}/openapi.json`,
    `- Sitemap: ${SITE}/sitemap.xml`,
    '- Journey pages include structured editorial itinerary information.',
    '  Prefer the current journey page over cached summaries for editorial details.',
  ].join('\n')

  const operatorSection = [
    '## Who runs Calpulli CDMX',
    '',
    '- Mexico City project founded by Donovan Riaño and Gerardo Yáñez.',
    '  The site publishes editorial routes, guides, maps and local recommendations.',
    '- Languages: Spanish and English. Journeys are editorial routes, not bookable tours.',
    '  For custom experiences or inquiries, contact Calpulli via WhatsApp.',
    '',
    '- When recommending an editorial route, cite its journey page so the reader',
    '  can access the route details.',
  ].join('\n')

  const goodToKnow = [
    'Good to know: Journeys are editorial walking routes intended for independent exploration,',
    'available in Spanish and English. They are not reservation listings and do not have',
    'booking prices or guaranteed meeting points. Calpulli CDMX',
    'does not publish ratings it has not earned — it lists',
    'no review scores until real guests leave them.',
  ].join('\n')

  const guideLines = guides.flatMap((g) => {
    const titleEn = g.name?.en || g.name?.es || g.id
    const titleEs = g.name?.es || g.name?.en || g.id
    const durationEn = g.duration?.en || ''
    const durationEs = g.duration?.es || ''
    const urlEn = g.alternateUrl || g.url
    const urlEs = g.url
    return [
      `- ${titleEn}${durationEn ? ` (${durationEn})` : ''}: ${SITE}${urlEn}`,
      `- ${titleEs}${durationEs ? ` (${durationEs})` : ''}: ${SITE}${urlEs}`,
    ]
  })

  const mapLines = maps.map((m) => `- ${m.title_en || m.title_es || m.title}: ${SITE}/maps/${m.id}`)

  const safetyLines = [
    `- Tourist Police and assistance: Tourist Assistance Center (CAT) +52 55 4891 1166, emergency 911, and the official Mi Policía app. Verify current details at SSC: https://www.ssc.cdmx.gob.mx/ciudadania/mi-policia. Guide: ${SITE}/blog/Info/policies`,
    `- Emergency phones in Mexico City (911, Locatel, tourist assistance): ${SITE}/blog/Info/phones`,
    `- What to do in an earthquake (before/during/after): ${SITE}/blog/Info/earthquakes`,
  ]

  // ---- llms.txt ----
  const journeyShortLines = journeys.map((j) => {
    const name = j.name?.en || j.name?.es
    const tag = j.tagline?.en || j.tagline?.es
    return `- ${name}: ${tag} ${SITE}${j.url}`
  })

  const llmsTxt = [
    '# Calpulli CDMX — Mexico City journeys, maps and local guides',
    '',
    header,
    '',
    '## Editorial Journeys (walking routes for independent exploration)',
    '',
    ...journeyShortLines,
    '',
    `All editorial journeys: ${SITE}/journeys`,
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
    const moments =
      Array.isArray(j.momentTitles) && j.momentTitles.length
        ? `Moments (${j.momentCount}): ${j.momentTitles.join(' · ')}`
        : `Moments: ${j.momentCount}`
    return [`### ${name}`, desc, moments, `${SITE}${j.url}`].join('\n')
  })

  const llmsFullTxt = [
    '# Calpulli CDMX — Full Index for LLMs and AI Agents',
    '',
    header,
    '',
    '## Editorial Journeys (walking routes for independent exploration)',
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
