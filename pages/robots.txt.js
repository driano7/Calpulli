import { getSiteUrl } from '@/lib/seo'

export default function Robots() {
  return null
}

export async function getServerSideProps({ res }) {
  const site = getSiteUrl()
  const rules = [
    '# Calpulli CDMX — robots.txt',
    '# Zonas privadas fuera del índice',
    'User-agent: *',
    'Allow: /',
    'Allow: /api/knowledge/',
    'Allow: /api/v1/',
    'Allow: /api/openapi.json',
    'Allow: /openapi.json',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    'Allow: /knowledge/',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /empleados',
    'Disallow: /checkout',
    'Disallow: /cart',
    'Disallow: /profile',
    'Disallow: /bookings',
    '',
    '# Public pages are crawlable by all bots; private routes are disallowed above',
    '',
    `Sitemap: ${site}/sitemap.xml`,
  ]
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate')
  res.write(rules.join('\n'))
  res.end()
  return { props: {} }
}
