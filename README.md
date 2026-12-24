<div align="center">

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/logo-horizontal-white.png">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/logo-horizontal-black.png">
  <img alt="开盘见 · KaiPanJian" src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/logo-horizontal-black.png" width="220">
</picture>

# `wyckoff-chip-js` · 无未来函数威科夫量价分析与筹码分布引擎

**纯 JavaScript 零依赖 · 严格因果无未来函数 · 自动识别吸筹/派发箱体与 Spring/SOS/UTAD/SOW 结构事件 + Canvas 图层渲染 + 150 档 CYQ 筹码峰计算**

*Free, zero-dependency, strictly zero-lookahead Wyckoff Method structure/cycle analyzer, Canvas overlay painter, and 150-bin A-share CYQ Chip Distribution engine in pure JavaScript (Browser & Node.js).*

<br/>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-16A34A?style=flat-square)](./package.json)
[![Zero Lookahead](https://img.shields.io/badge/Lookahead-Strictly_Zero-7C3AED?style=flat-square)](#零未来函数因果保证)
[![Live Playground](https://img.shields.io/badge/Live_Demo-GitHub_Pages-EA580C?style=flat-square)](https://kaipanjian.github.io/wyckoff-chip-js/)
[![Built by KaiPanJian](https://img.shields.io/badge/Built_by-%E5%BC%80%E7%9B%98%E8%A7%81-111827?style=flat-square)](https://kaipanjian.cn)
[![微信交流群](https://img.shields.io/badge/%E5%BE%AE%E4%BF%A1%E4%BA%A4%E6%B5%81%E7%BE%A4-%E5%BC%80%E7%9B%98%E8%A7%81%E9%87%8F%E5%8C%96-07C160?style=flat-square&logo=wechat&logoColor=white)](#交流群与赞助支持)
[![赞赏支持](https://img.shields.io/badge/%E8%B5%9E%E8%B5%8F%E6%94%AF%E6%8C%81-Sponsor-F59E0B?style=flat-square)](#交流群与赞助支持)

<br/>
<br/>

<a href="https://kaipanjian.github.io/wyckoff-chip-js/">
  <img src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/wyckoff-playground-demo.png" alt="wyckoff-chip-js 在线威科夫与筹码分布演练场" width="840" />
</a>

<sub>👆 <b>点击上方截图立即进入免登录在线演练场</b>（内置 **宁德时代 / 贵州茅台 / 海光信息 / 科大讯飞** 真实 A 股历史前复权行情与换手率，支持拖动「零未来函数逐日回放滑块」，实时查看 Canvas 威科夫叠加渲染与右侧 150 档筹码峰）</sub>

</div>

---

## 核心亮点 · Highlights

- **严格零未来函数（Zero Lookahead）**：市面上大量威科夫脚本依赖事后 ZigZag 或全局极值“马后炮画图”。本引擎所有箱体（TR）、阶段（A–E）与事件（`SC`/`AR`/`ST`/`Spring`/`Test`/`SOS`/`LPS`/`Markup`/`BC`/`UTAD`/`DemandTest`/`SOW`/`LPSY`/`Markdown`）**仅在确认当根追加**，并内置 `wyckoffReplayView(analysis, index)` 支持逐 K 线因果回放验证（29 项单元测试严格断言“追加未来 K 线绝不改写历史结论”）。
- **开箱即用的生产级 Canvas 渲染器**：内置 `layoutWyckoffOverlay` + `paintWyckoffOverlay` + `hitWyckoffEvent`，支持防遮挡标签智能排布、活跃/历史箱体区分、支撑阻力带、威科夫波浪、点击命中高亮与暗/亮双主题，原生兼容标准 Web Canvas 2D。
- **150 档 A 股 CYQ 筹码分布算法**：基于逐日换手率衰减 `(1 - turnoverRate / 100)` 与三角价格分布计算获利比例、平均成本、筹码峰、70%/90% 成本区间与集中度，缺换手率时显式返回 `unavailable` 而绝不伪造数据。
- **零依赖纯 ESM，浏览器 & Node.js 通用**：无任何第三方 npm 依赖，单页 [index.html](./index.html) 零构建直接运行。

---

## 快速上手 · Quick Start

### 1. 一行完成威科夫分析 + 可读结构解读 + 150 档筹码分布

```js
import {
  analyzeWyckoffStudy,
  describeWyckoffStudy,
  wyckoffReplayView,
  calculateChipDistribution,
  formatChipMetrics,
} from './src/index.mjs'
import { buildCatl2024Sample } from './examples/sample-bars.mjs'

// 真实 A 股前复权日线 + 换手率（宁德时代 300750.SZ · 2024-03 ~ 2024-11）
const bars = buildCatl2024Sample()

// 1. 严格因果威科夫结构与周期分析（日K / 周K / 60m / 30m）
const study = analyzeWyckoffStudy(bars, { period: 'day' })

// 2. 生成人类可读的阶段演化（A–E）、关键支撑阻力位与事件详解
const summary = describeWyckoffStudy(study, 0, bars.length - 1)
console.log(summary.regimeLabel, summary.title)
console.log('已确认事件:', summary.events.map((e) => `${e.code}@${e.time}`))

// 3. 150 档 CYQ 筹码分布（获利比例 / 平均成本 / 筹码峰 / 70% & 90% 集中度）
const chip = calculateChipDistribution(bars, bars.at(-1).tradeDate)
console.table(formatChipMetrics(chip))

// 4. 逐 K 线零未来函数回放（任意截断点绝不泄露后续确认事件）
const pastView = wyckoffReplayView(study.analysis, 115)
console.log('截至第 116 根已确认事件数:', pastView.events.length)
```

### 2. 在自己的 K 线 Canvas 上直接叠加威科夫图层

```js
import { paintWyckoffOverlay } from './src/index.mjs'

paintWyckoffOverlay(ctx, {
  study,
  start: 0,
  end: bars.length - 1,
  xAt: (barIdx) => /* 将 K 线索引映射到 X 像素 */,
  yAt: (price) => /* 将价格映射到 Y 像素 */,
  bounds: { left: 12, right: 760, top: 24, bottom: 420 },
  theme: 'dark', // 'dark' | 'light'
  scale: 1,
})
```

### 运行本地测试与在线演练场

```bash
# 运行全部 29 项单元测试（包含严格的零未来函数因果回归测试）
npm test

# 启动静态服务打开浏览器交互演练场
npx serve .
```

---

## 零未来函数因果保证

本仓库的测试套件（[test/wyckoff-cycle.test.mjs](./test/wyckoff-cycle.test.mjs)、[test/wyckoff-structure.test.mjs](./test/wyckoff-structure.test.mjs)、[test/wyckoff-chip.test.mjs](./test/wyckoff-chip.test.mjs)）强制验证以下因果不变量：

1. **前缀一致性**：对任意历史截断 `bars.slice(0, end)` 重新运行分析，得到的 `timeline`、`events`（满足 `confirmedIndex < end`）和 `wyckoffCycleScenario` 必须与全量运行后切片的结果**完全一致**。
2. **锚点与确认分离**：每个事件同时记录价格极值锚点 `index` 和实际确认发生的 K 线 `confirmedIndex`（例如 `AR` 自然反弹必须在回落确认后才出现），绝不提前剧透。
3. **量能严格约束**：缺失成交量或量能未萎缩/未放大时绝不伪造测试或突破事件。

---

> **输入字段约定**：推荐使用一站式入口 `analyzeWyckoffStudy(bars, { period })`，直接兼容标准 OHLCV 对象（`date`/`timestamp`、`open`/`high`/`low`/`close`、`volume` 手数或 `volumeShares` 股数，缺省 `isFinal` 默认视为已收盘，`isFinal: false` 会被严格跳过）；若直接调用底层 `analyzeWyckoffCycle`，需显式传入 `timestamp` 与 `volumeShares`。

---

## 模块架构

```text
wyckoff-chip-js/
├── index.html                        # 零构建浏览器交互演练场（GitHub Pages）
├── src/
│   ├── index.mjs                     # 统一导出与 analyzeWyckoffStudy 一站式入口
│   ├── wyckoff-structure.mjs         # 核心量价特征与基础因果结构状态机
│   ├── wyckoff-cycle.mjs             # 威科夫完整周期（TR/SC/AR/ST/Spring/SOS/UTAD/SOW）
│   ├── wyckoff-recovery.mjs          # 恢复确认与情景计划推演
│   ├── wyckoff-replay.mjs            # 严格零未来函数逐 K 线回放视图
│   ├── wyckoff-strategy.mjs          # 研究计划与区间观测
│   ├── wyckoff-app-study.mjs         # 多周期 K 线标准化读取与研究封装
│   ├── wyckoff-labels.mjs            # 中英文术语映射、图层开关与配色语义
│   ├── wyckoff-presentation.mjs      # 阶段 A–E 进度条与结构解读文本生成
│   ├── wyckoff-overlay-layout.mjs    # 防遮挡智能标签排布与点击命中检测
│   ├── wyckoff-overlay-painter.mjs   # 生产级 Canvas 2D 双主题叠加渲染器
│   └── chip-distribution.mjs         # 150 档 A 股 CYQ 筹码分布算法
├── examples/
│   └── sample-bars.mjs               # 宁德时代 / 贵州茅台 / 海光信息 / 科大讯飞 4 套真实 A 股历史日线样本
└── test/                             # 29 项单元测试（零未来函数 + 筹码 + 布局回归）
```

---

## 交流群与赞助支持

欢迎扫码加入 **开盘见量化交流群** 一起交流威科夫量价分析、筹码峰建模与 A 股量化开发。如果本项目对你有帮助，欢迎点个 **Star ⭐** 或扫码请作者喝杯咖啡 ☕，助力我们持续开源更多底层引擎！

<div align="center">

| 💬 微信交流群 · 开盘见量化交流群 | 💚 微信赞赏支持 | 💙 支付宝赞赏支持 |
| :---: | :---: | :---: |
| <img src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/wechat-group.png" alt="开盘见量化交流群二维码" width="210" /> | <img src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/sponsor-wechat.jpg" alt="微信赞赏支持" width="210" /> | <img src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/sponsor-alipay.jpg" alt="支付宝赞赏支持" width="210" /> |
| 扫码进群交流威科夫与筹码量化<br/><sub>若群码过期，请提 Issue 或访问 [kaipanjian.cn](https://kaipanjian.cn)</sub> | 微信扫码请作者喝杯咖啡 ☕<br/><sub>支持持续维护与更多开源发布</sub> | 支付宝扫码请作者喝杯咖啡 ☕<br/><sub>支持持续维护与更多开源发布</sub> |

</div>

---

## Built by 开盘见 · KaiPanJian

`wyckoff-chip-js` 提供的是通用的纯算法与本地 Canvas 渲染层，**不含**全市场历史复权行情、真实每日换手率拉取与盘中扫描。

如果你想直接在全 A 股 5000+ 只标的的真实日线 / 60 分钟 / 周线上开箱即用威科夫自动标注与筹码分布，并联动主线热力、资金共振和 AI 盘评盯盘，欢迎体验 **[开盘见 (https://kaipanjian.cn)](https://kaipanjian.cn)**：

<div align="center">
  <a href="https://kaipanjian.cn">
    <img src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/kaipanjian-dashboard.png" alt="开盘见看盘工作台实景" width="430" />
  </a>
  <a href="https://kaipanjian.cn">
    <img src="https://raw.githubusercontent.com/kaipanjian/.github/main/assets/kaipanjian-heatmap.png" alt="开盘见主线雷达实景" width="430" />
  </a>
</div>

- **个股深度复盘**：真行情一键叠加威科夫结构、150 档筹码峰与 Pine 策略回测
- **看盘工作台 & 主线雷达**：大盘情绪、AI 盘评、465 条主线强弱与核心共振龙头股同屏对照
- **多端协同**：网页端即开即用，支持桌面 / Android 客户端同步

---

## 免责声明 & License

- 本项目以 **MIT License** 开源，仅用于量价结构研究与技术交流，不构成任何证券投资建议。
