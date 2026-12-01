// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Valida knowledge exports: JSON válido, envelope, snapshot consistency, IDs únicos/estables,
// URLs canónicas consistentes, relaciones que resuelven, provenance completa,
// integridad editorial/precios/ratings/temporal, sin secretos.
// Uso: node scripts/validate-knowledge.js [dir]
// Exit 1 si encuentra errores críticos.
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const targetDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, 'public', 'knowledge')

const errors = []
const warnings = []
const info = []

const fail = (msg) => errors.push(msg)
const warn = (msg) => warnings.push(msg)
const note = (msg) => info.push(msg)

const SECRET_PATTERNS = [/sk-[A-Za-z0-9]{10,}/, /ghp_[A-Za-z0-9]+/, /AKIA[0-9A-Z]{16}/, /xox[bap]-/]

function load(name) {
  const p = path.join(targetDir, name)
  if (!fs.existsSync(p)) {
    fail(`missing file: ${path.relative(root, p)}`)
    return null
  }
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch (e) {
    fail(`invalid JSON: ${name}: ${e.message}`)
    return null
  }
}

const files = [
  'tours.json',
  'journeys.json',
  'itineraries.json',
  'places.json',
  'neighborhoods.json',
  'index.json',
  'taxonomies.json',
  'relationships.json',
]
const docs = {}
for (const f of files) docs[f] = load(f)

// 1. Envelope & Snapshot Consistency
const timestamps = new Set()
const nowMs = Date.now()

for (const [f, d] of Object.entries(docs)) {
  if (!d) continue
  for (const k of ['schemaVersion', 'generatedAt', 'entity']) {
    if (!d[k]) fail(`${f}: missing envelope field ${k}`)
  }
  if (d.generatedAt) {
    timestamps.add(d.generatedAt)
    const genMs = new Date(d.generatedAt).getTime()
    if (Number.isNaN(genMs)) {
      fail(`${f}: invalid generatedAt timestamp (${d.generatedAt})`)
    } else if (genMs > nowMs + 60_000) {
      fail(`${f}: generatedAt is in the future (${d.generatedAt})`)
    }
  }
  if (d.total !== undefined && d.count !== undefined && d.data && d.count !== d.data.length) {
    fail(`${f}: count (${d.count}) != data.length (${d.data.length})`)
  }
}

if (timestamps.size > 1) {
  fail(`snapshot mismatch: multiple generatedAt timestamps found (${[...timestamps].join(', ')})`)
}

// 2. IDs únicos + URLs + provenance + ratings/precios + temporal en entidades con data[]
const seenIds = new Map()
const exportedEntityIds = new Set()
const origins = new Set()

for (const [f, d] of Object.entries(docs)) {
  if (!d || !Array.isArray(d.data)) continue
  for (const e of d.data) {
    if (e.id === undefined || e.type === undefined) continue
    if (!e.id || !e.type) {
      fail(`${f}: entity without id/type`)
      continue
    }

    const key = `${e.type}:${e.id}`
    if (seenIds.has(key)) fail(`duplicate id: ${key} (in ${f} and ${seenIds.get(key)})`)
    else seenIds.set(key, f)

    exportedEntityIds.add(e.id)

    if (e.absoluteUrl) {
      try {
        origins.add(new URL(e.absoluteUrl).origin)
      } catch {
        fail(`${f}:${e.id}: invalid absoluteUrl (${e.absoluteUrl})`)
      }
      if (e.url && !String(e.absoluteUrl).endsWith(e.url)) {
        fail(`${f}:${e.id}: absoluteUrl (${e.absoluteUrl}) does not end with url (${e.url})`)
      }
    }

    if (e.canonicalUrl) {
      if (!String(e.canonicalUrl).startsWith('https://')) {
        fail(`${f}:${e.id}: canonicalUrl not absolute (${e.canonicalUrl})`)
      }
      if (e.url && !String(e.canonicalUrl).endsWith(e.url)) {
        fail(`${f}:${e.id}: canonicalUrl does not end with url`)
      }
    }

    if (e.provenance) {
      for (const k of ['source', 'sourceType', 'sourceUrl', 'freshnessStatus']) {
        if (e.provenance[k] === undefined) fail(`${f}:${e.id}: provenance missing ${k}`)
      }
      if (e.provenance.verifiedAt) {
        const vMs = new Date(e.provenance.verifiedAt).getTime()
        if (Number.isNaN(vMs)) {
          fail(`${f}:${e.id}: invalid provenance.verifiedAt (${e.provenance.verifiedAt})`)
        } else if (vMs > nowMs + 86_400_000) {
          fail(`${f}:${e.id}: provenance.verifiedAt is in the future (${e.provenance.verifiedAt})`)
        }
      }
      if (e.provenance.freshnessStatus === 'reviewDue') {
        warn(`${f}:${e.id}: freshnessStatus is reviewDue`)
      }
    }

    // Integridad de ratings/reviews: prohibido exponer ratings o reviews mock
    if (typeof e.rating === 'number' && e.rating > 0) {
      fail(`${f}:${e.id}: unexpected numeric rating (${e.rating}) without verified review source`)
    }
    if (typeof e.reviewCount === 'number' && e.reviewCount > 0) {
      fail(`${f}:${e.id}: unexpected reviewCount (${e.reviewCount}) without verified review source`)
    }
  }
}

