import siteMetadata from '@/data/siteMetadata'

export function getWhatsAppUrl(message) {
  const base = siteMetadata.whatsapp || ''
  if (!base) return null
  if (!message) return base
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}text=${encodeURIComponent(message)}`
}
