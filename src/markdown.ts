import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { ContentImage } from './types'

marked.setOptions({ gfm: true, breaks: true })

function customInlineSyntaxToHtml(source: string) {
  return source
    .replace(
      /\{\s*weight\s*:\s*([1-9]00)\s*\|([\s\S]*?)\}/g,
      '<span style="font-weight:$1">$2</span>',
    )
    .replace(
      /\{(#[0-9a-fA-F]{3,8})\|([\s\S]*?)\}/g,
      '<span style="color:$1">$2</span>',
    )
}

export function markdownToHtml(source: string, images: Record<string, ContentImage> = {}) {
  const withPageBreaks = source.replace(
    /\n?\s*<!--\s*page-break\s*-->\s*\n?/gi,
    '\n\n<hr class="page-break-marker" data-page-break="true">\n\n',
  )
  const withImages = withPageBreaks.replace(/\{\{image:([a-zA-Z0-9_-]+)\}\}/g, (_marker, id: string) => {
    const image = images[id]
    if (!image) return '<p class="missing-image">图片资源已失效</p>'
    const ratio = image.ratio === 'auto'
      ? `${image.naturalWidth || 4}:${image.naturalHeight || 3}`
      : image.ratio
    const [width, height] = ratio.split(':').map(Number)
    const figureWidth = image.widthPercent
      ? `${Math.max(25, Math.min(100, image.widthPercent))}%`
      : `min(100%,calc(480px * ${width}/${height}))`
    const figureHeight = image.heightPx
      ? `height:${Math.max(80, Math.min(900, image.heightPx))}px;aspect-ratio:auto`
      : `aspect-ratio:${width}/${height}`
    const figureStyle = `${figureHeight};width:${figureWidth}`
    if (image.fit === 'tile') {
      return `<figure class="content-image is-tile" data-image-id="${id}" style="${figureStyle};background-image:url('${image.data}')"></figure>`
    }
    const objectFit = image.fit === 'fit' || image.fit === 'contain' ? 'contain' : 'cover'
    return `<figure class="content-image" data-image-id="${id}" style="${figureStyle}"><img src="${image.data}" alt="正文图片" style="object-fit:${objectFit}"></figure>`
  })
  const parsed = marked.parse(withImages) as string
  const weighted = customInlineSyntaxToHtml(parsed)
  return DOMPurify.sanitize(weighted, {
    ALLOWED_TAGS: [
      'h1', 'h2', 'h3', 'p', 'strong', 'em', 'u', 's', 'del', 'span', 'br',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'ul', 'ol', 'li', 'blockquote',
      'code', 'pre', 'hr', 'a', 'figure', 'img',
    ],
    ALLOWED_ATTR: ['style', 'href', 'target', 'rel', 'class', 'src', 'alt', 'data-image-id', 'data-page-break'],
    ADD_DATA_URI_TAGS: ['img'],
  })
}

export function splitIntoBlocks(source: string) {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: string[] = []
  let buffer: string[] = []
  let inTable = false

  const flush = () => {
    const value = buffer.join('\n').trim()
    if (value) blocks.push(value)
    buffer = []
    inTable = false
  }

  for (const line of lines) {
    const tableLine = /^\s*\|.*\|\s*$/.test(line)
    if (!line.trim()) {
      flush()
      continue
    }
    if (tableLine) {
      if (buffer.length && !inTable) flush()
      inTable = true
      buffer.push(line)
      continue
    }
    if (inTable) flush()
    if (/^(#{1,3}\s|[-*+]\s|\d+\.\s|>\s|```)/.test(line) && buffer.length) flush()
    buffer.push(line)
  }
  flush()
  return blocks
}
