import type { Draft } from './types'

export const CANVAS_WIDTH = 540
export const DEFAULT_CUSTOM_WIDTH = 1080
export const DEFAULT_CUSTOM_HEIGHT = 1800
export const MIN_CUSTOM_SIZE = 300
export const MAX_CUSTOM_WIDTH = 3000
export const MAX_CUSTOM_HEIGHT = 4000

export function normalizeCustomSize(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function targetSizeForDraft(draft: Draft) {
  if (draft.ratio === 'custom') {
    return {
      width: normalizeCustomSize(draft.customWidth, MIN_CUSTOM_SIZE, MAX_CUSTOM_WIDTH, DEFAULT_CUSTOM_WIDTH),
      height: normalizeCustomSize(draft.customHeight, MIN_CUSTOM_SIZE, MAX_CUSTOM_HEIGHT, DEFAULT_CUSTOM_HEIGHT),
    }
  }

  const [width, height] = draft.ratio.split(':').map(Number)
  return { width: 1080, height: Math.round(1080 * height / width) }
}
