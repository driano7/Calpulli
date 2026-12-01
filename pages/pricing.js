import { PageSEO } from '@/components/SEO'
import siteMetadata from '@/data/siteMetadata'
import { useLanguage } from '@/lib/hooks/useLanguage'

export default function Pricing() {
  const { currentLanguage } = useLanguage()
  const isEs = currentLanguage === 'es'
  const title = isEs ? 'Precios y experiencias a la medida' : 'Pricing and custom experiences'
  const description = isEs
    ? 'Calpulli publica rutas editoriales gratuitas. Las experiencias privadas o personalizadas se cotizan según la solicitud.'
    : 'Calpulli publishes free editorial routes. Private or custom experiences are quoted based on your request.'

  return (
    <>
      <PageSEO title={title} description={description} />
      <main className="mx-auto min-h-[70vh] max-w-4xl px-6 py-24 text-gray-900 dark:text-white sm:py-32">
        <header className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C1440E]">
            {isEs ? 'Calpulli CDMX' : 'Calpulli CDMX'}
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
            {title}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-300">
            {isEs
              ? 'Los Journeys, guías y mapas del sitio son recursos editoriales para explorar por tu cuenta; no tienen costo ni se reservan. Actualmente no publicamos tarifas de tours estándar.'
              : 'Journeys, guides and maps are editorial resources for independent exploration; they are free and not bookable. We currently do not publish standard tour rates.'}
          </p>
        </header>

        <section className="mt-12 rounded-2xl border border-zinc-200 bg-zinc-50 p-6 dark:border-white/10 dark:bg-zinc-900/60 sm:p-8">
          <h2 className="text-2xl font-semibold">
            {isEs ? '¿Buscas una experiencia privada?' : 'Looking for a private experience?'}
          </h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-zinc-600 dark:text-zinc-300">
            {isEs
              ? 'Podemos conversar sobre un recorrido personalizado. La disponibilidad, el itinerario y la cotización se confirman directamente; no hay paquetes ni precios automáticos publicados.'
              : 'We can discuss a custom route. Availability, itinerary and pricing are confirmed directly; there are no automatic packages or published rates.'}
          </p>
          <a
            href="https://wa.me/525512291607"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center rounded-full bg-[#C1440E] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#9A3207]"
          >
            {isEs ? 'Solicitar cotización' : 'Request a quote'}
          </a>
        </section>
      </main>
    </>
  )
}
