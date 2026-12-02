# Calpulli CDMX — Rutas editoriales y descubrimiento local en Ciudad de México

Proyecto de descubrimiento local para explorar la Ciudad de México: recorridos editoriales, guías de barrio, mapas interactivos y recomendaciones. Disponible en español e inglés.

## Qué puedes hacer en el sitio

| Función                | Qué ofrece                                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tours**              | El catálogo comercial no está expuesto actualmente: `/tours` redirige a `/journeys`. No anunciar tours estándar reservables hasta reactivar y verificar el catálogo. |
| **Journeys**           | Rutas editoriales culturales (Lucha Libre, Centro Histórico, Chapultepec, Roma-Condesa, Jamaica, Antropología y Coyoacán) para leer y explorar por tu cuenta. No son reservables. |
| **Guías interactivas** | Recorridos autoguiados con mapa y audio: Condesa, Centro, Chapultepec, Chimalistac, UNAM.                                                                                                         |
| **Mapas de la ciudad** | 5 mapas curados: comida tradicional, zonas con precaución, vida nocturna, joyas escondidas y top atracciones.                                                                                     |
| **Local Picks**        | Guía mensual curada por chilangos con 3 festividades fijadas todo el año (Año Nuevo, 16 de Septiembre, Día de Muertos) y 8 recomendaciones que rotan cada mes (generadas el día 1 de cada mes).   |
| **Blog de emergencia** | Teléfonos de emergencia (911, Policía Turística +52 55 4891 1116, Protección Civil), qué hacer en caso de sismo, zonas con precaución y dónde encontrar a la Policía Turística.                   |
| **Reservas / checkout** | Infraestructura heredada de checkout, pagos y tickets; no debe describirse como oferta activa mientras el catálogo público de tours está retirado. `/tours` y `/experiences` redirigen a `/journeys`. |
| **Mi perfil**          | Ve tus reservas, descarga tickets con QR, edita tu perfil y gestiona tu seguridad y datos (GDPR).                                                                                                 |
| **Pagos cripto**       | Infraestructura heredada de pagos cripto; no se ofrece checkout público mientras el catálogo comercial está retirado.                                                                                                                                       |

## Experiencias a la medida

Actualmente los Journeys, guías y mapas son contenido editorial gratuito y no se reservan. Para consultar una experiencia privada o personalizada, contacta por WhatsApp; itinerario, disponibilidad y precio se confirman directamente.




## Knowledge Infrastructure & AI Readiness

Calpulli is built to make Mexico City easier to discover, understand, and explore.

Behind its editorial guides, journeys, maps, and local recommendations is a structured knowledge layer that connects places, neighborhoods, cultural context, itineraries, and visitor interests.

This architecture helps both travelers and AI-powered tools retrieve relevant information, understand relationships across the city, and surface more useful recommendations.

### Core principles

- **Traveler-first:** Technology exists to simplify exploration and reduce planning friction.
- **Context over listings:** We connect places with neighborhoods, history, culture, and practical context.
- **Structured knowledge:** Content is organized into entities and relationships to improve discovery and retrieval.
- **Grounded information:** We distinguish editorial content, derived relationships, and verified information.
- **Accessible discovery:** Knowledge is available through the website and structured interfaces designed for search engines, AI systems, and agents.
- **Human editorial judgment:** The system supports discovery but does not replace local knowledge or editorial responsibility.

Our goal isn't to make Calpulli the only source of information about Mexico City. It's to make Calpulli a useful, reliable, and discoverable source when people are deciding how to experience it.

## Para desarrolladores

El sitio usa Next.js 12, React 17, Tailwind CSS y Framer Motion. Los datos de tours y journeys viven en `data/`. Las reservas se guardan en Turso. Las noticias y Local Picks usan generadores automatizados; verifica la configuración y las fuentes antes de asumir una frecuencia fija o publicar eventos como confirmados. Los reportes de socios (diarios/semanales/mensuales) se envían mediante cron diario con Brevo y su lista de distribución se gestiona desde `/profile` (solo admin).

```bash
npm run dev      # servidor de desarrollo
npm run build    # build de producción
npm run serve    # iniciar en producción
```

## Roles

- **Cliente**: ver perfil, reservas, tickets y comprar.
- **Empleado**: portal de operaciones con agenda del día y lector QR.
- **Socio/Admin**: panel de gestión, métricas avanzadas, analítica pasiva y exportación GDPR.

Los roles se resuelven por `ADMIN_EMAILS` y `EMPLOYEE_EMAILS` en las variables de entorno.

## Licencia

MIT — ver [LICENSE](LICENSE). © 2024–2026 Donovan Riaño / Calpulli CDMX.

<!-- deploy-trigger 2026-11-29: forzar build de Vercel con el correo-boleto (d66d860) -->
