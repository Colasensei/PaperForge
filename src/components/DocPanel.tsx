// ========================================
// 文档面板 — 零基础小白友好
// ========================================

import React, { useState } from 'react';

interface Props { onClose: () => void; }

export const DocPanel: React.FC<Props> = ({ onClose }) => {
  const [section, setSection] = useState('intro');

  const nav = [
    { k: 'intro', label: '快速入门' },
    { k: 'nodes', label: '节点详解' },
    { k: 'flow', label: '流程规则' },
    { k: 'vars', label: '变量系统' },
    { k: 'debug', label: '调试运行' },
    { k: 'export', label: '导出与APK' },
    { k: 'pgn', label: 'PGN语法参考' },
  ];

  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={S.panel}>
        {/* 侧边导航 */}
        <div style={S.sidebar}>
          <div style={{ ...S.sideTitle }}>📖 使用文档</div>
          {nav.map(n => (
            <div key={n.k} onClick={() => setSection(n.k)} style={{ ...S.navItem, ...(section === n.k ? S.navActive : {}) }}>
              {n.label}
            </div>
          ))}
          <div style={{ flex: 1 }} />
          <button onClick={onClose} style={S.closeBtn}>关闭</button>
        </div>

        {/* 内容区 */}
        <div style={S.content}>
          {section === 'intro' && <Intro />}
          {section === 'nodes' && <Nodes />}
          {section === 'flow' && <Flow />}
          {section === 'vars' && <Vars />}
          {section === 'debug' && <Debug />}
          {section === 'export' && <Export />}
          {section === 'pgn' && <PGNRef />}
        </div>
      </div>
    </div>
  );
};

/* ========== 各章节内容 ========== */

const H2: React.FC<{ children: string }> = ({ children }) => <h2 style={S.h2}>{children}</h2>;
const H3: React.FC<{ children: string }> = ({ children }) => <h3 style={S.h3}>{children}</h3>;
const P: React.FC<{ children: React.ReactNode }> = ({ children }) => <p style={S.p}>{children}</p>;
const Code: React.FC<{ children: string }> = ({ children }) => <code style={S.code}>{children}</code>;
const Tip: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={S.tip}>💡 {children}</div>;
const Warn: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={S.warn}>⚠️ {children}</div>;

function Intro() {
  return <div>
    <H2>欢迎使用 PaperForge（纸页工坊）</H2>
    <P>PaperForge 是一个<strong>可视化视觉小说编辑器</strong>。你不需要写代码，只需要拖拽节点、连线，就能制作一款完整的 Galgame/视觉小说。</P>

    <H3>界面概览</H3>
    <P>界面分为三个区域：</P>
    <P>📌 <strong>左侧面板</strong> — 节点列表。点击分类展开，<strong>点击节点</strong>即可添加到画布中央，也可以拖拽到画布。</P>
    <P>📌 <strong>中间画布</strong> — 你的流程图。所有节点在这里排列、连线。可以双指缩放、拖拽平移。</P>
    <P>📌 <strong>右侧面板</strong> — 工具栏、资产库、仪表盘、脚本预览、调试运行。</P>

    <H3>三步制作你的第一个游戏</H3>
    <P>1️⃣ 点击左侧「流程」→「开始」，放置到画布。</P>
    <P>2️⃣ 点击「对话」或「旁白」，放置在画布上。点击节点可在左侧属性面板编辑文本。</P>
    <P>3️⃣ 从「开始」右侧的圆点拖出一条线，连到对话节点。一个最简单的游戏就完成了！</P>
    <P>点击右侧「调试」按钮，就可以预览游戏效果。</P>

    <Tip>所有节点都可以拖拽移动。选中节点后，左侧属性面板可以编辑它的内容。</Tip>
  </div>;
}

