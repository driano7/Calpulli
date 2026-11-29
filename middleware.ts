import { NextRequest, NextResponse, type NextFetchEvent } from "next/server"
import { classifyBot } from "@/lib/analytics/bots"
import { locales, type Locale, isLocale } from "@/lib/locale"
import { detectLocaleFromRequest, getLocaleFromCookies } from "@/lib/locale"

export const config = {
  matcher: [
    "/((?!api|_next|.*\\..*).*)"
  ]
}

export async function middleware(request: NextRequest, event: NextFetchEvent) {
  // Analítica de bots: los crawlers no ejecutan el JS de la analítica
  // pasiva, así que se registran aquí, server-side y sin bloquear la
  // respuesta. La clasificación se repite en el endpoint destino.
  try {
    const ua = request.headers.get("user-agent") || ""
    if (classifyBot(ua)) {
      event.waitUntil(
        fetch(new URL("/api/analytics/bot", request.url), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: request.nextUrl.pathname, userAgent: ua }),
        }).catch(() => undefined)
      )
    }
  } catch {
    // La analítica nunca debe romper el sitio.
  }

  const response = NextResponse.next()

  // Primero intentamos leer la cookie NEXT_LOCALE ya existente
  const cookieLocale = request.cookies.get("NEXT_LOCALE")?.value

  if (cookieLocale && isLocale(cookieLocale)) {
    return response
  }

  // Si la cookie no existe, detectar desde Accept-Language
  const acceptLanguage = request.headers.get("accept-language")
  const locale = await detectLocaleFromRequest(acceptLanguage, cookieLocale)

  // Establecer la cookie con el idioma detectado
  response.cookies.set("NEXT_LOCALE", locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 año
    sameSite: "lax",
  })

  return response
}