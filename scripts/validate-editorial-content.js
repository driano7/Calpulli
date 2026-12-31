// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Validación editorial para evitar regresiones de contenido, placeholders y venta accidental de Journeys.
// Uso: node scripts/validate-editorial-content.js

const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const errors = []
const note = (message) => console.log(`ok: ${message}`)
const fail = (message) => errors.push(message)

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

const journeyFiles = walk(path.join(root, 'data', 'journeys')).filter((file) =>
  /\.(js|ts|tsx)$/.test(file)
)

for (const file of journeyFiles) {
  const source = fs.readFileSync(file, 'utf8')
  const relative = path.relative(root, file)

  if (/^\s*price\s*:\s*(?!null\b)\d+/m.test(source)) {
    fail(`${relative}: editorial Journey must not define a commercial price`)
  }
}

const journeyRegistry = fs.readFileSync(path.join(root, 'data', 'journeysData.js'), 'utf8')
if (/^\s*price\s*:/m.test(journeyRegistry)) {
  fail('journeysData.js: editorial Journey registry must not define prices')
}
const editorialPolicy = fs.readFileSync(
  path.join(root, 'lib', 'journeys', 'editorialPolicy.js'),
  'utf8'
)
if (!editorialPolicy.includes('EDITORIAL_JOURNEY_IDS')) {
  fail('editorialPolicy.js: central non-bookable Journey policy is missing')
}
const editorialIdRegistry = fs.readFileSync(
  path.join(root, 'data', 'editorialJourneyIds.js'),
  'utf8'
)
for (const id of [
  'luchas',
  'chapultepec',
  'jamaica',
  'centro',
  'roma',
  'antropologia',
  'coyoacan',
]) {
  if (!editorialIdRegistry.includes(`'${id}'`)) {
    fail(`editorialJourneyIds.js: missing editorial Journey id ${id}`)
  }
}
if (editorialPolicy.includes('@/data/journeysData')) {
  fail('editorialPolicy.js: cart policy must not import the full Journey content bundle')
}

const centroPath = path.join(root, 'data', 'journeys', 'centro.js')
const centro = fs.readFileSync(centroPath, 'utf8')
const corruptedSpanish = [
  ['Arabic text residue', /الأسئلة/],
  ['English fragment "ducts"', /\bducts\b/i],
  ['English fragment "thicken"', /\bthicken\b/i],
  ['English phrase "mashed-ups"', /mashed-ups/i],
  ['English fragment "metabolite"', /\bmetabolite\b/i],
  ['English fragment "por gravity"', /por\s+gravity/i],
  ['Malformed "fontbrería"', /fontbrería/i],
  ['Malformed archaeological phrase', /elems museums borde/i],
  ['Malformed "seciplina"', /seciplina/i],
  ['Malformed "rexglas"', /rexglas/i],
  ['Mixed "cerámica de fired"', /cerámica\s+de\s+fired/i],
  ['Malformed "realístic"', /realístic/i],
  ['Malformed "seresponsible"', /seresponsible/i],
  ['Accidental pipe in "Marcaron"', /\|Marcaron/],
  ['English "tender" in Spanish intro', /el\s+tender\b/i],
]
for (const [label, pattern] of corruptedSpanish) {
  if (pattern.test(centro)) fail(`data/journeys/centro.js: ${label}`)
}
note('Centro Spanish source has no known corruption markers')

const journeyComponents = walk(path.join(root, 'components', 'journeys')).filter((file) =>
  /\.(tsx|jsx|js)$/.test(file)
)
for (const file of journeyComponents) {
  const source = fs.readFileSync(file, 'utf8')
  const relative = path.relative(root, file)
  if (/Recurso pendiente\s*:|Imagen pendiente de verificar/i.test(source)) {
    fail(`${relative}: internal placeholder label is exposed in public UI`)
  }
}

const togglePath = path.join(root, 'components', 'journeys', 'DetailToggle.tsx')
const toggle = fs.readFileSync(togglePath, 'utf8')
if (/Reserva por|Book for|checkout\?journey|journeySlug|price\s*\??:/.test(toggle)) {
  fail('DetailToggle.tsx: editorial Journey control must not contain booking or pricing behavior')
}

const checkoutPath = path.join(root, 'pages', 'checkout.jsx')
const checkout = fs.readFileSync(checkoutPath, 'utf8')
if (/Agregar más journeys|Add more journeys|journey\.price|pickLocalized/.test(checkout)) {
  fail('checkout.jsx: editorial Journeys must not be offered for purchase')
}
if (!checkout.includes('hasEditorialJourneyInCart') || !checkout.includes('isEditorialJourneyId')) {
  fail('checkout.jsx: stale editorial Journey cart items must be blocked')
}

const guardedBookingApis = [
  'pages/api/stripe/checkout.js',
  'pages/api/stripe/confirm.js',
  'pages/api/bookings/cash.js',
  'pages/api/bookings/crypto.js',
  'pages/api/bookings/crypto/quote.js',
]
for (const relative of guardedBookingApis) {
  const source = fs.readFileSync(path.join(root, relative), 'utf8')
  if (!source.includes('getEditorialJourneyItems')) {
    fail(`${relative}: server must reject editorial Journey bookings`)
  }
}

const cartStorePath = path.join(root, 'lib', 'store', 'useCartStore.ts')
const cartStore = fs.readFileSync(cartStorePath, 'utf8')
if (!cartStore.includes('isEditorialJourneyId(payload.experienceId)')) {
  fail('useCartStore.ts: editorial Journeys must not be addable to the cart')
}
if (!cartStore.includes('!isEditorialJourneyId(item?.experienceId)')) {
  fail('useCartStore.ts: persisted editorial Journey cart items must be filtered')
}

const pricingSource = fs.readFileSync(path.join(root, 'lib', 'partners', 'index.ts'), 'utf8')
if (
  pricingSource.includes("from '../../data/journeysData'") ||
  /journey\?\.price/.test(pricingSource)
) {
  fail('lib/partners/index.ts: editorial Journeys must not have a commercial price source')
}

const knowledgePath = path.join(root, 'public', 'knowledge', 'journeys.json')
if (fs.existsSync(knowledgePath)) {
  const knowledge = JSON.parse(fs.readFileSync(knowledgePath, 'utf8'))
  if (/el\s+tender\b/i.test(JSON.stringify(knowledge))) {
    fail('journeys.json: English word tender remains in Spanish Journey content')
  }
  for (const journey of knowledge.data || []) {
    if (journey.isBookable !== false) {
      fail(`journeys.json:${journey.id}: editorial Journey must have isBookable=false`)
    }
    if (journey.priceMXN != null) {
      fail(`journeys.json:${journey.id}: editorial Journey must not expose priceMXN`)
    }
  }
}
note('Knowledge export marks all Journeys as non-bookable and without prices')

if (errors.length) {
  console.error(`validate-editorial-content: ${errors.length} error(s)`)
  for (const error of errors) console.error(` - ${error}`)
  process.exit(1)
}
console.log('validate-editorial-content: OK')
