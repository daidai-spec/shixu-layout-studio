import type { Draft } from './types'

export const STORAGE_KEY = 'shixu-draft-v1'

export const defaultDraft: Draft = {
  title: '把平凡日子，排成喜欢的样子',
  author: '拾序编辑部',
  category: '生活方式',
  content: `# 欢迎使用拾序

这是一款为小红书创作者准备的**长文排版工具**。你可以专注写作，把分页、版式与高清导出交给它。

## 已经为你准备好

支持 *斜体*、__下划线__、~~删除线~~，也支持 {#e85d4a|自定义彩色文字}。

| 功能 | 状态 |
|---|---|
| 真实高度分页 | 已启用 |
| 固定高清导出 | 已启用 |
| 本地草稿 | 自动保存 |

点击编辑器上方的「分页」可以在光标处插入手动分页标记。

<!-- page-break -->

## 第二页，从容继续

每一页都会继承背景、字体、水印、页眉和页码设置。上传的封面只显示在第一页，后续页面会把空间完整留给正文。

愿你的表达，被更好地看见。`,
  contentImages: {},
  cover: '',
  showCover: true,
  showTitle: true,
  showAuthor: true,
  showCategory: true,
  showFooter: true,
  footerText: 'SHI XU · 拾序',
  metaFontSize: 12,
  fontSize: 16,
  lineHeight: 1.75,
  fontFamily: 'system',
  watermark: '',
  background: '#fffdf8',
  backgroundImage: '',
  backgroundFit: 'cover',
  texture: 'paper',
  ratio: '3:4',
  customWidth: 1080,
  customHeight: 1440,
  headerEnabled: false,
  headerText: '拾序 · 生活手记',
  headerAlign: 'left',
  showPageNumber: true,
}

export const backgroundOptions = [
  { label: '暖白', value: '#fffdf8' },
  { label: '纯白', value: '#ffffff' },
  { label: '雾粉', value: '#fff3f1' },
  { label: '豆绿', value: '#f2f7f1' },
  { label: '浅蓝', value: '#f2f6fb' },
  { label: '奶油', value: '#fff7e8' },
  { label: '日落渐变', value: 'linear-gradient(145deg,#fff7ed,#ffe4e6)' },
  { label: '清晨渐变', value: 'linear-gradient(145deg,#eff6ff,#f0fdf4)' },
]

export const presets: Record<string, Partial<Draft>> = {
  memo: { background: '#fffdf8', texture: 'lines', fontFamily: 'system', fontSize: 16, lineHeight: 1.75 },
  modern: { background: '#ffffff', texture: 'none', fontFamily: 'system', fontSize: 16, lineHeight: 1.65 },
  vintage: { background: '#fff7e8', texture: 'paper', fontFamily: 'serif', fontSize: 16, lineHeight: 1.8 },
  fresh: { background: '#f2f7f1', texture: 'dots', fontFamily: 'system', fontSize: 15, lineHeight: 1.8 },
  diary: { background: '#fff3f1', texture: 'notebook', fontFamily: 'kai', fontSize: 16, lineHeight: 1.85 },
}
