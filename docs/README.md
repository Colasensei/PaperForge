# PaperForge 纸页工坊 — 用户手册

> 可视化视觉小说编辑器
> 版本：2.0.0 | 支持 Windows / macOS / Linux / Android

---

## 这是什么？

PaperForge（纸页工坊）是一款**免费、开源**的视觉小说编辑工具。你可以用流程图或代码两种方式制作故事，导出为标准 ZIP 项目包，由 PGN 引擎运行。

---

## 核心特性

- **双模式编辑** — 流程图拖拽 + 代码编辑器自由切换，属性编辑即时同步到代码
- **实时校验** — 流程图和代码分别校验，错误即时提示
- **章节管理** — 多章节项目，每个章节独立 PGN 文件
- **主题切换** — VS Code Modern 风格的深色/浅色主题
- **资产管理** — 图片、音频、视频、字体统一管理，支持缩略图预览
- **ZIP 打包** — 一键导出/导入完整项目包（含章节、资产、配置）
- **游戏调试** — 内置 PGN 游戏运行器，打字机动画、存档/读档、调试控制台、毛玻璃 UI
- **立绘控制** — 支持缩放(scale)、位置(at)、垂直对齐(vpos)、层级(layer)
- **响应式适配** — 桌面/平板/手机三端适配，触摸屏优化
- **项目设置** — 自定义主界面背景、Logo、标题、BGM、字体
- **Android APK** — 支持打包为 Android 应用

---

## 文档索引

| 文档 | 内容 |
|------|------|
| [PGN 语法参考](./PGN语法参考.md) | 完整 PGN 命令语法、char scale/vpos 参数、示例 |
| [流程图编辑器指南](./流程图编辑器指南.md) | 节点类型、操作方式、章节管理、导出设置 |
| [代码编辑器指南](./代码编辑器指南.md) | 语法高亮、命令补全、实时校验、模式切换 |
| [GameDebugger 使用指南](./GameDebugger使用指南.md) | 内置游戏运行器、终端命令、存档系统 |
| [项目结构与配置](./项目结构与配置.md) | data.cfg、.pgn 文件、资源目录、ZIP 格式 |
| [错误码参考](./错误码参考.md) | E/W/I/C 全部错误码及修复建议 |

---

## 快速开始

1. 打开 PaperForge，默认进入流程图模式
2. 从左侧拖入「开始」节点
3. 拖入「对话」或「旁白」节点，填写文本
4. 用连线连接节点
5. 点击「结束」节点标记游戏结束
6. 底部状态栏切换到「代码」模式查看生成的 PGN
7. 点击「调试运行」→ 加载界面 → 立即预览游戏效果
8. 文件 → 导出项目 → 下载 ZIP

---

## 技术栈

- **前端**：React 18 + TypeScript + Vite
- **流程图**：ReactFlow (@xyflow/react)
- **代码编辑**：自研编辑器（命令补全 + 语法高亮）
- **状态管理**：Zustand
- **打包**：JSZip
- **移动端**：Capacitor (Android)
- **主题**：CSS Custom Properties（VS Code Modern 配色）

---

## 构建 APK

```bash
# 1. 安装 JDK 17+
# https://adoptium.net/download/

# 2. 构建 Web 版本
npm run build

# 3. 同步 Capacitor
npx cap sync android

# 4. 构建 APK
cd android
./gradlew assembleDebug

# APK 位置: android/app/build/outputs/apk/debug/app-debug.apk
```
