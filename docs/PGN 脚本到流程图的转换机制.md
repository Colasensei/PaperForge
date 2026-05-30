# PGN 脚本到流程图的转换机制

> PaperForge 纸页工坊 — 一种基于标签延迟绑定的线性脚本到有向图转换方法

---

## 摘要

PGN（PaperGraphic Novel）是一种面向视觉小说的线性脚本语言，其核心控制流依赖标签定义（`LABEL:`）和跳转指令（`jump`/`if`/`choose`）。PaperForge 需要将这种基于**标签跳转**的控制流转换为 ReactFlow 的**节点-边有向图**表示。本文阐述该转换的核心挑战与实现方案——一种**单遍扫描 + 标签延迟绑定（Label Lazy Binding）** 的算法。

---

## 1. 问题定义

### 1.1 输入

一段 PGN 脚本，每行一条指令，示例：

```pgn
START:
    say "你好"
    choose 2 A:选A B:选B
A:
    jump END
B:
    narrate "选了B"
END:
    end
```

### 1.2 输出

一组 ReactFlow `Node[]` 和 `Edge[]`，构成有向图：

```
entry → label(START) → say → choose
                              ↙     ↘
                      label(A)     label(B)
                        ↓             ↓
                      jump          narrate
                        ↓             ↓
                      label(END)  ← — —
                        ↓
                      end
```

### 1.3 核心难点

脚本语言和图表示之间存在两个根本性差异：

| 维度       | PGN 脚本      | 流程图                  |
| -------- | ----------- | -------------------- |
| **控制流**  | 隐式顺序执行（按行号） | 显式有向边（source→target） |
| **跳转目标** | 符号名称（标签名）   | 节点 ID（UUID）          |

这意味着转换必须解决两个问题：

1. **隐式顺序 → 显式连线**：每一行指令执行完后，下一个执行哪一行？脚本中靠行号顺序，但流程图中必须有一条边指明后继节点。
2. **符号引用 → 指针引用**：`jump LABEL` 引用的是名为 `LABEL` 的标签，但在创建 `jump` 节点的时刻，`LABEL` 对应的图节点可能还不存在（前向引用）。

---

## 2. 传统方案与不足

### 2.1 两遍扫描法

第一遍解析所有行，创建节点并收集标签名→节点ID映射；第二遍遍历所有跳转指令，查表建立边。

**缺陷**：

- 跳转指令的连线和标签节点在不同遍中处理，`if`/`jump` 节点的 true/false 标签需要重新解析脚本 → 信息重复
- 难以处理 `choose` 的选项标签（需要同时解析多选项）
- 代码耦合度高，两遍之间通过共享的 `labelMap` 通信，修改易出错

### 1.2 后处理修正法

第一遍创建节点和顺序边，第二遍根据标签映射修正连线。

**缺陷**：

- 需要删除默认顺序边再重新添加分支边，操作繁琐
- `if` 条件存的是原始字符串，第二遍要重新正则匹配提取 true/false 标签名 → 如果正则不同步更新就出错（正是之前踩的坑）

---

## 3. 本方案：单遍扫描 + 标签延迟绑定（Label Lazy Binding）

### 3.1 核心思想

> **遇到标签引用时立即尝试连接；如果目标还不存在，存入待定队列；目标一旦创建，立即从待定队列中取出连接。**

这本质是一种**前瞻lookahead与回调callback**的组合。

### 3.2 数据结构

```typescript
// 标签名 → 节点ID 映射
labelMap: Map<string, string>

// 待定连线列表
pendingEdges: {
  sourceNodeId: string;  // 源节点（如 if/jump）
  handle: string;        // 端口名（'true'/'false'/'default'/'opt_0'...）
  labelName: string;     // 引用的标签名
}[]
```

### 3.3 算法

```
for each line in script:
  if line 是标签:
    check 重复 → error
    create label node
    register in labelMap (name → id)
    add sequential edge from prevNode to this label
    resolvePending(name)    ← 关键：检查待定队列

  else if line 是 if:
    create if node
    add sequential edge from prevNode to this if
    connectToLabel(id, 'true', trueLabel)
    if (falseLabel) connectToLabel(id, 'false', falseLabel)

  else if line 是 jump:
    create jump node
    add sequential edge
    connectToLabel(id, 'default', labelName)

  else if line 是 choose:
    create choose node
    add sequential edge
    // 选项连线在第二遍简单处理

  else: // say / narrate / bg / char ...
    create node
    add sequential edge from prevNode to this node
    update prevNode
```

其中两个核心函数：

```typescript
function connectToLabel(sourceId, handle, labelName):
  if labelName exists in labelMap:
    create edge immediately
  else:
    save to pendingEdges

function resolvePending(labelName):
  for each pending edge referencing labelName:
    create edge
    remove from pendingEdges
```

