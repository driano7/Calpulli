// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
import { PageSEO } from '@/components/SEO'
import { buildCollectionPageEntity, buildWebPageEntity, buildBreadcrumbList } from '@/lib/seo'
import InteractiveGuidesSplitScroll from '@/components/InteractiveGuidesSplitScroll'
import { useLanguage } from '@/lib/hooks/useLanguage'

const GUIDES = [
  { slug: 'condesa-walk', name: 'Condesa Walk', lang: 'en' },
  { slug: 'condesa-a-pie', name: 'Condesa a pie', lang: 'es' },
  { slug: 'historic-center-palaces', name: 'Palace District', lang: 'en' },
  { slug: 'centro-palacios', name: 'Centro de Palacios', lang: 'es' },
  { slug: 'chapultepec-water', name: 'Chapultepec II — Water, Forest & Murals', lang: 'en' },
  { slug: 'chapultepec-agua', name: 'Chapultepec II — Agua, Bosque y Murales', lang: 'es' },
  { slug: 'chimalistac-bridges', name: 'Chimalistac — Stone Bridges & Canals', lang: 'en' },
  { slug: 'chimalistac-puentes', name: 'Chimalistac — Puentes de Piedra y Acequias', lang: 'es' },
  { slug: 'unam-murals', name: 'UNAM Campus — Stone Murals', lang: 'en' },
  { slug: 'unam-murales', name: 'UNAM — Murales de Piedra', lang: 'es' },
]

export default function GuidesPage() {
  const { currentLanguage } = useLanguage()
  const isEs = currentLanguage === 'es'
  const title = isEs
    ? 'Guías para recorrer CDMX por tu cuenta | Calpulli'
    : 'Self-guided walks in Mexico City | Calpulli'
  const description = isEs
    ? 'Cinco rutas autoguiadas para explorar Condesa, Centro, Chapultepec II, Chimalistac y Ciudad Universitaria a tu ritmo.'
    : 'Five self-guided routes through Condesa, the Historic Center, Chapultepec II, Chimalistac and UNAM. Explore at your own pace.'
  const localizedGuides = GUIDES.filter((guide) => guide.lang === currentLanguage)
  return (
    <>
      <PageSEO
        title={title}
        description={description}
        canonicalUrl="/guides"
        jsonLd={[
          buildCollectionPageEntity({
            title,
            description,
            path: '/guides',
            items: localizedGuides.map((guide) => ({
              name: guide.name,
              url: `/guides/${guide.slug}`,
            })),
          }),
          buildWebPageEntity({ title, description, path: '/guides' }),
          buildBreadcrumbList([
            { name: isEs ? 'Inicio' : 'Home', path: '/' },
            { name: isEs ? 'Guías' : 'Guides', path: '/guides' },
          ]),
        ]}
      />
      <InteractiveGuidesSplitScroll />
    </>
  )
}
