# PaperForge  纸页工坊

> **可视化视觉小说编辑器** — 无需写代码，拖拽节点即可制作 Galgame

![React](https://img.shields.io/badge/React-18-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)
![License](https://img.shields.io/badge/License-MIT-green)

---

##  简介

**PaperForge**（纸页工坊）是一款**可视化流程图编辑器**，专为 [PaperVisualNovel](https://github.com/ColaSensei/PaperVisualNovel) 引擎设计。你不需要写代码，只需拖拽节点、连线，就能创建完整的视觉小说故事。

### 核心特性

-  **节点式编辑** — 18 种节点类型：对话、旁白、选择分支、条件判断、变量操作…
-  **可视化连线** — 拖拽连接点建立流程，实时语法错误检查
-  **内置调试器** — 直接在浏览器中运行你的游戏，测试分支和变量
-  **实时脚本** — 流程图 ↔ PGN 脚本双向编辑
-  **打包 APK** — 基于 Capacitor 一键打包为 Android 应用
-  **校验系统** — 17 项实时检查：标签重复、变量定义、不可达节点…

---

##  快速开始

### 环境要求

- **Node.js** 18+
- **npm** 9+

### 安装

```bash
# 克隆仓库
git clone https://github.com/ColaSensei/PaperForge.git
cd PaperForge

# 安装依赖
npm install
```

### 启动开发服务器

```bash
npm run dev
```

浏览器打开 `http://localhost:5173/` 即可使用。

### 构建并打包 APK

```bash
# 1. 构建 Web 项目
npm run build

# 2. 同步到 Android
npx cap sync android

# 3. 构建 APK（需要 Android SDK + JDK 17+）
cd android
./gradlew assembleDebug
```

APK 文件在 `android/app/build/outputs/apk/debug/app-debug.apk`

---

##  快速上手

### 三步制作第一个游戏

1. **添加开始节点** — 点击左侧「流程」→「开始」，放置到画布
2. **添加对话** — 点击「演出」→「对话」，选中后在左侧属性面板输入文本
3. **连线** — 从开始节点右侧绿色圆点拖出连线，连接到对话节点

点击右侧「调试」按钮，即可预览游戏效果。

### 创建分支剧情

1. 使用「选择分支」节点，填写选项
2. 每个选项的◎同心圆连接到不同的「标签」节点
3. 每个标签后面连接各自的剧情
4. 使用「条件判断」节点配合变量可以实现更复杂的逻辑

---

##  项目结构

```
PaperForge/
├── public/                    # 静态资源
│   └── game.pgn              # 示例剧本
├── src/
│   ├── engine/                # 游戏引擎
│   │   ├── pgnExport.ts       # PGN 导出（流程图→脚本）
│   │   ├── pgnImport.ts       # PGN 导入（脚本→流程图）
│   │   └── validator.ts       # 流程图校验器（17项规则）
│   ├── nodes/
│   │   ├── types.ts           # 节点类型定义（18种）
│   │   └── PvnNode.tsx        # 自定义节点渲染组件
│   ├── components/
│   │   ├── PropEdit.tsx       # 属性编辑面板
│   │   ├── DebugModal.tsx     # 调试运行器
│   │   ├── DocPanel.tsx       # 使用文档
│   │   └── AboutPanel.tsx     # 关于面板
│   ├── store/
│   │   └── editorStore.ts     # Zustand 状态管理
│   ├── App.tsx                # 主应用组件
│   ├── main.tsx               # 入口文件
│   └── index.css              # 全局样式
├── android/                   # Capacitor Android 项目
├── capacitor.config.ts        # Capacitor 配置
├── vite.config.ts             # Vite 构建配置
├── tsconfig.json              # TypeScript 配置
├── package.json
└── README.md
```

---

##  技术栈

| 技术 | 用途 |
|------|------|
| **React 18** | UI 框架 |
| **TypeScript** | 类型安全 |
| **Vite 8** | 构建工具 |
| **Zustand** | 状态管理 |
| **ReactFlow (@xyflow/react)** | 流程图引擎 |
| **JSZip** | ZIP 打包/解包 |
| **Capacitor** | Android APK 打包 |

---

##  PGN 语法（节选）

PaperForge 生成 **PGN**（PaperGraphicNovel）脚本，由 PaperVisualNovel 引擎执行：

```pgn
# 对话
say "你好！" name=小明 speed=60 color=#60a5fa

# 选择分支
choose 2 good:帮助他 bad:拒绝他

# 条件判断
if score >= 10 good_end bad_end

# 变量操作
set score += 5
random dice 1 6

# 转场
bg archive/bg/castle.jpg fade=1000
char show 小明 archive/char/xiaoming.png at=center
bgm play archive/bgm/theme.mp3 fadein=2000
```

---

##  调试

右侧面板「调试与构建」：

- **调试** — 在浏览器中直接运行当前剧本
- **校验** — 实时显示流程图的错误、警告和信息
- **脚本** — 实时生成 PGN 代码，支持手动编辑和反向导入

---

##  许可证

本项目基于 [MIT License](LICENSE) 开源。

版权所有 © 2026 [@ColaSensei](https://github.com/ColaSensei)

---

##  联系

- **GitHub**: [github.com/ColaSensei](https://github.com/ColaSensei)
- **Bilibili**: [space.bilibili.com/ColaSensei](https://space.bilibili.com/ColaSensei)
