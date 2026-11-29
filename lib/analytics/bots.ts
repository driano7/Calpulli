// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
// Clasificación de bots y crawlers por User-Agent.
//
// Módulo PURO (sin dependencias de Node ni de Turso): lo usa el middleware
// (runtime Edge) para detectar crawlers y el endpoint /api/analytics/bot
// para reclasificar en el servidor antes de guardar.
//
// Por qué existe: la analítica pasiva normal corre en el navegador y los
// crawlers no ejecutan JS, así que nunca aparecían. Y sus dimensiones
// (navegador / OS / dispositivo) son de sesiones humanas: un bot no es un
// "browser" — se guarda como evento propio con su nombre (visitor_type =
// 'bot', bot_name) y NO contamina las métricas de sesiones.

export type BotCategory = 'ai-crawler' | 'ai-assistant' | 'search' | 'social' | 'other-bot'

export interface BotMatch {
  name: string
  category: BotCategory
}

interface BotRule {
  name: string
  category: BotCategory
  pattern: RegExp
}

// Orden importante: primero las reglas específicas, al final el genérico.
const BOT_RULES: BotRule[] = [
  // ─── IA: crawlers de entrenamiento / indexación ───
  { name: 'GPTBot', category: 'ai-crawler', pattern: /GPTBot/i },
  { name: 'OAI-SearchBot', category: 'ai-crawler', pattern: /OAI-SearchBot/i },
  { name: 'ClaudeBot', category: 'ai-crawler', pattern: /ClaudeBot/i },
  { name: 'anthropic-ai', category: 'ai-crawler', pattern: /anthropic-ai/i },
  { name: 'PerplexityBot', category: 'ai-crawler', pattern: /PerplexityBot/i },
  { name: 'Applebot-Extended', category: 'ai-crawler', pattern: /Applebot-Extended/i },
  { name: 'Meta-ExternalAgent', category: 'ai-crawler', pattern: /Meta-ExternalAgent/i },
  { name: 'meta-webindexer', category: 'ai-crawler', pattern: /meta-webindexer/i },
  { name: 'Amazonbot', category: 'ai-crawler', pattern: /Amazonbot/i },
  { name: 'CCBot', category: 'ai-crawler', pattern: /CCBot/i },
  { name: 'cohere-ai', category: 'ai-crawler', pattern: /cohere-ai/i },
  { name: 'Diffbot', category: 'ai-crawler', pattern: /Diffbot/i },
  { name: 'Bytespider', category: 'ai-crawler', pattern: /Bytespider/i },
  { name: 'TikTokSpider', category: 'ai-crawler', pattern: /TikTokSpider/i },
  { name: 'ImagesiftBot', category: 'ai-crawler', pattern: /ImagesiftBot/i },
  { name: 'AI2Bot', category: 'ai-crawler', pattern: /AI2Bot/i },
  { name: 'DataForSeoBot', category: 'ai-crawler', pattern: /DataForSeoBot/i },
  // ─── IA: asistentes que navegan a petición del usuario ───
  { name: 'ChatGPT-User', category: 'ai-assistant', pattern: /ChatGPT-User/i },
  { name: 'Claude-User', category: 'ai-assistant', pattern: /Claude-User/i },
  { name: 'Perplexity-User', category: 'ai-assistant', pattern: /Perplexity-User/i },
  { name: 'YouBot', category: 'ai-assistant', pattern: /YouBot/i },
  { name: 'DuckAssistBot', category: 'ai-assistant', pattern: /DuckAssistBot/i },
  { name: 'MistralAI-User', category: 'ai-assistant', pattern: /MistralAI-User/i },
  // ─── Buscadores clásicos ───
  { name: 'Googlebot', category: 'search', pattern: /Googlebot/i },
  { name: 'Bingbot', category: 'search', pattern: /bingbot/i },
  { name: 'Applebot', category: 'search', pattern: /Applebot/i },
  { name: 'DuckDuckBot', category: 'search', pattern: /DuckDuckBot/i },
  { name: 'YandexBot', category: 'search', pattern: /YandexBot/i },
  { name: 'Baiduspider', category: 'search', pattern: /Baiduspider/i },
  // ─── Sociales (previews de enlaces) ───
  { name: 'facebookexternalhit', category: 'social', pattern: /facebookexternalhit/i },
  { name: 'Twitterbot', category: 'social', pattern: /Twitterbot/i },
  { name: 'LinkedInBot', category: 'social', pattern: /LinkedInBot/i },
  { name: 'WhatsApp', category: 'social', pattern: /WhatsApp/i },
  { name: 'TelegramBot', category: 'social', pattern: /TelegramBot/i },
  { name: 'Pinterestbot', category: 'social', pattern: /Pinterestbot/i },
  // ─── SEO / genéricos conocidos ───
  { name: 'SemrushBot', category: 'other-bot', pattern: /SemrushBot/i },
  { name: 'AhrefsBot', category: 'other-bot', pattern: /AhrefsBot/i },
  { name: 'MJ12bot', category: 'other-bot', pattern: /MJ12bot/i },
  { name: 'DotBot', category: 'other-bot', pattern: /DotBot/i },
  { name: 'Omgilibot', category: 'other-bot', pattern: /Omgilibot/i },
]

const GENERIC_BOT =
  /(bot|crawler|spider|scraper|headlesschrome|curl\/|wget\/|python-requests|python-urllib|go-http-client|okhttp|axios\/|node-fetch)/i

/** Devuelve { name, category } si el UA es un bot conocido; null si es humano. */
export function classifyBot(userAgent: string | null | undefined): BotMatch | null {
  const ua = String(userAgent || '')
  if (!ua) return null
  for (const rule of BOT_RULES) {
    if (rule.pattern.test(ua)) return { name: rule.name, category: rule.category }
  }
  if (GENERIC_BOT.test(ua)) return { name: 'other-bot', category: 'other-bot' }
  return null
}
