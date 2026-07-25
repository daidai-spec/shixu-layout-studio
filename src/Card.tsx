import { forwardRef, useEffect, useRef } from 'react'
import type { Draft } from './types'
import { backgroundPaint, cardColorVars } from './colors'
import { markdownToHtml } from './markdown'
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

interface Props {
  draft: Draft
  page: string
  index: number
  total: number
  exportMode?: boolean
  onImageResize?: (id: string, size: { widthPercent: number; heightPx: number }) => void
  onImageDelete?: (id: string) => void
}

export const Card = forwardRef<HTMLDivElement, Props>(({ draft, page, index, total, exportMode, onImageResize, onImageDelete }, ref) => {
  const first = index === 0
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

  return (
    <div
      ref={setCardRef}
      className={`shixu-card ${textureClass(draft.texture)} ${exportMode ? 'is-exporting' : ''}`}
      style={{
        width: CANVAS_WIDTH,
        height: canvasHeight(draft),
        background: backgroundPaint(draft),
        backgroundImage: draft.backgroundImage ? `url("${draft.backgroundImage}")` : undefined,
        backgroundSize: draft.backgroundFit === 'fill' ? '100% 100%' : draft.backgroundFit,
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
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
      {draft.watermark && <div className="watermark">{draft.watermark}</div>}
      {(draft.showFooter || draft.showPageNumber) && (
        <div className="card-footer" style={{ fontSize: headerFooterFontSize }}>
          <span>{draft.showFooter ? draft.footerText : ''}</span>
          <span>{draft.showPageNumber ? `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}` : ''}</span>
        </div>
      )}
    </div>
  )
})

Card.displayName = 'Card'
