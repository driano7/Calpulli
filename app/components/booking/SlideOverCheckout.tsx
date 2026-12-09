'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { X, Check, CreditCard, Calendar, Users, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { format } from 'date-fns'
import { es, enUS } from 'date-fns/locale'
import { useLocale } from '@/lib/store/useI18nStore'
import { useBookingStore } from '@/lib/store/useBookingStore'

interface SlideOverCheckoutProps {
  isOpen: boolean
  onClose: () => void
  experienceId?: string
  experienceTitle: string
  experiencePrice: number
}

export function SlideOverCheckout({
  isOpen,
  onClose,
  experienceId,
  experienceTitle,
  experiencePrice,
}: SlideOverCheckoutProps) {
  const { locale } = useLocale()
  const { date, guestsCount, setDate, setGuestsCount, totalPrice } = useBookingStore()

  const dateLocale = locale === 'es' ? es : enUS

  const dateLocaleName = locale === 'es' ? 'es' : 'en'

  const handleProceedToWhatsApp = () => {
    if (date && guestsCount > 0) {
      const formattedPrice = `$${(totalPrice * guestsCount).toFixed(2)} USD`
      const formattedDate = format(date, 'PPP', { locale: dateLocale })

      const whatsappMessage = encodeURIComponent(
        `Hola! Me interesa reservar la experiencia: ${experienceTitle}

📅 Fecha: ${formattedDate}
👥 Personas: ${guestsCount}
💰 Total: ${formattedPrice}

Quisiera más información para proceder con el pago y confirmar mi reserva. ¡Gracias!`
      )

      const whatsappUrl = `https://wa.me/525512291607?text=${whatsappMessage}`

      window.open(whatsappUrl, '_blank')
      onClose()
    }
  }

  const maxGuests = 4
  const today = new Date()
  const minSelectableDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3)
  const maxSelectableDate = new Date(today.getFullYear(), today.getMonth() + 2, today.getDate())

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={onClose}
          />

          <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md transform transition-transform duration-300 ease-in-out">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className="flex h-full flex-col border-l border-white/10 bg-zinc-950 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 p-6">
                <h2 className="text-xl font-bold text-white">
                  {locale === 'es' ? 'Reservar Ahora' : 'Book Now'}
                </h2>
                <button
                  onClick={onClose}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto p-6">
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/20 p-4">
                  <h3 className="mb-2 font-semibold text-white">{experienceTitle}</h3>
                  <p className="font-medium text-orange-500">
                    ${experiencePrice} USD {locale === 'es' ? 'por persona' : '/ person'}
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-gray-300">
                      {locale === 'es' ? 'Fecha de la experiencia' : 'Experience Date'}
                    </label>
                    <DatePicker
                      selected={date}
                      onSelect={setDate}
                      minDate={minSelectableDate}
                      maxDate={maxSelectableDate}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-gray-300">
                      {locale === 'es' ? 'Número de invitados' : 'Number of guests'}
                    </label>
                    <div className="rounded-xl border border-white/10 bg-zinc-900 p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-white">
                          {locale === 'es' ? 'Invitados' : 'Guests'}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => setGuestsCount(Math.max(1, guestsCount - 1))}
                            disabled={guestsCount <= 1}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-all hover:bg-orange-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Users className="h-4 w-4" />-
                          </button>
                          <span className="w-12 text-center text-lg font-bold text-white">
                            {guestsCount}
                          </span>
                          <button
                            onClick={() => setGuestsCount(Math.min(maxGuests, guestsCount + 1))}
                            disabled={guestsCount >= maxGuests}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-all hover:bg-orange-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Users className="h-4 w-4" />+
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 space-y-1">
                        <p className="text-xs text-gray-400">
                          Max {maxGuests}{' '}
                          {locale === 'es' ? 'personas por reserva' : 'guests per booking'}
                        </p>
                        <p className="text-xs text-orange-500">
                          *{' '}
                          {locale === 'es'
                            ? 'Todos menores de 18 años deben ir acompañados'
                            : 'All guests under 18 must be accompanied'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-zinc-900 p-6">
                  <h4 className="mb-4 font-semibold text-white">
                    {locale === 'es' ? 'Resumen de Pago' : 'Payment Summary'}
                  </h4>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-400">
                        {locale === 'es' ? 'Experiencia ($' : 'Experience ($'}
                        {experiencePrice} × {guestsCount}
                      </span>
                      <span className="text-white">
                        ${(experiencePrice * guestsCount).toFixed(2)} USD
                      </span>
                    </div>
                    {guestsCount > 1 && (
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>
                          {guestsCount} × ${experiencePrice} USD
                        </span>
                        <span>${(experiencePrice * guestsCount).toFixed(2)} USD</span>
                      </div>
                    )}

                    <div className="border-t border-white/10 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">
                          {locale === 'es' ? 'Total a pagar:' : 'Total Payable:'}
                        </span>
                        <span className="text-2xl font-bold text-orange-500">
                          ${(experiencePrice * guestsCount).toFixed(2)} USD
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-green-500">
                        ✓ {locale === 'es' ? 'Pago a través de WhatsApp' : 'Payment via WhatsApp'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
                  <div className="mb-2 flex items-center gap-3">
                    <Check className="h-5 w-5 text-blue-500" />
                    <span className="text-sm font-medium text-blue-500">
                      {locale === 'es' ? 'Reserva Rápida y Fácil' : 'Quick and Easy Booking'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">
                    {locale === 'es'
                      ? '¡Un simple mensaje por WhatsApp te pondrá en contacto directo con nuestro equipo!'
                      : 'A simple WhatsApp message will connect you directly with our team!'}
                  </p>
                </div>

                <Button
                  onClick={handleProceedToWhatsApp}
                  disabled={!date || guestsCount <= 0}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-6 font-semibold text-white transition-all hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CreditCard className="h-5 w-5" />
                  {locale === 'es'
                    ? `Proceed to Payment $${(experiencePrice * guestsCount).toFixed(2)} USD`
                    : `Proceed to Payment $${(experiencePrice * guestsCount).toFixed(2)} USD`}
                  <motion.div whileHover={{ x: 3 }} transition={{ duration: 0.2 }}>
                    <ArrowRight className="h-5 w-5" />
                  </motion.div>
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  )
}
