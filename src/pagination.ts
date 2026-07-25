import { markdownToHtml, splitIntoBlocks } from './markdown'
import type { ContentImage } from './types'

type Fits = (markdown: string, firstPage: boolean) => boolean
const imageMarkerPattern = /^\{\{image:[a-zA-Z0-9_-]+\}\}$/
const headingPattern = /^#{1,3}\s/

function preferredCut(text: string, index: number) {
  const start = Math.max(1, index - 30)
  const before = text.slice(start, index)
  const match = [...before.matchAll(/[。！？；.!?;\n]/g)].pop()
  return match ? start + match.index! + 1 : index
}

function splitOversized(block: string, firstPage: boolean, fits: Fits) {
  const parts: string[] = []
  let rest = block
  let isFirst = firstPage

  while (rest && !fits(rest, isFirst)) {
    let low = 1
    let high = rest.length
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (fits(rest.slice(0, mid), isFirst)) low = mid
      else high = mid - 1
    }
    const cut = preferredCut(rest, Math.max(1, low))
    parts.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
    isFirst = false
  }
  if (rest) parts.push(rest)
  return parts.filter(Boolean)
}

function groupHeadingBlocks(blocks: string[]) {
  const groups: string[] = []

  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index]
    const next = blocks[index + 1]
    if (headingPattern.test(block) && next && !headingPattern.test(next) && !imageMarkerPattern.test(next)) {
      groups.push(`${block}\n\n${next}`)
      index += 1
      continue
    }
    groups.push(block)
  }

  return groups
}

export function paginate(source: string, fits: Fits) {
  const forcedSections = source.split(/\n?\s*<!--\s*page-break\s*-->\s*\n?/i)
  const pages: string[] = []

  forcedSections.forEach((section, sectionIndex) => {
    if (sectionIndex > 0 && pages.at(-1) === '') pages.pop()
    let current = ''
    const blocks = groupHeadingBlocks(splitIntoBlocks(section))

    for (const block of blocks) {
      const firstPage = pages.length === 0
      const candidate = current ? `${current}\n\n${block}` : block
      if (fits(candidate, firstPage)) {
        current = candidate
        continue
      }
      if (current) {
        pages.push(current)
        current = ''
      }
      if (imageMarkerPattern.test(block)) {
        if (pages.length === 0 && !fits(block, true)) pages.push('')
        current = block
        continue
      }
      const pieces = splitOversized(block, pages.length === 0, fits)
      pieces.forEach((piece, index) => {
        if (index < pieces.length - 1) pages.push(piece)
        else current = piece
      })
    }
    if (current) pages.push(current)
    else if (!blocks.length && forcedSections.length === 1 && pages.length === 0) pages.push('')
  })

  return pages.length ? pages : ['']
}

export function setMeasureHtml(element: HTMLElement, markdown: string, images: Record<string, ContentImage> = {}) {
  element.innerHTML = markdownToHtml(markdown, images)
}
