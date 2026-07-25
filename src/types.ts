export type AspectRatio = '2:3' | '3:4' | '3:5' | '1:1' | '4:3' | '16:9' | '9:16' | 'custom'
export type Texture = 'none' | 'paper' | 'dots' | 'lines' | 'grid' | 'notebook' | 'sticky'
export type HeaderAlign = 'left' | 'center' | 'right'
export type BackgroundFit = 'cover' | 'contain' | 'fill'
export type ContentImageFit = 'fill' | 'fit' | 'tile' | 'cover' | 'contain'
export type BackgroundMode = 'solid' | 'gradient'

export interface BackgroundGradientStop {
  id: string
  color: string
  position: number
}

export interface ContentImage {
  data: string
  ratio: string
  fit: ContentImageFit
  naturalWidth?: number
  naturalHeight?: number
  widthPercent?: number
  heightPx?: number
}

export interface Draft {
  title: string
  author: string
  category: string
  content: string
  contentImages: Record<string, ContentImage>
  cover: string
  showCover: boolean
  showTitle: boolean
  showAuthor: boolean
  showCategory: boolean
  showFooter: boolean
  footerText: string
  headerFooterFontSize: number
  metaFontSize: number
  fontSize: number
  lineHeight: number
  fontFamily: string
  textColor: string
  watermark: string
  background: string
  backgroundMode: BackgroundMode
  backgroundGradientAngle: number
  backgroundGradientStops: BackgroundGradientStop[]
  backgroundImage: string
  backgroundFit: BackgroundFit
  texture: Texture
  ratio: AspectRatio
  customWidth: number
  customHeight: number
  headerEnabled: boolean
  headerText: string
  headerAlign: HeaderAlign
  showPageNumber: boolean
}
