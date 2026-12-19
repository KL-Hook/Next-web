---
title: QT-Hook 的主题与动态背景
summary: 明暗外观、根布局单例和阅读页降噪的设计说明。
publishedAt: '2026-12-12'
category: Next.js
tags: [React Bits, WebGL, Tailwind CSS]
featured: true
---

# QT-Hook 的主题与动态背景

从[博客列表](/blog)点进这篇文章时，我希望背景安静一点，但不想让动画从头开始。为此，我把切换页面和切换主题分开处理。

## 明暗配色

首次访问跟随系统。手动切换后，浏览器保留用户选择。浅色用 `GhostFibers`，黑色线条的速度设为 `0.1`；深色用 `Particles`，300 个粒子之间保留连线。两边都关掉了鼠标互动和点击特效，选文字时背景不会跟着动。

## 画布只在根布局挂载

`app/layout.tsx` 把 `ThemeBackground` 和页头放在页面内容之外。背景是装饰层，不拦截指针。真正决定要不要换画布的，是 `components/layout/theme-background.tsx` 里的这一行：

```tsx
{!reduce && theme && <BackgroundCanvas key={theme} theme={theme} />}
```

这里的 `key` 是主题，不是路径。同一主题下站内软导航可以沿用画布；从浅色切到深色，才换成粒子背景。主题还没确定时，先显示静态底色。

## 减少动态效果

> [!TIP]
> 系统启用减少动态效果后，站点保留静态主题底色，跳过 WebGL 画布。运行中丢失 WebGL 上下文时，也会撤掉画布。

阅读页的处理更轻：只有 `/blog/<slug>` 会给背景加上 `data-reading`。`app/styles/site.css` 把浅色纤维的不透明度降到 25%，回列表就恢复。深色粒子不套用这条规则。
