import type { CSSProperties } from 'react'
import type { BackgroundGradientStop, Draft } from './types'

const FALLBACK_TEXT_COLOR = '#302e2b'
const FALLBACK_BACKGROUND_COLOR = '#fffdf8'

export interface RgbColor {
  r: number
  g: number
  b: number
}

export interface HsbColor {
  h: number
  s: number
  b: number
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function normalizeHexColor(value: string | undefined, fallback = FALLBACK_TEXT_COLOR) {
  if (!value) return fallback
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toUpperCase()
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const [, r, g, b] = value
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  return fallback
}

export function hexToRgb(hex: string | undefined): RgbColor {
  const color = normalizeHexColor(hex)
  return {
    r: parseInt(color.slice(1, 3), 16),
    g: parseInt(color.slice(3, 5), 16),
    b: parseInt(color.slice(5, 7), 16),
  }
}

export function rgbToHex({ r, g, b }: RgbColor) {
  return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)]
    .map(channel => channel.toString(16).padStart(2, '0'))
    .join('')
    .replace(/^/, '#')
}

export function rgbToHsb(rgb: RgbColor): HsbColor {
  const red = clamp(rgb.r, 0, 255) / 255
  const green = clamp(rgb.g, 0, 255) / 255
  const blue = clamp(rgb.b, 0, 255) / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  let hue = 0

  if (delta) {
    if (max === red) hue = ((green - blue) / delta) % 6
    else if (max === green) hue = (blue - red) / delta + 2
    else hue = (red - green) / delta + 4
  }

  return {
    h: Math.round((hue * 60 + 360) % 360),
    s: max === 0 ? 0 : Math.round(delta / max * 100),
    b: Math.round(max * 100),
  }
}

export function hsbToRgb(hsb: HsbColor): RgbColor {
  const hue = ((clamp(hsb.h, 0, 360) % 360) + 360) % 360
  const saturation = clamp(hsb.s, 0, 100) / 100
  const brightness = clamp(hsb.b, 0, 100) / 100
  const chroma = brightness * saturation
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1))
  const match = brightness - chroma
  const [red, green, blue] = hue < 60 ? [chroma, x, 0]
    : hue < 120 ? [x, chroma, 0]
      : hue < 180 ? [0, chroma, x]
        : hue < 240 ? [0, x, chroma]
          : hue < 300 ? [x, 0, chroma]
            : [chroma, 0, x]

  return {
    r: Math.round((red + match) * 255),
    g: Math.round((green + match) * 255),
    b: Math.round((blue + match) * 255),
  }
}

function rgba(hex: string, alpha: number) {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r},${g},${b},${alpha})`
}

export function cardColorVars(textColor: string | undefined): CSSProperties {
  const color = normalizeHexColor(textColor)
  return {
    color,
    '--card-text': color,
    '--card-muted': rgba(color, 0.62),
    '--card-soft': rgba(color, 0.18),
    '--card-softer': rgba(color, 0.08),
  } as CSSProperties
}

export function normalizeGradientStops(stops: BackgroundGradientStop[] | undefined): BackgroundGradientStop[] {
  const normalized = (stops || [])
    .map((stop, index) => ({
      id: stop.id || `stop_${index}`,
      color: normalizeHexColor(stop.color, index === 0 ? '#fff7ed' : '#ffe4e6'),
      position: clamp(stop.position, 0, 100),
    }))
    .sort((a, b) => a.position - b.position)

  if (normalized.length >= 2) return normalized

  return [
    { id: 'bg_start', color: '#fff7ed', position: 0 },
    { id: 'bg_end', color: '#ffe4e6', position: 100 },
  ]
}

export function gradientBackground(angle: number | undefined, stops: BackgroundGradientStop[] | undefined) {
  const normalizedAngle = clamp(angle ?? 145, 0, 360)
  const normalizedStops = normalizeGradientStops(stops)
  return `linear-gradient(${normalizedAngle}deg, ${normalizedStops.map(stop => `${stop.color} ${stop.position}%`).join(', ')})`
}

export function backgroundPaint(draft: Pick<Draft, 'background' | 'backgroundMode' | 'backgroundGradientAngle' | 'backgroundGradientStops'>) {
  if (draft.backgroundMode === 'gradient') return gradientBackground(draft.backgroundGradientAngle, draft.backgroundGradientStops)
  return normalizeHexColor(draft.background, FALLBACK_BACKGROUND_COLOR)
}
