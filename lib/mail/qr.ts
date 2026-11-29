// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Generación de códigos QR para los correos de reserva.
//
// Por ahora la imagen PNG la sirve un generador externo gratuito
// (api.qrserver.com). Todo el sistema pasa por estas dos funciones: el día
// que se quiera generar en casa, se cambia SOLO este archivo.

const QR_API = 'https://api.qrserver.com/v1/create-qr-code/'

/** URL pública de la imagen PNG del QR de un código de ticket. */
export function qrImageUrl(code: string, size = 320): string {
  const data = encodeURIComponent(String(code || ''))
  return `${QR_API}?size=${size}x${size}&margin=12&data=${data}`
}

/** Descarga el PNG del QR en base64 (para incrustarlo en el PDF). Nunca lanza. */
export async function fetchQrPngBase64(code: string, size = 320): Promise<string | null> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6000)
    const res = await fetch(qrImageUrl(code, size), { signal: controller.signal })
    clearTimeout(timeout)
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    return buf.toString('base64')
  } catch {
    return null
  }
}
