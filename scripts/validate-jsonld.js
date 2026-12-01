// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Audita JSON-LD generado sobre las fuentes autoritativas reales (journeysData):
// IDs estables, URLs canónicas, relaciones, moneda MXN, sin AggregateRating ficticio.
// Uso: npm run validate:jsonld
// Exit 1 si encuentra errores.
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')

function loadBundle() {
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
export { buildJourneyEntity, buildCollectionPageEntity, buildBreadcrumbList, buildOrganizationEntity, buildWebSiteEntity, getSiteUrl } from ${JSON.stringify(
    path.join(root, 'lib/seo.js')
  )};
export { JOURNEYS } from ${JSON.stringify(path.join(root, 'data/journeysData.js'))};
`
  const tmp = path.join(root, `.jsonld-entry-${Date.now()}.mjs`)
  fs.writeFileSync(tmp, entry)
  return esbuild
    .build({
      entryPoints: [tmp],
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node18',
      write: false,
      plugins: [atAlias],
    })
    .then((r) => {
      const tmpBundle = path.join(root, `.jsonld-bundle-${Date.now()}.mjs`)
      fs.writeFileSync(tmpBundle, r.outputFiles[0].text)
      return import(tmpBundle).then((mod) => {
        fs.unlinkSync(tmpBundle)
        return mod
      })
    })
    .finally(() => {
      try {
        fs.unlinkSync(tmp)
      } catch {
        /* noop */
      }
    })
}

function auditJourneys(lib) {
  const { JOURNEYS } = lib
  const errors = []
  const warnings = []
  const seenIds = new Set()

  for (const journey of JOURNEYS) {
    const entity = lib.buildJourneyEntity(journey, 'es')

    if (entity['@context'] !== 'https://schema.org') {
      errors.push(`journey ${journey.slug}: @context no es https://schema.org`)
    }
    if (entity['@type'] !== 'TouristTrip') {
      errors.push(`journey ${journey.slug}: @type no es TouristTrip`)
    }
    if (!entity.name) errors.push(`journey ${journey.slug}: name vacío`)
    if (!entity.description) errors.push(`journey ${journey.slug}: description vacía`)
    if (!entity.url) errors.push(`journey ${journey.slug}: url vacía`)
    if (entity.image === undefined) warnings.push(`journey ${journey.slug}: sin image`)

    if (entity.aggregateRating) {
      errors.push(`journey ${journey.slug}: aggregateRating presente sin fuente verificada`)
    }

    if (journey.price) {
      if (!entity.offers) errors.push(`journey ${journey.slug}: price existe pero offers no`)
      else {
        if (!entity.offers.price) errors.push(`journey ${journey.slug}: offers sin price`)
        if (entity.offers.priceCurrency !== 'MXN') {
          errors.push(
            `journey ${journey.slug}: priceCurrency debe ser MXN (${entity.offers.priceCurrency})`
          )
        }
        if (
          journey.slug === 'antropologia' &&
          entity.offers.availability !== 'https://schema.org/PreOrder'
        ) {
          errors.push(`journey antropologia: availability debe ser PreOrder (bajo solicitud)`)
        }
      }
    }

    const canonicalPath = `/journeys/${journey.slug}`
    if (entity.url && !entity.url.endsWith(canonicalPath)) {
      errors.push(`journey ${journey.slug}: url no termina en ${canonicalPath}`)
    }

    const key = `${entity['@type']}:${entity.url}`
    if (seenIds.has(key)) errors.push(`journey ${journey.slug}: ID duplicado ${key}`)
    else seenIds.add(key)

    if (!entity.provider?.['@id']) {
      errors.push(`journey ${journey.slug}: provider sin @id`)
    } else if (!entity.provider['@id'].endsWith('#organization')) {
      errors.push(`journey ${journey.slug}: provider @id no apunta a organization`)
    }

    const bc = lib.buildBreadcrumbList([
      { name: 'Inicio', path: '/' },
      { name: 'Journeys', path: '/journeys' },
      { name: entity.name, path: canonicalPath },
    ])
    if (bc.itemListElement.length !== 3) {
      errors.push(
        `journey ${journey.slug}: breadcrumb con ${bc.itemListElement.length} items (esperado 3)`
      )
    }
    const lastItem = bc.itemListElement[2]
    if (!lastItem.item?.endsWith(canonicalPath)) {
      errors.push(`journey ${journey.slug}: breadcrumb no apunta a la URL canónica`)
    }
  }

  const listItems = JOURNEYS.map((j) => ({
    name: j.title_es || j.title_en,
    url: `/journeys/${j.slug}`,
  }))
  const collection = lib.buildCollectionPageEntity({
    title: 'Journeys guiados CDMX',
    description: 'Siete journeys guiados en la Ciudad de México',
    path: '/journeys',
    items: listItems,
  })
  if (collection.mainEntity.itemListElement.length !== JOURNEYS.length) {
    errors.push(
      `CollectionPage ItemList tiene ${collection.mainEntity.itemListElement.length} items, esperado ${JOURNEYS.length}`
    )
  }

  const org = lib.buildOrganizationEntity()
  const site = lib.buildWebSiteEntity()
  if (!org['@id']) errors.push('Organization sin @id')
  if (!site['@id']) errors.push('WebSite sin @id')
  if (!org['@id']?.endsWith('#organization')) {
    errors.push('Organization @id no termina en #organization')
  }
  if (!site['@id']?.endsWith('#website')) errors.push('WebSite @id no termina en #website')

  return {
    errors,
    warnings,
    journeyCount: JOURNEYS.length,
    itemListCount: collection.mainEntity.itemListElement.length,
  }
}

async function main() {
  const lib = await loadBundle()
  const result = auditJourneys(lib)
  console.log(
    `JSON-LD audit: ${result.journeyCount} journeys, ${result.itemListCount} items en CollectionPage`
  )
  if (result.warnings.length) {
    console.log(`warnings (${result.warnings.length}):`)
    for (const w of result.warnings) console.log(`  - ${w}`)
  }
  if (result.errors.length) {
    console.error(`JSON-LD audit FAILED: ${result.errors.length} error(es)`)
    for (const e of result.errors) console.error(` - ${e}`)
    process.exit(1)
  }
  console.log('JSON-LD audit: OK')
}

main().catch((e) => {
  console.error('validate-jsonld failed:', e.message)
  process.exit(1)
})
