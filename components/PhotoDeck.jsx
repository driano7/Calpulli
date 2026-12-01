// Narrativa visual por scroll de la homepage — reemplaza el mazo de tarjetas
// con tres capítulos editoriales (Tu tiempo, Tus intereses, Tu ubicación)
// manteniendo las 6 parejas de fotos día/noche y las 4 puertas de navegación.
//
// Comportamiento:
// - Desktop (>=768px): columna narrativa a la izquierda + escenario visual
//   sticky a la derecha que sincroniza capítulo activo y progreso local con
//   el scroll (throttled con rAF y activo solo cuando la sección está visible).
// - Mobile (<768px): narrativa apilada natural en formato díptico editorial,
//   sin sticky trapping ni scroll horizontal.
// - Tema claro/oscuro: cada foto conserva su par día/noche y el barrido
//   diagonal de luz (.pd-sweep) al activar .dark en <html>.
// - prefers-reduced-motion: desactiva parallax/animaciones de scroll y
//   permite navegar entre capítulos de forma estática e inmediata.

import { useEffect, useRef, useState, useCallback } from 'react'
import Image from '@/components/Image'
import Link from '@/components/Link'
import { useLanguage } from '@/lib/hooks/useLanguage'
import { BookOpen, Compass, Map as MapIcon, CalendarDays } from 'lucide-react'
import { Reveal } from '@/components/journeys/Reveal'

const PAIRS = {
  revolucion: {
    id: 'revolucion',
    name: 'Monumento a la Revolución',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Monumento_a_la_revoluci%C3%B3n2017.jpg/960px-Monumento_a_la_revoluci%C3%B3n2017.jpg',
    night:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Toma_a%C3%A9rea_nocturna_del_Monumento_a_la_Revoluci%C3%B3n_4.jpg/960px-Toma_a%C3%A9rea_nocturna_del_Monumento_a_la_Revoluci%C3%B3n_4.jpg',
    dur: '1.15s',
    del: '0ms',
  },
  angel: {
    id: 'angel',
    name: 'Ángel de la Independencia',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/Angel_de_la_independencia170409.jpg/960px-Angel_de_la_independencia170409.jpg',
    night:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Angel_de_la_idependencia.jpg/960px-Angel_de_la_idependencia.jpg',
    dur: '0.8s',
    del: '130ms',
  },
  unam: {
    id: 'unam',
    name: 'Biblioteca Central · UNAM',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Im%C3%A1genes_a%C3%A9reas_de_la_Biblioteca_Central_de_la_UNAM_1.jpg/960px-Im%C3%A1genes_a%C3%A9reas_de_la_Biblioteca_Central_de_la_UNAM_1.jpg',
    night:
      'https://upload.wikimedia.org/wikipedia/commons/e/eb/Biblioteca_Central_UNAM_de_noche.jpg',
    dur: '1.3s',
    del: '50ms',
  },
  bellas: {
    id: 'bellas',
    name: 'Palacio de Bellas Artes',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/Palacio_de_Bellas_Artes%2C_M%C3%A9xico_D.F.%2C_M%C3%A9xico%2C_2013-10-13%2C_DD_40.jpg/960px-Palacio_de_Bellas_Artes%2C_M%C3%A9xico_D.F.%2C_M%C3%A9xico%2C_2013-10-13%2C_DD_40.jpg',
    night: '/static/images/bellas.jpeg',
    dur: '0.95s',
    del: '230ms',
  },
  zocalo: {
    id: 'zocalo',
    name: 'Zócalo · Plaza de la Constitución',
    nameEn: 'Zócalo · Constitution Square',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Z%C3%B3calo_CDMX_2019.jpg/960px-Z%C3%B3calo_CDMX_2019.jpg',
    night:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Mexico_City_Metropolitan_Cathedral_west_bell_tower_night.jpg/960px-Mexico_City_Metropolitan_Cathedral_west_bell_tower_night.jpg',
    dur: '1.05s',
    del: '90ms',
  },
  latino: {
    id: 'latino',
    name: 'Torre Latinoamericana',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Torre_Latinoamericana_from_Alameda_Central_promenade.jpg/960px-Torre_Latinoamericana_from_Alameda_Central_promenade.jpg',
    night:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/8_horas_5_minutos_en_la_torre_latinoamericana%2C_D.F..jpg/960px-8_horas_5_minutos_en_la_torre_latinoamericana%2C_D.F..jpg',
    dur: '0.72s',
    del: '180ms',
  },
}

