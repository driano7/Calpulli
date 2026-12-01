// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Regression tests for the central knowledge service (lib/knowledge/service.js),
// graph (lib/knowledge/graph.js), and MCP handler (lib/mcp/handler.js)
// against real traveler scenarios.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')

async function loadModules() {
  const esbuild = require(path.join(root, 'node_modules', 'esbuild'))
  const atAlias = {
    name: 'at-alias',
    setup(build) {
      build.onResolve({ filter: /^@\// }, (args) => {
        const base = path.join(root, args.path.slice(2))
        for (const cand of [base, `${base}.js`, `${base}.ts`, path.join(base, 'index.js')]) {
          try {
            if (fs.statSync(cand).isFile()) return { path: cand }
          } catch {
            /* next */
          }
        }
        return { path: base, external: false }
      })
    },
  }

  const entry = `
    export * as service from ${JSON.stringify(path.join(root, 'lib/knowledge/service.js'))};
    export * as graph from ${JSON.stringify(path.join(root, 'lib/knowledge/graph.js'))};
    export * as mcp from ${JSON.stringify(path.join(root, 'lib/mcp/handler.js'))};
  `
  const tmpEntry = path.join(os.tmpdir(), `calpulli-test-entry-${Date.now()}.mjs`)
  const tmpBundle = path.join(os.tmpdir(), `calpulli-test-bundle-${Date.now()}.cjs`)
  fs.writeFileSync(tmpEntry, entry)
  try {
    const result = await esbuild.build({
      entryPoints: [tmpEntry],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node18',
      write: false,
      plugins: [atAlias],
    })
    fs.writeFileSync(tmpBundle, result.outputFiles[0].text)
    return require(tmpBundle)
  } finally {
    try {
      fs.unlinkSync(tmpEntry)
    } catch {
      /* noop */
    }
    try {
      fs.unlinkSync(tmpBundle)
    } catch {
      /* noop */
    }
  }
}

