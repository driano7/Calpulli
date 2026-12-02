// Narrativa visual cinematográfica en pantalla dividida (split-screen) controlada por scroll.
// Preserva los 3 capítulos editoriales (Tu tiempo, Tus intereses, Tu ubicación),
// las 6 parejas de fotografía día/noche y las 4 puertas de navegación.
//
// Arquitectura técnica:
// - Scroll continuo sin re-renders por frame: un único listener rAF (activo solo cuando
//   la sección es visible vía IntersectionObserver) actualiza variables CSS (--pd-*)
//   directamente en el nodo del escenario. El estado React `activeChapter` solo cambia
//   al cruzar de capítulo.
// - Coreografía asimétrica (Desktop/Tablet >= 768px): dos mitades fotográficas con
//   movimiento opuesto, escala progresiva y revelados escalonados mediante clip-path
//   (un lado anticipa el siguiente capítulo mientras el otro conserva contexto).
// - Mobile (< 768px): composición editorial apilada con díptico asimétrico y revelado
//   suave sin sticky trapping ni desbordamiento horizontal.
// - prefers-reduced-motion: mantiene la sincronización de capítulos al hacer scroll,
//   pero desactiva parallax, escalas, clip-paths y transiciones suaves.

import { useEffect, useRef, useState, useCallback } from 'react'
import Image from '@/components/Image'
import Link from '@/components/Link'
import { useLanguage } from '@/lib/hooks/useLanguage'
import { usePrefersReducedMotion } from '@/lib/hooks/usePrefersReducedMotion'
import { BookOpen, Compass, Map as MapIcon, CalendarDays } from 'lucide-react'
import { Reveal } from '@/components/journeys/Reveal'

const PAIRS = {
  revolucion: {
    id: 'revolucion',
    name: 'Monumento a la Revolución',
    nameEn: 'Revolution Monument',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Monumento_a_la_revoluci%C3%B3n2017.jpg/960px-Monumento_a_la_revoluci%C3%B3n2017.jpg',
    night:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Toma_a%C3%A9rea_nocturna_del_Monumento_a_la_Revoluci%C3%B3n_4.jpg/960px-Toma_a%C3%A9rea_nocturna_del_Monumento_a_la_Revoluci%C3%B3n_4.jpg',
    dur: '1.15s',
    del: '0ms',
  },
  angel: {
    id: 'angel',
    name: 'Ángel de la Independencia',
    nameEn: 'Angel of Independence',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/Angel_de_la_independencia170409.jpg/960px-Angel_de_la_independencia170409.jpg',
    night:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Angel_de_la_idependencia.jpg/960px-Angel_de_la_idependencia.jpg',
    dur: '0.8s',
    del: '130ms',
  },
  unam: {
    id: 'unam',
    name: 'Biblioteca Central · UNAM',
    nameEn: 'UNAM Central Library',
    day: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Im%C3%A1genes_a%C3%A9reas_de_la_Biblioteca_Central_de_la_UNAM_1.jpg/960px-Im%C3%A1genes_a%C3%A9reas_de_la_Biblioteca_Central_de_la_UNAM_1.jpg',
    night:
      'https://upload.wikimedia.org/wikipedia/commons/e/eb/Biblioteca_Central_UNAM_de_noche.jpg',
    dur: '1.3s',
    del: '50ms',
  },
  bellas: {
    id: 'bellas',
    name: 'Palacio de Bellas Artes',
    nameEn: 'Palace of Fine Arts',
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
    nameEn: 'Latin American Tower',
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
const lerp = (a, b, t) => a + (b - a) * clamp01(t)
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3)

function ThemePhoto({
  pair,
  isEn,
  sizes,
  priority = false,
  className = '',
  showCaption = true,
  captionAlign = 'left',
  style,
}) {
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
      <div className="pd-media">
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
      </div>
      {showCaption && (
        <figcaption className={`pd-cap ${captionAlign === 'right' ? 'pd-cap-right' : ''}`}>
          {name}
        </figcaption>
      )}
    </figure>
  )
}

