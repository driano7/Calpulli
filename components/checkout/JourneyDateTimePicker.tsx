// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Selector de fecha y hora por journey en el checkout.
// UI "liquid glass" con colores terracota / cempasuchil y reglas de Xoco Café:
//   - mínimo 1 día de anticipación (decisión de Donovan, 2026-11-29)
//   - máximo 1 mes de anticipación (excepto luchas: 1 semana)
//   - horarios de 09:00 a 19:00, de una hora en una hora.
//
// Para luchas: se puede pasar `dateTimeMap` (Record<fecha, hora>) para que el
// calendario solo habilite las fechas del scraper, la hora se fija a 2 horas
// antes de la función, y el alcance se limita a 1 semana.
import { useState, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { Calendar, Clock, ChevronDown } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { es, enUS } from 'date-fns/locale'
import { cn, formatDateShort } from '@/lib/utils'
import { useLanguage } from '@/lib/hooks/useLanguage'
import { BRAND } from '@/lib/brand'

const TERRACOTA = '#C1440E'
const CEMPASUCHIL = '#F2A03D'

interface JourneyDateTimePickerProps {
  item: {
    lineId: string
    title: string
    date?: string | null
    time?: string | null
    peopleCount?: number
  }
  onChange: (lineId: string, date: string | null, time: string | null) => void
  locale: string
  /** Luchas: mapa de fecha (YYYY-MM-DD) -> hora (HH:MM) permitida. Si se pasa,
   * el calendario solo habilita esas fechas y la hora se fija automáticamente. */
  dateTimeMap?: Record<string, string>
}

// Horarios provisionales (3 opciones) en lo que Donovan define los definitivos.
const TIME_SLOTS = ['09:00', '12:00', '17:00']

function toLocalISODate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function JourneyDateTimePicker({
  item,
  onChange,
  locale,
  dateTimeMap,
}: JourneyDateTimePickerProps) {
  const { currentLanguage } = useLanguage()
  const isEs = locale === 'es' || currentLanguage === 'es'
  const dateLocale = isEs ? es : enUS

  const [open, setOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    item.date ? new Date(`${item.date}T12:00:00`) : undefined
  )
  const defaultTime = dateTimeMap && item.date ? dateTimeMap[item.date] : item.time || '09:00'
  const [selectedTime, setSelectedTime] = useState<string>(defaultTime)

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const minDate = new Date(today)
  minDate.setDate(today.getDate() + 1)
  const maxDate = dateTimeMap
    ? new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
    : new Date(today.setMonth(today.getMonth() + 1))

  const allowedDatesSet = useMemo(() => {
    if (!dateTimeMap) return null
    return new Set(Object.keys(dateTimeMap))
  }, [dateTimeMap])

  const isDateAllowed = (d: Date): boolean => {
    if (!allowedDatesSet) return true
    const iso = toLocalISODate(d)
    return allowedDatesSet.has(iso)
  }

  const hasSelection = Boolean(selectedDate && selectedTime)

  const label = useMemo(() => {
    if (!hasSelection) {
      return isEs ? 'Cuando deseas agendar con nosotros' : 'When would you like to book with us'
    }
    return `${formatDateShort(selectedDate!, locale as 'es' | 'en')} · ${selectedTime}`
  }, [selectedDate, selectedTime, isEs, locale, hasSelection])

  const timeSectionRef = useRef<HTMLDivElement>(null)

  const handleDateSelect = (date: Date | undefined) => {
    if (!date) return
    const iso = toLocalISODate(date)
    setSelectedDate(date)
    const time = dateTimeMap?.[iso] || selectedTime
    setSelectedTime(time)
    onChange(item.lineId, iso, time)
    if (dateTimeMap) {
      // Luchas: la hora es fija, se puede cerrar de una vez.
      setOpen(false)
    } else {
      // Flujo normal: el panel se queda abierto y baja solo a la hora.
      window.setTimeout(() => {
        timeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }, 80)
    }
  }

  const handleTimeSelect = (time: string) => {
    if (dateTimeMap) return
    setSelectedTime(time)
    if (selectedDate) {
      const iso = selectedDate.toISOString().slice(0, 10)
      onChange(item.lineId, iso, time)
    }
    setOpen(false)
  }

  const clearSelection = () => {
    setSelectedDate(undefined)
    setSelectedTime(defaultTime)
    onChange(item.lineId, null, null)
    setOpen(false)
  }

  const isLuchaMode = Boolean(dateTimeMap)

  return (
    <div className="relative z-40 w-full">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-2xl border bg-white/40 px-4 py-3.5 text-sm text-gray-900 backdrop-blur-sm transition-all duration-300 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-orange-500',
          'hover:bg-white/50 dark:border-white/10 dark:bg-zinc-900/40 dark:text-white dark:hover:bg-zinc-900/60',
          item.date || item.time ? 'border-orange-500/30' : 'border-zinc-300'
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Calendar className="h-4 w-4 shrink-0 text-orange-500 dark:text-orange-400" />
          <span className="truncate font-medium">{label}</span>
          {item.time && (
            <span className="ml-auto text-[11px] font-medium text-zinc-500 dark:text-gray-400">
              {item.peopleCount === 1
                ? isEs
                  ? 'persona'
                  : 'person'
                : isEs
                ? 'personas'
                : 'people'}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-300 dark:text-zinc-400 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.97 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="dark:border-orange-500/35 mt-2 w-full max-w-4xl rounded-2xl border border-orange-500/25 bg-white/95 p-4 shadow-2xl ring-1 ring-black/5 backdrop-blur-xl dark:bg-zinc-900/95 dark:ring-white/10"
        >
          <div className="flex flex-col gap-6 lg:flex-row">
            {/* Izquierda: Calendario */}
            <div className="min-w-0 flex-1">
              <div className="px-2 pb-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  {isEs ? 'Fecha' : 'Date'}
                </p>
                {isLuchaMode && (
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-orange-500 dark:text-orange-400">
                    {isEs ? 'Solo fechas de función' : 'Show dates only'}
                  </p>
                )}
                {hasSelection && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="text-xs text-orange-600 transition-colors hover:underline dark:text-orange-400"
                  >
                    {isEs ? 'Limpiar' : 'Clear'}
                  </button>
                )}
              </div>
              <DayPicker
                mode="single"
                selected={selectedDate}
                onSelect={handleDateSelect}
                disabled={[
                  { before: minDate },
                  { after: maxDate },
                  (day: Date) => !isDateAllowed(day),
                ]}
                fromDate={minDate}
                toDate={maxDate}
                defaultMonth={selectedDate || minDate}
                locale={dateLocale}
                weekStartsOn={1}
                classNames={{
                  root: 'w-full max-w-full',
                  months: 'w-full',
                  month: 'w-full space-y-2',
                  caption: 'flex items-center justify-between px-2 py-1.5',
                  caption_label:
                    'text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100',
                  nav: 'flex items-center gap-1',
                  nav_button:
                    'rounded-xl p-1.5 transition-colors duration-200 hover:bg-pink-50 dark:hover:bg-pink-900/30',
                  nav_button_previous: 'order-1',
                  nav_button_next: 'order-2',
                  table: 'w-full table-fixed border-collapse',
                  head_row: 'grid grid-cols-7',
                  head_cell:
                    'py-2 text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400',
                  row: 'grid grid-cols-7',
                  cell: 'flex items-center justify-center p-0.5',
                  day: 'flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-[#E4007C] transition-colors duration-200 hover:bg-pink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 dark:text-[#FF63B4] dark:hover:bg-pink-900/40',
                  day_selected:
                    'bg-[#E4007C] text-zinc-950 shadow-sm shadow-pink-500/40 hover:bg-[#E4007C] hover:text-zinc-950 dark:bg-[#E4007C] dark:text-white dark:hover:bg-[#E4007C] dark:hover:text-white',
                  day_today: 'ring-2 ring-[#E4007C] ring-offset-2 dark:ring-offset-zinc-900',
                  day_disabled:
                    'cursor-not-allowed bg-transparent text-zinc-400 opacity-100 hover:bg-transparent dark:text-zinc-600',
                  day_outside: 'text-zinc-300 opacity-40 dark:text-zinc-700',
                }}
              />
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#E4007C]" aria-hidden />
                  {isEs ? 'Disponible' : 'Available'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-zinc-400 dark:bg-zinc-600" aria-hidden />
                  {isEs ? 'No disponible' : 'Unavailable'}
                </span>
              </div>
              <p className="mt-3 px-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {isEs ? (
                  <>
                    Las reservas se hacen con <strong>1 día de anticipación</strong>. ¿Quieres venir
                    hoy? Revisa la disponibilidad por{' '}
                    <a
                      href={BRAND.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#25D366] underline"
                    >
                      WhatsApp
                    </a>
                    .
                  </>
                ) : (
                  <>
                    Bookings are made with <strong>1 day in advance</strong>. Want to come today?
                    Check availability on{' '}
                    <a
                      href={BRAND.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#25D366] underline"
                    >
                      WhatsApp
                    </a>
                    .
                  </>
                )}
              </p>
            </div>

            {/* Derecha: Horarios */}
            <div className="min-w-0 flex-1" ref={timeSectionRef}>
              <div className="px-2 pb-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  {isEs ? '¿A qué hora?' : 'What time?'}
                </p>
                {isLuchaMode && (
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-orange-500 dark:text-orange-400">
                    {isEs ? '2 h antes de la función' : '2 h before show'}
                  </p>
                )}
              </div>

              {isLuchaMode ? (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-4 text-center">
                  <Clock className="mx-auto mb-2 h-5 w-5 text-orange-500 dark:text-orange-400" />
                  <span className="text-sm font-semibold text-orange-900 dark:text-orange-100">
                    {selectedTime}
                  </span>
                  <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                    {isEs
                      ? 'Horario fijo: 2 horas antes de la función'
                      : 'Fixed time: 2 hours before the show'}
                  </p>
                </div>
              ) : (
                <>
                  <select
                    value={TIME_SLOTS.includes(selectedTime) ? selectedTime : ''}
                    onChange={(e) => {
                      if (e.target.value) handleTimeSelect(e.target.value)
                    }}
                    disabled={!selectedDate}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-900 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-zinc-900 dark:text-white"
                  >
                    <option value="">{isEs ? 'Selecciona un horario' : 'Select a time'}</option>
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                  {!selectedDate && (
                    <div className="mt-4 rounded-xl border border-zinc-100 bg-zinc-50/50 px-3 py-2 text-xs text-zinc-500 dark:border-white/10 dark:bg-zinc-900/30 dark:text-zinc-500">
                      {isEs ? 'Selecciona una fecha primero' : 'Select a date first'}
                    </div>
                  )}
                </>
              )}

              {isLuchaMode && selectedDate && (
                <div className="mt-3 rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 dark:border-orange-500/10 dark:bg-orange-900/5">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-orange-600 dark:text-orange-400">
                    {isEs ? 'Función confirmada' : 'Show confirmed'}
                  </p>
                  <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {isEs
                      ? `Entrada disponible a las ${selectedTime}, dos horas antes del inicio de la función.`
                      : `Doors open at ${selectedTime}, two hours before the show starts.`}
                  </p>
                </div>
              )}
            </div>
          </div>

          {hasSelection && (
            <div className="mt-4 border-t border-orange-500/15 pt-3 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  const iso = toLocalISODate(selectedDate!)
                  onChange(item.lineId, iso, selectedTime)
                  setOpen(false)
                }}
                className="shadow-orange-500/35 w-full rounded-xl border border-orange-500 bg-gradient-to-b from-orange-500 to-orange-600 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-orange-500/50 active:scale-[0.98]"
              >
                {isEs ? 'Confirmar selección' : 'Confirm selection'}
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  )
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function isTimeBeforeNow(time: string): boolean {
  const now = new Date()
  const [h, m] = time.split(':').map(Number)
  return now.getHours() > h || (now.getHours() === h && now.getMinutes() >= m)
}
