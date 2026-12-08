// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Central policy for editorial Journeys: they are free-to-explore content, not bookable products.
import { JOURNEYS } from '@/data/journeysData'

export const EDITORIAL_JOURNEY_IDS = new Set(
  JOURNEYS.flatMap((journey) =>
    [journey.id, journey.slug, journey.experience]
      .filter(Boolean)
      .map((value) => String(value))
  )
)

export const EDITORIAL_JOURNEY_MESSAGE = {
  es: 'Los Journeys son rutas editoriales para explorar por cuenta propia y no se pueden reservar.',
  en: 'Journeys are editorial routes for independent exploration and cannot be booked.',
}

export function isEditorialJourneyId(value) {
  return EDITORIAL_JOURNEY_IDS.has(String(value ?? ''))
}

export function getEditorialJourneyItems(items) {
  if (!Array.isArray(items)) return []
  return items.filter((item) => isEditorialJourneyId(item?.experienceId))
}