function Nodes() {
  return <div>
    <H2>节点类型详解</H2>
    <P>每个节点代表游戏中的一个指令。以下是所有节点：</P>

    <H3>流程控制</H3>
    <P><strong>开始</strong> — 游戏入口。每个画布必须有且仅有一个。箭头从它出发。</P>
    <P><strong>标签</strong> — 跳转目标。被「选择分支」「条件判断」「跳转」指向。必须命名（英文+数字+下划线）。<strong>标签后面的节点就是跳转后执行的第一个节点。</strong></P>
    <P><strong>选择分支</strong> — 显示选项给玩家。每个选项右侧的同心圆连线到不同的「标签」。</P>
    <P><strong>条件判断</strong> — 根据变量值判断走哪条路。有「真」和「假」两个出口，各自连线到标签。</P>
    <P><strong>跳转</strong> — 无条件跳到指定标签。右侧连线到目标标签。</P>
    <P><strong>结束</strong> — 游戏到此结束，返回标题画面。<strong>后面不能再有节点。</strong></P>
    <P><strong>记录结局</strong> — 登记一个结局名称，但<strong>不停止</strong>，继续执行后续节点。</P>

    <H3>演出</H3>
    <P><strong>对话</strong> — 显示角色说话。可以指定说话人名字、速度、颜色。文本中可以用 <Code>$变量名</Code> 插入变量值。</P>
    <P><strong>旁白</strong> — 显示叙述文字，没有说话人。</P>
    <P><strong>背景</strong> — 切换背景图片。填入图片文件名。</P>
    <P><strong>立绘</strong> — 显示/隐藏/移动角色立绘。选择动作（显示/隐藏/移动），填入角色名和图片。</P>
    <P><strong>展示CG</strong> — 全屏展示CG图片。</P>
    <P><strong>玩家输入</strong> — 弹出输入框让玩家输入文字。输入的值存入变量。</P>

    <H3>音频</H3>
    <P><strong>背景音乐</strong> — 播放/停止/暂停 BGM。</P>
    <P><strong>音效</strong> — 播放音效文件。</P>

    <H3>逻辑</H3>
    <P><strong>变量赋值</strong> — 给变量设值。支持 <Code>=</Code> <Code>+=</Code> <Code>-=</Code> <Code>*=</Code> <Code>/=</Code>。</P>
    <P><strong>随机数</strong> — 生成指定范围的随机整数，存入变量。</P>

    <H3>其他</H3>
    <P><strong>原始脚本</strong> — 直接插入 PGN 脚本片段（高级用法）。</P>
  </div>;
}

function Flow() {
  return <div>
    <H2>流程规则</H2>
    <P>PaperForge 的流程图遵循严格的规则，右侧「调试与构建」面板会实时检查错误。</P>

    <H3>连线规则</H3>
    <P>🔹 普通节点（对话、旁白、背景…）只能有一个入口、一个出口。这是一条「链条」。</P>
    <P>🔹 选择分支的每个选项出口、条件判断的真/假出口、跳转的出口：<strong>只能连到标签节点</strong>。</P>
    <P>🔹 标签节点可以被多条连线指向（允许多对一汇合）。</P>
    <P>🔹 结束节点后面不能有连线。</P>

    <H3>连接点颜色说明</H3>
    <P>🟢 <strong>实心圆</strong> — 只有出口（如「开始」节点右侧，普通节点右侧）</P>
    <P>⚪ <strong>空心圆</strong> — 只有入口（如「结束」节点左侧，普通节点左侧）</P>
    <P>◎ <strong>同心圆</strong> — 只能连到标签（如选择分支选项、条件判断真/假、跳转）</P>

    <H3>典型流程示例</H3>
    <P>一个最简单的完整流程：</P>
    <P><Code>开始</Code> → <Code>背景</Code> → <Code>对话</Code> → <Code>选择分支</Code></P>
    <P>选择分支的两个选项各自连到不同的<strong>标签</strong>，每个标签后面再连各自的剧情节点，最后都指向 <Code>结束</Code>。</P>

    <Warn>不要让两个不同的普通节点都连到同一个普通节点（多对一汇合）——这是不允许的。</Warn>
  </div>;
}

function Vars() {
  return <div>
    <H2>变量系统</H2>
    <P>PaperForge 使用数值变量来记录游戏状态。变量名必须以字母开头，只能包含字母、数字、下划线。</P>

    <H3>如何定义变量</H3>
    <P>使用「变量赋值」节点：<Code>set score = 0</Code></P>
    <P>使用「随机数」节点：<Code>random dice 1 6</Code></P>
    <P>使用「玩家输入」节点：弹出输入框，玩家输入的值存入变量。</P>

    <H3>如何使用变量</H3>
    <P>📌 <strong>条件判断</strong>：<Code>score &gt;= 10</Code> 或 <Code>$score &gt;= 10</Code>（两种写法都可以）</P>
    <P>📌 <strong>对话/旁白文本</strong>：<Code>你的分数是 $score 分</Code> → 自动替换为实际值</P>
    <P>📌 <strong>变量运算</strong>：<Code>set score += 5</Code>（加5）, <Code>set hp -= 10</Code>（减10）</P>

    <H3>条件表达式</H3>
    <P>支持常见比较和逻辑运算：</P>
    <P><Code>&gt;</Code> 大于, <Code>&lt;</Code> 小于, <Code>&gt;=</Code> 大于等于, <Code>&lt;=</Code> 小于等于, <Code>==</Code> 等于, <Code>!=</Code> 不等于</P>
    <P><Code>&amp;&amp;</Code> 且, <Code>||</Code> 或</P>

    <Tip>变量名对大小写敏感：<Code>Score</Code> 和 <Code>score</Code> 是两个不同的变量。</Tip>
  </div>;
}

