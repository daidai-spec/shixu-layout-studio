import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import JSZip from 'jszip'
import {
  AlignCenter, AlignLeft, AlignRight, Archive, Bold, ChevronLeft, ChevronRight,
  Battery, BookOpen, Code2, Download, Eraser, FileDown, Heading1, Heading2, Heading3, ImagePlus, Italic,
  LayoutTemplate, Heart, MessageCircle, Minus, Palette, Pilcrow, Redo2, Save,
  Plus, Send, Settings2, Signal, Sparkles, Star, Strikethrough, Table2, Underline, Undo2, Upload, Wifi, X,
} from 'lucide-react'
import {
  backgroundOptions, coverPageManualContent, defaultDraft, directDefaultDraft, directManualContent,
  presets, STORAGE_KEY, textColorOptions,
} from './defaults'
import { CANVAS_WIDTH, Card, canvasHeight, cardBackgroundStyle, fontStack, textureClass } from './Card'
import {
  backgroundPaint, cardColorVars, gradientBackground, hexToRgb, normalizeGradientStops, normalizeHexColor, rgbToHex,
} from './colors'
import { markdownToHtml } from './markdown'
import { paginate, setMeasureHtml } from './pagination'
import {
  MAX_CUSTOM_HEIGHT, MAX_CUSTOM_WIDTH, MIN_CUSTOM_SIZE, targetSizeForDraft,
} from './sizing'
import type { BackgroundGradientStop, Draft } from './types'
import xiaohongshuLogo from './assets/xiaohongshu-logo.svg'

type Tab = 'content' | 'style' | 'layout'
type ColorMode = 'rgb' | 'hex'
type PreviewMode = 'canvas' | 'note' | 'cover'
type ContentEditorMode = 'reader' | 'source'
type DraftPatch = Partial<Draft>
type ContentHistoryEntry = Pick<Draft, 'content' | 'contentImages'>
type CoverWeightKey = 'coverTitleFontWeight' | 'coverSubtitleFontWeight' | 'coverSummaryFontWeight' | 'coverFooterFontWeight'
type CustomFontVariant = { id: string; label: string; weight: number }
type CustomFontGroup = { id: string; name: string; label: string; variants: CustomFontVariant[] }
const COVER_WEIGHT_KEYS: CoverWeightKey[] = ['coverTitleFontWeight', 'coverSubtitleFontWeight', 'coverSummaryFontWeight', 'coverFooterFontWeight']
const FONT_FILE_PATTERN = /\.(ttf|otf|woff2?)$/i
const CONTENT_IMAGE_DRAG_TYPE = 'application/x-shixu-image'
const WORKSPACE_SPLIT_KEY = 'shixu.workspacePreviewWidth'
const WORKSPACE_RESIZER_WIDTH = 10
const COVER_TITLE_MAX_LENGTH = 24
const COVER_SUBTITLE_MAX_LENGTH = 36
const COVER_SUMMARY_MAX_LENGTH = 115
const MIN_PREVIEW_PANEL_WIDTH = 430
const MIN_EDITOR_PANEL_WIDTH = 430
const LAYOUT_RATIO_OPTIONS = ['3:4', '1:1', '4:3', '16:9', 'custom'] as const
const VALID_RATIOS = new Set(LAYOUT_RATIO_OPTIONS)
const LEGACY_SAMPLE_BREAK = '点击编辑器上方的「分页」可以在光标处插入手动分页标记。\n\n<!-- page-break -->\n\n## 第二页，从容继续'
const MIGRATED_SAMPLE_BREAK = '点击编辑器上方的「分页」可以在光标处插入手动分页标记。\n\n## 第二页，从容继续'
const LEGACY_COVER_FONT_PRESET = {
  coverTitleFontSize: 42,
  coverSubtitleFontSize: 26,
  coverSummaryFontSize: 29,
  coverFooterFontSize: 22,
}
const COVER_FONT_PRESET = {
  coverTitleFontSize: 34,
  coverSubtitleFontSize: 20,
  coverSummaryFontSize: 23,
  coverFooterFontSize: 16,
}
const LEGACY_COVER_WEIGHT_PRESET = {
  coverTitleFontWeight: { current: 700, light: 500 },
  coverSubtitleFontWeight: { current: 600, light: 300 },
  coverSummaryFontWeight: { current: 600, light: 400 },
  coverFooterFontWeight: { current: 500, light: 400 },
}
const DOC_COLOR_OPTIONS = ['#e85d4a', '#3b82f6', '#16a34a', '#9333ea']
const PREVIEW_MODE_OPTIONS: Array<{ value: PreviewMode; label: string }> = [
  { value: 'canvas', label: '导出画布' },
  { value: 'note', label: '笔记预览' },
  { value: 'cover', label: '封面预览' },
]
const EXAMPLE_CONTENTS = new Set([coverPageManualContent, directManualContent])
const FONT_WEIGHT_NAMES: Record<string, number> = {
  thin: 100,
  hairline: 100,
  extralight: 200,
  ultralight: 200,
  light: 300,
  regular: 400,
  normal: 400,
  book: 400,
  medium: 500,
  semibold: 600,
  demibold: 600,
  bold: 700,
  extrabold: 800,
  ultrabold: 800,
  black: 900,
  heavy: 900,
  浅色: 300,
  细体: 300,
  常规: 400,
  标准: 400,
  中: 500,
  中等: 500,
  半粗: 600,
  加粗: 700,
  粗体: 700,
  特粗: 800,
  超粗: 900,
}

function previewText(value: string, maxLength = 58) {
  const text = value
    .replace(/\{\{image:[a-zA-Z0-9_-]+\}\}/g, '')
    .replace(/\{#[0-9a-fA-F]{3,8}\|([^}]+)\}/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>#|-]/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text
}

function normalizeFontWeight(value: unknown, fallback = 400) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(900, Math.max(100, Math.round(numeric / 100) * 100))
}

function normalizeCoverFontWeight(key: CoverWeightKey, value: unknown) {
  if (value === 'current' || value === 'light') return LEGACY_COVER_WEIGHT_PRESET[key][value]
  return normalizeFontWeight(value, defaultDraft[key])
}

function normalizeDraft(value: Partial<Draft>): Draft {
  const draft = { ...defaultDraft, ...value }
  if (!VALID_RATIOS.has(draft.ratio)) draft.ratio = defaultDraft.ratio
  const legacyCoverRadius = (value as Partial<Draft> & { coverImageRadius?: unknown }).coverImageRadius
  if (value.coverImageRounded === undefined && legacyCoverRadius !== undefined) {
    draft.coverImageRounded = Number(legacyCoverRadius) > 0
  }
  ;(Object.keys(COVER_FONT_PRESET) as Array<keyof typeof COVER_FONT_PRESET>).forEach(key => {
    if (draft[key] === LEGACY_COVER_FONT_PRESET[key]) draft[key] = COVER_FONT_PRESET[key]
  })
  COVER_WEIGHT_KEYS.forEach(key => {
    draft[key] = normalizeCoverFontWeight(key, (value as Record<string, unknown>)[key])
  })
  if (draft.content.includes(LEGACY_SAMPLE_BREAK)) {
    draft.content = draft.content.replace(LEGACY_SAMPLE_BREAK, MIGRATED_SAMPLE_BREAK)
  }
  if (!draft.cover && draft.showCover !== false) {
    draft.cover = defaultDraft.cover
  }
  return draft
}

function readDraft(): Draft {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return normalizeDraft(JSON.parse(saved))

    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (!key || key === STORAGE_KEY || !key.endsWith('-draft-v1')) continue
      const value = localStorage.getItem(key)
      if (!value) continue
      const parsed = JSON.parse(value)
      if (parsed && typeof parsed === 'object' && 'content' in parsed && 'contentImages' in parsed) {
        localStorage.setItem(STORAGE_KEY, value)
        return normalizeDraft(parsed)
      }
    }

    return defaultDraft
  } catch {
    return defaultDraft
  }
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = dataUrl
  link.click()
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  downloadDataUrl(url, filename)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function dataUrlToBlob(dataUrl: string) {
  return await (await fetch(dataUrl)).blob()
}

async function optimizeImage(file: File, maxSide: number, quality: number) {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = objectUrl
    await image.decode()
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    return {
      data: canvas.toDataURL('image/webp', quality),
      width: canvas.width,
      height: canvas.height,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function readUint16(view: DataView, offset: number) {
  return offset + 2 <= view.byteLength ? view.getUint16(offset, false) : 0
}

function readUint32(view: DataView, offset: number) {
  return offset + 4 <= view.byteLength ? view.getUint32(offset, false) : 0
}

function tableTag(view: DataView, offset: number) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  )
}

function decodeUtf16Be(bytes: Uint8Array) {
  let value = ''
  for (let index = 0; index + 1 < bytes.length; index += 2) {
    value += String.fromCharCode((bytes[index] << 8) | bytes[index + 1])
  }
  return value
}

function decodeFontName(bytes: Uint8Array, platformId: number) {
  const value = platformId === 0 || platformId === 3
    ? decodeUtf16Be(bytes)
    : new TextDecoder('latin1').decode(bytes)
  return value.replace(/\0/g, '').trim()
}

function cleanWeightKey(value: string) {
  return value.toLowerCase().replace(/[\s_-]/g, '')
}

function fontWeightFromName(value: string) {
  const compact = cleanWeightKey(value)
  const matched = Object.entries(FONT_WEIGHT_NAMES).find(([name]) => compact.includes(cleanWeightKey(name)))
  return matched?.[1]
}

function fontTable(view: DataView, tag: string) {
  if (view.byteLength < 12) return null
  const signature = readUint32(view, 0)
  if (![0x00010000, 0x4f54544f, 0x74727565].includes(signature)) return null
  const tableCount = readUint16(view, 4)
  for (let index = 0; index < tableCount; index++) {
    const recordOffset = 12 + index * 16
    if (recordOffset + 16 > view.byteLength) break
    if (tableTag(view, recordOffset) !== tag) continue
    const offset = readUint32(view, recordOffset + 8)
    const length = readUint32(view, recordOffset + 12)
    if (offset + length > view.byteLength) return null
    return new DataView(view.buffer, view.byteOffset + offset, length)
  }
  return null
}

function parseNameTable(view: DataView) {
  const names = new Map<number, string[]>()
  const nameTable = fontTable(view, 'name')
  if (!nameTable || nameTable.byteLength < 6) return names
  const count = readUint16(nameTable, 2)
  const stringOffset = readUint16(nameTable, 4)
  for (let index = 0; index < count; index++) {
    const recordOffset = 6 + index * 12
    if (recordOffset + 12 > nameTable.byteLength) break
    const platformId = readUint16(nameTable, recordOffset)
    const languageId = readUint16(nameTable, recordOffset + 4)
    const nameId = readUint16(nameTable, recordOffset + 6)
    const length = readUint16(nameTable, recordOffset + 8)
    const offset = readUint16(nameTable, recordOffset + 10)
    const start = stringOffset + offset
    if (start + length > nameTable.byteLength) continue
    const decoded = decodeFontName(new Uint8Array(nameTable.buffer, nameTable.byteOffset + start, length), platformId)
    if (!decoded) continue
    const list = names.get(nameId) || []
    if ((languageId === 0x409 || !list.length) && !list.includes(decoded)) list.unshift(decoded)
    else if (!list.includes(decoded)) list.push(decoded)
    names.set(nameId, list)
  }
  return names
}

function firstFontName(names: Map<number, string[]>, ids: number[]) {
  for (const id of ids) {
    const value = names.get(id)?.[0]
    if (value) return value
  }
  return ''
}

function parseVariableFontInstances(view: DataView, names: Map<number, string[]>) {
  const fvar = fontTable(view, 'fvar')
  if (!fvar || fvar.byteLength < 16) return []
  const axesOffset = readUint16(fvar, 4)
  const axisCount = readUint16(fvar, 8)
  const axisSize = readUint16(fvar, 10)
  const instanceCount = readUint16(fvar, 12)
  const instanceSize = readUint16(fvar, 14)
  let weightAxisIndex = -1
  for (let axisIndex = 0; axisIndex < axisCount; axisIndex++) {
    const axisOffset = axesOffset + axisIndex * axisSize
    if (axisOffset + 20 > fvar.byteLength) break
    if (tableTag(fvar, axisOffset) === 'wght') weightAxisIndex = axisIndex
  }
  if (weightAxisIndex < 0) return []
  const instancesOffset = axesOffset + axisCount * axisSize
  const variants: CustomFontVariant[] = []
  for (let instanceIndex = 0; instanceIndex < instanceCount; instanceIndex++) {
    const instanceOffset = instancesOffset + instanceIndex * instanceSize
    if (instanceOffset + 4 + axisCount * 4 > fvar.byteLength) break
    const nameId = readUint16(fvar, instanceOffset)
    const rawWeight = readUint32(fvar, instanceOffset + 4 + weightAxisIndex * 4)
    const weight = normalizeFontWeight(rawWeight / 65536, 400)
    const label = firstFontName(names, [nameId]) || `Weight ${weight}`
    variants.push({ id: `${weight}-${label}-${instanceIndex}`, label, weight })
  }
  return variants
}