async function run() {
  const { service, graph, mcp } = await loadModules()

  // 1. "Tengo 3 horas en el Centro Histórico, ¿qué puedo hacer?"
  {
    const strict3h = service.searchEntities({
      neighborhood: 'Centro Histórico',
      maxDurationMinutes: 180,
    })
    assert.ok(strict3h.data.some((e) => e.id === 'guide:centro-palacios'))
    assert.ok(strict3h.data.every((e) => e.durationMinutes <= 180))

    const flex3h20 = service.searchEntities({
      neighborhood: 'Centro Histórico',
      maxDurationMinutes: 200,
    })
    const ids = flex3h20.data.map((e) => e.id)
    assert.ok(ids.includes('journey:centro'), 'Should include journey:centro (190 min)')
    assert.ok(ids.includes('guide:centro-palacios'), 'Should include guide:centro-palacios (75 min)')
  }

  // 2. "Quiero conocer mercados tradicionales."
  {
    const res = service.searchEntities({ q: 'Quiero conocer mercados tradicionales.' })
    assert.ok(res.data.length >= 1, 'Should find market-related offerings')
    assert.ok(
      res.data.some((e) => e.id === 'journey:jamaica'),
      'Should include Mercado de Jamaica journey'
    )
  }

  // 3. "Me interesa arquitectura y cultura."
  {
    const res = service.searchEntities({ interests: ['arquitectura', 'cultura'] })
    assert.ok(res.data.length >= 2, 'Should match architecture & culture journeys/guides')
    assert.ok(
      res.data.every(
        (e) =>
          (e.themes || []).includes('architecture') || (e.themes || []).includes('culture')
      )
    )
  }

  // 4. "Estoy en Roma, ¿qué puedo hacer?"
  {
    const res = service.searchEntities({ neighborhood: 'Roma' })
    assert.ok(res.data.some((e) => e.id === 'journey:roma'), 'Should find journey:roma')
  }

  // 5. "Quiero conocer la lucha libre mexicana."
  {
    const res = service.searchEntities({ q: 'Quiero conocer la lucha libre mexicana.' })
    assert.ok(res.data.length >= 1)
    assert.equal(res.data[0].id, 'journey:luchas', 'Top hit should be journey:luchas')
  }

  // 6. "Tengo medio día y 700 pesos."
  {
    const plan = service.buildPlan({ timeAvailableMinutes: 240, budgetMaxMXN: 700 })
    assert.ok(plan.options.length > 0, 'Should return options within 700 MXN and 240 min')
    for (const opt of [...plan.options, ...plan.alternatives]) {
      assert.ok(
        opt.isFree === true || (typeof opt.priceMXN === 'number' && opt.priceMXN <= 700),
        `Budget violated by ${opt.id}: priceMXN=${opt.priceMXN}, isFree=${opt.isFree}`
      )
      assert.ok(
        opt.durationMinutes != null && opt.durationMinutes <= 240,
        `Duration violated by ${opt.id}: ${opt.durationMinutes}`
      )
    }
    const allIds = [...plan.options, ...plan.alternatives].map((o) => o.id)
    assert.ok(!allIds.includes('journey:luchas'), '999 MXN luchas must not fit 700 MXN')
    assert.ok(!allIds.includes('journey:chapultepec'), '849 MXN chapultepec must not fit 700 MXN')
  }

  // 7. "¿Qué puedo hacer gratis?"
  {
    const res = service.searchEntities({ freeOnly: true, includeDiscovery: true })
    assert.ok(res.data.length >= 5, 'Should return free guides and maps')
    assert.ok(
      res.data.every((e) => e.isFree === true && e.priceMXN === 0),
      'freeOnly must only return explicitly free entities'
    )
    assert.ok(
      !res.data.some((e) => e.type === 'Journey'),
      'Paid journeys must never appear in freeOnly'
    )
    assert.ok(
      !res.data.some((e) => e.priceStatus === 'unknown'),
      'Unknown-price entities must never be treated as free'
    )
  }

  // 8. "Es mi primera vez en CDMX." (MCP suggest_for_first_time_visitor)
  {
    const mcpRes = await mcp.handleMcpRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'suggest_for_first_time_visitor', arguments: { language: 'es' } },
    })
    const result = mcpRes.result
    assert.ok(Array.isArray(result.data) && result.data.length >= 3, 'First-time visitor must return items')
  }

  // 9. "What can I do near Chapultepec in 4 hours?"
  {
    const res = service.searchEntities({
      neighborhood: 'Chapultepec',
      maxDurationMinutes: 240,
      language: 'en',
    })
    const ids = res.data.map((e) => e.id)
    assert.ok(ids.includes('journey:chapultepec'), 'Should include journey:chapultepec')
    assert.ok(ids.includes('guide:chapultepec-agua'), 'Should include guide:chapultepec-agua')
  }

  // 10. "I like food markets and local culture."
  {
    const res = service.searchEntities({ q: 'I like food markets and local culture.' })
    assert.ok(res.data.length >= 2, 'Bilingual natural-language query should retrieve matches')
  }

  // 11. "I want to explore without booking a tour."
  {
    const plan = service.buildPlan({ freeOnly: true })
    assert.ok(plan.options.length > 0)
    assert.ok(
      plan.options.every((o) => o.isBookable === false && o.isFree === true),
      'Non-bookable free exploration must only return self-guided walks'
    )
  }

  // 12. Geographic integrity: neighborhood-level only, never walking distance
  {
    const rel = service.relatedTo('journey:centro', { timeAvailableMinutes: 300 })
    assert.ok(rel.combineWith.length >= 1, 'Should find neighborhood-level combinations')
    assert.ok(
      rel.appliedRules.some((r) => r.includes('no coordinates')),
      'Must state neighborhood-level only / no coordinates'
    )
    assert.ok(
      rel.missingData.some((m) => m.includes('walkingDistance: unknown')),
      'Must declare walkingDistance unknown'
    )
  }

  // 13. Query with no matching knowledge -> safe empty result, no fabricated facts
  {
    const res = service.searchEntities({ q: 'esquiar en nieve suiza alpes' })
    assert.equal(res.data.length, 0)
    assert.equal(res.total, 0)
  }

  // 14. Currency warning for deprecated maxPriceUSD (no hardcoded FX conversion)
  {
    const res = service.searchEntities({ maxPriceUSD: 40 })
    assert.ok(
      res.warnings.some((w) => w.includes('MXN') && w.includes('no live USD/MXN')),
      'Must warn when maxPriceUSD is used instead of maxPriceMXN'
    )
  }

  // 15. Word-boundary neighborhood detection prevents false positives
  {
    assert.deepEqual(graph.detectNeighborhoods('aroma de café en centro comercial'), [])
    assert.deepEqual(graph.detectNeighborhoods('Caminata en Roma Norte'), ['roma'])
  }

  // 16. MCP build_day_plan & explain_recommendation
  {
    const dayRes = await mcp.handleMcpRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'build_day_plan',
        arguments: { neighborhood: 'Centro Historico', budgetMaxMXN: 700, language: 'es' },
      },
    })
    assert.ok(dayRes.result.options.length >= 1)

    const expRes = await mcp.handleMcpRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'explain_recommendation',
        arguments: {
          tourId: 'journey:centro',
          userPreferences: {
            interests: ['history', 'culture'],
            neighborhood: 'Centro Historico',
            budgetMaxMXN: 700,
            language: 'es',
          },
        },
      },
    })
    assert.equal(expRes.result.priceMXN, 699)
    assert.equal(expRes.result.priceCurrency, 'MXN')
    assert.ok(expRes.result.matched.length >= 3)
  }

  console.log('knowledge-traveler-scenarios.test.mjs: ALL 16 SCENARIOS PASSED')
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