### 3.4 算法流程图

```
解析 start
  │
  ├─► 读一行脚本
  │     │
  │     ├── 注释/空行 ──► 跳过
  │     │
  │     ├── 标签 (LABEL:) ──► 创建标签节点
  │     │                      ├── 注册到 labelMap
  │     │                      ├── 连顺序边 (prev→label)
  │     │                      ├── resolvePending(name)  ← 绑定额外的入边
  │     │                      └── 更新 prev = label
  │     │
  │     ├── 命令 (say/narrate/...) ──► 创建节点
  │     │                              ├── 连顺序边
  │     │                              └── 更新 prev
  │     │
  │     ├── if ──► 创建 if 节点
  │     │          ├── 连顺序边
  │     │          ├── connectToLabel(id, 'true', 真标签)  ← 立即尝试
  │     │          └── connectToLabel(id, 'false', 假标签) ← 可能暂存
  │     │
  │     ├── jump ──► 创建 jump 节点
  │     │            ├── 连顺序边
  │     │            └── connectToLabel(id, 'default', 标签)
  │     │
  │     └── choose ──► 创建 choose 节点
  │                     ├── 连顺序边
  │                     └── 解析选项标签（第二遍处理）
  │
  └───► 所有行处理完毕
         │
         ├── 第二遍：处理 choose 选项到标签的连线
         │
         └── 检查 pendingEdges 是否为空
              ├── 空 → OK
              └── 非空 → 输出「标签被引用但未定义」错误
```

---

## 4. 关键细节

### 4.1 顺序边的意义

每条脚本行被解析后，都会有一条从**上一个节点**到**当前节点**的顺序边。这条边代表了「不出意外的话，下一条执行谁」。对于普通节点（say/narrate/set等），这就是唯一的出边。对于分支节点（if/jump/choose），这条边被分支边**覆盖**——实际上分支节点有两种出边：

- **顺序边**（从上一个节点连过来，无 sourceHandle）
- **分支边**（if 的 'true'/'false'、jump 的 'default'、choose 的 'opt_0'/'opt_1'...）

### 4.2 标签的双重角色

一个标签节点在图中扮演两种角色：

1. **顺序执行的目标**——上一个节点通过顺序边到达它
2. **跳转的目标**——其他位置的 `jump`/`if`/`choose` 通过分支边到达它

因此标签节点通常有**多条入边**：一条来自顺序流，多条来自各个跳转点。这正是「多对一」的合法性基础。

### 4.3 延迟绑定的正确性证明

**断言**：对于任意 PGN 脚本，所有标签引用最终都能被解析，当且仅当脚本中没有悬空的标签引用。

**证明概要**：

- 每次 `connectToLabel()` 调用要么立即创建边（目标已存在），要么存入待定队列
- 每次创建标签节点时都会调用 `resolvePending()`，遍历整个待定队列
- 如果脚本结束时待定队列非空，说明存在标签被引用但未在任何地方定义
- 反之，如果所有被引用的标签都在脚本中某处定义了，那么该标签的 `resolvePending()` 一定会被调用，且所有引用它的待定项都会被解析

这保证了解析的完备性：**前向引用（forward reference）和反向引用（backward reference）无差别处理**。

---

## 5. 与替代方案的比较

| 维度     | 两遍扫描     | 后处理修正     | **本方案（延迟绑定）**                      |
| ------ | -------- | --------- | ---------------------------------- |
| 代码复杂度  | 中等       | 低         | 低                                  |
| 处理前向引用 | ✅ 自然支持   | ✅ 自然支持    | ✅ 自然支持                             |
| 正则耦合   | 高（两遍需同步） | 高         | **低**（解析即绑定）                       |
| 多余边删除  | 否        | 是（需删除顺序边） | **否**（分支边直接创建，无多余边）                |
| 错误报告   | 标签重复/缺失  | 同上 + 连线状态 | 同上 + **更精确的待定标签追踪**                |
| 扩展性    | 中        | 低         | **高**（新增分支命令只需调用 `connectToLabel`） |

---

## 6. 结论

标签延迟绑定方法以 `O(n)` 时间复杂度和 `O(m)` 空间复杂度（n = 行数，m = 待定边数）完成 PGN 脚本到流程图的转换。其核心优势在于：

1. **正则信息不丢失**——条件表达式只解析一次，不反复匹配
2. **前向引用透明**——引用还未出现的标签也能正确处理
3. **错误定位精确**——明确知道哪个标签被引用但未定义
4. **代码扩展友好**——新增分支命令只需一行 `connectToLabel()` 调用

这套方案目前已稳定处理含 664 行、7 个结局、15 个分支点的真实游戏脚本。