function parseFontMetadata(data: ArrayBuffer, fileName: string) {
  const view = new DataView(data)
  const names = parseNameTable(view)
  const subfamily = firstFontName(names, [17, 2])
  const family = firstFontName(names, [16, 1])
  const os2 = fontTable(view, 'OS/2')
  const os2Weight = os2 && os2.byteLength >= 6 ? readUint16(os2, 4) : 0
  const fallbackLabel = fileName.replace(/\.[^.]+$/, '')
  const label = subfamily || fallbackLabel
  const namedWeight = fontWeightFromName(`${subfamily} ${fileName}`)
  const weight = normalizeFontWeight(namedWeight ?? (os2Weight || 400), 400)
  const variants = parseVariableFontInstances(view, names)
  return {
    family: family || fallbackLabel,
    label,
    weight,
    variants: variants.length ? variants : [{ id: `${weight}-${label}`, label, weight }],
  }
}

function uniqueFontVariants(variants: CustomFontVariant[]) {
  const seen = new Set<string>()
  return variants
    .filter(variant => {
      const key = `${variant.weight}-${variant.label}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.weight - b.weight || a.label.localeCompare(b.label))
}

function closestFontVariantWeight(value: number, variants: CustomFontVariant[]) {
  return variants.reduce((best, variant) => (
    Math.abs(variant.weight - value) < Math.abs(best - value) ? variant.weight : best
  ), variants[0]?.weight ?? value)
}

function customFontCssName(groupId: string) {
  return `ShiXuCustom_${groupId.replace(/[^a-zA-Z0-9_-]/g, '_')}`
}

function textareaDropPlacement(textarea: HTMLTextAreaElement, clientX: number, clientY: number) {
  const style = window.getComputedStyle(textarea)
  const rect = textarea.getBoundingClientRect()
  const paddingLeft = parseFloat(style.paddingLeft) || 0
  const paddingRight = parseFloat(style.paddingRight) || 0
  const paddingTop = parseFloat(style.paddingTop) || 0
  const paddingBottom = parseFloat(style.paddingBottom) || 0
  const fontSize = parseFloat(style.fontSize) || 13
  const lineHeight = Number.isNaN(parseFloat(style.lineHeight)) ? fontSize * 1.7 : parseFloat(style.lineHeight)
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (context) context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const charWidth = context?.measureText('字').width || fontSize
  const columns = Math.max(1, Math.floor((textarea.clientWidth - paddingLeft - paddingRight) / charWidth))
  const visualRow = Math.max(0, Math.floor((clientY - rect.top - paddingTop + textarea.scrollTop) / lineHeight))
  const visualColumn = Math.max(0, Math.floor((clientX - rect.left - paddingLeft + textarea.scrollLeft) / charWidth))
  const markerTop = textarea.offsetTop + Math.max(
    paddingTop,
    Math.min(textarea.clientHeight - paddingBottom, paddingTop + visualRow * lineHeight - textarea.scrollTop),
  )
  const lines = textarea.value.split('\n')
  let sourceOffset = 0
  let rowsPassed = 0

  for (const line of lines) {
    const wrappedRows = Math.max(1, Math.ceil(Math.max(1, line.length) / columns))
    if (visualRow < rowsPassed + wrappedRows) {
      const rowInLine = visualRow - rowsPassed
      return {
        point: sourceOffset + Math.min(line.length, rowInLine * columns + visualColumn),
        markerTop,
      }
    }
    rowsPassed += wrappedRows
    sourceOffset += line.length + 1
  }
  return {
    point: textarea.value.length,
    markerTop,
  }
}

function textFromNode(node: Node) {
  return (node.textContent || '').replace(/\u00a0/g, ' ')
}

function markdownColorFromCss(value: string) {
  if (value.startsWith('#')) return normalizeHexColor(value)
  const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i)
  if (!match) return ''
  return rgbToHex({
    r: Math.max(0, Math.min(255, Number(match[1]))),
    g: Math.max(0, Math.min(255, Number(match[2]))),
    b: Math.max(0, Math.min(255, Number(match[3]))),
  })
}

function escapeTableCell(value: string) {
  return value.replace(/\|/g, '\\|').trim()
}

function tableCellContent(cell: Element) {
  const html = cell.innerHTML.trim()
  return html === '<br>' ? '' : html
}

function tableColumnWidths(table: HTMLElement) {
  const firstRow = table.querySelector('tr')
  if (!firstRow) return []
  return Array.from(firstRow.children).map(cell => {
    const width = Number.parseFloat((cell as HTMLElement).style.width)
    return Number.isFinite(width) && width > 0 ? width : 0
  })
}

function normalizeTableWidths(widths: number[], fallbackCount: number) {
  const count = Math.max(1, fallbackCount)
  const next = Array.from({ length: count }, (_, index) => widths[index] || 0)
  const total = next.reduce((sum, width) => sum + width, 0)
  if (total <= 0) return Array.from({ length: count }, () => 100 / count)
  return next.map(width => width > 0 ? width / total * 100 : 100 / count)
}

function tableNodeToHtml(table: HTMLElement, widths: number[]) {
  const rows = Array.from(table.querySelectorAll('tr'))
  const columnCount = Math.max(1, ...rows.map(row => row.children.length))
  const normalizedWidths = normalizeTableWidths(widths, columnCount)
  const htmlRows = rows.map((row, rowIndex) => {
    const isHeader = row.parentElement?.tagName.toLowerCase() === 'thead' || rowIndex === 0
    const tag = isHeader ? 'th' : 'td'
    const cells = Array.from(row.children)
    const htmlCells = Array.from({ length: columnCount }, (_, index) => {
      const cell = cells[index]
      const width = normalizedWidths[index]
      const content = cell ? tableCellContent(cell) : ''
      return `<${tag} style="width:${width.toFixed(2)}%">${content || '<br>'}</${tag}>`
    })
    return `<tr>${htmlCells.join('')}</tr>`
  })
  return `<table>${htmlRows.join('')}</table>`
}

function inlineNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return textFromNode(node)
  if (!(node instanceof HTMLElement)) return ''

  const tag = node.tagName.toLowerCase()
  if (tag === 'br') return '\n'
  if (tag === 'figure' && node.classList.contains('content-image')) {
    const id = node.dataset.imageId
    return id ? `\n\n{{image:${id}}}\n\n` : ''
  }
  if (tag === 'img') return ''

  const value = Array.from(node.childNodes).map(inlineNodeToMarkdown).join('')
  if (!value) return ''

  if (tag === 'strong' || tag === 'b') return `**${value}**`
  if (tag === 'em' || tag === 'i') return `*${value}*`
  if (tag === 'u') return `__${value}__`
  if (tag === 's' || tag === 'del' || tag === 'strike') return `~~${value}~~`
  if (tag === 'code') return `\`${textFromNode(node)}\``
  if (tag === 'span') {
    const hex = markdownColorFromCss(node.style.color)
    const weight = node.style.fontWeight ? normalizeFontWeight(node.style.fontWeight, 0) : 0
    if (hex && weight) return `<span style="color:${hex};font-weight:${weight}">${value}</span>`
    if (weight) return `<span style="font-weight:${weight}">${value}</span>`
    return hex ? `{${hex}|${value}}` : value
  }
  if (tag === 'font') {
    const hex = markdownColorFromCss(node.getAttribute('color') || '')
    return hex ? `{${hex}|${value}}` : value
  }
  return value
}

function tableNodeToMarkdown(table: HTMLElement) {
  const widths = tableColumnWidths(table)
  if (widths.some(Boolean)) return tableNodeToHtml(table, widths)

  const rows = Array.from(table.querySelectorAll('tr'))
    .map(row => Array.from(row.querySelectorAll('th,td')).map(cell => escapeTableCell(inlineNodeToMarkdown(cell))))
    .filter(row => row.length)
  if (!rows.length) return ''
  const columnCount = Math.max(...rows.map(row => row.length))
  const normalizeRow = (row: string[]) => Array.from({ length: columnCount }, (_, index) => row[index] || '')
  const header = normalizeRow(rows[0])
  const body = rows.slice(1).map(normalizeRow)
  return [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...body.map(row => `| ${row.join(' | ')} |`),
  ].join('\n')
}

function blockNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return textFromNode(node).trim()
  if (!(node instanceof HTMLElement)) return ''

  const tag = node.tagName.toLowerCase()
  if (tag === 'figure' && node.classList.contains('content-image')) {
    const id = node.dataset.imageId
    return id ? `{{image:${id}}}` : ''
  }
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
    const level = Number(tag.slice(1))
    return `${'#'.repeat(level)} ${inlineNodeToMarkdown(node).trim()}`
  }
  if (tag === 'blockquote') {
    return inlineNodeToMarkdown(node)
      .trim()
      .split('\n')
      .map(line => `> ${line.trim()}`)
      .join('\n')
  }
  if (tag === 'ul' || tag === 'ol') {
    return Array.from(node.children)
      .filter(child => child.tagName.toLowerCase() === 'li')
      .map((child, index) => `${tag === 'ol' ? `${index + 1}.` : '-'} ${inlineNodeToMarkdown(child).trim()}`)
      .join('\n')
  }
  if (tag === 'pre') return `\`\`\`\n${textFromNode(node).trim()}\n\`\`\``
  if (tag === 'hr') return '<!-- page-break -->'
  if (tag === 'table') return tableNodeToMarkdown(node)

  const nestedBlocks = Array.from(node.childNodes)
    .map(child => {
      if (child instanceof HTMLElement && /^(h1|h2|h3|p|div|ul|ol|blockquote|pre|table|figure|hr)$/i.test(child.tagName)) {
        return blockNodeToMarkdown(child)
      }
      return ''
    })
    .filter(Boolean)

  if (nestedBlocks.length) return nestedBlocks.join('\n\n')
  return inlineNodeToMarkdown(node).trim()
}

