'use client'

import { useState } from 'react'
import { Check, Copy, Sparkles } from 'lucide-react'
import { useLanguage } from '@/lib/hooks/useLanguage'
import siteMetadata from '@/data/siteMetadata'

export default function AICheckoutPrompt({ journeyTitle, journeyPath }) {
  const { currentLanguage } = useLanguage()
  const isEs = currentLanguage !== 'en'
  const [copied, setCopied] = useState(false)

  const copyPrompt = async () => {
    const target = journeyPath ? `${siteMetadata.siteUrl}${journeyPath}` : siteMetadata.siteUrl
    const prompt = isEs
      ? [
          'Actúa como mi asistente de viaje y compra para Calpulli CDMX.',
          `Abre y revisa este sitio oficial: ${target}`,
          journeyTitle
            ? `Quiero información y ayuda para reservar: ${journeyTitle}.`
            : 'Ayúdame a elegir el Journey que mejor encaje con mis intereses.',
          'Consulta únicamente la información vigente del sitio. No inventes precios, horarios ni disponibilidad.',
          'Guíame paso a paso para elegir fecha, horario y número de personas, y para llegar al checkout oficial.',
          'Puedes ayudarme a completar los pasos de navegación, pero no envíes formularios, confirmes una reserva ni autorices un pago sin pedirme aprobación explícita.',
          'No solicites ni compartas contraseñas, códigos de seguridad ni datos completos de tarjetas. Yo introduciré personalmente los datos sensibles y revisaré el resumen antes de pagar.',
          'Si no puedes navegar o interactuar con el sitio, dame instrucciones claras para completar el proceso manualmente.',
        ].join('\n\n')
      : [
          'Act as my travel and booking assistant for Calpulli CDMX.',
          `Open and review this official website: ${target}`,
          journeyTitle
            ? `I want information and help booking: ${journeyTitle}.`
            : 'Help me choose the Journey that best fits my interests.',
          'Use only current information on the website. Do not invent prices, schedules, or availability.',
          'Guide me step by step through choosing a date, time, number of guests, and reaching the official checkout.',
          'You may help with navigation, but do not submit forms, confirm a booking, or authorize payment without my explicit approval.',
          'Do not request or share passwords, security codes, or full card details. I will enter sensitive information myself and review the order summary before paying.',
          'If you cannot browse or interact with the website, give me clear instructions to complete the process manually.',
        ].join('\n\n')

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(prompt)
      } else {
        const field = document.createElement('textarea')
        field.value = prompt
        field.setAttribute('readonly', '')
        field.style.position = 'fixed'
        field.style.opacity = '0'
        document.body.appendChild(field)
        field.select()
        const success = document.execCommand('copy')
        document.body.removeChild(field)
        if (!success) throw new Error('Clipboard unavailable')
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2400)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      className="mx-auto my-10 w-full max-w-6xl px-4 sm:px-6"
      aria-label={isEs ? 'Compra asistida por IA' : 'AI-assisted booking'}
    >
      <div className="flex flex-col gap-5 rounded-3xl border border-[#E4007C]/20 bg-gradient-to-br from-pink-500/[0.07] via-white/80 to-violet-500/[0.07] p-5 shadow-sm dark:from-pink-500/[0.10] dark:via-zinc-950/80 dark:to-violet-500/[0.10] sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2 text-[#E4007C]">
            <Sparkles className="h-4 w-4" aria-hidden />
            <span className="text-xs font-bold uppercase tracking-[0.16em]">
              {isEs ? 'Calpulli + tu IA favorita' : 'Calpulli + your favorite AI'}
            </span>
          </div>
          <h2 className="text-xl font-bold leading-tight text-zinc-950 dark:text-white sm:text-2xl">
            {isEs
              ? 'Deja que tu IA te ayude a organizar tu Journey'
              : 'Let your AI help plan your Journey'}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            {isEs
              ? 'Copia las instrucciones y pégalas en ChatGPT, Claude, Gemini, Grok, Perplexity o tu agente favorito. Te guiará hasta el checkout oficial; tú mantienes el control de la reserva y el pago.'
              : 'Copy the instructions and paste them into ChatGPT, Claude, Gemini, Grok, Perplexity, or your favorite agent. It will guide you to the official checkout while you stay in control of booking and payment.'}
          </p>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {isEs
              ? 'Sin compartir contraseñas ni datos de pago con la IA.'
              : 'No passwords or payment details need to be shared with AI.'}
          </p>
        </div>
        <div className="shrink-0 sm:w-52">
          <button
            type="button"
            onClick={copyPrompt}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#E4007C] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/20 transition hover:-translate-y-0.5 hover:bg-[#c9006d] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E4007C] focus-visible:ring-offset-2"
          >
            {copied ? (
              <Check className="h-4 w-4" aria-hidden />
            ) : (
              <Copy className="h-4 w-4" aria-hidden />
            )}
            {copied
              ? isEs
                ? '¡Instrucciones copiadas!'
                : 'Instructions copied!'
              : isEs
              ? 'Copiar instrucciones'
              : 'Copy instructions'}
          </button>
          <p className="mt-2 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
            {isEs ? 'Pega el texto en tu asistente de IA' : 'Paste the text into your AI assistant'}
          </p>
        </div>
      </div>
    </section>
  )
}