function Debug() {
  return <div>
    <H2>调试运行</H2>
    <P>右侧面板「调试与构建」中的「调试」按钮可以<strong>直接运行你的游戏</strong>。</P>

    <H3>如何使用</H3>
    <P>1️⃣ 确保流程图没有错误（红色错误必须修复，黄色警告可以忽略）。</P>
    <P>2️⃣ 点击「调试」按钮。</P>
    <P>3️⃣ 全屏游戏窗口打开。点击画面推进对话。遇到选项时点击按钮选择。</P>
    <P>4️⃣ 游戏结束或点击右上角 x 返回编辑器。</P>

    <H3>校验面板</H3>
    <P>编辑器右侧实时显示流程图中的问题：</P>
    <P>🔴 <strong>红色</strong> — 错误。必须修复才能调试和导出。</P>
    <P>🟡 <strong>黄色</strong> — 警告。建议修复但不阻塞。</P>
    <P>🔵 <strong>蓝色</strong> — 信息。提示性内容。</P>
    <P><strong>点击问题条目</strong> → 画布自动定位到对应节点。</P>

    <H3>脚本编辑</H3>
    <P>脚本区域显示实时生成的 PGN 代码。你可以直接编辑脚本，然后点击「应用到图」将修改反向导入流程图。</P>
    <P>点击「同步脚本」则放弃手动编辑，恢复自动生成。</P>

    <Tip>调试时能看到变量值（右下角半透明面板），帮助排查条件判断问题。</Tip>
  </div>;
}

function Export() {
  return <div>
    <H2>导出与打包 APK</H2>

    <H3>导出游戏文件</H3>
    <P>📄 <strong>.pgn 脚本</strong> — 纯文本脚本文件，可以用任何文本编辑器打开。</P>
    <P>📦 <strong>.zip 整包</strong> — 包含脚本和所有导入的资产（图片、音频等）。</P>

    <H3>导入资产</H3>
    <P>点击右侧「导入资产」选项卡：</P>
    <P>1️⃣ 选择资产类型（背景/立绘/CG/BGM/音效/视频/其他）</P>
    <P>2️⃣ 点击「选择文件」或「从 ZIP 导入资产」</P>
    <P>3️⃣ 导入的资产会出现在资产库中，可以在节点属性中选择使用</P>

    <H3>打包 Android APK</H3>
    <P>PaperForge 使用 Capacitor 将 Web 应用打包为 Android APK。</P>
    <P>📱 构建命令（在项目根目录）：</P>
    <Code>npx vite build &amp;&amp; npx cap sync android</Code>
    <P>然后在 Android Studio 中打开 <Code>android/</Code> 目录，Build → Build Bundle(s)/APK(s) → Build APK(s)。</P>
    <P>或者用命令行：</P>
    <Code>cd android &amp;&amp; .\gradlew assembleDebug</Code>

    <Tip>第一次构建 APK 需要安装 Java 17+ 和 Android SDK。输出文件在 <Code>android/app/build/outputs/apk/debug/</Code>。</Tip>
  </div>;
}

