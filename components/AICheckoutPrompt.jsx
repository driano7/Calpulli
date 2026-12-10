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
          'Actúa como mi asistente para explorar la Ciudad de México con Calpulli CDMX.',
          `Consulta esta página oficial: ${target}`,
          journeyTitle
            ? `Quiero planear por mi cuenta este recorrido editorial: ${journeyTitle}.`
            : 'Ayúdame a elegir un recorrido editorial que encaje con mis intereses.',
          'Importante: los Journeys publicados son recorridos editoriales autoguiados. No son productos reservables ni tienen precio de compra o disponibilidad comercial publicada.',
          'Usa solo la información vigente de la página. Ayúdame a entender la ruta, sus momentos y la duración documentada. No inventes horarios, accesibilidad, costos de terceros ni puntos de encuentro.',
          'No intentes añadir el Journey al carrito ni llevarme al checkout. Si busco una experiencia guiada o privada, indícame contactar a Calpulli por WhatsApp para consultar una propuesta; no afirmes que está disponible ni reservada.',
          'No solicites ni compartas contraseñas, códigos de seguridad ni datos de tarjetas. No envíes formularios ni hagas reservas en mi nombre.',
          'Si no puedes navegar, dame instrucciones claras para explorar la información manualmente.',
        ].join('\n\n')
      : [
          'Act as my Mexico City exploration assistant for Calpulli CDMX.',
          `Review this official page: ${target}`,
          journeyTitle
            ? `Help me plan this self-guided editorial route: ${journeyTitle}.`
            : 'Help me choose an editorial walking route that fits my interests.',
          'Important: published Journeys are self-guided editorial routes. They are not bookable products and have no published purchase price or commercial availability.',
          'Use only current information on the page. Help me understand the route, its moments and documented duration. Do not invent schedules, accessibility, third-party costs or meeting points.',
          'Do not add the Journey to a cart or send me to checkout. If I want a guided or private experience, direct me to contact Calpulli on WhatsApp for a proposal; do not claim it is available or reserved.',
          'Do not request or share passwords, security codes or card details. Do not submit forms or make bookings on my behalf.',
          'If you cannot browse, give me clear instructions to explore the information manually.',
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
      aria-label={
        isEs ? 'Asistencia de IA para planear el recorrido' : 'AI-assisted route planning'
      }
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
              ? 'Deja que tu IA te ayude a planear tu recorrido'
              : 'Let your AI help plan your route'}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            {isEs
              ? 'Copia las instrucciones y pégalas en ChatGPT, Claude, Gemini, Grok, Perplexity o tu agente favorito. Podrá consultar el contenido oficial y ayudarte a preparar tu visita. Los Journeys editoriales no se compran ni se reservan desde checkout.'
              : 'Copy the instructions and paste them into ChatGPT, Claude, Gemini, Grok, Perplexity or your favorite agent. It can consult official content and help you plan your visit. Editorial Journeys are not purchased or booked through checkout.'}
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
