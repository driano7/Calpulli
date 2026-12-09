'use client'

import { motion } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Calendar } from 'react-day-picker'
import { useBookingStore } from '@/lib/store/useBookingStore'
import { cn } from '@/lib/utils'
import 'react-day-picker/dist/style.css'
import { useLocale } from '@/lib/store/useI18nStore'
import { es, enUS } from 'date-fns/locale'

interface DatePickerProps {
  selected?: Date
  onSelect?: (date: Date | undefined) => void
  minDate?: Date
  maxDate?: Date
  className?: string
}

export function DatePicker({ selected, onSelect, minDate, maxDate, className }: DatePickerProps) {
  const { locale } = useLocale()

  const dateLocale = locale === 'es' ? es : enUS

  const today = new Date()
  const minSelectableDate =
    minDate || new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3)
  const maxSelectableDate =
    maxDate || new Date(today.getFullYear(), today.getMonth() + 2, today.getDate())

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date)
  }

  const getDatePickerDayClassName = (day: Date) => {
    return cn(
      'text-white hover:bg-orange-500/20',
      day < minSelectableDate && 'opacity-50 cursor-not-allowed',
      day > maxSelectableDate && 'opacity-50 cursor-not-allowed',
      selected && isSameDay(day, selected) && 'bg-orange-500 text-white hover:bg-orange-600',
      isSameDay(day, today) && 'bg-orange-500/30 text-white font-semibold'
    )
  }

  return (
    <div className={cn('rounded-2xl border border-white/10 bg-zinc-900 p-6', className)}>
      <Calendar
        mode="single"
        selected={selected}
        onSelect={onSelect}
        locale={dateLocale}
        disabled={(date) => date < minSelectableDate || date > maxSelectableDate}
        className="w-full"
        classNames={{
          day: getDatePickerDayClassName,
        }}
      />

      <div className="mt-6 space-y-4">
        <div className="rounded-lg border border-orange-500/30 bg-orange-500/20 p-4">
          <h4 className="mb-2 font-semibold text-white">
            {locale === 'es' ? 'Información de Reservas' : 'Booking Information'}
          </h4>
          <div className="space-y-2 text-sm text-gray-300">
            <div className="flex items-center justify-between">
              <span>{locale === 'es' ? 'Antelación mínima:' : 'Minimum lead time:'}</span>
              <span className="font-medium text-white">3 days</span>
            </div>
            <div className="flex items-center justify-between">
              <span>{locale === 'es' ? 'Antelación máxima:' : 'Maximum lead time:'}</span>
              <span className="font-medium text-white">2 months</span>
            </div>
            <div className="flex items-center justify-between">
              <span>{locale === 'es' ? 'Cancelación:' : 'Cancellation:'}</span>
              <span className="font-medium text-green-500">
                {locale === 'es' ? 'Flexible (hasta 48hrs antes)' : 'Flexible (up to 48hrs)'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-zinc-800 p-4">
          <h4 className="mb-2 font-semibold text-white">
            {locale === 'es' ? 'Qué Incluye:' : "What's Included:"}
          </h4>
          <div className="space-y-2 text-sm text-gray-300">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-500" />
              <span>{locale === 'es' ? 'Guía experto local' : 'Expert local guide'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-500" />
              <span>{locale === 'es' ? 'Transporte exclusivo' : 'Exclusive transportation'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-500" />
              <span>{locale === 'es' ? 'Acceso sin filas' : 'Skip-the-line access'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-500" />
              <span>{locale === 'es' ? 'Equipamiento premium' : 'Premium equipment'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-500" />
              <span>{locale === 'es' ? 'Material de apoyo' : 'Supporting materials'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