function PGNRef() {
  return <div>
    <H2>PGN 语法参考</H2>
    <P>PGN（PaperGraphicNovel）是 PaperForge 的脚本语言。每一行是一条命令。</P>

    <H3>注释</H3>
    <Code># 这是注释，会被忽略</Code>

    <H3>标签</H3>
    <Code>start:</Code>
    <P>以冒号结尾的行是标签。标签是跳转目标，流程控制节点通过标签名跳转。</P>

    <H3>对话</H3>
    <Code>say "你好，世界！" name=小明 speed=60 color=#60a5fa</Code>
    <P><Code>name=</Code> 说话人（可选）, <Code>speed</Code> 打字速度（可选）, <Code>color</Code> 名字颜色（可选）。</P>

    <H3>旁白</H3>
    <Code>narrate "这是一个普通的夜晚。" speed=50</Code>

    <H3>背景</H3>
    <Code>bg archive/bg/castle.jpg fade=1000</Code>
    <P><Code>fade=</Code> 渐变时长（毫秒，可选）。</P>

    <H3>选择分支</H3>
    <Code>choose 2 good_end:好结局 bad_end:坏结局</Code>
    <P><Code>2</Code> 是选项数量，后面每个选项格式为 <Code>标签名:选项文本</Code>。</P>

    <H3>条件判断</H3>
    <Code>if score &gt;= 10 good_end bad_end</Code>
    <P>如果条件成立跳转到第一个标签，否则跳转到第二个标签。</P>

    <H3>跳转</H3>
    <Code>jump start</Code>
    <P>无条件跳转到指定标签。</P>

    <H3>变量赋值</H3>
    <Code>set score = 0</Code>
    <Code>set score += 5</Code>
    <P>支持 <Code>=</Code>（赋值）, <Code>+=</Code>, <Code>-=</Code>, <Code>*=</Code>, <Code>/=</Code>。</P>

    <H3>随机数</H3>
    <Code>random dice 1 6</Code>
    <P>生成 1~6 的随机整数，存入 <Code>dice</Code> 变量。</P>

    <H3>玩家输入</H3>
    <Code>input "请输入你的名字" name</Code>
    <P>弹出输入框，玩家输入的内容存入 <Code>name</Code> 变量。</P>

    <H3>记录结局</H3>
    <Code>endname "好结局"</Code>
    <P>记录结局名称，<strong>不停止游戏</strong>，继续执行后续命令。</P>

    <H3>结束</H3>
    <Code>end</Code>
    <P>游戏结束。</P>

    <H3>立绘</H3>
    <Code>char show 小明 archive/char/xiaoming.png at=center</Code>
    <Code>char hide 小明</Code>
    <P><Code>at=</Code> 位置：left/center/right。</P>

    <H3>音乐</H3>
    <Code>bgm play archive/bgm/theme.mp3 fadein=2000</Code>
    <Code>bgm stop fadeout=1000</Code>

    <H3>音效</H3>
    <Code>sfx archive/sfx/click.mp3</Code>

    <H3>展示CG</H3>
    <Code>show archive/cg/event.png name=事件CG</Code>
  </div>;
}

/* ========== 样式 ========== */

const S = {
  overlay: { position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties,
  panel: { width: '95vw', height: '90vh', maxWidth: 960, maxHeight: 750, background: '#12121f', borderRadius: 16, display: 'flex', overflow: 'hidden', boxShadow: '0 16px 48px rgba(0,0,0,0.6)', border: '1px solid #1e1e3a' } as React.CSSProperties,
  sidebar: { width: 160, flexShrink: 0, background: '#0a0a16', borderRight: '1px solid #1e1e3a', display: 'flex', flexDirection: 'column', padding: '12px 0' } as React.CSSProperties,
  sideTitle: { fontSize: 13, fontWeight: 700, color: '#ccc', padding: '0 16px 12px', borderBottom: '1px solid #1e1e3a', marginBottom: 8 } as React.CSSProperties,
  navItem: { padding: '8px 16px', fontSize: 12, color: '#888', cursor: 'pointer', transition: 'color .1s', borderLeft: '2px solid transparent' } as React.CSSProperties,
  navActive: { color: '#a3e635', borderLeftColor: '#a3e635', background: 'rgba(163,230,53,0.04)' } as React.CSSProperties,
  closeBtn: { margin: 'auto 12px 8px', padding: '6px 0', background: 'rgba(255,255,255,0.06)', border: '1px solid #2e2e4a', borderRadius: 6, color: '#aaa', cursor: 'pointer', fontSize: 11, textAlign: 'center' as const },
  content: { flex: 1, overflowY: 'auto', padding: '24px 32px', lineHeight: 1.7 } as React.CSSProperties,

  h2: { fontSize: 20, color: '#e0e0e0', fontWeight: 700, marginBottom: 16, marginTop: 0, borderBottom: '1px solid #1e1e3a', paddingBottom: 10 } as React.CSSProperties,
  h3: { fontSize: 15, color: '#ccc', fontWeight: 600, marginTop: 24, marginBottom: 8 } as React.CSSProperties,
  p: { fontSize: 13, color: '#aaa', margin: '6px 0', lineHeight: 1.75 } as React.CSSProperties,
  code: { background: '#1a1a2e', color: '#55cc88', padding: '1px 6px', borderRadius: 3, fontSize: 12, fontFamily: 'Consolas,monospace' } as React.CSSProperties,
  tip: { margin: '12px 0', padding: '10px 14px', background: 'rgba(96,165,250,0.06)', borderLeft: '3px solid #60a5fa', borderRadius: 6, fontSize: 12, color: '#aaa' } as React.CSSProperties,
  warn: { margin: '12px 0', padding: '10px 14px', background: 'rgba(245,158,11,0.06)', borderLeft: '3px solid #f59e0b', borderRadius: 6, fontSize: 12, color: '#aaa' } as React.CSSProperties,
};
