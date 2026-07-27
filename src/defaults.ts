import type { Draft } from './types'
import defaultCover from './assets/default-cover-wallhaven.png'

export const STORAGE_KEY = 'shixu-draft-v1'

export const coverPageManualContent = `# 欢迎使用拾序

拾序是一款为小红书图文笔记准备的长文排版工具。你可以先专注写作，再把内容拆成多张适合发布的图片。

## 一、先写内容

在右侧「内容」里输入标题、首页副标题、首页总结和正文。正文支持在线文档式编辑：

- 输入 # 后按空格，可以创建一级标题
- 输入 ## 后按空格，可以创建二级标题
- 输入 / 可以插入表格
- 选中文字后可以加粗、斜体、下划线、删除线
- 也可以给重点文字设置彩色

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

愿你的表达，被更好地看见。`

export const directManualContent = `## 一、先写内容

直接排正文适合把文章从第一页开始排版，不额外生成独立首页。左侧预览就是最终导出的第一页效果。

在正文编辑区可以像在线文档一样写作：

- 输入 # 后按空格，生成一级标题
- 输入 ## 后按空格，生成二级标题
- 输入 ### 后按空格，生成三级标题
- 输入 / 后选择表格，快速插入表格
- 选中文字后，可以使用工具栏设置加粗、斜体、下划线、删除线和彩色文字

## 二、调整正文首页

在「版面」里打开或关闭封面、标题、作者、分类、页脚、页码和固定页眉。直接排正文模式下，这些模块会出现在正文第一页里。

| 模块 | 建议 |
|---|---|
| 封面 | 用来承接第一屏视觉 |
| 标题 | 保持清晰，避免过长 |
| 作者 | 可使用账号名或栏目名 |
| 分类 | 适合放主题标签 |
| 页脚 | 统一品牌信息 |

## 三、插入图片

在「正文图片」上传图片后，图片会插入到正文中。图片可以在预览画布里拖动控制点调整尺寸，适合做图文混排。

## 四、分页与预览

内容会按照真实画布高度自动分页。如果想控制节奏，可以点击工具栏里的「分页」，或在源码模式里保留分页标记。

发布前建议检查三种预览：

- 导出画布：确认每张图片本身是否完整
- 笔记预览：确认长图在详情页里的阅读效果
- 封面预览：确认信息流卡片里标题和主体没有被裁掉

## 五、导出发布

确认无误后，点击「下载当前页」或「下载全部」。下载全部会打包成 ZIP 文件，方便一次上传到小红书。

愿你的表达，被更好地看见。`

export const defaultDraft: Draft = {
  title: '拾序使用手册',
  subtitle: '把长文排成适合小红书发布的图片笔记',
  summary: '从写作、分页、封面到预览导出，一次完成',
  author: '拾序编辑部',
  category: '排版工具',
  content: coverPageManualContent,
  contentImages: {},
  cover: defaultCover,
  coverPageEnabled: true,
  coverImageHeight: 37,
  coverImageRounded: false,
  coverSummaryLength: 115,
  coverBodyRatio: 0,
  coverTitleFontSize: 34,
  coverSubtitleFontSize: 20,
  coverSummaryFontSize: 22,
  coverFooterFontSize: 16,
  coverTitleFontWeight: 700,
  coverSubtitleFontWeight: 300,
  coverSummaryFontWeight: 600,
  coverFooterFontWeight: 400,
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
  bodyFontWeight: 400,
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

export const directDefaultDraft: Draft = {
  ...defaultDraft,
  subtitle: '',
  summary: '',
  category: '使用手册',
  content: directManualContent,
  coverPageEnabled: false,
  showCover: true,
  showTitle: true,
  showAuthor: true,
  showCategory: true,
  showFooter: true,
  headerEnabled: false,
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
