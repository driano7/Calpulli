// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Genera exports públicos derivados de la fuente de verdad (lib/knowledge) de forma atómica.
// Flujo: snapshot único -> staging dir -> validate-knowledge.js -> reemplazo atómico con rollback.
// Uso: npm run knowledge:export  →  public/knowledge/*.json
const fs = require('fs')
const path = require('path')
const os = require('os')
const { execFileSync } = require('child_process')

const root = path.join(__dirname, '..')
const outDir = path.join(root, 'public', 'knowledge')
fs.mkdirSync(outDir, { recursive: true })

async function buildSnapshot() {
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
            /* probar siguiente */
          }
        }
        return { path: base, external: false }
      })
    },
  }
  const entry = `
import { getTourEntities, getJourneyEntities, getGuideEntities, getMapEntities, getLocalPickEntities, getNeighborhoodEntities, getCategoryEntities, getPlaceEntities, getGraphMeta } from ${JSON.stringify(
    path.join(root, 'lib/knowledge/graph.js')
  )};
import * as service from ${JSON.stringify(path.join(root, 'lib/knowledge/service.js'))};
const dump = {
  tours: getTourEntities('all'),
  journeys: getJourneyEntities('all'),
  guides: getGuideEntities('all'),
  maps: getMapEntities('all'),
  picks: getLocalPickEntities('all'),
  neighborhoods: getNeighborhoodEntities('all'),
  categories: getCategoryEntities('all'),
  places: getPlaceEntities(),
  index: service.getGraphIndex(),
  meta: getGraphMeta(),
};
console.log(JSON.stringify(dump));
`
  const tmpEntry = path.join(os.tmpdir(), `calpulli-kg-export-${Date.now()}.mjs`)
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
    const tmpBundle = path.join(root, `.kg-bundle-${Date.now()}.cjs`)
    fs.writeFileSync(tmpBundle, result.outputFiles[0].text)
    try {
      const json = execFileSync(process.execPath, [tmpBundle], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      })
      return JSON.parse(json)
    } finally {
      try {
        fs.unlinkSync(tmpBundle)
      } catch {
        /* noop */
      }
    }
  } finally {
    try {
      fs.unlinkSync(tmpEntry)
    } catch {
      /* noop */
    }
  }
}

function writeExportFile(dir, dump, snapshotAt, name, payload) {
  const meta = {
    ...dump.meta,
    generatedAt: snapshotAt,
  }
  const doc = {
    schemaVersion: '1.0.0',
    generatedAt: snapshotAt,
    meta,
    ...payload,
  }
  fs.writeFileSync(path.join(dir, name), JSON.stringify(doc, null, 2) + '\n')
}

async function main() {
  const dump = await buildSnapshot()
  const snapshotAt = new Date().toISOString()
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calpulli-kg-stage-'))
  const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calpulli-kg-backup-'))

  const filesToWrite = [
    [
      'tours.json',
      {
        entity: 'tours',
        total: dump.tours.length,
        count: dump.tours.length,
        data: dump.tours,
      },
    ],
    [
      'journeys.json',
      {
        entity: 'journeys',
        total: dump.journeys.length,
        count: dump.journeys.length,
        data: dump.journeys,
      },
    ],
    [
      'itineraries.json',
      {
        entity: 'itineraries',
        total: dump.guides.length,
        count: dump.guides.length,
        data: dump.guides,
      },
    ],
    [
      'places.json',
      {
        entity: 'places',
        total: dump.places.length,
        count: dump.places.length,
        data: dump.places,
      },
    ],
    [
      'neighborhoods.json',
      {
        entity: 'neighborhoods',
        total: dump.neighborhoods.length,
        count: dump.neighborhoods.length,
        data: dump.neighborhoods,
      },
    ],
    [
      'index.json',
      {
        entity: 'index',
        counts: dump.index.counts,
        relationships: dump.index.relationships,
      },
    ],
    [
      'taxonomies.json',
      {
        entity: 'taxonomies',
        data: { version: '1.0.0', note: 'Full taxonomies at /api/v1/metadata' },
      },
    ],
    [
      'relationships.json',
      {
        entity: 'relationships',
        total: dump.index.relationships.length,
        count: dump.index.relationships.length,
        data: dump.index.relationships,
      },
    ],
  ]

  try {
    // 1. Escribir en directorio temporal (staging)
    for (const [name, payload] of filesToWrite) {
      writeExportFile(stageDir, dump, snapshotAt, name, payload)
    }

    // 2. Validar el staging antes de tocar public/knowledge
    execFileSync(process.execPath, [path.join(__dirname, 'validate-knowledge.js'), stageDir], {
      stdio: 'inherit',
    })

    // 3. Backup de exports anteriores para rollback seguro
    const existing = fs.readdirSync(outDir).filter((f) => f.endsWith('.json'))
    for (const f of existing) {
      fs.copyFileSync(path.join(outDir, f), path.join(backupDir, f))
    }

    // 4. Promoción atómica desde staging
    try {
      for (const [name] of filesToWrite) {
        fs.copyFileSync(path.join(stageDir, name), path.join(outDir, name))
        console.log(`wrote public/knowledge/${name}`)
      }
    } catch (copyErr) {
      // Rollback si falla la escritura final
      for (const f of existing) {
        fs.copyFileSync(path.join(backupDir, f), path.join(outDir, f))
      }
      throw copyErr
    }

    console.log(
      `done (snapshot ${snapshotAt}). maps/local-picks disponibles vía /api/knowledge/maps y /api/knowledge/local-picks`
    )
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true })
    fs.rmSync(backupDir, { recursive: true, force: true })
  }
}

main().catch((e) => {
  console.error('export-knowledge failed:', e.message)
  process.exit(1)
})