if (origins.size > 1) {
  fail(`inconsistent base origins across exports: ${[...origins].join(', ')}`)
}

// 3. Integridad editorial específica de tours.json (debe estar vacío mientras toursData esté sellado)
const toursDoc = docs['tours.json']
if (toursDoc && Array.isArray(toursDoc.data)) {
  if (toursDoc.data.length > 0) {
    fail(
      `tours.json contains ${toursDoc.data.length} tours — mock/legacy toursData must not be exported`
    )
  } else {
    note('tours.json: 0 tours (mock catalog sealed as expected)')
  }
}

// 4. Integridad editorial y de precios de journeys.json
const journeysDoc = docs['journeys.json']
if (journeysDoc && Array.isArray(journeysDoc.data)) {
  const validStatuses = new Set(['publicado', 'en construccion'])
  for (const j of journeysDoc.data) {
    if (!j.name?.es || !j.name?.en) fail(`journeys.json:${j.id}: missing localized name`)
    if (!j.description?.es || !j.description?.en) {
      fail(`journeys.json:${j.id}: missing localized description`)
    }
    if (!validStatuses.has(j.editorialStatus)) {
      fail(`journeys.json:${j.id}: invalid editorialStatus (${j.editorialStatus})`)
    }
    if (j.editorialStatus === 'en construccion') {
      warn(
        `journeys.json:${j.id}: editorialStatus is 'en construccion' (momentCount=${j.momentCount})`
      )
    }
    if (j.editorialStatus === 'publicado' && (!j.momentCount || j.momentCount <= 0)) {
      fail(`journeys.json:${j.id}: marked 'publicado' but momentCount is ${j.momentCount}`)
    }
    if (j.priceMXN != null) {
      if (typeof j.priceMXN !== 'number' || j.priceMXN <= 0) {
        fail(`journeys.json:${j.id}: invalid priceMXN (${j.priceMXN})`)
      }
      if (j.priceCurrency && j.priceCurrency !== 'MXN') {
        fail(`journeys.json:${j.id}: expected priceCurrency MXN, got ${j.priceCurrency}`)
      }
    }
  }
  note(`journeys.json: ${journeysDoc.data.length} journeys validated`)
}

// 5. Relaciones resuelven (relationships.json contra IDs conocidos)
if (docs['relationships.json']?.data) {
  for (const r of docs['relationships.json'].data) {
    for (const end of [r.from, r.to]) {
      if (!end) {
        fail(`relationship without endpoint: ${JSON.stringify(r).slice(0, 80)}`)
        continue
      }
      const m = String(end).match(/^([a-z]+):(.+)$/)
      if (!m) {
        fail(`relationship endpoint without type prefix: ${end}`)
        continue
      }
      const prefix = m[1]
      // Entidades exportadas directamente en public/knowledge/*.json deben existir
      if (['tour', 'journey', 'guide', 'neighborhood', 'place'].includes(prefix)) {
        if (!exportedEntityIds.has(end)) {
          fail(`broken relationship endpoint: ${end} (not found in exported entities)`)
        }
      }
    }
    if (!r.relation) fail('relationship without relation name')
  }
  note(`relationships.json: ${docs['relationships.json'].data.length} relationships validated`)
}

// 6. Sin secretos ni residuos de mock en ningún export
for (const [f, d] of Object.entries(docs)) {
  if (!d) continue
  const raw = JSON.stringify(d)
  for (const re of SECRET_PATTERNS) {
    if (re.test(raw)) fail(`${f}: possible secret pattern ${re}`)
  }
  if (/ADMIN_EMAILS|TURSO_|STRIPE_SECRET|OPENROUTER_API_KEY/.test(raw)) {
    fail(`${f}: admin/secret key leaked`)
  }
  if (/AggregateRating|Demo Customer/.test(raw)) {
    fail(`${f}: mock rating/customer artifact leaked`)
  }
}

for (const n of info) console.log(`info: ${n}`)
if (warnings.length) {
  console.warn(`warnings (${warnings.length}):`)
  for (const w of warnings) console.warn(` - ${w}`)
}

if (errors.length) {
  console.error(`validate-knowledge: ${errors.length} error(es)`)
  for (const e of errors) console.error(` - ${e}`)
  process.exit(1)
}
console.log('validate-knowledge: OK')
