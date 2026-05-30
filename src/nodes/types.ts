// ========================================
// PaperForge — 节点类型 v2
// ========================================

export type NodeData =
  | { type: 'entry' }
  | { type: 'say'; text: string; name?: string; speed?: number; color?: string; voice?: string }
  | { type: 'narrate'; text: string; speed?: number; color?: string }
  | { type: 'choice'; options: { label: string; text: string }[] }
  | { type: 'if'; condition: string }
  | { type: 'jump' }
  | { type: 'set'; variable: string; operator: '='|'+='|'-='|'*='|'/='; value: number }
  | { type: 'random'; variable: string; min: number; max: number }
  | { type: 'input'; prompt: string; variable: string }
  | { type: 'bg'; image: string; fade?: number }
  | { type: 'char'; action: 'show'|'hide'|'move'; name: string; image?: string; at?: string; scale?: number; vpos?: string; to?: string; layer?: number }
  | { type: 'bgm'; action: 'play'|'stop'|'pause'|'resume'; file?: string; fadein?: number; fadeout?: number }
  | { type: 'sfx'; file: string }
  | { type: 'show'; file: string; cgName?: string }
  | { type: 'endname'; name: string }
  | { type: 'end'; nextChapter?: string }
  | { type: 'label'; name: string }
  | { type: 'raw'; script: string };

// 资产分类
export type AssetCategory = 'bg' | 'char' | 'cg' | 'bgm' | 'sfx' | 'video' | 'voice' | 'font' | 'other';
export const ASSET_CATS: { key: AssetCategory; label: string }[] = [
  { key: 'bg', label: '背景' }, { key: 'char', label: '立绘' }, { key: 'cg', label: 'CG' },
  { key: 'bgm', label: 'BGM' }, { key: 'sfx', label: '音效' }, { key: 'voice', label: '配音' }, { key: 'video', label: '视频' }, { key: 'font', label: '字体' }, { key: 'other', label: '其他' },
];
export interface ImportedAsset { name: string; dataUrl: string; blob: Blob; category: AssetCategory; }

export const NODE_DEFS: { type: string; label: string; cat: string; color: string; desc: string }[] = [
  { type:'entry',    label:'开始',     cat:'流程', color:'#4ade80', desc:'游戏入口，每个流程图必须有一个' },
  { type:'label',    label:'标签',     cat:'流程', color:'#a3e635', desc:'跳转目标——被 choice/if/jump 指向' },
  { type:'jump',     label:'跳转',     cat:'流程', color:'#8b5cf6', desc:'跳转到连线目标节点' },
  { type:'choice',   label:'选择分支', cat:'流程', color:'#f59e0b', desc:'显示选项，每条线连到对应分支' },
  { type:'if',       label:'条件判断', cat:'流程', color:'#6366f1', desc:'条件成立→真出口，否则→假出口' },
  { type:'end',      label:'结束',     cat:'流程', color:'#ef4444', desc:'结束游戏返回标题' },
  { type:'endname',  label:'记录结局', cat:'流程', color:'#ec4899', desc:'记录结局名，继续执行' },
  { type:'say',      label:'对话',     cat:'演出', color:'#3b82f6', desc:'显示角色对话（打字机效果）' },
  { type:'narrate',  label:'旁白',     cat:'演出', color:'#94a3b8', desc:'显示叙述文字（无说话人）' },
  { type:'bg',       label:'背景',     cat:'演出', color:'#10b981', desc:'切换背景图片' },
  { type:'char',     label:'立绘',     cat:'演出', color:'#ec4899', desc:'显示/隐藏/移动角色立绘' },
  { type:'show',     label:'展示CG',   cat:'演出', color:'#a855f7', desc:'全屏展示CG图片' },
  { type:'input',    label:'玩家输入', cat:'演出', color:'#6366f1', desc:'弹出输入框获取玩家文本' },
  { type:'bgm',      label:'背景音乐', cat:'音频', color:'#f97316', desc:'播放/停止/暂停背景音乐' },
  { type:'sfx',      label:'音效',     cat:'音频', color:'#eab308', desc:'播放音效文件' },
  { type:'set',      label:'变量赋值', cat:'逻辑', color:'#06b6d4', desc:'设置或运算变量' },
  { type:'random',   label:'随机数',   cat:'逻辑', color:'#14b8a6', desc:'生成指定范围的随机整数' },
  { type:'raw',      label:'原始脚本', cat:'其他', color:'#64748b', desc:'直接插入 PGN 脚本片段' },
];
export const CATS = ['流程','演出','音频','逻辑','其他'] as const;