export default function PhotoDeck() {
  const { currentLanguage } = useLanguage()
  const isEn = currentLanguage === 'en'
  const reducedMotion = usePrefersReducedMotion()

  const [activeChapter, setActiveChapter] = useState(0)
  const activeChapterRef = useRef(0)

  const runwayRef = useRef(null)
  const stageRef = useRef(null)

  const applyScrollVars = useCallback(
    (p) => {
      const stage = stageRef.current
      if (!stage) return

      // t recorre [0, 2] a lo largo de los 3 capítulos
      const t = p * 2

      // Capítulo activo para sincronizar texto y navegación sin re-renders innecesarios
      const nextIdx = t < 0.58 ? 0 : t < 1.48 ? 1 : 2
      if (nextIdx !== activeChapterRef.current) {
        activeChapterRef.current = nextIdx
        setActiveChapter(nextIdx)
      }

      if (reducedMotion) {
        stage.style.setProperty('--pd-p', String(p.toFixed(4)))
        return
      }

      // Progresos locales de transición asimétrica:
      // Transición 0 -> 1: Derecha (UNAM) lidera (0.34 -> 0.94), Izquierda (Bellas Artes) sigue (0.52 -> 1.10)
      const r1 = easeOutCubic((t - 0.34) / 0.6)
      const l1 = easeOutCubic((t - 0.52) / 0.58)

      // Transición 1 -> 2: Izquierda (Ángel) lidera (1.28 -> 1.84), Derecha (Zócalo) sigue (1.46 -> 1.98)
      const l2 = easeOutCubic((t - 1.28) / 0.56)
      const r2 = easeOutCubic((t - 1.46) / 0.52)

      // Movimientos continuos dentro de cada capítulo (direcciones opuestas entre izquierda y derecha)
      // Cap 01 (t: 0 -> 1)
      const c0LScale = lerp(1.08, 1.0, t / 0.8)
      const c0LTy = lerp(12, -14, t)
      const c0RScale = lerp(1.01, 1.08, t / 0.8)
      const c0RTy = lerp(-12, 16, t)

      // Cap 02 (t: 0.4 -> 1.6)
      const t2 = (t - 0.4) / 1.2
      const c1LScale = lerp(1.02, 1.09, t2)
      const c1LTx = lerp(-10, 10, t2)
      const c1RScale = lerp(1.1, 1.0, t2)
      const c1RTy = lerp(18, -12, t2)

      // Cap 03 (t: 1.3 -> 2.0)
      const t3 = (t - 1.3) / 0.7
      const c2LScale = lerp(1.09, 1.01, t3)
      const c2LTy = lerp(16, -6, t3)
      const c2RScale = lerp(1.02, 1.07, t3)
      const c2RTy = lerp(-14, 4, t3)

      const s = stage.style
      s.setProperty('--pd-p', p.toFixed(4))

      s.setProperty('--c0-l-sc', c0LScale.toFixed(4))
      s.setProperty('--c0-l-ty', `${c0LTy.toFixed(2)}px`)
      s.setProperty('--c0-r-sc', c0RScale.toFixed(4))
      s.setProperty('--c0-r-ty', `${c0RTy.toFixed(2)}px`)

      s.setProperty('--c1-l-clip', `${((1 - l1) * 100).toFixed(2)}%`)
      s.setProperty('--c1-l-sc', c1LScale.toFixed(4))
      s.setProperty('--c1-l-tx', `${c1LTx.toFixed(2)}px`)

      s.setProperty('--c1-r-clip', `${((1 - r1) * 100).toFixed(2)}%`)
      s.setProperty('--c1-r-sc', c1RScale.toFixed(4))
      s.setProperty('--c1-r-ty', `${c1RTy.toFixed(2)}px`)

      s.setProperty('--c2-l-clip', `${((1 - l2) * 100).toFixed(2)}%`)
      s.setProperty('--c2-l-sc', c2LScale.toFixed(4))
      s.setProperty('--c2-l-ty', `${c2LTy.toFixed(2)}px`)

      s.setProperty('--c2-r-clip', `${((1 - r2) * 100).toFixed(2)}%`)
      s.setProperty('--c2-r-sc', c2RScale.toFixed(4))
      s.setProperty('--c2-r-ty', `${c2RTy.toFixed(2)}px`)
    },
    [reducedMotion]
  )

  const updateFromScroll = useCallback(() => {
    const runway = runwayRef.current
    if (!runway) return
    const rect = runway.getBoundingClientRect()
    const scrollable = Math.max(1, rect.height - window.innerHeight)
    const p = clamp01(-rect.top / scrollable)
    applyScrollVars(p)
  }, [applyScrollVars])

  useEffect(() => {
    const runway = runwayRef.current
    if (!runway) return undefined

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
      { rootMargin: '240px 0px 240px 0px', threshold: 0 }
    )

    io.observe(runway)
    // Estado inicial consistente incluso antes del primer scroll
    updateFromScroll()

    return () => {
      io.disconnect()
      stopListening()
    }
  }, [updateFromScroll])

  const jumpToChapter = (idx) => {
    activeChapterRef.current = idx
    setActiveChapter(idx)

    const runway = runwayRef.current
    if (!runway) return

    const rect = runway.getBoundingClientRect()
    const scrollable = Math.max(1, rect.height - window.innerHeight)
    const targetP = idx === 0 ? 0.04 : idx === 1 ? 0.54 : 0.96
    const targetTop = window.scrollY + rect.top + targetP * scrollable

    window.scrollTo({
      top: targetTop,
      behavior: reducedMotion ? 'auto' : 'smooth',
    })
  }

  const activeCh = CHAPTERS[activeChapter]
  const activeLeft = PAIRS[activeCh.primaryId]
  const activeRight = PAIRS[activeCh.secondaryId]
  const activeLeftName = isEn && activeLeft.nameEn ? activeLeft.nameEn : activeLeft.name
  const activeRightName = isEn && activeRight.nameEn ? activeRight.nameEn : activeRight.name

  return (
    <section className="pd-section" aria-labelledby="pd-intro-heading">
      {/* Encabezado editorial preservado */}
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

      {/* DESKTOP & TABLET (>= 768px): Escenario Split-Screen Cinematográfico */}
      <div
        ref={runwayRef}
        className="pd-runway mt-10 hidden md:block md:h-[215vh] lg:mt-14 lg:h-[245vh]"
      >
        <div className="sticky top-20 lg:top-24">
          <div ref={stageRef} className={`pd-split-stage ${reducedMotion ? 'pd-reduced' : ''}`}>
            {/* Dos mitades fotográficas */}
            <div className="pd-split-grid">
              {/* Mitad izquierda */}
              <div className="pd-half pd-half-left">
                {CHAPTERS.map((ch, idx) => {
                  const pair = PAIRS[ch.primaryId]
                  const isActive = activeChapter === idx
                  return (
                    <div
                      key={ch.id}
                      aria-hidden={!isActive}
                      className={`pd-layer pd-layer-left-${idx} ${
                        isActive ? 'pd-layer-active' : 'pd-layer-idle'
                      }`}
                    >
                      <ThemePhoto
                        pair={pair}
                        isEn={isEn}
                        priority={idx === 0}
                        showCaption={false}
                        sizes="(max-width: 1024px) 48vw, 46vw"
                        className="pd-split-photo"
                      />
                    </div>
                  )
                })}
                <div className="pd-corner-cap pd-corner-cap-left" aria-live="polite">
                  {activeLeftName}
                </div>
              </div>

              {/* Mitad derecha */}
              <div className="pd-half pd-half-right">
                {CHAPTERS.map((ch, idx) => {
                  const pair = PAIRS[ch.secondaryId]
                  const isActive = activeChapter === idx
                  return (
                    <div
                      key={ch.id}
                      aria-hidden={!isActive}
                      className={`pd-layer pd-layer-right-${idx} ${
                        isActive ? 'pd-layer-active' : 'pd-layer-idle'
                      }`}
                    >
                      <ThemePhoto
                        pair={pair}
                        isEn={isEn}
                        priority={idx === 0}
                        showCaption={false}
                        sizes="(max-width: 1024px) 48vw, 46vw"
                        className="pd-split-photo"
                      />
                    </div>
                  )
                })}
                <div className="pd-corner-cap pd-corner-cap-right" aria-live="polite">
                  {activeRightName}
                </div>
              </div>
            </div>

            {/* Banda narrativa integrada sobre scrim editorial */}
            <div className="pd-story-overlay">
              <div className="pd-story-copy">
                {CHAPTERS.map((ch, idx) => {
                  const isActive = activeChapter === idx
                  return (
                    <div
                      key={ch.id}
                      aria-hidden={!isActive}
                      className={`pd-copy-panel ${isActive ? 'pd-copy-active' : 'pd-copy-idle'}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ff66b3]">
                          {ch.num} — {isEn ? ch.eyebrowEn : ch.eyebrowEs}
                        </span>
                        <span className="h-px w-10 bg-white/30" aria-hidden="true" />
                      </div>
                      <h3 className="mt-1.5 font-serif text-2xl font-bold tracking-tight text-white md:text-3xl lg:text-4xl">
                        {isEn ? ch.titleEn : ch.titleEs}
                      </h3>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/90 lg:text-[15px]">
                        {isEn ? ch.bodyEn : ch.bodyEs}
                      </p>
                    </div>
                  )
                })}
              </div>

              {/* Navegación accesible por capítulos + barra de progreso */}
              <div className="pd-story-controls">
                <nav
                  className="pd-dots"
                  aria-label={isEn ? 'Story chapters' : 'Capítulos de la historia'}
                >
                  {CHAPTERS.map((ch, idx) => {
                    const isActive = activeChapter === idx
                    const label = `${ch.num} ${isEn ? ch.eyebrowEn : ch.eyebrowEs}`
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        aria-current={isActive ? 'step' : undefined}
                        aria-label={label}
                        onClick={() => jumpToChapter(idx)}
                        className={`pd-dot focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/70 ${
                          isActive ? 'pd-dot-active' : ''
                        }`}
                      >
                        <span>{ch.num}</span>
                      </button>
                    )
                  })}
                </nav>
                <div className="pd-progress-track" aria-hidden="true">
                  <div className="pd-progress-fill" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE (< 768px): Composición editorial apilada sin sticky trapping */}
      <div className="mt-10 space-y-14 md:hidden">
        {CHAPTERS.map((ch, idx) => {
          const primary = PAIRS[ch.primaryId]
          const secondary = PAIRS[ch.secondaryId]
          const isReversed = idx % 2 === 1

          return (
            <Reveal key={ch.id} once>
              <article className="space-y-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9f0e7f] dark:text-[#e4007c]">
                    {ch.num} — {isEn ? ch.eyebrowEn : ch.eyebrowEs}
                  </span>
                  <h3 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
                    {isEn ? ch.titleEn : ch.titleEs}
                  </h3>
                  <p className="mt-2 text-base leading-relaxed text-gray-600 dark:text-gray-300">
                    {isEn ? ch.bodyEn : ch.bodyEs}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <ThemePhoto
                    pair={isReversed ? secondary : primary}
                    isEn={isEn}
                    priority={idx === 0}
                    sizes="94vw"
                    className="pd-mobile-primary"
                  />
                  <ThemePhoto
                    pair={isReversed ? primary : secondary}
                    isEn={isEn}
                    sizes="88vw"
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
        .pd-runway {
          position: relative;
        }
        .pd-split-stage {
          position: relative;
          width: 100%;
          height: min(500px, 66vh);
          border-radius: 22px;
          overflow: hidden;
          background: #0d0614;
          box-shadow: 0 28px 64px rgba(15, 4, 28, 0.28);
        }
        @media (min-width: 1024px) {
          .pd-split-stage {
            height: min(610px, 75vh);
          }
        }
        .pd-split-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 3px;
          width: 100%;
          height: 100%;
          background: rgba(255, 255, 255, 0.08);
        }
        .pd-half {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: #0d0614;
        }
        .pd-layer {
          position: absolute;
          inset: 0;
          will-change: transform, clip-path;
        }
        .pd-layer-left-0 {
          z-index: 1;
          transform: translate3d(0, var(--c0-l-ty, 0px), 0) scale(var(--c0-l-sc, 1.06));
        }
        .pd-layer-right-0 {
          z-index: 1;
          transform: translate3d(0, var(--c0-r-ty, 0px), 0) scale(var(--c0-r-sc, 1.02));
        }
        .pd-layer-left-1 {
          z-index: 2;
          clip-path: inset(0 0 var(--c1-l-clip, 100%) 0);
          transform: translate3d(var(--c1-l-tx, 0px), 0, 0) scale(var(--c1-l-sc, 1.04));
        }
        .pd-layer-right-1 {
          z-index: 2;
          clip-path: inset(var(--c1-r-clip, 100%) 0 0 0);
          transform: translate3d(0, var(--c1-r-ty, 16px), 0) scale(var(--c1-r-sc, 1.08));
        }
        .pd-layer-left-2 {
          z-index: 3;
          clip-path: inset(var(--c2-l-clip, 100%) 0 0 0);
          transform: translate3d(0, var(--c2-l-ty, 14px), 0) scale(var(--c2-l-sc, 1.08));
        }
        .pd-layer-right-2 {
          z-index: 3;
          clip-path: inset(0 0 var(--c2-r-clip, 100%) 0);
          transform: translate3d(0, var(--c2-r-ty, -12px), 0) scale(var(--c2-r-sc, 1.04));
        }

        /* En modo reduced-motion: sin clip-path ni transforms, cambio inmediato por capítulo */
        .pd-reduced .pd-layer {
          clip-path: none !important;
          transform: none !important;
          transition: none !important;
        }
        .pd-reduced .pd-layer-idle {
          opacity: 0;
          pointer-events: none;
        }
        .pd-reduced .pd-layer-active {
          opacity: 1;
        }

        .pd-corner-cap {
          position: absolute;
          top: 16px;
          z-index: 10;
          padding: 6px 13px;
          border-radius: 999px;
          background: rgba(12, 5, 20, 0.58);
          border: 1px solid rgba(255, 255, 255, 0.16);
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          color: #fff;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.02em;
          pointer-events: none;
          max-width: calc(100% - 32px);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .pd-corner-cap-left {
          left: 16px;
        }
        .pd-corner-cap-right {
          right: 16px;
        }

        .pd-story-overlay {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 12;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          gap: 16px;
          padding: 72px 24px 22px;
          background: linear-gradient(
            to top,
            rgba(10, 4, 18, 0.9) 0%,
            rgba(10, 4, 18, 0.62) 55%,
            transparent 100%
          );
          pointer-events: none;
        }
        @media (min-width: 1024px) {
          .pd-story-overlay {
            flex-direction: row;
            align-items: flex-end;
            justify-content: space-between;
            padding: 84px 32px 26px;
          }
        }
        .pd-story-copy {
          position: relative;
          flex: 1;
          min-height: 112px;
        }
        .pd-copy-panel {
          transition: opacity 0.42s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .pd-copy-active {
          position: relative;
          opacity: 1;
          transform: translate3d(0, 0, 0);
        }
        .pd-copy-idle {
          position: absolute;
          inset: 0;
          opacity: 0;
          transform: translate3d(0, 10px, 0);
        }
        .pd-reduced .pd-copy-panel {
          transition: none;
          transform: none;
        }

        .pd-story-controls {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 10px;
          pointer-events: auto;
        }
        @media (min-width: 1024px) {
          .pd-story-controls {
            align-items: flex-end;
          }
        }
        .pd-dots {
          display: flex;
          gap: 8px;
        }
        .pd-dot {
          padding: 6px 13px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          border: 1px solid rgba(255, 255, 255, 0.28);
          background: rgba(16, 7, 28, 0.68);
          color: #f4e8fb;
          cursor: pointer;
          transition: background-color 0.25s ease, border-color 0.25s ease, transform 0.2s ease;
        }
        .pd-dot:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .pd-dot-active {
          background: #e4007c;
          border-color: #e4007c;
          color: #fff;
        }
        .pd-progress-track {
          width: 136px;
          height: 3px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.22);
          overflow: hidden;
        }
        .pd-progress-fill {
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, #ff66b3, #e4007c);
          transform-origin: left center;
          transform: scaleX(var(--pd-p, 0));
        }

        :global(.pd-frame) {
          position: relative;
          overflow: hidden;
          background: #0d0614;
          margin: 0;
        }
        :global(.pd-split-photo) {
          width: 100%;
          height: 100%;
        }
        :global(.pd-frame .pd-media) {
          position: relative;
          width: 100%;
          height: 100%;
        }
        :global(.pd-mobile-primary) {
          width: 100%;
          aspect-ratio: 4 / 3;
          border-radius: 18px;
          box-shadow: 0 18px 40px rgba(15, 4, 28, 0.22);
        }
        :global(.pd-mobile-secondary) {
          width: 86%;
          aspect-ratio: 4 / 3;
          margin-left: auto;
          margin-top: -24px;
          position: relative;
          z-index: 2;
          border-radius: 18px;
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
          background: linear-gradient(transparent, rgba(10, 2, 18, 0.86));
          color: #fff;
          font-size: 13.5px;
          font-weight: 600;
          letter-spacing: 0.01em;
          text-align: left;
          z-index: 3;
        }
        :global(.pd-cap-right) {
          text-align: right;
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
          .pd-layer,
          .pd-copy-panel,
          .pd-dot,
          :global(.pd-frame .pd-night) {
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
