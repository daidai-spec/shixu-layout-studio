import type { Draft } from './types'
import defaultCover from './assets/default-cover-wallhaven.png'

export const STORAGE_KEY = 'shixu-draft-v1'

export const defaultDraft: Draft = {
  title: '拾序使用手册',
  subtitle: '把长文排成适合小红书发布的图片笔记',
  summary: '从写作、分页、封面到预览导出，一次完成',
  author: '拾序编辑部',
  category: '排版工具',
  content: `# 欢迎使用拾序

拾序是一款为小红书图文笔记准备的长文排版工具。你可以先专注写作，再把内容拆成多张适合发布的图片。

## 一、先写内容

在右侧「内容」里输入标题、首页副标题、首页总结和正文。正文支持 Markdown 语法：

- 用 # 创建一级标题
- 用 ## 创建二级标题
- 用 **文字** 加粗重点
- 用 *文字* 标记斜体
- 用 __文字__ 添加下划线
- 用 ~~文字~~ 添加删除线
- 用 {#e85d4a|彩色文字} 突出一句话

| 功能 | 状态 |
|---|---|
| 独立首页 | 默认启用 |
| 正文自动分页 | 已启用 |
| 高清图片导出 | 已启用 |
| 本地草稿保存 | 自动保存 |

## 二、设置首页

默认使用「独立首页」模式：第一页是封面页，第二页开始展示正文。

你可以上传封面图，设置直角或圆角，并拖动封面图片底部的控制点调整高度。标题、副标题、总结和页脚都可以在「版面」里调整字号和字重。

## 三、插入正文图片

在「正文图片」里上传图片后，图片会自动插入到正文光标位置。你也可以拖动缩略图，把图片重新放到正文里的其他位置。

## 四、调整版面

在「样式」里调整背景、字体、字号、行高和文字颜色。在「版面」里切换排版模式、设置页面比例、页眉页脚和页码。

建议默认使用 3:4。这个比例更适合小红书图文笔记，也能减少封面预览中出现左右占位的情况。

## 五、检查小红书预览

左侧「实时预览」提供三种视角：

- 导出画布：检查最终图片本身
- 笔记预览：模拟小红书详情页阅读效果
- 封面预览：模拟信息流中的 3:4 封面卡片

发布前建议先看「封面预览」，确认标题、主体和边缘文字没有被裁掉。

## 六、导出发布

确认无误后，点击「下载当前页」或「下载全部」。下载全部会打包成 ZIP 文件，适合一次上传多张图片。

愿你的表达，被更好地看见。`,
  contentImages: {},
  cover: defaultCover,
  coverPageEnabled: true,
  coverImageHeight: 37,
  coverImageRounded: false,
  coverSummaryLength: 42,
  coverBodyRatio: 0,
  coverTitleFontSize: 34,
  coverSubtitleFontSize: 20,
  coverSummaryFontSize: 22,
  coverFooterFontSize: 16,
  coverTitleFontWeight: 'current',
  coverSubtitleFontWeight: 'light',
  coverSummaryFontWeight: 'current',
  coverFooterFontWeight: 'current',
  showCover: true,
  showTitle: true,
  showAuthor: true,
  showCategory: true,
  showFooter: true,
  footerText: '拾序 · 生活手记',
  headerFooterFontSize: 10,
  metaFontSize: 12,
  fontSize: 16,
  lineHeight: 1.8,
  fontFamily: 'kai',
  textColor: '#302e2b',
  watermark: '',
  background: '#fffdf8',
  backgroundMode: 'solid',
  backgroundGradientAngle: 145,
  backgroundGradientStops: [
    { id: 'bg_start', color: '#fff7ed', position: 0 },
    { id: 'bg_end', color: '#ffe4e6', position: 100 },
  ],
  backgroundImage: '',
  backgroundFit: 'cover',
  texture: 'paper',
  ratio: '3:4',
  customWidth: 1080,
  customHeight: 1800,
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

export const textColorOptions = [
  { label: '墨黑', value: '#302e2b' },
  { label: '纯白', value: '#ffffff' },
  { label: '米白', value: '#fff7e8' },
  { label: '暖灰', value: '#6f6961' },
  { label: '深棕', value: '#3f3028' },
  { label: '雾蓝', value: '#eaf2ff' },
]

export const presets: Record<string, Partial<Draft>> = {
  memo: { backgroundMode: 'solid', background: '#fffdf8', textColor: '#302e2b', texture: 'lines', fontFamily: 'system', fontSize: 16, lineHeight: 1.75 },
  modern: { backgroundMode: 'solid', background: '#ffffff', textColor: '#302e2b', texture: 'none', fontFamily: 'system', fontSize: 16, lineHeight: 1.65 },
  vintage: { backgroundMode: 'solid', background: '#fff7e8', textColor: '#3f3028', texture: 'paper', fontFamily: 'serif', fontSize: 16, lineHeight: 1.8 },
  fresh: { backgroundMode: 'solid', background: '#f2f7f1', textColor: '#302e2b', texture: 'dots', fontFamily: 'system', fontSize: 15, lineHeight: 1.8 },
  diary: { backgroundMode: 'solid', background: '#fff3f1', textColor: '#302e2b', texture: 'notebook', fontFamily: 'kai', fontSize: 16, lineHeight: 1.85 },
}
