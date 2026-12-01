// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Regression tests: Data Integrity & Cross-Source Consistency for Calpulli CDMX.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const siteMetadata = require(path.join(root, 'data', 'siteMetadata.js'))
const siteUrl = (siteMetadata.siteUrl || '').replace(/\/+$/, '')

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'))
}

function run() {
  const tours = readJson('public/knowledge/tours.json')
  const journeys = readJson('public/knowledge/journeys.json')
  const itineraries = readJson('public/knowledge/itineraries.json')
  const places = readJson('public/knowledge/places.json')
  const neighborhoods = readJson('public/knowledge/neighborhoods.json')
  const index = readJson('public/knowledge/index.json')
  const taxonomies = readJson('public/knowledge/taxonomies.json')
  const relationships = readJson('public/knowledge/relationships.json')
  const openapi = readJson('public/openapi.json')
  const llms = fs.readFileSync(path.join(root, 'public/llms.txt'), 'utf8')
  const llmsFull = fs.readFileSync(path.join(root, 'public/llms-full.txt'), 'utf8')
  const robots = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8')

  // 1. No mock tours or mock places in public exports
  assert.equal(tours.data.length, 0, 'tours.json must be empty while mock toursData is sealed')
  assert.equal(places.data.length, 0, 'places.json must not contain legacy mock tour places')
  assert.equal(index.counts.tours, 0)
  assert.equal(index.counts.journeys, 7)

  // 2. Snapshot consistency across all exports
  const timestamps = new Set(
    [tours, journeys, itineraries, places, neighborhoods, index, taxonomies, relationships].map(
      (d) => d.generatedAt
    )
  )
  assert.equal(
    timestamps.size,
    1,
    'All knowledge exports must share the same generatedAt timestamp'
  )

  // 3. Journeys integrity: all 7 published, real MXN prices, no fake ratings
  assert.equal(journeys.data.length, 7)
  const seenIds = new Set()
  for (const j of journeys.data) {
    assert.ok(!seenIds.has(j.id), `Duplicate journey id: ${j.id}`)
    seenIds.add(j.id)
    assert.equal(j.editorialStatus, 'publicado', `${j.id} must be publicado`)
    assert.ok(j.momentCount > 0, `${j.id} must have momentCount > 0`)
    assert.equal(j.priceCurrency, 'MXN')
    assert.ok(typeof j.priceMXN === 'number' && j.priceMXN > 0, `${j.id} must have valid priceMXN`)
    assert.equal(j.rating, null, `${j.id} must not have fake rating`)
    assert.equal(j.reviewCount, 0, `${j.id} must not have fake reviewCount`)
    assert.ok(j.absoluteUrl.startsWith(siteUrl), `${j.id} absoluteUrl must match siteUrl`)

    // Cross-source: llms.txt & llms-full.txt must match journey URL and price
    assert.ok(llms.includes(`${siteUrl}${j.url}`), `llms.txt missing ${j.url}`)
    assert.ok(llmsFull.includes(`${siteUrl}${j.url}`), `llms-full.txt missing ${j.url}`)
    assert.ok(llms.includes(`$${j.priceMXN} MXN`), `llms.txt missing $${j.priceMXN} MXN`)
    assert.ok(llmsFull.includes(`$${j.priceMXN} MXN`), `llms-full.txt missing $${j.priceMXN} MXN`)
  }

  // 4. OpenAPI consistency
  assert.equal(
    openapi.servers[0].url,
    siteUrl,
    'OpenAPI server URL must match siteMetadata.siteUrl'
  )
  const entityEnum = openapi.paths['/api/knowledge/{entity}'].get.parameters[0].schema.enum
  assert.ok(entityEnum.includes('journeys'), 'OpenAPI entity enum must include journeys')

  // 5. Robots.txt allows public knowledge discovery
  assert.ok(robots.includes('Allow: /api/knowledge/'))
  assert.ok(robots.includes('Allow: /llms.txt'))
  assert.ok(robots.includes(`Sitemap: ${siteUrl}/sitemap.xml`))

  console.log('knowledge-integrity.test.mjs: ALL PASSED')
}

run()