function editableHtmlToMarkdown(root: HTMLElement) {
  return Array.from(root.childNodes)
    .map(blockNodeToMarkdown)
    .map(value => value.trim())
    .filter(Boolean)
    .join('\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function placeCaretInside(element: HTMLElement, atStart = false) {
  const range = document.createRange()
  range.selectNodeContents(element)
  range.collapse(atStart)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}

function currentEditableBlock(root: HTMLElement) {
  const selection = window.getSelection()
  const anchor = selection?.anchorNode
  if (!anchor || !root.contains(anchor)) return null
  let element = anchor.nodeType === Node.ELEMENT_NODE ? anchor as HTMLElement : anchor.parentElement
  while (element && element !== root && element.parentElement !== root) element = element.parentElement
  return element || root
}

function currentTableCell(root: HTMLElement) {
  const selection = window.getSelection()
  const anchor = selection?.anchorNode
  if (!anchor || !root.contains(anchor)) return null
  const element = anchor.nodeType === Node.ELEMENT_NODE ? anchor as HTMLElement : anchor.parentElement
  return element?.closest('td,th') as HTMLTableCellElement | null
}

function createEditorTable() {
  const table = document.createElement('table')
  table.innerHTML = [
    '<thead><tr><th>标题</th><th>说明</th><th>状态</th></tr></thead>',
    '<tbody><tr><td>内容</td><td>补充信息</td><td>完成</td></tr><tr><td>内容</td><td>补充信息</td><td>待定</td></tr></tbody>',
  ].join('')
  return table
}

function App() {
  const [draft, setDraft] = useState<Draft>(readDraft)
  const [pages, setPages] = useState<string[]>([draft.content])
  const [currentPage, setCurrentPage] = useState(0)
  const [tab, setTab] = useState<Tab>('content')
  const [saved, setSaved] = useState(true)
  const [busy, setBusy] = useState('')
  const [customFontGroups, setCustomFontGroups] = useState<CustomFontGroup[]>([])
  const [colorMode, setColorMode] = useState<ColorMode>('rgb')
  const [previewMode, setPreviewMode] = useState<PreviewMode>('canvas')
  const [contentEditorMode, setContentEditorMode] = useState<ContentEditorMode>('reader')
  const [slashMenuOpen, setSlashMenuOpen] = useState(false)
  const [readerTableActive, setReaderTableActive] = useState(false)
  const [coverWeightInputs, setCoverWeightInputs] = useState<Partial<Record<CoverWeightKey, string>>>({})
  const [hexInput, setHexInput] = useState('')
  const [backgroundEditorOpen, setBackgroundEditorOpen] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  const [editorDropActive, setEditorDropActive] = useState(false)
  const [editorDropMarkerTop, setEditorDropMarkerTop] = useState<number | null>(null)
  const [previewPanelWidth, setPreviewPanelWidth] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem(WORKSPACE_SPLIT_KEY))
    return Number.isFinite(saved) && saved > 0 ? saved : null
  })
  const workspaceRef = useRef<HTMLElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const readerRef = useRef<HTMLElement>(null)
  const contentImageInputRef = useRef<HTMLInputElement>(null)
  const contentImagePoint = useRef(0)
  const firstMeasureRef = useRef<HTMLElement>(null)
  const regularMeasureRef = useRef<HTMLElement>(null)
  const exportRefs = useRef<(HTMLDivElement | null)[]>([])
  const paginationTimer = useRef<number>()
  const contentUndoStack = useRef<ContentHistoryEntry[]>([])
  const customFontFacesRef = useRef<Array<{ groupId: string; face: FontFace }>>([])
  const savedReaderRange = useRef<Range | null>(null)

  const rememberContentHistory = useCallback((value: Draft) => {
    const last = contentUndoStack.current.at(-1)
    if (last?.content === value.content) return
    contentUndoStack.current.push({
      content: value.content,
      contentImages: { ...value.contentImages },
    })
    if (contentUndoStack.current.length > 80) contentUndoStack.current.shift()
  }, [])

  const patch = useCallback((next: DraftPatch) => {
    setDraft(value => ({ ...value, ...next }))
    setSaved(false)
  }, [])

  const patchContent = useCallback((content: string) => {
    setDraft(value => {
      if (value.content === content) return value
      rememberContentHistory(value)
      return { ...value, content }
    })
    setSaved(false)
  }, [rememberContentHistory])

  const undoContent = useCallback(() => {
    const previous = contentUndoStack.current.pop()
    if (!previous) return
    setDraft(value => ({
      ...value,
      content: previous.content,
      contentImages: previous.contentImages,
    }))
    setSaved(false)
    requestAnimationFrame(() => {
      if (contentEditorMode === 'reader') {
        const reader = readerRef.current
        if (reader) {
          reader.innerHTML = markdownToHtml(previous.content, previous.contentImages)
          reader.focus()
          placeCaretInside(reader)
          setReaderTableActive(false)
        }
        return
      }
      editorRef.current?.focus()
    })
  }, [contentEditorMode])

  useEffect(() => {
    const reader = readerRef.current
    if (!reader || contentEditorMode !== 'reader' || document.activeElement === reader) return
    reader.innerHTML = markdownToHtml(draft.content, draft.contentImages)
  }, [contentEditorMode, draft.content, draft.contentImages])

  const refreshReaderTableActive = useCallback(() => {
    const reader = readerRef.current
    setReaderTableActive(Boolean(reader && currentTableCell(reader)))
  }, [])

  useEffect(() => {
    if (contentEditorMode !== 'reader') return
    const onSelectionChange = () => refreshReaderTableActive()
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [contentEditorMode, refreshReaderTableActive])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
        setSaved(true)
      } catch {
        setSaved(false)
      }
    }, 450)
    return () => window.clearTimeout(timer)
  }, [draft])

  const repaginate = useCallback(() => {
    const first = firstMeasureRef.current
    const regular = regularMeasureRef.current
    if (!first || !regular) return

    if (draft.coverPageEnabled) {
      const contentPages = paginate(draft.content, (source) => {
        setMeasureHtml(regular, source, draft.contentImages)
        return regular.scrollHeight <= regular.clientHeight + 1
      })
      const next = ['', ...contentPages.filter(page => page.trim())]
      setPages(next)
      setCurrentPage(page => Math.min(page, next.length - 1))
      return
    }

    const contentPages = paginate(draft.content, (source, firstPage) => {
      const element = firstPage ? first : regular
      setMeasureHtml(element, source, draft.contentImages)
      return element.scrollHeight <= element.clientHeight + 1
    })
    const visiblePages = contentPages.length > 1
      ? contentPages.filter((page, index) => index > 0 || page.trim())
      : contentPages
    setPages(visiblePages)
    setCurrentPage(page => Math.min(page, visiblePages.length - 1))
  }, [draft])

  useEffect(() => {
    window.clearTimeout(paginationTimer.current)
    paginationTimer.current = window.setTimeout(repaginate, 120)
    return () => window.clearTimeout(paginationTimer.current)
  }, [repaginate])

  useEffect(() => {
    document.fonts.ready.then(repaginate)
  }, [repaginate])

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const previewScale = useMemo(() => {
    const height = canvasHeight(draft)
    const mobile = viewportWidth <= 620
    const availableWidth = mobile ? Math.max(260, viewportWidth - 58) : 620
    const availableHeight = mobile ? 650 : 760
    const maxScale = mobile ? 0.82 : 0.96
    return Math.min(maxScale, availableWidth / CANVAS_WIDTH, availableHeight / height)
  }, [draft, viewportWidth])

  const targetSize = useMemo(() => targetSizeForDraft(draft), [draft])
  const metaFontSize = draft.metaFontSize ?? defaultDraft.metaFontSize
  const headerFooterFontSize = draft.headerFooterFontSize ?? defaultDraft.headerFooterFontSize
  const currentTextColor = draft.textColor ?? defaultDraft.textColor
  const textRgb = useMemo(() => hexToRgb(currentTextColor), [currentTextColor])
  const backgroundMode = draft.backgroundMode ?? defaultDraft.backgroundMode
  const backgroundStops = useMemo(() => normalizeGradientStops(draft.backgroundGradientStops), [draft.backgroundGradientStops])
  const backgroundAngle = draft.backgroundGradientAngle ?? defaultDraft.backgroundGradientAngle
  const notePreviewScale = 356 / CANVAS_WIDTH
  const xhsCoverHeight = 166 * 4 / 3
  const xhsCoverScale = Math.max(166 / CANVAS_WIDTH, xhsCoverHeight / canvasHeight(draft))
  const xhsCoverWidth = CANVAS_WIDTH * xhsCoverScale
  const xhsCoverScaledHeight = canvasHeight(draft) * xhsCoverScale
  const xhsCoverOffsetX = Math.max(0, (xhsCoverWidth - 166) / 2)
  const xhsCoverOffsetY = Math.max(0, (xhsCoverScaledHeight - xhsCoverHeight) / 2)
  const noteCaption = previewText(draft.summary || draft.content, 68)
  const coverTitle = previewText(draft.title || '未命名笔记', 30)
  const displayAuthor = draft.author || draft.headerText || draft.footerText || '拾序·生活手记'
  const solidBackground = normalizeHexColor(
    draft.background?.startsWith('#') ? draft.background : backgroundStops[0]?.color,
    defaultDraft.background,
  )
  const currentCustomFontGroup = customFontGroups.find(group => group.id === draft.fontFamily)

  useEffect(() => {
    setHexInput(normalizeHexColor(currentTextColor).slice(1).toUpperCase())
  }, [currentTextColor])

  const updateTextRgb = (channel: 'r' | 'g' | 'b', value: number) => {
    patch({ textColor: rgbToHex({ ...textRgb, [channel]: value }) })
  }

  const updateTextHex = (value: string) => {
    const next = value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase()
    setHexInput(next)
    if (/^[0-9A-F]{3}$/.test(next) || /^[0-9A-F]{6}$/.test(next)) {
      patch({ textColor: normalizeHexColor(`#${next}`) })
    }
  }

  const updateCoverWeightInput = (key: CoverWeightKey, value: string) => {
    const next = value.replace(/\D/g, '').slice(0, 3)
    setCoverWeightInputs(inputs => ({ ...inputs, [key]: next }))
    const numeric = Number(next)
    if (next.length === 3 && numeric >= 100 && numeric <= 900) {
      patch({ [key]: numeric } as DraftPatch)
    }
  }

  const commitCoverWeightInput = (key: CoverWeightKey) => {
    const next = normalizeFontWeight(coverWeightInputs[key], defaultDraft[key])
    patch({ [key]: next } as DraftPatch)
    setCoverWeightInputs(inputs => {
      const rest = { ...inputs }
      delete rest[key]
      return rest
    })
  }

  const renderCustomFontWeightSelect = (
    value: number,
    onChange: (weight: number) => void,
  ) => {
    if (!currentCustomFontGroup?.variants.length) return null
    const current = normalizeFontWeight(value, 400)
    const selectedVariant = currentCustomFontGroup.variants.reduce((best, variant) => (
      Math.abs(variant.weight - current) < Math.abs(best.weight - current) ? variant : best
    ), currentCustomFontGroup.variants[0])
    return (
      <select
        aria-label="字重"
        value={selectedVariant.id}
        onChange={event => {
          const variant = currentCustomFontGroup.variants.find(item => item.id === event.target.value)
          if (variant) onChange(variant.weight)
        }}
      >
        {currentCustomFontGroup.variants.map(variant => (
          <option key={variant.id} value={variant.id}>{variant.label}</option>
        ))}
      </select>
    )
  }

  const renderCoverWeightControl = (key: CoverWeightKey) => {
    const current = normalizeFontWeight(draft[key], defaultDraft[key])
    if (currentCustomFontGroup?.variants.length) {
      return (
        <div className="cover-weight-field">
          <span>字重</span>
          <div className="cover-weight-options">
            {renderCustomFontWeightSelect(current, weight => patch({ [key]: weight } as DraftPatch))}
          </div>
        </div>
      )
    }
    return (
      <div className="cover-weight-field">
        <span>字重</span>
        <div className="cover-weight-options">
          <input
            aria-label="字重"
            inputMode="numeric"
            pattern="[0-9]*"
            value={coverWeightInputs[key] ?? String(current)}
            onChange={event => updateCoverWeightInput(key, event.target.value)}
            onBlur={() => commitCoverWeightInput(key)}
          />
        </div>
      </div>
    )
  }

  const patchGradientBackground = (
    stops: BackgroundGradientStop[] = backgroundStops,
    angle = backgroundAngle,
    extra: DraftPatch = {},
  ) => {
    const normalizedStops = normalizeGradientStops(stops)
    patch({
      backgroundMode: 'gradient',
      backgroundGradientStops: normalizedStops,
      backgroundGradientAngle: angle,
      background: gradientBackground(angle, normalizedStops),
      ...extra,
    })
  }

  const setBackgroundMode = (mode: Draft['backgroundMode']) => {
    if (mode === 'solid') {
      patch({ backgroundMode: 'solid', background: solidBackground })
      return
    }
    patchGradientBackground(backgroundStops, backgroundAngle)
  }

  const updateSolidBackground = (value: string) => {
    const color = normalizeHexColor(value, solidBackground)
    patch({ backgroundMode: 'solid', background: color })
  }

  const updateBackgroundStop = (id: string, update: Partial<BackgroundGradientStop>) => {
    const nextStops = backgroundStops.map(stop => (stop.id === id ? { ...stop, ...update } : stop))
    patchGradientBackground(nextStops)
  }

  const addBackgroundStop = () => {
    const sortedStops = [...backgroundStops].sort((a, b) => a.position - b.position)
    let insertIndex = 1
    let widestGap = -1
    for (let index = 0; index < sortedStops.length - 1; index++) {
      const gap = sortedStops[index + 1].position - sortedStops[index].position
      if (gap > widestGap) {
        widestGap = gap
        insertIndex = index + 1
      }
    }
    const before = sortedStops[insertIndex - 1] || sortedStops[0]
    const after = sortedStops[insertIndex] || sortedStops[sortedStops.length - 1]
    const position = before && after ? Math.round((before.position + after.position) / 2) : 50
    const color = before?.color || solidBackground
    const nextStops = [
      ...sortedStops.slice(0, insertIndex),
      { id: `bg_${Date.now()}`, color, position },
      ...sortedStops.slice(insertIndex),
    ]
    patchGradientBackground(nextStops)
  }

  const removeBackgroundStop = (id: string) => {
    if (backgroundStops.length <= 2) return
    patchGradientBackground(backgroundStops.filter(stop => stop.id !== id))
  }

  const chooseBackgroundOption = (value: string) => {
    setBackgroundEditorOpen(false)
    if (value.includes('#fff7ed') && value.includes('#ffe4e6')) {
      patchGradientBackground([
        { id: 'bg_start', color: '#fff7ed', position: 0 },
        { id: 'bg_end', color: '#ffe4e6', position: 100 },
      ], 145)
      return
    }
    if (value.includes('#eff6ff') && value.includes('#f0fdf4')) {
      patchGradientBackground([
        { id: 'bg_start', color: '#eff6ff', position: 0 },
        { id: 'bg_end', color: '#f0fdf4', position: 100 },
      ], 145)
      return
    }
    patch({ backgroundMode: 'solid', background: normalizeHexColor(value, defaultDraft.background) })
  }

  const workspaceStyle = useMemo(
    () => (previewPanelWidth === null
      ? undefined
      : ({ '--preview-width': `${previewPanelWidth}px` } as React.CSSProperties)),
    [previewPanelWidth],
  )

  const startWorkspaceResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    const workspace = workspaceRef.current
    if (!workspace || window.matchMedia('(max-width: 1080px)').matches) return

    event.preventDefault()
    let latestWidth = previewPanelWidth ?? Math.round(workspace.getBoundingClientRect().width * 0.52)

    const updateWidth = (clientX: number) => {
      const rect = workspace.getBoundingClientRect()
      const maxWidth = rect.width - MIN_EDITOR_PANEL_WIDTH - WORKSPACE_RESIZER_WIDTH
      latestWidth = Math.round(Math.min(maxWidth, Math.max(MIN_PREVIEW_PANEL_WIDTH, clientX - rect.left)))
      setPreviewPanelWidth(latestWidth)
    }

    const stopResize = () => {
      document.body.classList.remove('is-resizing-workspace')
      localStorage.setItem(WORKSPACE_SPLIT_KEY, String(latestWidth))
      window.removeEventListener('pointermove', moveResize)
      window.removeEventListener('pointerup', stopResize)
      window.removeEventListener('pointercancel', stopResize)
    }

    const moveResize = (moveEvent: PointerEvent) => updateWidth(moveEvent.clientX)

    document.body.classList.add('is-resizing-workspace')
    updateWidth(event.clientX)
    window.addEventListener('pointermove', moveResize)
    window.addEventListener('pointerup', stopResize)
    window.addEventListener('pointercancel', stopResize)
  }

  const nudgeWorkspaceResize = (direction: -1 | 1) => {
    const workspace = workspaceRef.current
    if (!workspace || window.matchMedia('(max-width: 1080px)').matches) return
    const rect = workspace.getBoundingClientRect()
    const maxWidth = rect.width - MIN_EDITOR_PANEL_WIDTH - WORKSPACE_RESIZER_WIDTH
    const current = previewPanelWidth ?? Math.round(rect.width * 0.52)
    const next = Math.round(Math.min(maxWidth, Math.max(MIN_PREVIEW_PANEL_WIDTH, current + direction * 24)))
    setPreviewPanelWidth(next)
    localStorage.setItem(WORKSPACE_SPLIT_KEY, String(next))
  }

  const usedContentImages = useMemo(
    () => Object.entries(draft.contentImages).filter(([id]) => draft.content.includes(`{{image:${id}}}`)),
    [draft.content, draft.contentImages],
  )

  const insert = (before: string, after = '', placeholder = '文字') => {
    const textarea = editorRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = draft.content.slice(start, end) || placeholder
    const content = `${draft.content.slice(0, start)}${before}${selected}${after}${draft.content.slice(end)}`
    patchContent(content)
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(start + before.length, start + before.length + selected.length)
    })
  }

  const insertMarkdownTable = () => {
    const table = '\n\n| 标题 | 说明 | 状态 |\n| --- | --- | --- |\n| 内容 | 补充信息 | 完成 |\n| 内容 | 补充信息 | 待定 |\n\n'
    const textarea = editorRef.current
    if (!textarea) return
    const point = textarea.selectionStart
    patchContent(draft.content.slice(0, point) + table + draft.content.slice(point))
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(point + table.length, point + table.length)
    })
  }

  const insertHeading = (level: number) => {
    const textarea = editorRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const lineStart = draft.content.lastIndexOf('\n', start - 1) + 1
    patchContent(`${draft.content.slice(0, lineStart)}${'#'.repeat(level)} ${draft.content.slice(lineStart)}`)
    requestAnimationFrame(() => textarea.focus())
  }

  const insertPageBreak = () => {
    const textarea = editorRef.current
    if (!textarea) return
    const point = textarea.selectionStart
    const marker = '\n\n<!-- page-break -->\n\n'
    patchContent(draft.content.slice(0, point) + marker + draft.content.slice(point))
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(point + marker.length, point + marker.length)
    })
  }

  const setCoverFromFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return
    try {
      const optimized = await optimizeImage(file, 2400, 0.9)
      patch({ cover: optimized.data })
    } catch {
      alert('封面图片读取失败，请换一张图片重试。')
    }
  }

  const onCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) await setCoverFromFile(file)
    event.target.value = ''
  }

  const onCoverPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const file = Array.from(event.clipboardData.files).find(item => item.type.startsWith('image/'))
    if (!file) return
    event.preventDefault()
    void setCoverFromFile(file)
  }

  const onCoverDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = Array.from(event.dataTransfer.files).find(item => item.type.startsWith('image/'))
    if (file) void setCoverFromFile(file)
  }

  const onFont = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).filter(file => FONT_FILE_PATTERN.test(file.name))
    if (!files.length) return
    try {
      customFontFacesRef.current.forEach(item => document.fonts.delete(item.face))
      const faces: Array<{ groupId: string; face: FontFace }> = []
      const groupMap = new Map<string, { id: string; name: string; variants: CustomFontVariant[] }>()

      for (const file of files) {
        const data = await file.arrayBuffer()
        const metadata = parseFontMetadata(data, file.name)
        const group = groupMap.get(metadata.family) || {
          id: `custom-${groupMap.size}`,
          name: metadata.family,
          variants: [],
        }
        groupMap.set(metadata.family, group)

        const variantWeights = metadata.variants.map(variant => variant.weight)
        const faceWeight = metadata.variants.length > 1
          ? `${Math.min(...variantWeights)} ${Math.max(...variantWeights)}`
          : String(metadata.weight)
        const face = new FontFace(customFontCssName(group.id), data, { weight: faceWeight })
        await face.load()
        document.fonts.add(face)
        faces.push({ groupId: group.id, face })
        group.variants.push(...metadata.variants.map(variant => ({
          ...variant,
          id: `${file.name}-${variant.id}`,
        })))
      }

      const nextGroups = Array.from(groupMap.values()).map(group => {
        const variants = uniqueFontVariants(group.variants)
        return {
          ...group,
          variants,
          label: `${group.name} · ${variants.length} 个字重`,
        }
      })
      const firstGroup = nextGroups[0]
      const currentGroup = nextGroups.find(group => group.id === draft.fontFamily) || firstGroup
      if (!currentGroup) return

      customFontFacesRef.current = faces
      setCustomFontGroups(nextGroups)
      patch({
        fontFamily: currentGroup.id,
        coverTitleFontWeight: closestFontVariantWeight(draft.coverTitleFontWeight, currentGroup.variants),
        coverSubtitleFontWeight: closestFontVariantWeight(draft.coverSubtitleFontWeight, currentGroup.variants),
        coverSummaryFontWeight: closestFontVariantWeight(draft.coverSummaryFontWeight, currentGroup.variants),
        coverFooterFontWeight: closestFontVariantWeight(draft.coverFooterFontWeight, currentGroup.variants),
        bodyFontWeight: closestFontVariantWeight(draft.bodyFontWeight, currentGroup.variants),
      })
      repaginate()
    } catch {
      alert('字体读取失败，请换一个 TTF / OTF / WOFF / WOFF2 文件重试。')
    } finally {
      event.target.value = ''
    }
  }
  const onBackgroundImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const optimized = await optimizeImage(file, 2400, 0.9)
      patch({ backgroundImage: optimized.data })
    } catch {
      alert('背景图片读取失败，请换一张图片重试。')
    } finally {
      event.target.value = ''
    }
  }

  const chooseContentImage = () => {
    contentImagePoint.current = editorRef.current?.selectionStart ?? draft.content.length
    contentImageInputRef.current?.click()
  }

  const insertContentImageFile = async (file: File, point: number) => {
    try {
      const optimized = await optimizeImage(file, 1800, 0.88)
      const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      const marker = `\n\n{{image:${id}}}\n\n`
      setDraft(value => {
        rememberContentHistory(value)
        return {
          ...value,
          content: value.content.slice(0, point) + marker + value.content.slice(point),
          contentImages: {
            ...value.contentImages,
            [id]: {
              data: optimized.data,
              ratio: '4:3',
              fit: 'fill',
              naturalWidth: optimized.width,
              naturalHeight: optimized.height,
            },
          },
        }
      })
      setSaved(false)
      requestAnimationFrame(() => {
        const caret = point + marker.length
        editorRef.current?.focus()
        editorRef.current?.setSelectionRange(caret, caret)
      })
    } catch {
      alert('正文图片读取失败，请换一张图片重试。')
    }
  }

  const onContentImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) await insertContentImageFile(file, contentImagePoint.current)
    event.target.value = ''
  }

  const onEditorPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const file = Array.from(event.clipboardData.items)
      .find(item => item.kind === 'file' && item.type.startsWith('image/'))
      ?.getAsFile()
    if (!file) return
    event.preventDefault()
    void insertContentImageFile(file, event.currentTarget.selectionStart)
  }

  const syncReaderContent = (element: HTMLElement) => {
    const content = editableHtmlToMarkdown(element)
    if (draft.content === content) return
    patchContent(content)
  }

  const runReaderCommand = (command: string, value?: string) => {
    const reader = readerRef.current
    if (!reader) return
    reader.focus()
    document.execCommand(command, false, value)
    syncReaderContent(reader)
  }

  const rememberReaderSelectionRange = () => {
    const reader = readerRef.current
    const selection = window.getSelection()
    if (!reader || !selection || selection.rangeCount === 0) return
    const range = selection.getRangeAt(0)
    if (!reader.contains(range.commonAncestorContainer)) return
    savedReaderRange.current = range.cloneRange()
  }

  const applyReaderFontWeight = (weight: number) => {
    const reader = readerRef.current
    if (!reader) return
    reader.focus()
    const selection = window.getSelection()
    selection?.removeAllRanges()
    if (savedReaderRange.current) selection?.addRange(savedReaderRange.current)
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return
    const range = selection.getRangeAt(0)
    if (!reader.contains(range.commonAncestorContainer)) return
    const span = document.createElement('span')
    span.style.fontWeight = String(weight)
    span.append(range.extractContents())
    range.insertNode(span)
    range.selectNodeContents(span)
    selection.removeAllRanges()
    selection.addRange(range)
    syncReaderContent(reader)
  }

  const applyReaderFontWeightVariant = (variantId: string) => {
    const variant = currentCustomFontGroup?.variants.find(item => item.id === variantId)
    if (variant) applyReaderFontWeight(variant.weight)
  }

  const formatReaderBlock = (tag: 'h1' | 'h2' | 'h3' | 'p') => {
    runReaderCommand('formatBlock', tag)
  }

  const updateSlashMenu = (root: HTMLElement) => {
    const block = currentEditableBlock(root)
    const text = block?.textContent?.trim() || ''
    setSlashMenuOpen(text.startsWith('/') && text.length <= 12)
  }

  const insertReaderTable = () => {
    const reader = readerRef.current
    if (!reader) return
    reader.focus()
    const block = currentEditableBlock(reader)
    const table = createEditorTable()
    const nextParagraph = document.createElement('p')
    nextParagraph.innerHTML = '<br>'

    if (block === reader && (reader.textContent || '').trim().startsWith('/')) {
      reader.innerHTML = ''
      reader.append(table, nextParagraph)
    } else if (block && block !== reader && (block.textContent || '').trim().startsWith('/')) {
      block.replaceWith(table, nextParagraph)
    } else {
      const selection = window.getSelection()
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null
      if (range && reader.contains(range.commonAncestorContainer)) {
        range.deleteContents()
        range.insertNode(nextParagraph)
        range.insertNode(table)
      } else {
        reader.append(table, nextParagraph)
      }
    }

    setSlashMenuOpen(false)
    refreshReaderTableActive()
    placeCaretInside(table.querySelector('td') || nextParagraph, false)
    syncReaderContent(reader)
  }

  const insertReaderTableRow = () => {
    const reader = readerRef.current
    if (!reader) return
    reader.focus()
    const cell = currentTableCell(reader)
    if (!cell) {
      insertReaderTable()
      return
    }
    const row = cell.parentElement as HTMLTableRowElement | null
    const table = cell.closest('table')
    if (!row || !table) return
    const columnCount = Math.max(1, ...Array.from(table.querySelectorAll('tr')).map(item => item.children.length))
    const nextRow = document.createElement('tr')
    Array.from({ length: columnCount }).forEach(() => {
      const item = document.createElement('td')
      item.innerHTML = '<br>'
      nextRow.appendChild(item)
    })
    if (row.parentElement?.tagName.toLowerCase() === 'thead') {
      let tbody = table.querySelector('tbody')
      if (!tbody) {
        tbody = document.createElement('tbody')
        table.appendChild(tbody)
      }
      tbody.prepend(nextRow)
    } else {
      row.after(nextRow)
    }
    placeCaretInside(nextRow.querySelector('td') || nextRow)
    refreshReaderTableActive()
    syncReaderContent(reader)
  }

  const insertReaderTableColumn = () => {
    const reader = readerRef.current
    if (!reader) return
    reader.focus()
    const cell = currentTableCell(reader)
    if (!cell) {
      insertReaderTable()
      return
    }
    const table = cell.closest('table')
    const row = cell.parentElement
    if (!table || !row) return
    const index = Array.from(row.children).indexOf(cell)
    let targetCell: HTMLElement | null = null
    Array.from(table.querySelectorAll('tr')).forEach(item => {
      const cells = Array.from(item.children)
      const reference = cells[Math.max(0, Math.min(index, cells.length - 1))]
      const tag = item.parentElement?.tagName.toLowerCase() === 'thead' ? 'th' : 'td'
      const nextCell = document.createElement(tag)
      nextCell.innerHTML = '<br>'
      if (reference) reference.after(nextCell)
      else item.appendChild(nextCell)
      if (item === row) targetCell = nextCell
    })
    placeCaretInside(targetCell || cell)
    refreshReaderTableActive()
    syncReaderContent(reader)
  }

  const currentReaderTable = () => {
    const reader = readerRef.current
    const cell = reader ? currentTableCell(reader) : null
    return cell?.closest('table') as HTMLTableElement | null
  }

  const applyReaderTableWidths = (table: HTMLTableElement, widths: number[]) => {
    const normalized = normalizeTableWidths(widths, Math.max(1, ...Array.from(table.querySelectorAll('tr')).map(row => row.children.length)))
    Array.from(table.querySelectorAll('tr')).forEach(row => {
      Array.from(row.children).forEach((cell, index) => {
        ;(cell as HTMLElement).style.width = `${normalized[index]?.toFixed(2) || (100 / normalized.length).toFixed(2)}%`
      })
    })
  }

  const distributeReaderTableColumns = () => {
    const reader = readerRef.current
    const table = currentReaderTable()
    if (!reader || !table) return
    const columnCount = Math.max(1, ...Array.from(table.querySelectorAll('tr')).map(row => row.children.length))
    applyReaderTableWidths(table, Array.from({ length: columnCount }, () => 100 / columnCount))
    syncReaderContent(reader)
  }

  const startReaderTableColumnResize = (event: React.PointerEvent<HTMLElement>) => {
    const reader = readerRef.current
    if (!reader) return
    const target = event.target as HTMLElement | null
    const cell = target?.closest('td,th') as HTMLTableCellElement | null
    if (!cell || !reader.contains(cell)) return
    const rect = cell.getBoundingClientRect()
    if (rect.right - event.clientX > 8) return
    const table = cell.closest('table') as HTMLTableElement | null
    const row = cell.parentElement
    if (!table || !row) return

    const columnCount = Math.max(1, ...Array.from(table.querySelectorAll('tr')).map(item => item.children.length))
    const index = Array.from(row.children).indexOf(cell)
    const adjacentIndex = index < columnCount - 1 ? index + 1 : index - 1
    if (adjacentIndex < 0) return

    event.preventDefault()
    const tableWidth = Math.max(1, table.getBoundingClientRect().width)
    const startX = event.clientX
    const firstRow = table.querySelector('tr')
    const startWidths = firstRow
      ? normalizeTableWidths(Array.from(firstRow.children).map(item => {
        const width = Number.parseFloat((item as HTMLElement).style.width)
        return Number.isFinite(width) && width > 0 ? width : item.getBoundingClientRect().width / tableWidth * 100
      }), columnCount)
      : Array.from({ length: columnCount }, () => 100 / columnCount)

    const moveResize = (moveEvent: PointerEvent) => {
      const delta = (moveEvent.clientX - startX) / tableWidth * 100
      const nextWidths = [...startWidths]
      const direction = adjacentIndex > index ? 1 : -1
      const currentDelta = direction === 1 ? delta : -delta
      const adjacentDelta = -currentDelta
      const minWidth = Math.min(18, 84 / columnCount)
      const current = Math.max(minWidth, startWidths[index] + currentDelta)
      const adjacent = Math.max(minWidth, startWidths[adjacentIndex] + adjacentDelta)
      const usedDelta = current - startWidths[index]
      nextWidths[index] = current
      nextWidths[adjacentIndex] = startWidths[adjacentIndex] - usedDelta
      if (nextWidths[adjacentIndex] < minWidth) {
        nextWidths[adjacentIndex] = minWidth
        nextWidths[index] = startWidths[index] + startWidths[adjacentIndex] - minWidth
      }
      applyReaderTableWidths(table, nextWidths)
    }

    const stopResize = () => {
      document.body.classList.remove('is-resizing-table-column')
      window.removeEventListener('pointermove', moveResize)
      window.removeEventListener('pointerup', stopResize)
      window.removeEventListener('pointercancel', stopResize)
      syncReaderContent(reader)
      refreshReaderTableActive()
    }

    document.body.classList.add('is-resizing-table-column')
    window.addEventListener('pointermove', moveResize)
    window.addEventListener('pointerup', stopResize)
    window.addEventListener('pointercancel', stopResize)
  }

  const applyReaderHeadingShortcut = (root: HTMLElement) => {
    const block = currentEditableBlock(root)
    if (!block) return false
    const text = (block.textContent || '').trim()
    const match = text.match(/^(#{1,3})$/)
    if (!match) return false
    const heading = document.createElement(`h${match[1].length}`)
    heading.innerHTML = '<br>'
    if (block === root) {
      root.innerHTML = ''
      root.appendChild(heading)
    } else {
      block.replaceWith(heading)
    }
    placeCaretInside(heading)
    syncReaderContent(root)
    return true
  }

  const onReaderKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      setSlashMenuOpen(false)
      return
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault()
      undoContent()
      return
    }
    if (event.key === 'Enter' && slashMenuOpen) {
      event.preventDefault()
      insertReaderTable()
      return
    }
    if (event.key === ' ') {
      if (applyReaderHeadingShortcut(event.currentTarget)) event.preventDefault()
    }
  }

  const onReaderPaste = (event: React.ClipboardEvent<HTMLElement>) => {
    const file = Array.from(event.clipboardData.items)
      .find(item => item.kind === 'file' && item.type.startsWith('image/'))
      ?.getAsFile()
    if (file) {
      event.preventDefault()
      void insertContentImageFile(file, draft.content.length)
      return
    }

    const text = event.clipboardData.getData('text/plain')
    if (!text) return
    event.preventDefault()
    document.execCommand('insertText', false, text)
    syncReaderContent(event.currentTarget)
  }

  const moveContentImageMarker = (id: string, requestedPoint: number) => {
    setDraft(value => {
      const marker = `{{image:${id}}}`
      const oldPoint = value.content.indexOf(marker)
      if (oldPoint < 0) return value
      rememberContentHistory(value)
      let point = requestedPoint
      let content = value.content.slice(0, oldPoint) + value.content.slice(oldPoint + marker.length)
      if (oldPoint < point) point -= marker.length
      point = Math.max(0, Math.min(content.length, point))
      const insertion = `\n\n${marker}\n\n`
      content = content.slice(0, point) + insertion + content.slice(point)
      return { ...value, content }
    })
    setSaved(false)
  }

  const onEditorDrop = (event: React.DragEvent<HTMLTextAreaElement>) => {
    const id = event.dataTransfer.getData(CONTENT_IMAGE_DRAG_TYPE)
    const file = Array.from(event.dataTransfer.files).find(item => item.type.startsWith('image/'))
    if (!id && !file) return
    event.preventDefault()
    setEditorDropActive(false)
    setEditorDropMarkerTop(null)
    const { point } = textareaDropPlacement(event.currentTarget, event.clientX, event.clientY)
    if (id) moveContentImageMarker(id, point)
    else if (file) void insertContentImageFile(file, point)
  }

  const onContentImageDragStart = (event: React.DragEvent<HTMLImageElement>, id: string) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(CONTENT_IMAGE_DRAG_TYPE, id)
  }

  const updateContentImage = (id: string, changes: Partial<Draft['contentImages'][string]>) => {
    const image = draft.contentImages[id]
    if (!image) return
    patch({
      contentImages: {
        ...draft.contentImages,
        [id]: { ...image, ...changes },
      },
    })
  }

  const removeContentImage = (id: string) => {
    const nextImages = { ...draft.contentImages }
    delete nextImages[id]
    const content = draft.content
      .replace(new RegExp(`\\n*\\{\\{image:${id}\\}\\}\\n*`, 'g'), '\n\n')
      .replace(/(?:\n[ \t]*){3,}/g, '\n\n')
      .trim()

    setDraft(value => {
      rememberContentHistory(value)
      return {
        ...value,
        content,
        contentImages: nextImages,
      }
    })
    setSaved(false)
  }

  const renderPage = async (index: number) => {
    const node = exportRefs.current[index]
    if (!node) throw new Error('导出画布尚未就绪')
    await document.fonts.ready
    return await toPng(node, {
      cacheBust: true,
      pixelRatio: targetSize.width / CANVAS_WIDTH,
      width: CANVAS_WIDTH,
      height: canvasHeight(draft),
      canvasWidth: CANVAS_WIDTH,
      canvasHeight: CANVAS_WIDTH * targetSize.height / targetSize.width,
      backgroundColor: draft.background.startsWith('#') ? draft.background : '#ffffff',
    })
  }

  const exportOne = async () => {
    try {
      setBusy('正在生成高清图片…')
      const url = await renderPage(currentPage)
      downloadDataUrl(url, `拾序-${String(currentPage + 1).padStart(2, '0')}.png`)
    } catch (error) {
      alert(error instanceof Error ? error.message : '导出失败')
    } finally {
      setBusy('')
    }
  }

  const exportAll = async () => {
    try {
      setBusy(`正在打包 0/${pages.length}`)
      const zip = new JSZip()
      for (let index = 0; index < pages.length; index++) {
        setBusy(`正在打包 ${index + 1}/${pages.length}`)
        const url = await renderPage(index)
        zip.file(`拾序-${String(index + 1).padStart(2, '0')}.png`, await dataUrlToBlob(url))
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(blob, `拾序-${draft.title || '小红书长图'}.zip`)
    } catch (error) {
      alert(error instanceof Error ? error.message : '批量导出失败')
    } finally {
      setBusy('')
    }
  }

  const resetDraft = () => {
    if (window.confirm('恢复示例内容和默认设置？当前草稿将被覆盖。')) {
      setDraft(draft.coverPageEnabled ? defaultDraft : directDefaultDraft)
      setCurrentPage(0)
    }
  }

  const switchLayoutMode = (coverPageEnabled: boolean) => {
    setDraft(value => {
      const shouldUseModeExample = !value.content.trim() || EXAMPLE_CONTENTS.has(value.content)
      const modeDraft = coverPageEnabled ? defaultDraft : directDefaultDraft
      return shouldUseModeExample
        ? { ...modeDraft, coverPageEnabled }
        : { ...value, coverPageEnabled }
    })
    setSaved(false)
    setCurrentPage(0)
  }

  const clearContent = () => {
    if (window.confirm('清空标题、副标题、总结、分类、封面和正文？作者与页脚会保留。')) {
      patch({ title: '', subtitle: '', summary: '', category: '', cover: '', content: '', contentImages: {} })
      setCurrentPage(0)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img className="brand-mark" src={xiaohongshuLogo} alt="" aria-hidden="true" />
          <div><strong>拾序</strong><span>小红书排版工作台</span></div>
        </div>
        <div className="top-actions">
          <span className="contact-hint">反馈 Bug 或优化建议：微信 zheshidaigua007</span>
          <span className={`save-state ${saved ? 'is-saved' : ''}`}>
            {saved ? <><Save size={14} /> 草稿已保存</> : <><Redo2 size={14} /> 保存中</>}
          </span>
          <button className="button ghost" onClick={clearContent}><Eraser size={16} /> 清空</button>
          <button className="button ghost sample-button" onClick={resetDraft}><Sparkles size={16} /> 恢复示例</button>
          <button className="button primary" onClick={exportAll} disabled={Boolean(busy)}>
            <Archive size={17} /> 导出全部
          </button>
        </div>
      </header>

      <main ref={workspaceRef} className="workspace" style={workspaceStyle}>
        <section className="preview-panel">
          <div className="section-heading">
            <div>
              <span className="eyebrow">LIVE PREVIEW</span>
              <h2>实时预览</h2>
              <p>默认使用独立首页模式，可根据小红书封面、正文流或横图场景灵活调整。</p>
            </div>
            <span className="resolution">{targetSize.width} × {targetSize.height} px</span>
          </div>

          <div className="preview-mode-tabs" role="group" aria-label="预览模式">
            {PREVIEW_MODE_OPTIONS.map(option => (
              <button
                key={option.value}
                type="button"
                className={previewMode === option.value ? 'active' : ''}
                onClick={() => setPreviewMode(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="xhs-preview-rule">
            {previewMode === 'cover'
              ? '封面预览按小红书 3:4 信息流卡片裁切，重点检查主体和标题是否露出。'
              : previewMode === 'note'
                ? '笔记预览按详情页宽度等比展示图片，长图通过页面滚动查看。'
                : '导出画布展示最终生成图片尺寸。'}
          </div>

          <div className={`preview-stage ${previewMode !== 'canvas' ? 'is-xhs-preview' : ''}`}>
            {previewMode === 'canvas' && (
              <div
                className="preview-frame"
                style={{
                  width: CANVAS_WIDTH * previewScale,
                  height: canvasHeight(draft) * previewScale,
                }}
              >
                <div style={{ transform: `scale(${previewScale})`, transformOrigin: 'top left' }}>
                  <Card
                    draft={draft}
                    page={pages[currentPage] || ''}
                    index={currentPage}
                    total={pages.length}
                    onCoverImageHeightChange={height => patch({ coverImageHeight: height })}
                    onImageResize={(id, size) => updateContentImage(id, size)}
                    onImageDelete={removeContentImage}
                  />
                </div>
              </div>
            )}

            {previewMode === 'note' && (
              <div className="xhs-phone">
                <div className="xhs-status"><span>9:41</span><span><Signal size={17} /><Wifi size={17} /><Battery size={22} /></span></div>
                <div className="xhs-note-nav">
                  <button type="button" aria-label="返回"><ChevronLeft size={28} /></button>
                  <img src={xiaohongshuLogo} alt="" />
                  <strong>{displayAuthor}</strong>
                  <button type="button" className="xhs-follow">关注</button>
                  <button type="button" aria-label="分享"><Send size={25} /></button>
                </div>
                <div className="xhs-note-scroll">
                  <div className="xhs-note-image">
                    <div
                      className="xhs-card-scale"
                      style={{
                        width: CANVAS_WIDTH * notePreviewScale,
                        height: canvasHeight(draft) * notePreviewScale,
                      }}
                    >
                      <div style={{ transform: `scale(${notePreviewScale})`, transformOrigin: 'top left' }}>
                        <Card draft={draft} page={pages[currentPage] || ''} index={currentPage} total={pages.length} exportMode />
                      </div>
                    </div>
                  </div>
                  <div className="xhs-note-body">
                    <strong>{coverTitle}</strong>
                    <p>{noteCaption}<span> #{draft.category || '小红书排版'} #长图笔记</span></p>
                    <small>编辑于 刚刚</small>
                    <div className="xhs-comment-entry">
                      <img src={xiaohongshuLogo} alt="" />
                      <span>说点什么，让 TA 也认识看笔记的你</span>
                    </div>
                  </div>
                </div>
                <div className="xhs-action-bar">
                  <button type="button"><span>说点什么...</span></button>
                  <button type="button"><Heart size={27} /> 点赞</button>
                  <button type="button"><Star size={27} /> 收藏</button>
                  <button type="button"><MessageCircle size={27} /> 评论</button>
                </div>
              </div>
            )}

            {previewMode === 'cover' && (
              <div className="xhs-phone xhs-feed-phone">
                <div className="xhs-status"><span>9:41</span><span><Signal size={17} /><Wifi size={17} /><Battery size={22} /></span></div>
                <div className="xhs-feed-head">
                  <strong>发现</strong>
                  <span>关注</span>
                  <span>附近</span>
                </div>
                <div className="xhs-feed-search">搜索小红书笔记</div>
                <div className="xhs-feed-grid">
                  <article className="xhs-feed-card is-primary">
                    <div className="xhs-feed-cover">
                      <div
                        className="xhs-feed-scale"
                        style={{
                          width: xhsCoverWidth,
                          height: xhsCoverScaledHeight,
                          transform: `translate(-${xhsCoverOffsetX}px, -${xhsCoverOffsetY}px)`,
                        }}
                      >
                        <div style={{ transform: `scale(${xhsCoverScale})`, transformOrigin: 'top left' }}>
                          <Card draft={draft} page={pages[0] || ''} index={0} total={pages.length} exportMode />
                        </div>
                      </div>
                    </div>
                    <h3>{coverTitle}</h3>
                    <div className="xhs-feed-meta"><img src={xiaohongshuLogo} alt="" /><span>{displayAuthor}</span><Heart size={14} /></div>
                  </article>
                  <article className="xhs-feed-card">
                    <div className="xhs-feed-cover">
                      <div
                        className="xhs-feed-scale"
                        style={{
                          width: xhsCoverWidth,
                          height: xhsCoverScaledHeight,
                          transform: `translate(-${xhsCoverOffsetX}px, -${xhsCoverOffsetY}px)`,
                        }}
                      >
                        <div style={{ transform: `scale(${xhsCoverScale})`, transformOrigin: 'top left' }}>
                          <Card draft={draft} page={pages[1] || pages[0] || ''} index={Math.min(1, pages.length - 1)} total={pages.length} exportMode />
                        </div>
                      </div>
                    </div>
                    <h3>{pages.length > 1 ? '正文页在信息流中的缩略效果' : '第一页封面缩略效果'}</h3>
                    <div className="xhs-feed-meta"><img src={xiaohongshuLogo} alt="" /><span>{displayAuthor}</span><Heart size={14} /></div>
                  </article>
                </div>
              </div>
            )}
          </div>

          {previewMode !== 'cover' && (
          <div className="page-nav">
            <button onClick={() => setCurrentPage(p => Math.max(0, p - 1))} disabled={currentPage === 0} aria-label="上一页">
              <ChevronLeft size={18} />
            </button>
            <div className="page-dots">
              {pages.map((_, index) => (
                <button
                  key={index}
                  className={index === currentPage ? 'active' : ''}
                  onClick={() => setCurrentPage(index)}
                  aria-label={`第 ${index + 1} 页`}
                />
              ))}
            </div>
            <span>{currentPage + 1} / {pages.length}</span>
            <button onClick={() => setCurrentPage(p => Math.min(pages.length - 1, p + 1))} disabled={currentPage === pages.length - 1} aria-label="下一页">
              <ChevronRight size={18} />
            </button>
          </div>
          )}

          <div className="preview-actions">
            <button className="button secondary" onClick={exportOne} disabled={Boolean(busy)}>
              <Download size={17} /> 下载当前页
            </button>
            <button className="button primary" onClick={exportAll} disabled={Boolean(busy)}>
              <FileDown size={17} /> {busy || `下载全部 ${pages.length} 页`}
            </button>
          </div>
        </section>

        <button
          type="button"
          className="workspace-resizer"
          aria-label="拖动调整预览和配置区域宽度"
          title="拖动调整预览和配置区域宽度"
          onPointerDown={startWorkspaceResize}
          onDoubleClick={() => {
            setPreviewPanelWidth(null)
            localStorage.removeItem(WORKSPACE_SPLIT_KEY)
          }}
          onKeyDown={event => {
            if (event.key === 'ArrowLeft') nudgeWorkspaceResize(-1)
            if (event.key === 'ArrowRight') nudgeWorkspaceResize(1)
          }}
        />

        <section className="editor-panel">
          <nav className="tabs">
            <button className={tab === 'content' ? 'active' : ''} onClick={() => setTab('content')}><Pilcrow size={16} /> 内容</button>
            <button className={tab === 'style' ? 'active' : ''} onClick={() => setTab('style')}><Palette size={16} /> 样式</button>
            <button className={tab === 'layout' ? 'active' : ''} onClick={() => setTab('layout')}><Settings2 size={16} /> 版面</button>
          </nav>

          <div className="panel-scroll">
            {tab === 'content' && (
              <>
                <div className="panel-title"><div><span className="eyebrow">CONTENT</span><h2>写下你的内容</h2></div><span>{draft.content.length} 字符</span></div>
                <label>
                  <span>标题</span>
                  <input
                    value={draft.title}
                    maxLength={COVER_TITLE_MAX_LENGTH}
                    onChange={e => patch({ title: e.target.value })}
                    placeholder={`最多 ${COVER_TITLE_MAX_LENGTH} 字`}
                  />
                </label>
                {draft.coverPageEnabled && (
                  <>
                    <label>
                      <span>首页副标题</span>
                      <input
                        value={draft.subtitle}
                        maxLength={COVER_SUBTITLE_MAX_LENGTH}
                        onChange={e => patch({ subtitle: e.target.value })}
                        placeholder={`支持一行，最多 ${COVER_SUBTITLE_MAX_LENGTH} 字`}
                      />
                    </label>
                    <label>
                      <span>首页总结</span>
                      <textarea
                        className="summary-input"
                        value={draft.summary}
                        maxLength={COVER_SUMMARY_MAX_LENGTH}
                        onChange={e => patch({ summary: e.target.value })}
                        placeholder={`支持换行，最多 5 行 / ${COVER_SUMMARY_MAX_LENGTH} 字`}
                      />
                    </label>
                  </>
                )}
                {!draft.coverPageEnabled && (
                  <label><span>内容分类</span><input value={draft.category} onChange={e => patch({ category: e.target.value })} placeholder="例如：生活方式" /></label>
                )}
                <div
                  className="cover-field"
                  tabIndex={0}
                  onPaste={onCoverPaste}
                  onDrop={onCoverDrop}
                  onDragOver={event => event.preventDefault()}
                  onClick={event => event.currentTarget.focus()}
                  title="点击此区域后可粘贴图片，也可直接拖入图片"
                >
                  <div>
                    <span className="label-text">封面图片</span>
                    <small>支持点击选择、Ctrl+V 粘贴或拖拽上传</small>
                  </div>
                  <div className="cover-field-actions">
	                    {draft.coverPageEnabled && (
	                      <div className="cover-radius-control">
	                        <div className="cover-radius-options">
                          <button
                            type="button"
                            className={!draft.coverImageRounded ? 'active' : ''}
                            onClick={() => patch({ coverImageRounded: false })}
                          >
                            直角
                          </button>
                          <button
                            type="button"
                            className={draft.coverImageRounded ? 'active' : ''}
                            onClick={() => patch({ coverImageRounded: true })}
                          >
                            圆角
                          </button>
                        </div>
                      </div>
                    )}
                    {draft.cover ? (
                      <div className="cover-thumb"><img src={draft.cover} alt="" /><button onClick={() => patch({ cover: '' })}><X size={14} /></button></div>
                    ) : (
                      <label className="upload-button"><ImagePlus size={16} /> 上传封面<input type="file" accept="image/*" onChange={onCover} /></label>
                    )}
                  </div>
                </div>

                <section className="content-image-module">
                  <div className="content-image-module-head">
                    <div>
                      <strong>正文图片</strong>
                      <small>可上传、粘贴或拖入正文；拖动缩略图可重新定位</small>
                    </div>
                    <button type="button" className="button image-upload-action" onClick={chooseContentImage}>
                      <ImagePlus size={16} /> 上传并插入
                    </button>
                    <input ref={contentImageInputRef} className="hidden-file-input" type="file" accept="image/*" onChange={onContentImage} />
                  </div>
                  {usedContentImages.length > 0 && (
                    <div className="content-image-library">
                      <div className="inline-image-heading"><strong>已插入图片</strong><span>{usedContentImages.length} 张</span></div>
                      {usedContentImages.map(([id, image], index) => (
                        <div className="inline-image-row" key={id}>
                          <img
                            src={image.data}
                            alt={`正文图片 ${index + 1}`}
                            draggable
                            onDragStart={event => onContentImageDragStart(event, id)}
                            title="拖动到正文编辑器可改变图片位置"
                          />
                          <div className="inline-image-controls">
                            {/*
                              占位比例暂时下线。正文图片默认 4:3，用户可直接通过手动拖拽尺寸调整。
                              <label><span>占位比例</span><select value={image.ratio} onChange={e => updateContentImage(id, { ratio: e.target.value, widthPercent: undefined, heightPx: undefined })}>
                                <option value="auto">原图比例</option><option value="1:1">1:1</option><option value="4:3">4:3</option>
                                <option value="3:4">3:4</option><option value="3:2">3:2</option><option value="2:3">2:3</option>
                                <option value="16:9">16:9</option><option value="9:16">9:16</option><option value="3:5">3:5</option>
                              </select></label>
                            */}
                            <div className="manual-size-readout">
                              <span>手动尺寸</span>
                              <strong>{image.widthPercent && image.heightPx ? `${image.widthPercent}% × ${image.heightPx}px` : '未调整'}</strong>
                            </div>
                            {/*
                              填充方式暂时下线，保留 image.fit 数据和渲染逻辑，后续需要可快速恢复。
                              <div className="image-fit-field">
                                <span>填充方式</span>
                                <div className="image-fit-options">
                                  {[
                                    ['fill', '填充'],
                                    ['fit', '适应'],
                                    ['tile', '平铺'],
                                  ].map(([value, label]) => {
                                    const normalized = image.fit === 'cover' ? 'fill' : image.fit === 'contain' ? 'fit' : image.fit
                                    return (
                                      <button
                                        type="button"
                                        key={value}
                                        className={normalized === value ? 'active' : ''}
                                        onClick={() => updateContentImage(id, { fit: value as Draft['contentImages'][string]['fit'] })}
                                      >
                                        {label}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            */}
                          </div>
                          <button className="remove-inline-image" type="button" onClick={() => removeContentImage(id)} title="删除这张正文图片"><X size={15} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <div className={`editor-box ${contentEditorMode === 'reader' ? 'is-reader-mode' : ''}`}>
                  <div className="editor-mode-bar">
                    <div className="editor-mode-tabs" role="group" aria-label="正文显示模式">
                      <button
                        type="button"
                        className={contentEditorMode === 'reader' ? 'active' : ''}
                        onClick={() => setContentEditorMode('reader')}
                      >
                        <BookOpen size={15} /> 阅读
                      </button>
                      <button
                        type="button"
                        className={contentEditorMode === 'source' ? 'active' : ''}
                        onClick={() => setContentEditorMode('source')}
                      >
                        <Code2 size={15} /> 源码
                      </button>
                    </div>
                  </div>
                  {contentEditorMode === 'reader' ? (
                    <>
                      <div className="doc-toolbar" aria-label="阅读编辑工具栏">
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={undoContent} title="撤回"><Undo2 size={17} /></button>
                        <i />
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => formatReaderBlock('h1')} title="一级标题"><Heading1 size={18} /></button>
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => formatReaderBlock('h2')} title="二级标题"><Heading2 size={18} /></button>
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => formatReaderBlock('h3')} title="三级标题"><Heading3 size={18} /></button>
                        <i />
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => runReaderCommand('bold')} title="加粗"><Bold size={17} /></button>
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => runReaderCommand('italic')} title="斜体"><Italic size={17} /></button>
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => runReaderCommand('underline')} title="下划线"><Underline size={17} /></button>
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => runReaderCommand('strikeThrough')} title="删除线"><Strikethrough size={17} /></button>
                        <i />
                        {DOC_COLOR_OPTIONS.map(color => (
                          <button
                            type="button"
                            key={color}
                            className="color-dot"
                            style={{ '--dot': color } as React.CSSProperties}
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => runReaderCommand('foreColor', color)}
                            title={`文字颜色 ${color}`}
                          />
                        ))}
                        {currentCustomFontGroup?.variants.length ? (
                          <>
                            <select
                              className="doc-weight-select"
                              aria-label="字重"
                              defaultValue=""
                              onPointerDown={rememberReaderSelectionRange}
                              onFocus={rememberReaderSelectionRange}
                              onChange={event => {
                                applyReaderFontWeightVariant(event.currentTarget.value)
                                event.currentTarget.value = ''
                              }}
                            >
                              <option value="" disabled>字重</option>
                              {currentCustomFontGroup.variants.map(variant => (
                                <option key={variant.id} value={variant.id}>{variant.label}</option>
                              ))}
                            </select>
                          </>
                        ) : null}
                        <i />
                        <button type="button" onMouseDown={event => event.preventDefault()} onClick={insertReaderTable} title="插入表格"><Table2 size={17} /></button>
                        {readerTableActive && (
                          <>
                            <button type="button" className="table-action-button" onMouseDown={event => event.preventDefault()} onClick={insertReaderTableRow} title="增加行"><Plus size={14} /> 行</button>
                            <button type="button" className="table-action-button" onMouseDown={event => event.preventDefault()} onClick={insertReaderTableColumn} title="增加列"><Plus size={14} /> 列</button>
                            <button type="button" className="table-action-button" onMouseDown={event => event.preventDefault()} onClick={distributeReaderTableColumns} title="平均分布列宽">平均</button>
                          </>
                        )}
                        <button type="button" className="page-break-button" onMouseDown={event => event.preventDefault()} onClick={() => {
                          runReaderCommand('insertHTML', '<hr class="page-break-marker" data-page-break="true"><p><br></p>')
                        }} title="分页"><Minus size={15} /> 分页</button>
                      </div>
                      <div className="content-reader">
                        {slashMenuOpen && (
                          <div className="slash-menu">
                            <button type="button" onMouseDown={event => event.preventDefault()} onClick={insertReaderTable}>
                              <Table2 size={16} />
                              <span><strong>表格</strong><small>插入 3 列表格</small></span>
                            </button>
                          </div>
                        )}
                        <article
                          ref={readerRef}
                          className="markdown-body reader-markdown"
                          style={{ fontSize: draft.fontSize, lineHeight: draft.lineHeight, fontWeight: draft.bodyFontWeight ?? defaultDraft.bodyFontWeight }}
                          contentEditable
                          suppressContentEditableWarning
                          role="textbox"
                          aria-multiline="true"
                          data-placeholder="直接输入正文；# 空格转标题，/ 插入表格"
                          onInput={event => {
                            syncReaderContent(event.currentTarget)
                            updateSlashMenu(event.currentTarget)
                            refreshReaderTableActive()
                            rememberReaderSelectionRange()
                          }}
                          onKeyDown={onReaderKeyDown}
                          onKeyUp={() => {
                            refreshReaderTableActive()
                            rememberReaderSelectionRange()
                          }}
                          onMouseUp={rememberReaderSelectionRange}
                          onClick={() => {
                            refreshReaderTableActive()
                            rememberReaderSelectionRange()
                          }}
                          onPointerDown={startReaderTableColumnResize}
                          onBlur={event => {
                            syncReaderContent(event.currentTarget)
                            window.setTimeout(() => setSlashMenuOpen(false), 120)
                          }}
                          onPaste={onReaderPaste}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="toolbar">
                        <button onClick={() => insertHeading(1)} title="一级标题"><Heading1 size={17} /></button>
                        <button onClick={() => insertHeading(2)} title="二级标题"><Heading2 size={17} /></button>
                        <button onClick={() => insertHeading(3)} title="三级标题"><Heading3 size={17} /></button>
                        <i />
                        <button onClick={undoContent} title="撤回"><Undo2 size={16} /></button>
                        <i />
                        <button onClick={() => insert('**', '**')} title="加粗"><Bold size={16} /></button>
                        <button onClick={() => insert('*', '*')} title="斜体"><Italic size={16} /></button>
                        <button onClick={() => insert('__', '__')} title="下划线"><Underline size={16} /></button>
                        <button onClick={() => insert('~~', '~~')} title="删除线"><Strikethrough size={16} /></button>
                        <i />
                        {DOC_COLOR_OPTIONS.map(color => (
                          <button key={color} className="color-dot" style={{ '--dot': color } as React.CSSProperties} onClick={() => insert(`{${color}|`, '}')} title={`插入${color}文字`} />
                        ))}
                        <button onClick={insertMarkdownTable} title="插入表格"><Table2 size={16} /></button>
                        <button className="page-break-button" onClick={insertPageBreak}><Minus size={15} /> 分页</button>
                      </div>
                      <textarea
                        ref={editorRef}
                        className={editorDropActive ? 'is-drop-active' : ''}
                        value={draft.content}
                        onChange={e => patchContent(e.target.value)}
                        onPaste={onEditorPaste}
                        onDrop={onEditorDrop}
                        onKeyDown={event => {
                          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
                            event.preventDefault()
                            undoContent()
                          }
                        }}
                        onDragEnter={event => {
                          if (event.dataTransfer.types.includes('Files') || event.dataTransfer.types.includes(CONTENT_IMAGE_DRAG_TYPE)) {
                            event.preventDefault()
                            setEditorDropActive(true)
                            const { markerTop } = textareaDropPlacement(event.currentTarget, event.clientX, event.clientY)
                            setEditorDropMarkerTop(markerTop)
                          }
                        }}
                        onDragOver={event => {
                          if (event.dataTransfer.types.includes('Files') || event.dataTransfer.types.includes(CONTENT_IMAGE_DRAG_TYPE)) {
                            event.preventDefault()
                            event.dataTransfer.dropEffect = event.dataTransfer.types.includes(CONTENT_IMAGE_DRAG_TYPE) ? 'move' : 'copy'
                            const { markerTop } = textareaDropPlacement(event.currentTarget, event.clientX, event.clientY)
                            setEditorDropMarkerTop(markerTop)
                          }
                        }}
                        onDragLeave={event => {
                          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                            setEditorDropActive(false)
                            setEditorDropMarkerTop(null)
                          }
                        }}
                        onDragEnd={() => {
                          setEditorDropActive(false)
                          setEditorDropMarkerTop(null)
                        }}
                        spellCheck={false}
                        placeholder="支持 Markdown；可粘贴图片、拖入本地图片，或把上方缩略图拖到任意位置…"
                      />
                      {editorDropActive && editorDropMarkerTop !== null && (
                        <div className="editor-drop-marker" style={{ top: editorDropMarkerTop }}>
                          <span>将插入到这里</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <p className="hint"><Sparkles size={14} /> 内容会按成品 DOM 的真实高度自动分页；手动分页优先级更高。</p>
              </>
            )}

            {tab === 'style' && (
              <>
                <div className="panel-title"><div><span className="eyebrow">STYLE</span><h2>定制视觉风格</h2></div></div>
                <fieldset>
                  <legend>风格预设</legend>
                  <div className="preset-grid">
                    {[
                      ['memo', '经典备忘录', '横线暖白'],
                      ['modern', '现代笔记', '留白简约'],
                      ['vintage', '复古纸张', '纸感宋体'],
                      ['fresh', '简约清新', '豆绿点阵'],
                      ['diary', '温暖日记', '雾粉手写'],
                    ].map(([key, name, desc]) => (
                      <button key={key} onClick={() => patch(presets[key])}><LayoutTemplate size={18} /><strong>{name}</strong><span>{desc}</span></button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>背景颜色</legend>
                  <div className="background-color-panel">
                    <div className="swatches">
                      {backgroundOptions.map(option => (
                        <button
                          key={option.value}
                          className={draft.background === option.value ? 'active' : ''}
                          style={{ background: option.value }}
                          onClick={() => chooseBackgroundOption(option.value)}
                          title={option.label}
                        />
                      ))}
                    </div>
                    {/*
                    自定义背景入口暂时下线。
                    后续上线时恢复这段 JSX，即可重新启用纯色/渐变编辑器。
                    <button
                      type="button"
                      className="custom-background-entry"
                      aria-expanded={backgroundEditorOpen}
                      onClick={() => setBackgroundEditorOpen(open => !open)}
                    >
                      <span className="custom-background-preview" style={{ background: backgroundPaint(draft) }} />
                      <span>
                        <strong>自定义背景</strong>
                        <small>{backgroundMode === 'gradient' ? `${backgroundStops.length} 个渐变断点` : solidBackground}</small>
                      </span>
                      <b>{backgroundEditorOpen ? '收起' : '编辑'}</b>
                    </button>
                    {backgroundEditorOpen && (
                      <div className="custom-color-card background-custom-card">
                        <div className="color-card-head">
                          <strong>自定义背景</strong>
                          <div className="color-mode-tabs background-mode-tabs">
                            <button type="button" className={backgroundMode === 'solid' ? 'active' : ''} onClick={() => setBackgroundMode('solid')}>纯色</button>
                            <button type="button" className={backgroundMode === 'gradient' ? 'active' : ''} onClick={() => setBackgroundMode('gradient')}>渐变</button>
                          </div>
                        </div>

                        {backgroundMode === 'solid' ? (
                          <div className="background-solid-editor">
                            <input
                              type="color"
                              value={solidBackground}
                              onChange={event => updateSolidBackground(event.target.value)}
                              aria-label="选择背景颜色"
                            />
                            <input
                              key={solidBackground}
                              className="background-hex-input"
                              defaultValue={solidBackground.slice(1).toUpperCase()}
                              onBlur={event => updateSolidBackground(`#${event.currentTarget.value}`)}
                              onKeyDown={event => {
                                if (event.key === 'Enter') event.currentTarget.blur()
                              }}
                              aria-label="背景 HEX 色值"
                            />
                          </div>
                        ) : (
                          <div className="background-gradient-editor">
                            <div className="gradient-strip" style={{ background: gradientBackground(backgroundAngle, backgroundStops) }}>
                              {backgroundStops.map(stop => (
                                <span
                                  key={stop.id}
                                  className="gradient-stop-marker"
                                  style={{ left: `${stop.position}%`, background: stop.color }}
                                />
                              ))}
                            </div>
                            <label className="gradient-angle-field">
                              <span className="range-title">角度 <output>{backgroundAngle}°</output></span>
                              <input
                                type="range"
                                min="0"
                                max="360"
                                value={backgroundAngle}
                                onChange={event => patchGradientBackground(backgroundStops, Number(event.target.value))}
                              />
                            </label>
                            <div className="gradient-stop-head">
                              <span>断点</span>
                              <button type="button" onClick={addBackgroundStop}>+ 添加</button>
                            </div>
                            <div className="gradient-stop-list">
                              {backgroundStops.map(stop => (
                                <div className="gradient-stop-row" key={stop.id}>
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={stop.position}
                                    onChange={event => updateBackgroundStop(stop.id, { position: Number(event.target.value) })}
                                    aria-label="渐变断点位置"
                                  />
                                  <input
                                    type="color"
                                    value={stop.color}
                                    onChange={event => updateBackgroundStop(stop.id, { color: event.target.value })}
                                    aria-label="渐变断点颜色"
                                  />
                                  <input
                                    key={`${stop.id}-${stop.color}`}
                                    defaultValue={stop.color.slice(1).toUpperCase()}
                                    onBlur={event => updateBackgroundStop(stop.id, { color: normalizeHexColor(`#${event.currentTarget.value}`, stop.color) })}
                                    onKeyDown={event => {
                                      if (event.key === 'Enter') event.currentTarget.blur()
                                    }}
                                    aria-label="渐变断点 HEX 色值"
                                  />
                                  <button
                                    type="button"
                                    disabled={backgroundStops.length <= 2}
                                    onClick={() => removeBackgroundStop(stop.id)}
                                    aria-label="删除渐变断点"
                                  >
                                    −
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    */}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>文字颜色</legend>
                  <div className="text-color-panel">
                    <div className="swatches text-swatches">
                      {textColorOptions.map(option => (
                        <button
                          key={option.value}
                          className={currentTextColor === option.value ? 'active' : ''}
                          style={{ background: option.value }}
                          onClick={() => patch({ textColor: option.value })}
                          title={option.label}
                        />
                      ))}
                    </div>
                    <div className="custom-color-card">
                      <div className="color-card-head">
                        <strong>自定义</strong>
                        <div className="color-mode-tabs">
                          <button type="button" className={colorMode === 'rgb' ? 'active' : ''} onClick={() => setColorMode('rgb')}>RGB</button>
                          <button type="button" className={colorMode === 'hex' ? 'active' : ''} onClick={() => setColorMode('hex')}>HEX</button>
                        </div>
                      </div>
                      <div className="figma-color-row">
                        <span className="figma-color-swatch" style={{ background: currentTextColor }} />
                        <input className="figma-hex-input" value={hexInput} onChange={e => updateTextHex(e.target.value)} aria-label="HEX 色值" />
                        <div className="figma-opacity-field">
                          <input value="100" readOnly aria-label="文字不透明度" />
                          <span>%</span>
                        </div>
                      </div>
                      {colorMode === 'rgb' && (
                        <div className="color-channel-grid">
                          {([
                            ['r', 'R', textRgb.r],
                            ['g', 'G', textRgb.g],
                            ['b', 'B', textRgb.b],
                          ] as const).map(([channel, label, value]) => (
                            <label className="color-channel" key={channel}>
                              <span>{label}</span>
                              <input type="number" min="0" max="255" value={value} onChange={e => updateTextRgb(channel, Number(e.target.value))} />
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </fieldset>
                <div className="field-grid two">
                  <label><span>背景纹理</span><select value={draft.texture} onChange={e => patch({ texture: e.target.value as Draft['texture'] })}>
                    <option value="none">无纹理</option><option value="paper">纸张</option><option value="dots">点阵</option>
                    <option value="lines">横线</option><option value="grid">网格</option><option value="notebook">笔记本</option><option value="sticky">便笺</option>
                  </select></label>
                  <label><span>字体</span><select value={draft.fontFamily} onChange={e => patch({ fontFamily: e.target.value })}>
                    <option value="system">系统黑体</option><option value="serif">宋体</option><option value="kai">楷体</option>
                    {customFontGroups.length ? customFontGroups.map(group => (
                      <option key={group.id} value={group.id}>{group.label}</option>
                    )) : (
                      <option value="custom" disabled>自定义字体</option>
                    )}
                  </select></label>
                </div>
                <div className="background-upload">
                  <div>
                    <span className="label-text">本地背景图片</span>
                    <small>图片仅在当前浏览器本地处理，不会上传服务器</small>
                  </div>
                  {draft.backgroundImage ? (
                    <div className="background-thumb">
                      <img src={draft.backgroundImage} alt="已上传的背景" />
                      <button type="button" onClick={() => patch({ backgroundImage: '' })}><X size={14} /> 移除</button>
                    </div>
                  ) : (
                    <label className="upload-button background-button">
                      <ImagePlus size={16} /> 上传背景
                      <input type="file" accept="image/*" onChange={onBackgroundImage} />
                    </label>
                  )}
                </div>
                {draft.backgroundImage && (
                  <label><span>背景适配方式</span><select value={draft.backgroundFit} onChange={e => patch({ backgroundFit: e.target.value as Draft['backgroundFit'] })}>
                    <option value="cover">铺满画布（推荐）</option>
                    <option value="contain">完整显示</option>
                    <option value="fill">拉伸填充</option>
                  </select></label>
                )}
                <div className="font-upload">
                  <div>
                    <span><Upload size={16} /> 上传本地字体</span>
                    <small>支持选择字体文件或字体文件夹，仅在当前浏览器会话使用</small>
                  </div>
                  <div className="font-upload-actions">
                    <label className="upload-button">
                      选择文件
                      <input type="file" accept=".ttf,.otf,.woff,.woff2" multiple onChange={onFont} />
                    </label>
                    <label className="upload-button">
                      选择文件夹
                      <input type="file" multiple webkitdirectory="" directory="" onChange={onFont} />
                    </label>
                  </div>
                </div>
                <div className="field-grid two">
                  <label><span>字号 <b>{draft.fontSize}px</b></span><input type="range" min="12" max="24" value={draft.fontSize} onChange={e => patch({ fontSize: Number(e.target.value) })} /></label>
                  <label><span>行高 <b>{draft.lineHeight.toFixed(1)}</b></span><input type="range" min="1.2" max="2.5" step="0.1" value={draft.lineHeight} onChange={e => patch({ lineHeight: Number(e.target.value) })} /></label>
                </div>
                <label><span>水印文字</span><input value={draft.watermark} onChange={e => patch({ watermark: e.target.value })} placeholder="可选，例如 @你的账号" /></label>
              </>
            )}

            {tab === 'layout' && (
              <>
                <div className="panel-title"><div><span className="eyebrow">LAYOUT</span><h2>控制页面模块</h2></div></div>
                <div className="layout-controls">
                  <fieldset>
                    <legend>排版模式</legend>
                    <div className="cover-mode-tabs" role="group" aria-label="排版模式">
                      <button
                        type="button"
                        className={!draft.coverPageEnabled ? 'active' : ''}
                        onClick={() => switchLayoutMode(false)}
                      >
                        直接排正文
                      </button>
                      <button
                        type="button"
                        className={draft.coverPageEnabled ? 'active' : ''}
                        onClick={() => switchLayoutMode(true)}
                      >
                        独立首页
                      </button>
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend>{draft.coverPageEnabled ? '独立首页设置' : '正文首页设置'}</legend>
                    {!draft.coverPageEnabled && (
                      <div className="toggle-list">
                        {[
                          ['showCover', '显示封面'], ['showTitle', '显示标题'], ['showAuthor', '显示作者'],
                          ['showCategory', '显示分类'], ['showFooter', '显示页脚'], ['showPageNumber', '显示页码'],
                          ['headerEnabled', '显示固定页眉'],
                        ].map(([key, label]) => (
                          <label key={key}><span>{label}</span><input type="checkbox" checked={Boolean(draft[key as keyof Draft])} onChange={e => patch({ [key]: e.target.checked })} /></label>
                        ))}
                      </div>
                    )}
                    {draft.coverPageEnabled && (
                      <div className="cover-page-controls">
                        <label className="range-field">
                          <span className="range-title">顶部图片高度 <output>{draft.coverImageHeight ?? defaultDraft.coverImageHeight}%</output></span>
                          <input type="range" min="18" max="42" value={draft.coverImageHeight ?? defaultDraft.coverImageHeight} onChange={e => patch({ coverImageHeight: Number(e.target.value) })} />
                        </label>
                        <div className="cover-type-row">
                          <label className="range-field">
                            <span className="range-title">标题字号 <output>{draft.coverTitleFontSize ?? defaultDraft.coverTitleFontSize}px</output></span>
                            <input type="range" min="26" max="58" value={draft.coverTitleFontSize ?? defaultDraft.coverTitleFontSize} onChange={e => patch({ coverTitleFontSize: Number(e.target.value) })} />
                          </label>
                          {renderCoverWeightControl('coverTitleFontWeight')}
                        </div>
                        <div className="cover-type-row">
                          <label className="range-field">
                            <span className="range-title">副标题字号 <output>{draft.coverSubtitleFontSize ?? defaultDraft.coverSubtitleFontSize}px</output></span>
                            <input type="range" min="18" max="40" value={draft.coverSubtitleFontSize ?? defaultDraft.coverSubtitleFontSize} onChange={e => patch({ coverSubtitleFontSize: Number(e.target.value) })} />
                          </label>
                          {renderCoverWeightControl('coverSubtitleFontWeight')}
                        </div>
                        <div className="cover-type-row">
                          <label className="range-field">
                            <span className="range-title">总结字号 <output>{draft.coverSummaryFontSize ?? defaultDraft.coverSummaryFontSize}px</output></span>
                            <input type="range" min="18" max="42" value={draft.coverSummaryFontSize ?? defaultDraft.coverSummaryFontSize} onChange={e => patch({ coverSummaryFontSize: Number(e.target.value) })} />
                          </label>
                          {renderCoverWeightControl('coverSummaryFontWeight')}
                        </div>
                        <div className="cover-type-row">
                          <label className="range-field">
                            <span className="range-title">页脚字号 <output>{draft.coverFooterFontSize ?? defaultDraft.coverFooterFontSize}px</output></span>
                            <input type="range" min="12" max="32" value={draft.coverFooterFontSize ?? defaultDraft.coverFooterFontSize} onChange={e => patch({ coverFooterFontSize: Number(e.target.value) })} />
                          </label>
                          {renderCoverWeightControl('coverFooterFontWeight')}
                        </div>
                        <p className="cover-weight-hint">
                          {currentCustomFontGroup?.variants.length
                            ? '字重选项来自上传字体文件；如果没有解析到命名，会使用文件名作为兜底。'
                            : '实际效果取决于所选字体，部分字体在 600 以上会显示为相同粗细。'}
                        </p>
                      </div>
                    )}
                    {!draft.coverPageEnabled && (
                      <div className="control-group module-align-control">
                        <div className="control-label">对齐方式</div>
                        <div className="align-buttons">
                          {[
                            ['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight],
                          ].map(([align, Icon]) => <button key={String(align)} className={draft.headerAlign === align ? 'active' : ''} onClick={() => patch({ headerAlign: align as Draft['headerAlign'] })}><Icon size={17} /></button>)}
                        </div>
                      </div>
                    )}
                    {!draft.coverPageEnabled && (draft.showAuthor || draft.showCategory) && (
                      <div className="module-detail-fields">
                        <label className="range-field">
                          <span className="range-title">作者与分类字号 <output>{metaFontSize}px</output></span>
                          <input type="range" min="9" max="22" value={metaFontSize} onChange={e => patch({ metaFontSize: Number(e.target.value) })} />
                        </label>
                      </div>
                    )}
                  </fieldset>
                  <fieldset>
                    <legend>图片比例</legend>
                    <div className="ratio-grid">
                      {LAYOUT_RATIO_OPTIONS.map(ratio => (
                        <button key={ratio} className={draft.ratio === ratio ? 'active' : ''} onClick={() => patch({ ratio })}>
                          <span className={`ratio-icon r-${ratio.replace(':', '-')}`} />{ratio === 'custom' ? '自定义' : ratio}
                        </button>
                      ))}
                    </div>
                    {draft.ratio === 'custom' && <div className="custom-size">
                      <label><span>宽度</span><input type="number" min={MIN_CUSTOM_SIZE} max={MAX_CUSTOM_WIDTH} value={draft.customWidth} onChange={e => patch({ customWidth: Number(e.target.value) })} /></label>
                      <X size={14} />
                      <label><span>高度</span><input type="number" min={MIN_CUSTOM_SIZE} max={MAX_CUSTOM_HEIGHT} value={draft.customHeight} onChange={e => patch({ customHeight: Number(e.target.value) })} /></label>
                    </div>}
                  </fieldset>
                  <fieldset>
                    <legend>账号与页眉页脚</legend>
                    <div className="header-footer-panel">
                      <div className="field-grid two">
                        <label><span>作者/账号名</span><input value={draft.author} onChange={e => patch({ author: e.target.value })} placeholder="输入作者或账号名" /></label>
                        <label><span>页眉内容</span><input value={draft.headerText} onChange={e => patch({ headerText: e.target.value })} placeholder="输入页眉文字" /></label>
                        <label><span>{draft.coverPageEnabled ? '首页页脚' : '页脚内容'}</span><input value={draft.footerText} onChange={e => patch({ footerText: e.target.value })} placeholder="输入页脚文字" /></label>
                      </div>
                      <label className="range-field">
                        <span className="range-title">页眉页脚字号 <output>{headerFooterFontSize}px</output></span>
                        <input type="range" min="8" max="18" value={headerFooterFontSize} onChange={e => patch({ headerFooterFontSize: Number(e.target.value) })} />
                      </label>
                    </div>
                  </fieldset>
                </div>
              </>
            )}
          </div>
        </section>
      </main>

      <div className="measure-stage" aria-hidden="true">
        <MeasureCard draft={draft} first articleRef={firstMeasureRef} />
        <MeasureCard draft={draft} articleRef={regularMeasureRef} />
      </div>
      <div className="export-stage" aria-hidden="true">
        {pages.map((page, index) => (
          <Card
            key={`${index}-${page.slice(0, 12)}`}
            ref={node => { exportRefs.current[index] = node }}
            draft={draft}
            page={page}
            index={index}
            total={pages.length}
            exportMode
          />
        ))}
      </div>
    </div>
  )
}

function MeasureCard({ draft, first = false, articleRef }: { draft: Draft; first?: boolean; articleRef: React.RefObject<HTMLElement> }) {
  const headerFooterFontSize = draft.headerFooterFontSize ?? defaultDraft.headerFooterFontSize

  return (
    <div
      className={`shixu-card measure-card ${textureClass(draft.texture)}`}
      style={{
        width: CANVAS_WIDTH,
        height: canvasHeight(draft),
        ...cardBackgroundStyle(draft),
        fontFamily: fontStack(draft.fontFamily),
        ...cardColorVars(draft.textColor),
      }}
    >
      {draft.headerEnabled && (
        <div className="card-header" style={{ fontSize: headerFooterFontSize, textAlign: draft.headerAlign }}>
          {draft.headerText}
        </div>
      )}
      <div className="card-main">
        {first && draft.showCover && draft.cover && <div className="cover-wrap"><img src={draft.cover} alt="" /></div>}
        {first && (draft.showCategory || draft.showTitle || draft.showAuthor) && (
          <div className="meta-block">
            {draft.showCategory && draft.category && <span className="category-pill" style={{ fontSize: draft.metaFontSize }}>{draft.category}</span>}
            {draft.showTitle && draft.title && <h1 className="post-title">{draft.title}</h1>}
            {draft.showAuthor && draft.author && <p className="author-line" style={{ fontSize: draft.metaFontSize }}>by {draft.author}</p>}
          </div>
        )}
        <article ref={articleRef} className="markdown-body measure-article" style={{ fontSize: draft.fontSize, lineHeight: draft.lineHeight, fontWeight: draft.bodyFontWeight ?? defaultDraft.bodyFontWeight }} />
      </div>
      {(draft.showFooter || draft.showPageNumber) && (
        <div className="card-footer" style={{ fontSize: headerFooterFontSize }}>
          <span>{draft.showFooter ? draft.footerText : ''}</span>
          <span>{draft.showPageNumber ? '01 / 01' : ''}</span>
        </div>
      )}
    </div>
  )
}

export default App