const CHAPTERS = [
  {
    id: 'time',
    num: '01',
    eyebrowEs: 'Tu tiempo',
    eyebrowEn: 'Your time',
    titleEs: 'Tu tiempo.',
    titleEn: 'Your time.',
    bodyEs:
      'No necesitas un día entero para vivir algo memorable. Encuentra recorridos y lugares que tengan sentido para el tiempo que tienes.',
    bodyEn:
      "You don't need a whole day to experience something memorable. Find routes and places that make sense for the time you have.",
    primaryId: 'revolucion',
    secondaryId: 'latino',
  },
  {
    id: 'interests',
    num: '02',
    eyebrowEs: 'Tus intereses',
    eyebrowEn: 'Your interests',
    titleEs: 'Tus intereses.',
    titleEn: 'Your interests.',
    bodyEs:
      'La ciudad cambia cuando la exploras desde lo que te gusta. Arquitectura, comida, arte, mercados, historia y cultura: encuentra tu propia manera de vivirla.',
    bodyEn:
      'The city changes when you explore it through what you love. Architecture, food, art, markets, history, and culture: find your own way to experience it.',
    primaryId: 'bellas',
    secondaryId: 'unam',
  },
  {
    id: 'location',
    num: '03',
    eyebrowEs: 'Tu ubicación',
    eyebrowEn: 'Your location',
    titleEs: 'Tu ubicación.',
    titleEn: 'Your location.',
    bodyEs:
      'Descubre lo que hay alrededor, conecta lugares y explora la ciudad con más contexto. Tu punto de partida también puede ser el comienzo de algo.',
    bodyEn:
      "Discover what's around you, connect places, and explore the city with more context. Your starting point can also be the beginning of something.",
    primaryId: 'angel',
    secondaryId: 'zocalo',
  },
]

const DOORS = [
  {
    href: '/journeys',
    main: true,
    icon: 'journeys',
    es: ['Nuestros journeys', 'los que te harán volver a la ciudad'],
    en: ['Our journeys', 'the ones that will bring you back to this city'],
  },
  {
    href: '/guides',
    icon: 'guides',
    es: ['Recorre por tu cuenta', 'guías gratis, paso a paso'],
    en: ['Explore on your own', 'free guides, step by step'],
  },
  {
    href: '/maps',
    icon: 'maps',
    es: ['Mapas de la ciudad', 'el Centro en tu bolsillo'],
    en: ['City maps', 'the Centro in your pocket'],
  },
  {
    href: '/local',
    icon: 'local',
    es: ['¿Qué hay hoy?', 'planes cerca de ti'],
    en: ["What's on today?", 'plans near you'],
  },
]

const ICONS = {
  journeys: <BookOpen size={17} strokeWidth={2} />,
  guides: <Compass size={17} strokeWidth={2} />,
  maps: <MapIcon size={17} strokeWidth={2} />,
  local: <CalendarDays size={17} strokeWidth={2} />,
}

const clamp01 = (v) => Math.max(0, Math.min(1, v))

function ThemePhoto({ pair, isEn, sizes, priority = false, className = '', style }) {
  const name = isEn && pair.nameEn ? pair.nameEn : pair.name
  return (
    <figure
      className={`pd-frame ${className}`}
      style={{
        '--dur': pair.dur,
        '--del': pair.del,
        ...style,
      }}
    >
      <Image src={pair.day} alt={name} fill sizes={sizes} className="pd-ph" priority={priority} />
      <Image
        src={pair.night}
        alt=""
        fill
        sizes={sizes}
        className="pd-ph pd-night"
        aria-hidden="true"
      />
      <i className="pd-sweep" aria-hidden="true" />
      <figcaption className="pd-cap">{name}</figcaption>
    </figure>
  )
}

