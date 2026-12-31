'use client'

// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
import { motion, useReducedMotion } from 'framer-motion'
import { useJourneyDetail } from './JourneyDetailContext'
import { setAllJourneyDetails } from './journeyDetailBus'

/**
 * Control global del detalle desplegable de un Journey editorial.
 * Este componente solo controla la lectura del contenido; no vende ni reserva
 * recorridos. Las experiencias comerciales pertenecen a su catálogo separado.
 */
export function DetailToggle({
  accent = '#0E8C7A',
  variant = 'floating',
  isEs = true,
}: {
  accent?: string
  variant?: 'floating' | 'inline'
  isEs?: boolean
}) {
  const detail = useJourneyDetail()
  const reduced = useReducedMotion()
  if (!detail) return null

  const expanded = detail.allOpen

  const button = (
    <button
      type="button"
      onClick={() => {
        detail.toggleAll()
        setAllJourneyDetails(!expanded)
      }}
      aria-pressed={expanded}
      className={
        variant === 'inline'
          ? 'flex w-full items-center gap-3 rounded-xl border border-[var(--j1-soft)] bg-white/70 px-3 py-2.5 text-left text-xs font-semibold text-[var(--j1)] transition-colors hover:bg-[var(--j1-softer)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:bg-white/5'
          : 'pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2'
      }
      style={
        variant === 'inline'
          ? { ['--tw-ring-color' as string]: accent }
          : { backgroundColor: accent, ['--tw-ring-color' as string]: accent }
      }
    >
      <span
        aria-hidden
        className={
          variant === 'inline'
            ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--j1-softer)]'
            : 'flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-xs'
        }
      >
        <motion.span
          aria-hidden
          className="block text-sm leading-none"
          animate={{ rotate: expanded ? 45 : 0 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 22 }}
        >
          +
        </motion.span>
      </span>
      <span className="flex-1">
        {expanded
          ? isEs
            ? 'Ocultar todo el detalle'
            : 'Hide all the detail'
          : isEs
          ? 'Ver todo el detalle'
          : 'See the full detail'}
      </span>
      {variant === 'inline' && (
        <span className="text-[10px] font-normal opacity-70">
          {expanded ? 'plegar' : 'desplegar'}
        </span>
      )}
    </button>
  )

  if (variant === 'inline') return button

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 px-4 pb-[5.75rem] sm:bottom-auto sm:top-24 sm:px-6 sm:pb-0">
      {button}
    </div>
  )
}
