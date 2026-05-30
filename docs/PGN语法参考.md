# PGN 语法参考手册

> PaperForge 纸页工坊 — PaperGraphic Novel 脚本语言
> 版本：v2.0 | 适配 PaperForge 流程图编辑器 + 代码编辑器

---

## 1. 概述

PGN（PaperGraphic Novel）是一种为视觉小说设计的简洁脚本语言。每条命令占一行，以标签驱动流程控制。

### 注释

```pgn
# 这是注释（井号风格）
// 这也是注释（双斜杠风格）
```

### 标签

```pgn
START:
chapter2:
GOOD_ENDING:
```

---

## 2. 命令参考

### 2.1 `say` — 对话

```
say "文本" [name=角色名] [speed] [color] [voice=配音文件]
```

| 参数 | 必需 | 说明 |
|------|------|------|
| `"文本"` | 是 | 对话内容，双引号包裹 |
| `name=角色` | 否 | 说话者名字 |
| `speed` | 否 | 显示速度（数字，字/秒） |
| `color` | 否 | 颜色（`#RRGGBB`） |
| `voice=文件` | 否 | 配音音频文件（存于 archive/voice/） |

```pgn
say "你好，世界！"
say "吃了吗？" name=小明
say "快跑！" name=小李 0.2 #ff4444
say "原来如此……" voice=voice/探索01.wav
```

### 2.2 `narrate` — 旁白

```
narrate "文本" [speed] [color]
```

```pgn
narrate "这是一个宁静的早晨。"
narrate "突然——" 0.1 #ff0000
```

### 2.3 `bg` — 背景切换

```
bg 文件名 [fade=毫秒]
```

```pgn
bg classroom.jpg
bg rooftop_night.jpg fade=2000
```

### 2.4 `char` — 角色立绘

```
char show|hide|move 角色名 [文件名] [at=left|center|right] [scale=倍数] [vpos=上|中|下]
```

| 操作 | 说明 |
|------|------|
| `show` | 显示立绘 |
| `hide` | 隐藏立绘 |
| `move` | 移动立绘位置 |

| 参数 | 必需 | 默认值 | 说明 |
|------|------|--------|------|
| `at=` | 否 | `center` | 水平位置：`left` / `center` / `right` |
| `scale=` | 否 | `3.0` | 显示缩放比例（0.5~5.0） |
| `vpos=` | 否 | `下` | 垂直对齐：`上`（顶部对齐）/ `中`（居中）/ `下`（底部对齐，让头部处于画面中部） |
| `layer=` | 否 | `1` | 显示层级，数字越大越靠前 |

```pgn
char show 夏小糖
char show 小明 xiaoming_angry.png at=left scale=2.5 vpos=下
char show 苏幼晴 /char/avatar.png at=center scale=3.0 vpos=下
char hide 夏小糖
char move 小明 to=right
```
```

### 2.5 `choose` — 选择分支

```
choose 选项数 标签:文本 [标签2:文本2 ...]
```

```pgn
choose 2 YES:接受邀请 NO:婉拒

YES:
    say "好的，一起去！" name=李默然
    jump AFTER_CHOICE
NO:
    say "抱歉，今天有事。" name=李默然
    jump AFTER_CHOICE
AFTER_CHOICE:
    narrate "你做出了选择。"
```

### 2.6 `if` — 条件跳转

```
if (条件) 真标签 [假标签]
```

条件必须用 `()` 括起来，支持复合逻辑：

```pgn
if (score >= 80) GOOD_END
if (hp <= 0) GAME_OVER SAFE
if (a > 10 && b < 5) SPECIAL
if (affinity >= 180 && confession_choice == 2) GOOD_ENDING NORMAL_ENDING
```

当条件为真时跳转到第一个标签，为假时跳转到第二个标签（可选）。

### 2.7 `jump` — 无条件跳转

```
jump 标签名
```

```pgn
jump CHAPTER_2
```

### 2.8 `set` — 变量赋值

```
set 变量名 运算符 值
```

| 运算符 | 说明 |
|--------|------|
| `=` | 赋值 |
| `+=` | 加法 |
| `-=` | 减法 |
| `*=` | 乘法 |
| `/=` | 除法 |

变量名必须以英文字母开头，只含字母、数字、下划线。

```pgn
set score = 0
set affinity += 10
set hp -= 5
set multiplier *= 2
```

### 2.9 `random` — 随机数

```
random 变量名 最小值 最大值
```

```pgn
random dice 1 6
random luck 0 100
```

最小值必须 ≤ 最大值。

### 2.10 `input` — 玩家输入

```
input "提示文本" 变量名
```

```pgn
input "请输入你的名字：" player_name
say "你好，${player_name}！" name=系统
```

### 2.11 `show` — 展示 CG

```
show 文件名 [name=CG名]
```

```pgn
show cg_wedding.jpg
show ending_cg.png name=完美结局
```

### 2.12 `bgm` — 背景音乐

```
bgm 操作 [文件名]
```

| 操作 | 说明 |
|------|------|
| `play` | 播放（需文件名） |
| `stop` | 停止 |
| `pause` | 暂停 |
| `resume` | 继续（需文件名） |

```pgn
bgm play bgm_peaceful.mp3
bgm stop
bgm play bgm_battle.mp3
```

### 2.13 `sfx` — 音效

```
sfx 文件名
```

```pgn
sfx door_open.wav
sfx explosion.wav
```

### 2.14 `endname` — 结局名称

```
endname "结局名"
```

在游戏结束前记录结局名称。

```pgn
endname "完美结局"
end
```

### 2.15 `end` — 结束游戏

```
end
```

标记游戏结束。不接受任何参数。

### 2.16 `CHAP` — 跳转章节

```
CHAP 章节名
```

在可视化流程图中，为结束节点勾选「跳转到章节」并选择目标章节后，导出时自动生成此命令。

```pgn
endname "完美结局"
end

CHAP 第二章
```

```pgn
endname "普通结局"
narrate "游戏到此结束。感谢游玩！"
end
```

---

## 3. 完整示例

```pgn
// 游戏：雨夜来访
// 作者：ColaSensei

START:
    bg street_rain.jpg fade=1000
    narrate "雨下得很大。"
    char show 陌生人 at=center
    say "请问……能借一把伞吗？" name=陌生人

    choose 2 LEND:借给她 REFUSE:拒绝

LEND:
    say "当然可以。" name=主角
    set kindness += 20
    jump NIGHT_END

REFUSE:
    say "抱歉，我自己也只有一把。" name=主角
    set kindness -= 10
    jump NIGHT_END

NIGHT_END:
    narrate "雨还在下。"
    endname "雨夜"
    end
```
