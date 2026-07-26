import { forwardRef, useEffect, useRef } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { CoverWeightMode, Draft } from './types'
import { backgroundPaint, cardColorVars } from './colors'
import { markdownToHtml, splitIntoBlocks } from './markdown'
import { CANVAS_WIDTH, targetSizeForDraft } from './sizing'
export { CANVAS_WIDTH } from './sizing'

export function canvasHeight(draft: Draft) {
  if (draft.ratio === 'custom') {
    const { width, height } = targetSizeForDraft(draft)
    return Math.round(CANVAS_WIDTH * height / width)
  }
  const [w, h] = draft.ratio.split(':').map(Number)
  return Math.round(CANVAS_WIDTH * h / w)
}

export function fontStack(font: string) {
  if (font === 'serif') return '"Songti SC","STSong",serif'
  if (font === 'kai') return '"Kaiti SC","STKaiti",serif'
  if (font === 'custom') return '"ShiXuCustom",sans-serif'
  return '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif'
}

export function textureClass(texture: Draft['texture']) {
  return `texture-${texture}`
}

function stripMarkdown(value: string) {
  return value
    .replace(/\{\{image:[a-zA-Z0-9_-]+\}\}/g, '')
    .replace(/\{#[0-9a-fA-F]{3,8}\|([^}]+)\}/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>#|-]/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripMarkdownPreservingLines(value: string) {
  return value
    .replace(/\{\{image:[a-zA-Z0-9_-]+\}\}/g, '')
    .replace(/\{#[0-9a-fA-F]{3,8}\|([^}]+)\}/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`>#|-]/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 5)
    .join('\n')
    .trim()
}

function clampSummaryText(value: string, maxLength: number) {
  const chars = Array.from(value)
  return chars.length > maxLength ? `${chars.slice(0, maxLength).join('')}...` : value
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value as number)))
}

const COVER_FONT_WEIGHTS = {
  title: { current: 700, light: 500 },
  subtitle: { current: 600, light: 300 },
  summary: { current: 600, light: 400 },
  footer: { current: 500, light: 400 },
} as const

function coverFontWeight(part: keyof typeof COVER_FONT_WEIGHTS, mode: CoverWeightMode | undefined) {
  return COVER_FONT_WEIGHTS[part][mode || 'current']
}

function coverSummary(draft: Draft, length: number | undefined) {
  const maxLength = clampNumber(length, 0, 180, 115)
  if (maxLength <= 0) return ''
  const manualSummary = stripMarkdownPreservingLines(draft.summary)
  if (manualSummary) return clampSummaryText(manualSummary, maxLength)
  const block = manualSummary || splitIntoBlocks(draft.content).find(item => {
    if (/^#{1,3}\s/.test(item)) return false
    if (/^\{\{image:[a-zA-Z0-9_-]+\}\}$/.test(item)) return false
    if (/^\|.*\|$/.test(item)) return false
    return stripMarkdown(item).length > 0
  })
  const summary = stripMarkdown(block || draft.content)
  return clampSummaryText(summary, maxLength)
}

function coverImage(draft: Draft) {
  if (draft.cover) return draft.cover
  const match = draft.content.match(/\{\{image:([a-zA-Z0-9_-]+)\}\}/)
  return match ? draft.contentImages[match[1]]?.data || '' : ''
}

export function cardBackgroundStyle(draft: Draft, coverPage = false): CSSProperties {
  if (coverPage) return { backgroundColor: '#ffffff' }

  const paint = backgroundPaint(draft)
  const isGradient = paint.startsWith('linear-gradient')
  const imageLayers: string[] = []
  const imageSizes: string[] = []

  if (draft.backgroundImage) {
    imageLayers.push(`url("${draft.backgroundImage}")`)
    imageSizes.push(draft.backgroundFit === 'fill' ? '100% 100%' : draft.backgroundFit)
  }

  if (isGradient) {
    imageLayers.push(paint)
    imageSizes.push('cover')
  }

  return {
    backgroundColor: isGradient ? '#ffffff' : paint,
    backgroundImage: imageLayers.length ? imageLayers.join(', ') : undefined,
    backgroundSize: imageLayers.length ? imageSizes.join(', ') : undefined,
    backgroundPosition: imageLayers.length ? 'center' : undefined,
    backgroundRepeat: imageLayers.length ? 'no-repeat' : undefined,
  }
}

interface Props {
  draft: Draft
  page: string
  index: number
  total: number
  exportMode?: boolean
  onCoverImageHeightChange?: (heightPercent: number) => void
  onImageResize?: (id: string, size: { widthPercent: number; heightPx: number }) => void
  onImageDelete?: (id: string) => void
}

export const Card = forwardRef<HTMLDivElement, Props>(({ draft, page, index, total, exportMode, onCoverImageHeightChange, onImageResize, onImageDelete }, ref) => {
  const first = index === 0
  const coverPage = first && draft.coverPageEnabled
  const heroImage = coverImage(draft)
  const summary = coverSummary(draft, draft.coverSummaryLength)
  const coverImageHeight = clampNumber(draft.coverImageHeight, 18, 42, 30)
  const coverImageRadius = draft.coverImageRounded ? 10 : 0
  const coverTitleFontSize = clampNumber(draft.coverTitleFontSize, 26, 58, 40)
  const coverSubtitleFontSize = clampNumber(draft.coverSubtitleFontSize, 18, 40, 28)
  const coverSummaryFontSize = clampNumber(draft.coverSummaryFontSize, 18, 42, 29)
  const coverFooterFontSize = clampNumber(draft.coverFooterFontSize, 12, 32, 22)
  const coverTitleFontWeight = coverFontWeight('title', draft.coverTitleFontWeight)
  const coverSubtitleFontWeight = coverFontWeight('subtitle', draft.coverSubtitleFontWeight)
  const coverSummaryFontWeight = coverFontWeight('summary', draft.coverSummaryFontWeight)
  const coverFooterFontWeight = coverFontWeight('footer', draft.coverFooterFontWeight)
  const localRef = useRef<HTMLDivElement | null>(null)
  const headerFooterFontSize = draft.headerFooterFontSize ?? 10

  useEffect(() => {
    const root = localRef.current
    if (!root || !onImageResize) return
    const cleanups: Array<() => void> = []
    root.querySelectorAll<HTMLElement>('.content-image[data-image-id]').forEach(figure => {
      figure.classList.add('is-resizable')
      figure.tabIndex = 0

      const selectFigure = (event: Event) => {
        if ((event.target as HTMLElement).closest('.image-resize-handle,.image-delete-handle')) return
        root.querySelectorAll('.content-image.is-selected').forEach(node => node.classList.remove('is-selected'))
        figure.classList.add('is-selected')
        figure.focus({ preventScroll: true })
      }
      const onFigureKeyDown = (event: KeyboardEvent) => {
        if ((event.key === 'Delete' || event.key === 'Backspace') && onImageDelete) {
          event.preventDefault()
          const id = figure.dataset.imageId
          if (id) onImageDelete(id)
        }
      }
      figure.addEventListener('click', selectFigure)
      figure.addEventListener('keydown', onFigureKeyDown)
      cleanups.push(() => {
        figure.removeEventListener('click', selectFigure)
        figure.removeEventListener('keydown', onFigureKeyDown)
      })

      if (onImageDelete) {
        const deleteButton = document.createElement('button')
        deleteButton.type = 'button'
        deleteButton.className = 'image-delete-handle'
        deleteButton.setAttribute('aria-label', '删除图片')
        deleteButton.textContent = '×'
        const deleteImage = (event: MouseEvent) => {
          event.preventDefault()
          event.stopPropagation()
          const id = figure.dataset.imageId
          if (id) onImageDelete(id)
        }
        deleteButton.addEventListener('click', deleteImage)
        figure.appendChild(deleteButton)
        cleanups.push(() => {
          deleteButton.removeEventListener('click', deleteImage)
          deleteButton.remove()
        })
      }

      ;(['east', 'south', 'southeast'] as const).forEach(direction => {
        const handle = document.createElement('button')
        handle.type = 'button'
        handle.className = `image-resize-handle handle-${direction}`
        handle.setAttribute('aria-label', direction === 'east' ? '拖动调整图片宽度' : direction === 'south' ? '拖动调整图片高度' : '拖动自由调整图片宽高')
        figure.appendChild(handle)

        const onPointerDown = (event: PointerEvent) => {
          event.preventDefault()
          event.stopPropagation()
          const article = figure.closest<HTMLElement>('.markdown-body')
          if (!article) return
          const startX = event.clientX
          const startY = event.clientY
          const figureRect = figure.getBoundingClientRect()
          const articleRect = article.getBoundingClientRect()
          const visualScale = article.clientWidth ? articleRect.width / article.clientWidth : 1
          const startWidthPercent = figureRect.width / articleRect.width * 100
          const startHeightPx = figureRect.height / visualScale
          const maxHeightPx = Math.max(120, root.clientHeight - 120)
          let nextWidthPercent = Math.round(startWidthPercent)
          let nextHeightPx = Math.round(startHeightPx)

          figure.style.width = `${nextWidthPercent}%`
          figure.style.height = `${nextHeightPx}px`
          figure.style.aspectRatio = 'auto'
          handle.setPointerCapture(event.pointerId)

          const onPointerMove = (moveEvent: PointerEvent) => {
            if (direction === 'east' || direction === 'southeast') {
              nextWidthPercent = Math.max(25, Math.min(100, Math.round((figureRect.width + moveEvent.clientX - startX) / articleRect.width * 100)))
              figure.style.width = `${nextWidthPercent}%`
            }
            if (direction === 'south' || direction === 'southeast') {
              nextHeightPx = Math.max(80, Math.min(maxHeightPx, Math.round(startHeightPx + (moveEvent.clientY - startY) / visualScale)))
              figure.style.height = `${nextHeightPx}px`
            }
          }
          const onPointerUp = (upEvent: PointerEvent) => {
            handle.releasePointerCapture(upEvent.pointerId)
            handle.removeEventListener('pointermove', onPointerMove)
            handle.removeEventListener('pointerup', onPointerUp)
            const id = figure.dataset.imageId
            if (id) onImageResize(id, { widthPercent: nextWidthPercent, heightPx: nextHeightPx })
          }
          handle.addEventListener('pointermove', onPointerMove)
          handle.addEventListener('pointerup', onPointerUp)
        }
        handle.addEventListener('pointerdown', onPointerDown)
        cleanups.push(() => {
          handle.removeEventListener('pointerdown', onPointerDown)
          handle.remove()
        })
      })
    })
    return () => cleanups.forEach(cleanup => cleanup())
  }, [draft.contentImages, onImageDelete, onImageResize, page])

  const setCardRef = (node: HTMLDivElement | null) => {
    localRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  const startCoverImageResize = (event: ReactPointerEvent<HTMLElement>) => {
    const root = localRef.current
    const hero = root?.querySelector<HTMLElement>('.cover-page-hero')
    const card = root?.querySelector<HTMLElement>('.cover-page-card')
    if (!root || !hero || !card || !onCoverImageHeightChange) return

    event.preventDefault()
    event.stopPropagation()
    const startY = event.clientY
    const startHeight = coverImageHeight
    const cardHeight = Math.max(1, card.clientHeight)
    let nextHeight = startHeight

    const moveResize = (moveEvent: PointerEvent) => {
      nextHeight = clampNumber(startHeight + (moveEvent.clientY - startY) / cardHeight * 100, 18, 42, startHeight)
      hero.style.height = `${nextHeight}%`
    }

    const stopResize = () => {
      onCoverImageHeightChange(nextHeight)
      window.removeEventListener('pointermove', moveResize)
      window.removeEventListener('pointerup', stopResize)
      window.removeEventListener('pointercancel', stopResize)
    }

    window.addEventListener('pointermove', moveResize)
    window.addEventListener('pointerup', stopResize)
    window.addEventListener('pointercancel', stopResize)
  }

  return (
    <div
      ref={setCardRef}
      className={`shixu-card ${textureClass(draft.texture)} ${coverPage ? 'is-poster-cover' : ''} ${exportMode ? 'is-exporting' : ''}`}
      style={{
        width: CANVAS_WIDTH,
        height: canvasHeight(draft),
        ...cardBackgroundStyle(draft),
        fontFamily: fontStack(draft.fontFamily),
        ...cardColorVars(draft.textColor),
      }}
    >
      {draft.headerEnabled && !coverPage && (
        <div className="card-header" style={{ fontSize: headerFooterFontSize, textAlign: draft.headerAlign }}>
          {draft.headerText}
        </div>
      )}
      {coverPage ? (
        <div className="cover-page-card">
          {draft.showCover && heroImage && (
            <div
              className={`cover-page-hero ${onCoverImageHeightChange && !exportMode ? 'is-height-resizable' : ''}`}
              style={{ height: `${coverImageHeight}%`, borderRadius: coverImageRadius }}
              title={onCoverImageHeightChange && !exportMode ? '拖动封面图片调整高度' : undefined}
              onPointerDown={onCoverImageHeightChange && !exportMode ? startCoverImageResize : undefined}
            >
              <img src={heroImage} alt="" />
              {onCoverImageHeightChange && !exportMode && (
                <button
                  type="button"
                  className="image-resize-handle handle-south"
                  aria-label="拖动调整封面图片高度"
                  title="拖动调整封面图片高度"
                  onPointerDown={startCoverImageResize}
                />
              )}
            </div>
          )}
          <div className="cover-page-head">
            {draft.title && <h1 style={{ fontSize: coverTitleFontSize, fontWeight: coverTitleFontWeight }}>{draft.title}</h1>}
            {draft.subtitle && <p style={{ fontSize: coverSubtitleFontSize, fontWeight: coverSubtitleFontWeight }}>{draft.subtitle}</p>}
          </div>
          <div className="cover-page-bottom">
            {summary && <p className="cover-page-summary" style={{ fontSize: coverSummaryFontSize, fontWeight: coverSummaryFontWeight }}>{summary}</p>}
            {draft.footerText && <p className="cover-page-footer" style={{ fontSize: coverFooterFontSize, fontWeight: coverFooterFontWeight }}>{draft.footerText}</p>}
          </div>
        </div>
      ) : (
        <div className="card-main">
          {first && draft.showCover && draft.cover && (
            <div className="cover-wrap"><img src={draft.cover} alt="" /></div>
          )}
          {first && (draft.showCategory || draft.showTitle || draft.showAuthor) && (
            <div className="meta-block">
              {draft.showCategory && draft.category && <span className="category-pill" style={{ fontSize: draft.metaFontSize }}>{draft.category}</span>}
              {draft.showTitle && draft.title && <h1 className="post-title">{draft.title}</h1>}
              {draft.showAuthor && draft.author && <p className="author-line" style={{ fontSize: draft.metaFontSize }}>by {draft.author}</p>}
            </div>
          )}
          <article
            className="markdown-body"
            style={{ fontSize: draft.fontSize, lineHeight: draft.lineHeight }}
            dangerouslySetInnerHTML={{ __html: markdownToHtml(page, draft.contentImages) }}
          />
        </div>
      )}
      {draft.watermark && <div className="watermark">{draft.watermark}</div>}
      {(draft.showFooter || draft.showPageNumber) && !coverPage && (
        <div className="card-footer" style={{ fontSize: headerFooterFontSize }}>
          <span>{draft.showFooter ? draft.footerText : ''}</span>
          <span>{draft.showPageNumber ? `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}` : ''}</span>
        </div>
      )}
    </div>
  )
})

Card.displayName = 'Card'