export default function PhotoDeck() {
  const { currentLanguage } = useLanguage()
  const isEn = currentLanguage === 'en'

  const [activeChapter, setActiveChapter] = useState(0)
  const [chapterProgress, setChapterProgress] = useState(0.5)
  const [reducedMotion, setReducedMotion] = useState(false)

  const desktopRef = useRef(null)
  const chapterRefs = useRef([])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const updateFromScroll = useCallback(() => {
    const nodes = chapterRefs.current
    if (!nodes.length) return

    const anchorY = window.innerHeight * 0.44
    let bestIdx = 0
    let bestDist = Infinity

    nodes.forEach((node, idx) => {
      if (!node) return
      const rect = node.getBoundingClientRect()
      const center = rect.top + rect.height * 0.5
      const dist = Math.abs(center - anchorY)
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = idx
      }
    })

    setActiveChapter(bestIdx)

    const activeNode = nodes[bestIdx]
    if (activeNode) {
      const rect = activeNode.getBoundingClientRect()
      const raw = (anchorY - rect.top) / Math.max(1, rect.height)
      setChapterProgress(clamp01(raw))
    }
  }, [])

  useEffect(() => {
    const container = desktopRef.current
    if (!container || reducedMotion) return undefined

    let rafId = null
    let listening = false

    const onScroll = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        updateFromScroll()
      })
    }

    const startListening = () => {
      if (listening) return
      listening = true
      updateFromScroll()
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('resize', onScroll, { passive: true })
    }

    const stopListening = () => {
      if (!listening) return
      listening = false
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) startListening()
        else stopListening()
      },
      { rootMargin: '200px 0px 200px 0px', threshold: 0 }
    )

    io.observe(container)
    return () => {
      io.disconnect()
      stopListening()
    }
  }, [reducedMotion, updateFromScroll])

  const jumpToChapter = (idx) => {
    setActiveChapter(idx)
    if (reducedMotion) {
      setChapterProgress(1)
      return
    }
    const node = chapterRefs.current[idx]
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  return (
    <section className="pd-section" aria-labelledby="pd-intro-heading">
      {/* Introducción editorial conectada a los capítulos */}
      <header className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#9f0e7f] dark:text-[#e4007c]">
          {isEn ? 'Explore Mexico City' : 'Explora la Ciudad de México'}
        </p>
        <h2
          id="pd-intro-heading"
          className="mt-2 font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-4xl lg:text-5xl"
        >
          {isEn ? 'The city, with less friction.' : 'La ciudad, con menos complicaciones.'}
        </h2>
        <p className="mt-3 text-base text-gray-600 dark:text-gray-300 sm:text-lg">
          {isEn
            ? 'Less time planning. More time experiencing it.'
            : 'Menos tiempo planeando. Más tiempo viviéndola.'}
        </p>
      </header>

      {/* DESKTOP: Narrativa sticky sincronizada con scroll */}
      <div
        ref={desktopRef}
        className="mt-12 hidden md:grid md:grid-cols-12 md:items-start md:gap-8 lg:mt-16 lg:gap-12"
      >
        {/* Columna izquierda: 3 capítulos narrativos */}
        <div className="md:col-span-5">
          {CHAPTERS.map((ch, idx) => {
            const isActive = activeChapter === idx
            const primary = PAIRS[ch.primaryId]
            const secondary = PAIRS[ch.secondaryId]
            const primaryName = isEn && primary.nameEn ? primary.nameEn : primary.name
            const secondaryName = isEn && secondary.nameEn ? secondary.nameEn : secondary.name

            return (
              <div
                key={ch.id}
                ref={(el) => {
                  chapterRefs.current[idx] = el
                }}
                className="flex min-h-[52vh] items-center py-8"
              >
                <button
                  type="button"
                  onClick={() => jumpToChapter(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`pd-step dark:focus-visible:ring-offset-gray-950 group w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9f0e7f] focus-visible:ring-offset-4 ${
                    isActive || reducedMotion ? 'opacity-100' : 'opacity-35 hover:opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9f0e7f] dark:text-[#e4007c]">
                      {ch.num} — {isEn ? ch.eyebrowEn : ch.eyebrowEs}
                    </span>
                    <span
                      className={`h-px flex-1 transition-colors duration-300 ${
                        isActive
                          ? 'bg-[#9f0e7f]/50 dark:bg-[#e4007c]/50'
                          : 'bg-gray-300/60 dark:bg-white/10'
                      }`}
                    />
                  </div>

                  <h3 className="mt-3 font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-white lg:text-4xl">
                    {isEn ? ch.titleEn : ch.titleEs}
                  </h3>

                  <p className="mt-3 text-base leading-relaxed text-gray-600 dark:text-gray-300">
                    {isEn ? ch.bodyEn : ch.bodyEs}
                  </p>

                  <p className="mt-4 text-xs font-medium tracking-wide text-gray-500 dark:text-gray-400">
                    {primaryName} · {secondaryName}
                  </p>
                </button>
              </div>
            )
          })}
        </div>

        {/* Columna derecha: escenario visual sticky */}
        <div className="sticky top-24 md:col-span-7">
          <div className="pd-stage-desktop relative h-[min(540px,68vh)] w-full">
            {CHAPTERS.map((ch, idx) => {
              const isActive = activeChapter === idx
              const primary = PAIRS[ch.primaryId]
              const secondary = PAIRS[ch.secondaryId]
              const p = reducedMotion ? 1 : isActive ? chapterProgress : idx < activeChapter ? 1 : 0
              const secondaryEase = clamp01((p - 0.15) / 0.65)

              return (
                <div
                  key={ch.id}
                  aria-hidden={!isActive}
                  className={`pd-scene ${isActive ? 'pd-scene-active' : 'pd-scene-idle'}`}
                >
                  {/* Fotografía principal del capítulo */}
                  <ThemePhoto
                    pair={primary}
                    isEn={isEn}
                    priority={idx === 0}
                    sizes="(max-width: 1024px) 45vw, 480px"
                    className="pd-primary-frame"
                    style={
                      reducedMotion
                        ? undefined
                        : {
                            transform: `translate3d(0, ${(0.5 - p) * 14}px, 0) scale(${
                              1.04 - p * 0.04
                            })`,
                          }
                    }
                  />

                  {/* Fotografía compañera que entra progresivamente con el scroll */}
                  <ThemePhoto
                    pair={secondary}
                    isEn={isEn}
                    sizes="(max-width: 1024px) 32vw, 340px"
                    className="pd-secondary-frame"
                    style={
                      reducedMotion
                        ? undefined
                        : {
                            opacity: 0.35 + secondaryEase * 0.65,
                            transform: `translate3d(0, ${(1 - secondaryEase) * 26}px, 0) scale(${
                              0.95 + secondaryEase * 0.05
                            })`,
                          }
                    }
                  />
                </div>
              )
            })}

            {/* Indicador de capítulo discreto para navegación directa */}
            <div
              className="pd-dots"
              role="tablist"
              aria-label={isEn ? 'Story chapters' : 'Capítulos de la historia'}
            >
              {CHAPTERS.map((ch, idx) => {
                const isActive = activeChapter === idx
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`${ch.num} ${isEn ? ch.eyebrowEn : ch.eyebrowEs}`}
                    onClick={() => jumpToChapter(idx)}
                    className={`pd-dot ${isActive ? 'pd-dot-active' : ''}`}
                  >
                    <span>{ch.num}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE: Narrativa apilada natural en formato díptico editorial */}
      <div className="mt-10 space-y-14 md:hidden">
        {CHAPTERS.map((ch, idx) => {
          const primary = PAIRS[ch.primaryId]
          const secondary = PAIRS[ch.secondaryId]

          return (
            <Reveal key={ch.id} once>
              <article className="space-y-5">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9f0e7f] dark:text-[#e4007c]">
                    {ch.num} — {isEn ? ch.eyebrowEn : ch.eyebrowEs}
                  </span>
                  <h3 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
                    {isEn ? ch.titleEn : ch.titleEs}
                  </h3>
                  <p className="mt-2.5 text-base leading-relaxed text-gray-600 dark:text-gray-300">
                    {isEn ? ch.bodyEn : ch.bodyEs}
                  </p>
                </div>

                <div className="relative pb-2">
                  <ThemePhoto
                    pair={primary}
                    isEn={isEn}
                    priority={idx === 0}
                    sizes="92vw"
                    className="pd-mobile-primary"
                  />
                  <ThemePhoto
                    pair={secondary}
                    isEn={isEn}
                    sizes="76vw"
                    className="pd-mobile-secondary"
                  />
                </div>
              </article>
            </Reveal>
          )
        })}
      </div>

      {/* Cuatro puertas de navegación preservadas al cierre de la narrativa */}
      <Reveal once={false}>
        <nav className="pd-doorbar" aria-label={isEn ? 'Explore Calpulli' : 'Explora Calpulli'}>
          {DOORS.map((door) => {
            const [title, sub] = isEn ? door.en : door.es
            return (
              <Link
                key={door.href}
                href={door.href}
                className={door.main ? 'pd-door pd-door-main' : 'pd-door'}
              >
                <span className="pd-ic">{ICONS[door.icon]}</span>
                <span className="pd-tx">
                  <b>{title}</b>
                  <span>{sub}</span>
                </span>
                <span className="pd-ar">→</span>
              </Link>
            )
          })}
        </nav>
      </Reveal>

      <style jsx>{`
        .pd-section {
          overflow-x: clip;
        }
        .pd-step {
          transition: opacity 0.35s ease;
          border-radius: 12px;
        }
        .pd-stage-desktop {
          position: relative;
        }
        .pd-scene {
          position: absolute;
          inset: 0;
          transition: opacity 0.55s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
          pointer-events: none;
        }
        .pd-scene-active {
          opacity: 1;
          transform: translate3d(0, 0, 0) scale(1);
          z-index: 2;
        }
        .pd-scene-idle {
          opacity: 0;
          transform: translate3d(0, 14px, 0) scale(0.975);
          z-index: 1;
        }
        :global(.pd-frame) {
          position: relative;
          overflow: hidden;
          border-radius: 20px;
          background: #0d0614;
          box-shadow: 0 24px 54px rgba(15, 4, 28, 0.28);
          margin: 0;
        }
        :global(.pd-primary-frame) {
          position: absolute;
          left: 0;
          top: 0;
          width: 72%;
          height: 86%;
          will-change: transform;
          transition: transform 0.16s linear;
        }
        :global(.pd-secondary-frame) {
          position: absolute;
          right: 0;
          bottom: 18px;
          width: 46%;
          height: 60%;
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow: 0 28px 60px rgba(10, 2, 20, 0.42);
          will-change: transform, opacity;
          transition: transform 0.18s linear, opacity 0.18s linear;
          z-index: 3;
        }
        :global(.pd-mobile-primary) {
          width: 100%;
          aspect-ratio: 4 / 3;
        }
        :global(.pd-mobile-secondary) {
          width: 78%;
          aspect-ratio: 4 / 3;
          margin-left: auto;
          margin-top: -28px;
          position: relative;
          z-index: 2;
          border: 1px solid rgba(255, 255, 255, 0.22);
          box-shadow: 0 20px 42px rgba(10, 2, 20, 0.34);
        }
        :global(.pd-frame .pd-ph) {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        :global(.pd-frame .pd-night) {
          opacity: 0;
          transform: scale(1.07);
          transition: opacity var(--dur) cubic-bezier(0.4, 0, 0.2, 1) var(--del),
            transform var(--dur) cubic-bezier(0.3, 1.45, 0.4, 1) var(--del);
        }
        :global(.dark .pd-frame .pd-night) {
          opacity: 1;
          transform: scale(1);
        }
        :global(.pd-sweep) {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            115deg,
            transparent 30%,
            rgba(255, 255, 255, 0.35) 50%,
            transparent 70%
          );
          transform: translateX(-120%);
          pointer-events: none;
          z-index: 2;
        }
        :global(.dark .pd-sweep) {
          animation: pd-sw 1s ease var(--del);
        }
        @keyframes pd-sw {
          to {
            transform: translateX(120%);
          }
        }
        :global(.pd-cap) {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          padding: 32px 16px 13px;
          background: linear-gradient(transparent, rgba(10, 2, 18, 0.84));
          color: #fff;
          font-size: 13.5px;
          font-weight: 600;
          letter-spacing: 0.01em;
          text-align: left;
          z-index: 3;
        }
        .pd-dots {
          position: absolute;
          left: 16px;
          bottom: 8px;
          display: flex;
          gap: 8px;
          z-index: 5;
        }
        .pd-dot {
          padding: 5px 11px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          border: 1px solid rgba(120, 80, 160, 0.35);
          background: rgba(255, 255, 255, 0.82);
          color: #3f2854;
          cursor: pointer;
          transition: background-color 0.25s ease, color 0.25s ease, border-color 0.25s ease;
        }
        :global(.dark) .pd-dot {
          background: rgba(18, 7, 31, 0.78);
          border-color: rgba(255, 255, 255, 0.2);
          color: #e9d8f4;
        }
        .pd-dot-active {
          background: #9f0e7f;
          border-color: #9f0e7f;
          color: #fff;
        }
        :global(.dark) .pd-dot-active {
          background: #e4007c;
          border-color: #e4007c;
          color: #fff;
        }
        /* Cuadrícula de puertas: las 4 con exactamente las mismas dimensiones. */
        .pd-doorbar {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          grid-auto-rows: 1fr;
          gap: 10px;
          max-width: 1020px;
          padding: 14px;
          margin: 48px auto 0;
          border-top: 1px solid rgba(120, 80, 160, 0.18);
          background: rgba(250, 246, 239, 0.55);
          -webkit-backdrop-filter: blur(16px) saturate(1.4);
          backdrop-filter: blur(16px) saturate(1.4);
        }
        :global(.dark) .pd-doorbar {
          background: rgba(18, 7, 31, 0.5);
        }
        @media (min-width: 1024px) {
          .pd-doorbar {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
        }
        :global(.pd-door) {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          height: 100%;
          min-height: 92px;
          border: 1.5px solid rgba(120, 80, 160, 0.45);
          border-radius: 999px;
          padding: 16px 18px;
          background: rgba(255, 255, 255, 0.55);
          box-shadow: 0 6px 16px rgba(60, 20, 90, 0.1);
          color: inherit;
          text-decoration: none;
        }
        :global(.dark .pd-door:not(.pd-door-main)) {
          background: rgba(255, 255, 255, 0.08);
        }
        :global(.pd-door-main) {
          border: 0;
          color: #fff;
          background: linear-gradient(
            135deg,
            #e4007c 0%,
            #be1588 25%,
            #9f0e7f 50%,
            #7b2bd9 75%,
            #6a0568 100%
          );
          box-shadow: 0 10px 24px rgba(159, 14, 127, 0.35);
        }
        :global(.pd-ic) {
          flex: 0 0 auto;
          width: 30px;
          height: 30px;
          border-radius: 50%;
          background: rgba(159, 14, 127, 0.1);
          color: #9f0e7f;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        :global(.pd-door-main .pd-ic) {
          background: rgba(255, 255, 255, 0.22);
          color: #fff;
        }
        :global(.pd-tx) {
          flex: 1;
          min-width: 0;
          text-align: left;
        }
        :global(.pd-door b) {
          display: block;
          font-size: 14.5px;
        }
        :global(.pd-door .pd-tx span) {
          display: block;
          font-size: 11.5px;
          opacity: 0.88;
          margin-top: 2px;
        }
        :global(.pd-ar) {
          flex: 0 0 auto;
          font-size: 15px;
          font-weight: 700;
          color: #9f0e7f;
        }
        :global(.pd-door-main .pd-ar) {
          color: #fff;
        }
        @media (prefers-reduced-motion: reduce) {
          .pd-step,
          .pd-scene,
          :global(.pd-primary-frame),
          :global(.pd-secondary-frame) {
            transition: none;
          }
          :global(.dark .pd-sweep) {
            animation: none;
          }
        }
      `}</style>
    </section>
  )
}
