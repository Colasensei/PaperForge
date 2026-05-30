// ========================================
// GameDebugger — PGN 游戏调试运行器
// ========================================

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  script: string;
  chapterScripts?: Record<string, string>; // 章节名 → PGN 脚本
  assets: { name: string; dataUrl: string; category: string }[];
  meta: Record<string, string>;
}

// ===== 游戏状态 =====
interface GameState {
  variables: Record<string, number>;
  currentLine: number;
  history: string[];
  dialogText: string;
  dialogName: string;
  bgImage: string;
  charImages: { layer: number; name: string; image: string; at: string; scale: number; vpos: string }[];
  bgmFile: string;
  bgmPlaying: boolean;
  choices: { text: string; targetLine: number }[] | null;
  waitingInput: boolean;
  inputPrompt: string;
  inputVariable: string;
  cgImage: string;
  cgName: string;
  endingName: string;
  elapsed: number;
  chapterName: string;
}

type Tab = 'dashboard' | 'terminal';
type LogEntry = { time: string; type: 'info' | 'warn' | 'error' | 'cmd'; msg: string };

const createInitialState = (): GameState => ({
  variables: {}, currentLine: 0, history: [],
  dialogText: '', dialogName: '', bgImage: '', charImages: [],
  bgmFile: '', bgmPlaying: false, choices: null, waitingInput: false,
  inputPrompt: '', inputVariable: '', cgImage: '', cgName: '', endingName: '',
  elapsed: 0, chapterName: '主线',
});

// ===== 保存系统（多槽位 + 章节信息） =====
const SAVE_PREFIX = 'pf_save_';
const SAVE_LIST_KEY = 'pf_save_list';
const saveGame = (slot: number, state: GameState) => {
  sessionStorage.setItem(SAVE_PREFIX + slot, JSON.stringify(state));
  const list = JSON.parse(sessionStorage.getItem(SAVE_LIST_KEY) || '[]');
  const entry = { slot, label: `存档 ${slot}`, time: new Date().toLocaleString(), chapter: state.chapterName };
  const newList = [...list.filter((s: any) => s.slot !== slot), entry];
  sessionStorage.setItem(SAVE_LIST_KEY, JSON.stringify(newList));
};
const loadGame = (slot: number): GameState | null => {
  try { const d = sessionStorage.getItem(SAVE_PREFIX + slot); return d ? JSON.parse(d) : null; } catch { return null; }
};

// ===== 默认布局（v2：左对齐主界面 + 浅色游戏 UI + 毛玻璃） =====
const getDefaultLayout = () => [
  { id:'bg_main', type:'bg', screen:'main', visible:true, props:{src:'',color:'#1a1a2e'} },
  { id:'logo', type:'logo', screen:'main', visible:true, props:{src:''} },
  { id:'title', type:'title', screen:'main', visible:true, props:{text:'游戏标题',color:'#ffffff',size:'22'} },
  { id:'btn_start', type:'btn', btnAction:'start', screen:'main', visible:true, props:{text:'开始游戏',color:'#ffffff',bg:'rgba(0,120,212,0.5)'} },
  { id:'btn_load', type:'btn', btnAction:'load', screen:'main', visible:true, props:{text:'读取存档',color:'#cccccc',bg:'rgba(51,51,51,0.45)'} },
  { id:'btn_settings_m', type:'btn', btnAction:'settings', screen:'main', visible:true, props:{text:'游戏设置',color:'#cccccc',bg:'rgba(51,51,51,0.45)'} },
  { id:'dialog', type:'dialog_box', screen:'game', visible:true, props:{color:'#1a1a2e',bg:'rgba(255,255,255,0.72)',opacity:'0.9',glass:'1'} },
  { id:'btn_auto', type:'btn_auto', screen:'game', visible:true, props:{text:'自动',color:'#1a1a2e',bg:'rgba(255,255,255,0.55)',opacity:'0.85',glass:'1'} },
  { id:'btn_save_g', type:'btn_save', screen:'game', visible:true, props:{text:'存档',color:'#1a1a2e',bg:'rgba(255,255,255,0.55)',opacity:'0.85',glass:'1'} },
  { id:'btn_history', type:'btn_history', screen:'game', visible:true, props:{text:'历史',color:'#1a1a2e',bg:'rgba(255,255,255,0.55)',opacity:'0.85',glass:'1'} },
  { id:'btn_settings_g', type:'btn_settings', screen:'game', visible:true, props:{text:'⚙',color:'#1a1a2e',bg:'rgba(255,255,255,0.55)',opacity:'0.85',glass:'1'} },
  { id:'btn_menu', type:'btn_menu', screen:'game', visible:true, props:{text:'☰',color:'#1a1a2e',bg:'rgba(255,255,255,0.55)',opacity:'0.85',glass:'1'} },
  { id:'bgm_main', type:'bgm', screen:'main', visible:true, props:{src:''} },
];

const loadLayout = () => {
  try {
    const raw = localStorage.getItem('pf_ui_layout');
    const saved = raw ? JSON.parse(raw) : null;
    const defaults = getDefaultLayout();
    if (!saved || !Array.isArray(saved)) return defaults;
    return defaults.map(d => {
      const s = saved.find((x: any) => x.id === d.id);
      const bg = s?.props?.bg || d.props.bg;
      return {
        ...d,
        props: {
          ...d.props,
          src: s?.props?.src ?? d.props.src ?? '',
          text: s?.props?.text ?? d.props.text ?? '',
          color: s?.props?.color ?? d.props.color ?? '',
          size: s?.props?.size ?? d.props.size ?? '',
          bg: bg?.startsWith('#') ? `rgba(${parseInt(bg.slice(1,3),16)},${parseInt(bg.slice(3,5),16)},${parseInt(bg.slice(5,7),16)},0.45)` : bg,
          glass: s?.props?.glass ?? d.props.glass ?? '1',
          opacity: s?.props?.opacity ?? d.props.opacity ?? '0.85',
        }
      };
    });
  } catch { return getDefaultLayout(); }
};

export const GameDebugger: React.FC<Props> = ({ open, onClose, script, chapterScripts, assets, meta }) => {
  // 运行时脚本（支持 CHAP 章节跳转）
  const [gameScript, setGameScript] = useState(script);
  const [currentChapterName, setCurrentChapterName] = useState('主线');
  useEffect(() => { setGameScript(script); setCurrentChapterName('主线'); }, [script]);
  const lines = useMemo(() => gameScript.split('\n'), [gameScript]);
  const [state, setState] = useState<GameState>(createInitialState);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [debugOpen, setDebugOpen] = useState(false);
  const [saves, setSaves] = useState<{ slot: number; label: string; time: string; chapter?: string }[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(SAVE_LIST_KEY) || '[]'); } catch { return []; }
  });
  const [uiLayout, setUiLayout] = useState<any[]>(getDefaultLayout);
  // 每次打开调试器时重新读取布局并重置脚本
  useEffect(() => {
    if (!open) return;
    setUiLayout(loadLayout());
    setGameScript(script);
    setInMenu(true);
    setState(createInitialState());
    setShowText(false); setTypedText(''); setTyping(false);
    typingRef.current = false;
    setErrorCount(0); setLogs([]); setOverlay(null);
  }, [open]);
  const [typing, setTyping] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [showText, setShowText] = useState(false);
  const [inMenu, setInMenu] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [errorCount, setErrorCount] = useState(0);
  const [autoMode, setAutoMode] = useState(false);
  const [overlay, setOverlay] = useState<string | null>(null); // 'save'|'history'|'settings'|'pause'
  const [bgOpacity, setBgOpacity] = useState(1);
  const [endnameToast, setEndnameToast] = useState('');
  // endname 提示 2 秒后自动消失
  useEffect(() => {
    if (!endnameToast) return;
    const t = setTimeout(() => setEndnameToast(''), 2500);
    return () => clearTimeout(t);
  }, [endnameToast]);
  const [textSpeed, setTextSpeed] = useState(() => Number(localStorage.getItem('pf_text_speed') || 5)); // 1-10
  const [gameFont, setGameFont] = useState(() => localStorage.getItem('pf_game_font') || '__default__');
  // 每次打开调试器时重新读取字体设置
  useEffect(() => { setGameFont(localStorage.getItem('pf_game_font') || '__default__'); }, [open]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const typeTimer = useRef<ReturnType<typeof setTimeout>>();
  const autoTimer = useRef<ReturnType<typeof setTimeout>>();
  const [bgColor, setBgColor] = useState('#1a1a2e');
  const [terminalInput, setTerminalInput] = useState('');
  const terminalRef = useRef<HTMLDivElement>(null);

  const addLog = useCallback((type: LogEntry['type'], msg: string) => {
    const time = new Date().toLocaleTimeString();
    setLogs(p => [...p, { time, type, msg }]);
    if (type === 'error') setErrorCount(c => c + 1);
  }, []);

  // 解析 PGN 标签行 → 行号映射
  const labelMap = useMemo(() => {
    const m: Record<string, number> = {};
    lines.forEach((l, i) => { const mt = l.match(/^(\w[\w.]*):\s*$/); if (mt) m[mt[1]] = i; });
    return m;
  }, [lines]);

  // 字体资产（按文件名扩展名匹配，不依赖 category）
  const fontAssets = useMemo(() => assets.filter(a => /\.(ttf|otf|woff2?)$/i.test(a.name)), [assets]);
  const resolvedFont = gameFont === '__default__' ? '' : gameFont;

  // 加载字体
  useEffect(() => {
    if (!resolvedFont) return;
    const fa = fontAssets.find(f => f.name === resolvedFont);
    if (!fa) return;
    const family = 'pf_game_font_' + fa.name.replace(/[^a-zA-Z0-9]/g, '_');
    const existing = document.querySelector(`style[data-font="${family}"]`);
    if (existing) return;
    const style = document.createElement('style');
    style.setAttribute('data-font', family);
    style.textContent = `@font-face{font-family:"${family}";src:url(${fa.dataUrl});font-display:swap}`;
    document.head.appendChild(style);
  }, [resolvedFont, fontAssets]);

  // 主界面 BGM（关闭调试器或进入游戏时停止）
  const menuBgmRef = useRef<HTMLAudioElement | null>(null);
  const stopMenuBgm = () => {
    if (menuBgmRef.current) {
      menuBgmRef.current.pause();
      menuBgmRef.current.currentTime = 0;
      menuBgmRef.current = null;
    }
  };
  useEffect(() => {
    if (!open) { stopMenuBgm(); return; }
    const bgmCtrl = uiLayout.find((c: any) => c.id === 'bgm_main');
    const src = bgmCtrl?.props?.src;
    if (inMenu && src) {
      const a = assets.find(x => x.name === src);
      const url = a?.dataUrl || `/资产/bgm/${src}`;
      // 也尝试 voice 目录
      const urlVoice = a?.dataUrl || `/资产/voice/${src}`;
      if (!menuBgmRef.current) {
        menuBgmRef.current = new Audio(url);
        menuBgmRef.current.loop = true;
        menuBgmRef.current.volume = 0.5;
        menuBgmRef.current.play().catch(() => {
          // 如果 bgm 目录找不到，尝试 voice 目录
          if (menuBgmRef.current) {
            menuBgmRef.current.src = urlVoice;
            menuBgmRef.current.play().catch(() => {});
          }
        });
      }
    } else if (!inMenu && menuBgmRef.current) {
      stopMenuBgm();
    }
    return () => { stopMenuBgm(); };
  }, [inMenu, uiLayout, assets, open]);

  // 背景淡入效果
  useEffect(() => {
    setBgOpacity(0);
    const t = setTimeout(() => setBgOpacity(1), 50);
    return () => clearTimeout(t);
  }, [state.bgImage]);

  // 计算游戏字体
  const gameFontFamily = resolvedFont ? `"pf_game_font_${resolvedFont.replace(/[^a-zA-Z0-9]/g, '_')}", sans-serif` : 'inherit';

  // 游戏内 BGM 播放（回到主界面或关闭调试器时停止）
  const gameBgmRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!open || inMenu) { 
      if (gameBgmRef.current) { gameBgmRef.current.pause(); gameBgmRef.current = null; }
      return;
    }
    if (state.bgmPlaying && state.bgmFile) {
      let url = '';
      if (state.bgmFile.startsWith('/')) url = state.bgmFile;
      else if (state.bgmFile.startsWith('data:')) url = state.bgmFile;
      else {
        const a = assets.find(x => x.name === state.bgmFile);
        url = a?.dataUrl || `/资产/voice/${state.bgmFile}`;
      }
      if (gameBgmRef.current) {
        if (gameBgmRef.current.src !== new URL(url, window.location.href).href) {
          gameBgmRef.current.pause();
          gameBgmRef.current = null;
        }
      }
      if (!gameBgmRef.current) {
        gameBgmRef.current = new Audio(url);
        gameBgmRef.current.loop = true;
        gameBgmRef.current.volume = 0.5;
        gameBgmRef.current.play().catch(() => {});
      }
    } else {
      if (gameBgmRef.current) {
        gameBgmRef.current.pause();
        gameBgmRef.current = null;
      }
    }
    return () => {
      if (gameBgmRef.current) { gameBgmRef.current.pause(); gameBgmRef.current = null; }
    };
  }, [state.bgmPlaying, state.bgmFile, assets, open, inMenu]);

  // 打字机动画（使用 textSpeedRef 获取实时速度）
  const textSpeedRef = useRef(textSpeed);
  textSpeedRef.current = textSpeed;
  const startTyping = useCallback((text: string, speed?: number) => {
    if (!text) { setShowText(true); setTypedText(''); setTyping(false); typingRef.current = false; return; }
    setTyping(true);
    typingRef.current = true;
    setTypedText('');
    setShowText(true);
    let idx = 0;
    // speed: PGN 显式指定 > 滑块 textSpeed(1=慢~0.12s, 10=快~0.015s) > 默认 0.05s
    const effectiveSpeed = speed ?? Math.max(0.01, 0.13 - textSpeedRef.current * 0.012);
    const ms = Math.max(10, Math.round(effectiveSpeed * 1000));
    const tick = () => {
      if (idx >= text.length) { setTyping(false); typingRef.current = false; return; }
      idx++;
      setTypedText(text.slice(0, idx));
      typeTimer.current = setTimeout(tick, ms);
    };
    tick();
  }, []);

  const skipTyping = useCallback(() => {
    if (typeTimer.current) clearTimeout(typeTimer.current);
    setTyping(false);
    typingRef.current = false;
    setTypedText(stateRef.current.dialogText);
  }, []);

  // 游戏执行引擎（用 ref 避免闭包过期）
  const stateRef = useRef(state);
  stateRef.current = state;
  const advanceRef = useRef<Function>(() => {});
  const logRef = useRef(addLog);
  logRef.current = addLog;
  const startTypingRef = useRef(startTyping);
  startTypingRef.current = startTyping;
  const typingRef = useRef(false);

  const execLine = useCallback((lineNum: number): number => {
    const s = stateRef.current;
    const raw = lines[lineNum]?.trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('//')) return lineNum + 1;
    if (/^\w[\w.]*:\s*$/.test(raw)) return lineNum + 1;

    const err = (msg: string) => logRef.current('error', `行${lineNum + 1}: ${msg}`);
    const info = (msg: string) => logRef.current('info', `行${lineNum + 1}: ${msg}`);
    logRef.current('cmd', `→ ${raw}`);

    // ---- say "text" [name=xxx] [speed] [color] [voice=xxx] ----
    const sayM = raw.match(/^say\s+"([^"]*)"(?:\s+name=(\S+))?(?:\s+(\d+\.?\d*))?(?:\s+(#\S+))?(?:\s+voice=(\S+))?/);
    if (sayM) {
      const text = sayM[1].replace(/\$(\w+)/g, (_, v) => String(s.variables[v] ?? `$${v}`));
      const spd = sayM[3] ? Number(sayM[3]) : undefined; // undefined → 使用滑块速度
      const name = sayM[2] || '';
      setState(s2 => ({ ...s2, dialogText: text, dialogName: name, currentLine: lineNum,
        history: [...s2.history, name ? `${name}：「${text}」` : `「${text}」`] }));
      startTypingRef.current(text, spd);
      return lineNum + 1;
    }

    // ---- narrate "text" [speed] [color] ----
    const narM = raw.match(/^narrate\s+"([^"]*)"(?:\s+(\d+\.?\d*))?(?:\s+(#\S+))?/);
    if (narM) {
      const text = narM[1].replace(/\$(\w+)/g, (_, v) => String(s.variables[v] ?? `$${v}`));
      setState(s2 => ({ ...s2, dialogText: text, dialogName: '', currentLine: lineNum,
        history: [...s2.history, text] }));
      startTypingRef.current(text, narM[2] ? Number(narM[2]) : undefined);
      return lineNum + 1;
    }

    // ---- bg image [fade=N] ----
    const bgM = raw.match(/^bg\s+(\S+)(?:\s+fade=(\d+))?/);
    if (bgM) {
      let url = '';
      if (bgM[1].startsWith('/')) url = bgM[1];
      else if (bgM[1].startsWith('data:')) url = bgM[1];
      else {
        const asset = assets.find(a => a.name === bgM[1]);
        url = asset?.dataUrl || `/资产/bg/${bgM[1]}`;
      }
      setState(s2 => ({ ...s2, bgImage: url, currentLine: lineNum }));
      setShowText(false); setTypedText('');
      info(`背景: ${bgM[1]}`);
      return lineNum + 1;
    }

    // ---- char show|hide|move ----
    const charM = raw.match(/^char\s+(show|hide|move)\s+(\S+)(?:\s+(\S+))?(?:\s+at=(\S+))?(?:\s+scale=([\d.]+))?(?:\s+vpos=(上|中|下))?(?:\s+to=(\S+))?(?:\s+layer=(\d+))?/);
    if (charM) {
      const action = charM[1]; const name = charM[2]; const image = charM[3];
      const at = charM[4] || 'center'; const scale = charM[5] ? Number(charM[5]) : 2.5;
      const vpos = charM[6] || '上'; const to = charM[7]; const layer = charM[8] ? Number(charM[8]) : 1;
      setState(s2 => {
        let chars = s2.charImages.filter(c => c.name !== name);
        if (action === 'show') {
          let url = '';
          const a2 = assets.find(a => a.name === image || a.dataUrl?.endsWith('/'+image));
          if (a2?.dataUrl) url = a2.dataUrl;
          else if (image?.startsWith('/')) url = image;
          else if (image?.startsWith('data:')) url = image;
          else url = `/资产/char/${image || name}`;
          chars.push({ layer, name, image: url, at, scale, vpos });
        } else if (action === 'move' && to) {
          const existing = s2.charImages.find(c => c.name === name);
          chars.push({ layer, name, image: existing?.image || '', at: to, scale: existing?.scale || 1.0, vpos: existing?.vpos || '下' });
        }
        chars.sort((a, b) => a.layer - b.layer);
        return { ...s2, charImages: chars, currentLine: lineNum };
      });
      info(`${action === 'show' ? '显示' : action === 'hide' ? '隐藏' : '移动'}: ${name}`);
      return lineNum + 1;
    }

    // ---- bgm play|stop|pause|resume ----
    const bgmM = raw.match(/^bgm\s+(play|stop|pause|resume)(?:\s+(\S+))?(?:\s+fadein=(\d+))?(?:\s+fadeout=(\d+))?/);
    if (bgmM) {
      const act = bgmM[1]; const file = bgmM[2];
      if (act === 'play' && file) {
        const a2 = assets.find(a => a.name === file);
        setState(s2 => ({ ...s2, bgmFile: a2?.dataUrl || file, bgmPlaying: true, currentLine: lineNum }));
        info(`BGM: ${file}`);
      } else if (act === 'stop') {
        setState(s2 => ({ ...s2, bgmPlaying: false, currentLine: lineNum }));
      } else if (act === 'pause') {
        setState(s2 => ({ ...s2, bgmPlaying: false, currentLine: lineNum }));
        info('BGM 暂停');
      } else if (act === 'resume' && file) {
        const a2 = assets.find(a => a.name === file);
        setState(s2 => ({ ...s2, bgmFile: a2?.dataUrl || file, bgmPlaying: true, currentLine: lineNum }));
        info(`BGM 继续: ${file}`);
      }
      return lineNum + 1;
    }

    // ---- sfx file ----
    const sfxM = raw.match(/^sfx\s+(\S+)/);
    if (sfxM) {
      const a2 = assets.find(a => a.name === sfxM[1]);
      if (a2?.dataUrl) { const au = new Audio(a2.dataUrl); au.play().catch(() => {}); }
      info(`音效: ${sfxM[1]}`);
      return lineNum + 1;
    }

    // ---- show file [name=xxx] ----
    const showM = raw.match(/^show\s+(\S+)(?:\s+name=(\S+))?/);
    if (showM) {
      let url = '';
      if (showM[1].startsWith('/')) url = showM[1];
      else if (showM[1].startsWith('data:')) url = showM[1];
      else { const a2 = assets.find(a => a.name === showM[1]); url = a2?.dataUrl || `/资产/cg/${showM[1]}`; }
      setState(s2 => ({ ...s2, cgImage: url, cgName: showM[2] || '', currentLine: lineNum }));
      return lineNum + 1;
    }

    // ---- endname "name" ----
    const endnameM = raw.match(/^endname\s+"([^"]*)"/);
    if (endnameM) {
      setState(s2 => ({ ...s2, endingName: endnameM[1], currentLine: lineNum }));
      setEndnameToast(endnameM[1]);
      logRef.current('info', `结局记录: ${endnameM[1]}`);
      return lineNum + 1;
    }

    // ---- end ----
    if (raw === 'end') {
      setState(s2 => ({ ...s2, currentLine: -1 }));
      logRef.current('info', '游戏结束');
      return -1;
    }

    // ---- CHAP chapter_name ----
    const chapM = raw.match(/^CHAP\s+(.+)/);
    if (chapM) {
      const chName = chapM[1].trim();
      logRef.current('info', `章节跳转: ${chName}`);
      if (chapterScripts && chapterScripts[chName]) {
        setGameScript(chapterScripts[chName]);
        setCurrentChapterName(chName);
        setState(s2 => ({ ...s2, chapterName: chName, currentLine: 0 }));
        setTimeout(() => advanceRef.current(0), 50);
        return -1;
      }
      logRef.current('warn', `未找到章节「${chName}」的脚本，游戏结束`);
      setState(s2 => ({ ...s2, currentLine: -1 }));
      return -1;
    }

    // ---- set var op value ----
    const setM = raw.match(/^set\s+(\S+)\s*([+\-*/]?=)\s*(-?\d+)/);
    if (setM) {
      const varName = setM[1]; const op = setM[2]; const val = Number(setM[3]);
      setState(s2 => {
        const old = s2.variables[varName] || 0;
        const nv = op === '=' ? val : op === '+=' ? old + val : op === '-=' ? old - val : op === '*=' ? old * val : op === '/=' ? (val !== 0 ? old / val : 0) : val;
        return { ...s2, variables: { ...s2.variables, [varName]: nv }, currentLine: lineNum };
      });
      info(`${varName} = ${setM[2]} ${val}`);
      return lineNum + 1;
    }

    // ---- random var min max ----
    const randM = raw.match(/^random\s+(\S+)\s+(-?\d+)\s+(-?\d+)/);
    if (randM) {
      const varName = randM[1]; const min = Number(randM[2]); const max = Number(randM[3]);
      const rv = Math.floor(Math.random() * (max - min + 1)) + min;
      setState(s2 => ({ ...s2, variables: { ...s2.variables, [varName]: rv }, currentLine: lineNum }));
      info(`${varName} = ${rv} (随机 ${min}~${max})`);
      return lineNum + 1;
    }

    // ---- input "prompt" var ----
    const inpM = raw.match(/^input\s+"([^"]*)"\s+(\S+)/);
    if (inpM) {
      setState(s2 => ({ ...s2, waitingInput: true, inputPrompt: inpM[1], inputVariable: inpM[2], currentLine: lineNum }));
      return lineNum; // stop
    }

    // ---- choose N label:text ... ----
    const chM = raw.match(/^choose\s+(\d+)\s+(.*)$/);
    if (chM) {
      const rest = chM[2];
      const opts: { text: string; targetLine: number }[] = [];
      const parts = rest.match(/\S+:[^ ]+/g);
      if (parts) {
        for (const part of parts) {
          const idx = part.indexOf(':');
          const label = part.slice(0, idx);
          const text = part.slice(idx + 1);
          const tl = labelMap[label];
          if (tl !== undefined) opts.push({ text, targetLine: tl + 1 });
          else err(`标签「${label}」未定义`);
        }
      }
      if (opts.length === 0) err('没有有效选项');
      setState(s2 => ({ ...s2, choices: opts, currentLine: lineNum }));
      return lineNum;
    }

    // ---- jump label ----
    const jumpM = raw.match(/^jump\s+(\S+)/);
    if (jumpM) {
      const tl = labelMap[jumpM[1]];
      if (tl !== undefined) { info(`跳转到 ${jumpM[1]}`); return tl + 1; }
      else { err(`标签「${jumpM[1]}」未定义`); return lineNum + 1; }
    }

    // ---- if (condition) trueLabel [falseLabel] ----
    const ifM = raw.match(/^if\s*\((.+)\)\s+(\S+)(?:\s+(\S+))?/);
    if (ifM) {
      let cond = ifM[1].replace(/\$(\w+)/g, (_, v) => String(s.variables[v] ?? 0));
      try {
        const result = Function(`"use strict"; return (${cond}) ? true : false`)();
        const target = result ? ifM[2] : ifM[3];
        if (target) {
          const tl = labelMap[target];
          if (tl !== undefined) { info(`条件 ${cond} = ${result} → ${target}`); return tl + 1; }
          else err(`标签「${target}」未定义`);
        }
      } catch { err(`条件表达式无效: ${cond}`); }
      return lineNum + 1;
    }

    err(`未知命令: ${raw}`);
    return lineNum + 1;
  }, [lines, assets, labelMap]);

  // 主循环（用 ref 获取最新状态）
  advanceRef.current = (ln: number) => {
    if (ln < 0 || ln >= lines.length) return;
    const s = stateRef.current;
    if (s.waitingInput || s.choices || typingRef.current) return;
    const next = execLine(ln);
    if (next >= 0 && next !== ln) {
      setTimeout(() => advanceRef.current(next), 50);
    }
  };

  const startGame = useCallback(() => {
    setGameScript(script);
    setCurrentChapterName('主线');
    const init = createInitialState();
    init.chapterName = '主线';
    setState(init);
    setTypedText(''); setShowText(false); setTyping(false);
    typingRef.current = false;
    if (typeTimer.current) clearTimeout(typeTimer.current);
    if (autoTimer.current) clearTimeout(autoTimer.current);
    setErrorCount(0); setLogs([]);
    setOverlay(null);
    setInMenu(false);
    setTimeout(() => advanceRef.current(0), 100);
  }, [script]);

  // 自动模式：打字完成后延迟推进
  useEffect(() => {
    if (autoMode && !typing && showText && !state.waitingInput && !state.choices && !overlay) {
      const spd = Math.max(500, 3000 - textSpeed * 300); // 速度1=2700ms, 速度10=0ms
      autoTimer.current = setTimeout(() => {
        setShowText(false);
        advanceRef.current(state.currentLine + 1);
      }, spd);
      return () => { if (autoTimer.current) clearTimeout(autoTimer.current); };
    }
  }, [autoMode, typing, showText, state.waitingInput, state.choices, state.currentLine, overlay, textSpeed]);



  // 点击对话框区域
  const handleDialogClick = () => {
    if (typing) { skipTyping(); return; }
    if (state.choices) return;
    if (state.waitingInput) return;
    setShowText(false);
    advanceRef.current(state.currentLine + 1);
  };

  // 选择选项
  const handleChoice = (targetLine: number) => {
    setShowText(false);
    setTypedText('');
    setTyping(false);
    typingRef.current = false;
    setState(s => ({ ...s, choices: null }));
    // defer 等 React 提交 state 后再推进，否则 stateRef 里 choices 还没清
    setTimeout(() => advanceRef.current(targetLine), 0);
  };

  // 输入提交
  const handleInputSubmit = (value: string) => {
    const num = Number(value);
    setState(s => ({
      ...s, waitingInput: false,
      variables: { ...s.variables, [s.inputVariable]: isNaN(num) ? 0 : num },
    }));
    setTimeout(() => advanceRef.current(stateRef.current.currentLine + 1), 0);
  };

  // 保存/读取（多槽位 + 章节信息）
  const handleSave = (slot: number) => {
    saveGame(slot, { ...state, chapterName: currentChapterName });
    const newSaves = [...saves.filter(s => s.slot !== slot), { slot, label: `存档 ${slot}`, time: new Date().toLocaleString(), chapter: currentChapterName }];
    setSaves(newSaves);
    sessionStorage.setItem(SAVE_LIST_KEY, JSON.stringify(newSaves));
    addLog('info', `已保存到槽 ${slot}（章节: ${currentChapterName}）`);
  };
  const handleLoad = (slot: number) => {
    const saved = loadGame(slot);
    if (!saved) { addLog('warn', `槽 ${slot} 无存档`); return; }
    setShowText(false); setTypedText(''); setTyping(false); typingRef.current = false;
    if (typeTimer.current) clearTimeout(typeTimer.current);
    if (autoTimer.current) clearTimeout(autoTimer.current);
    // 如果存档的章节和当前不同，切换脚本
    if (saved.chapterName && saved.chapterName !== currentChapterName) {
      const chScript = chapterScripts?.[saved.chapterName];
      if (chScript) {
        setGameScript(chScript);
        setCurrentChapterName(saved.chapterName);
      }
    }
    setState(saved);
    setOverlay(null);
    setInMenu(false);
    addLog('info', `已读取槽 ${slot}（章节: ${saved.chapterName || '?'}）`);
    // 从存档行继续执行
    setTimeout(() => { advanceRef.current(saved.currentLine); }, 80);
  };
  const handleQuickSave = () => handleSave(0);
  const handleQuickLoad = () => handleLoad(0);

  // 全屏
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
    setFullscreen(!fullscreen);
  };

  // 从 UI 布局渲染
  const renderUI = () => {
    // 资产 URL 解析（尝试导入资产和公共目录）
    const resolveUrl = (name: string) => {
      if (!name) return '';
      if (name.startsWith('data:') || name.startsWith('http') || name.startsWith('/')) return name;
      const a = assets.find(x => x.name === name);
      if (a?.dataUrl) return a.dataUrl;
      return `/资产/${name}`;
    };
    // 主界面
    const mainBg = uiLayout.find((c: any) => c.id === 'bg_main');
    const logoCtrl = uiLayout.find((c: any) => c.id === 'logo');
    const titleCtrl = uiLayout.find((c: any) => c.id === 'title');
    const hasLogo = logoCtrl?.props?.src;
    const mainBtns = uiLayout.filter((c: any) => c.screen === 'main' && c.type === 'btn' && c.visible);
    const gameUI = uiLayout.filter((c: any) => c.screen === 'game' && c.visible);
    const gameBg = uiLayout.find((c: any) => c.type === 'bg' && c.screen === 'game');
    const dialogCtrl = uiLayout.find((c: any) => c.type === 'dialog_box' && c.screen === 'game');

    const chars = state.charImages;
    const hasDialog = (showText || state.waitingInput) && !state.choices;

    return (
      <div style={{ position:'absolute', inset:0, background: mainBg?.props?.color || '#1a1a2e' }}>
        {/* 游戏区背景网格纹（供毛玻璃模糊效果用） */}
        <div style={{ position:'absolute', inset:0, zIndex:0, opacity:0.08, pointerEvents:'none',
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 32px, rgba(255,255,255,0.4) 32px, rgba(255,255,255,0.4) 33px), repeating-linear-gradient(90deg, transparent, transparent 32px, rgba(255,255,255,0.4) 32px, rgba(255,255,255,0.4) 33px)',
        }} />
        {/* 主界面背景 */}
        {inMenu && mainBg?.props?.src && <img src={resolveUrl(mainBg.props.src)} alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} />}

        {/* 主界面 UI — 左对齐固定布局 */}
        {inMenu && (
          <div style={{ position:'absolute', left:'8%', top:'12%', display:'flex', flexDirection:'column', gap:16, zIndex:20 }}>
            {/* Logo 或标题 */}
            {hasLogo ? (
              <img src={resolveUrl(logoCtrl.props.src)} alt="" style={{ maxWidth:240, maxHeight:100, objectFit:'contain' }} />
            ) : (
              <div style={{ color: titleCtrl?.props?.color || '#fff', fontSize: Number(titleCtrl?.props?.size) || 22, fontWeight:700, fontFamily: gameFontFamily }}>
                {titleCtrl?.props?.text || meta.title || '游戏标题'}
              </div>
            )}
            {/* 按钮 */}
            <div style={{ display:'flex', flexDirection:'column', gap:10, marginTop:16 }}>
              {mainBtns.map((btn: any) => {
                let h: (() => void) | undefined;
                if (btn.btnAction === 'start') h = startGame;
                else if (btn.btnAction === 'load') h = () => setOverlay('save');
                else if (btn.btnAction === 'settings') h = () => setOverlay('settings');
                else if (btn.btnAction === 'save') h = () => handleQuickSave();
                else if (btn.btnAction === 'menu') h = () => { setGameScript(script); setInMenu(true); setState(createInitialState()); };
                return (
                  <div key={btn.id} onClick={h} style={{
                    padding:'10px 28px', borderRadius:6, cursor:h?'pointer':'default',
                    background: btn.props?.bg || 'rgba(0,120,212,0.5)',
                    color: btn.props?.color || '#fff', fontSize:14, fontWeight:600,
                    fontFamily:gameFontFamily, textAlign:'left', minWidth:160,
                    border:'1px solid rgba(255,255,255,0.15)',
                    backdropFilter:'blur(20px)', WebkitBackdropFilter:'blur(20px)',
                  }}>{btn.props?.text || btn.label}</div>
                );
              })}
            </div>
          </div>
        )}

        {/* 游戏背景 */}
        {!inMenu && <div style={{ position:'absolute', inset:0, zIndex:0, opacity:0.08, pointerEvents:'none',
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 32px, rgba(255,255,255,0.4) 32px, rgba(255,255,255,0.4) 33px), repeating-linear-gradient(90deg, transparent, transparent 32px, rgba(255,255,255,0.4) 32px, rgba(255,255,255,0.4) 33px)',
        }} />}
        {!inMenu && (gameBg?.props?.src ? <img src={resolveUrl(gameBg.props.src)} alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' }} /> :
          <div style={{ position:'absolute', inset:0, background: gameBg?.props?.color || '#1a1a2e' }} />)}
        {!inMenu && state.bgImage && <img src={state.bgImage} alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', opacity: bgOpacity, transition: 'opacity 0.6s ease-in-out' }} />}
        {!inMenu && state.cgImage && <img src={state.cgImage} alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', background:'#000' }} />}

        {/* 结局画面 */}
        {!inMenu && state.currentLine === -1 && (
          <div style={{
            position:'absolute', inset:0, zIndex:50,
            background:'rgba(10,10,20,0.75)',
            backdropFilter:'blur(16px)', WebkitBackdropFilter:'blur(16px)',
            display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:20,
          }}>
            {state.endingName && <div style={{ fontSize:28, fontWeight:700, color:'#fff', letterSpacing:4, marginBottom:8 }}>{state.endingName}</div>}
            <div style={{ fontSize:14, color:'rgba(255,255,255,0.6)', marginBottom:16 }}>游戏结束</div>
            <div onClick={() => { setGameScript(script); setCurrentChapterName('主线'); setInMenu(true); setState(createInitialState()); setShowText(false); setTypedText(''); setTyping(false); typingRef.current = false; }}
              style={{ padding:'10px 32px', borderRadius:8, background:'rgba(96,165,250,0.2)', border:'1px solid rgba(96,165,250,0.3)', color:'#60a5fa', fontSize:14, cursor:'pointer', fontFamily:gameFontFamily }}>
              返回标题
            </div>
          </div>
        )}
        
        {/* 角色立绘 */}
        {chars.map((ch, i) => {
          const s = ch.scale || 1.0;
          const vpos = ch.vpos || '上';
          const vposMap: Record<string, { align: string; origin: string; bottom: string }> = {
            上: { align: 'flex-start', origin: 'top center', bottom: '48%' },
            中: { align: 'center',      origin: 'center center', bottom: '28%' },
            下: { align: 'flex-end',    origin: 'bottom center', bottom: '3%' },
          };
          const v = vposMap[vpos] || vposMap['下'];
          const pos: Record<string, { left: string; width: string }> = {
            left:   { left: '2%',  width: '44%' },
            center: { left: '10%', width: '80%' },
            right:  { left: '54%', width: '44%' },
          };
          const p = pos[ch.at] || pos.center;
          return (
          <div key={i} style={{
            position:'absolute', bottom: v.bottom,
            left: p.left, width: p.width, height: '62%',
            display:'flex', alignItems: v.align, justifyContent:'center',
            zIndex: 10 + ch.layer, overflow:'visible',
          }}>
            {ch.image && <img src={ch.image} alt={ch.name} style={{
              maxWidth:'100%', maxHeight:'100%', objectFit:'contain',
              transform: `scale(${s})`, transformOrigin: v.origin,
            }} />}
          </div>
          );
        })}

        {/* 游戏界面按钮 — 右上角横排 */}
        {!inMenu && (
          <div style={{ position:'absolute', top:'2%', right:'3%', zIndex:20, display:'flex', gap:4 }}>
            {gameUI.filter((c: any) => ['btn_auto','btn_save','btn_history','btn_settings','btn_menu','btn_skip','btn_hide'].includes(c.type)).map((ctrl: any) => {
              const glass = ctrl.props?.glass !== '0';
              const bg = ctrl.props?.bg || 'rgba(255,255,255,0.55)';
              const glassBg = glass ? bg.replace(/[\d.]+\)$/, '0.25)') : bg;
              let h: (() => void) | undefined;
              if (ctrl.type === 'btn_menu') h = () => setOverlay('pause');
              else if (ctrl.type === 'btn_save') h = () => setOverlay('save');
              else if (ctrl.type === 'btn_skip') h = skipTyping;
              else if (ctrl.type === 'btn_settings') h = () => setOverlay('settings');
              else if (ctrl.type === 'btn_history') h = () => setOverlay('history');
              else if (ctrl.type === 'btn_auto') h = () => setAutoMode(a => !a);
              else if (ctrl.type === 'btn_hide') h = undefined;
              return (
                <div key={ctrl.id} onClick={h} style={{
                  padding:'4px 10px', borderRadius:4, cursor:h?'pointer':'default',
                  background: (ctrl.type === 'btn_auto' && autoMode) ? 'rgba(96,165,250,0.35)' : glassBg,
                  backdropFilter: glass ? 'blur(16px)' : 'none', WebkitBackdropFilter: glass ? 'blur(16px)' : 'none',
                  color: (ctrl.type === 'btn_auto' && autoMode) ? '#60a5fa' : (ctrl.props?.color || '#1a1a2e'),
                  fontSize:10, fontFamily: gameFontFamily, border:'1px solid rgba(255,255,255,0.15)',
                }}>{ctrl.props?.text || ctrl.label}</div>
              );
            })}
          </div>
        )}

        {/* 对话框 — 固定底部 16% 高度 */}
        {hasDialog && (() => {
          const dgBg = dialogCtrl?.props?.bg || 'rgba(255,255,255,0.72)';
          const dgGlass = dialogCtrl?.props?.glass !== '0';
          const bg = dgGlass ? dgBg.replace(/[\d.]+\)$/, '0.35)') : dgBg.replace(/[\d.]+\)$/, '0.85)');
          return (
          <div onClick={handleDialogClick} style={{
            position:'absolute', left:'5%', bottom:'3%', width:'90%', height:'16%',
            background: bg,
            border:'1px solid rgba(255,255,255,0.15)',
            backdropFilter: dgGlass ? 'blur(20px)' : 'none',
            WebkitBackdropFilter: dgGlass ? 'blur(20px)' : 'none',
            borderRadius:8, padding:'8px 16px', cursor:'pointer', zIndex:30,
            display:'flex', flexDirection:'column', justifyContent:'flex-start',
          }}>
            {state.dialogName && <div style={{ color: dialogCtrl?.props?.color || '#1a1a2e', fontSize:11, fontWeight:600, marginBottom:2, fontFamily:gameFontFamily, opacity:0.7 }}>{state.dialogName}</div>}
            <div style={{ color: dialogCtrl?.props?.color || '#1a1a2e', fontSize:14, lineHeight:1.6, fontFamily:gameFontFamily, overflow:'hidden' }}>
              {typing ? typedText : state.dialogText}
              {typing && <span style={{ animation:'blink 0.6s step-end infinite' }}>▌</span>}
            </div>
          </div>
          );
        })()}

        {/* 选项 */}
        {state.choices && (
          <div style={{
            position:'absolute', top:'50%', left:'50%', transform:'translate(-50%, -50%)', zIndex:40,
            display:'flex', flexDirection:'column', gap:8, minWidth:200, maxWidth:'72vw',
          }}>
            {state.choices.map((c, i) => (
              <div key={i} onClick={() => handleChoice(c.targetLine)}
                style={{ padding:'10px 20px', background:'rgba(0,0,0,0.75)', borderRadius:8, color:'#fff', fontSize:13, cursor:'pointer', backdropFilter:'blur(6px)',
                  border:'1px solid rgba(255,255,255,0.15)', textAlign:'center', transition:'all .15s', fontFamily: gameFontFamily,
                  whiteSpace:'normal', wordBreak:'break-word', overflowWrap:'break-word', lineHeight:1.5 }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,120,212,0.45)'; e.currentTarget.style.borderColor = 'rgba(96,165,250,0.5)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.75)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)'; }}>
                {c.text}
              </div>
            ))}
          </div>
        )}

        {/* 输入框 */}
        {state.waitingInput && <InputOverlay prompt={state.inputPrompt} onSubmit={handleInputSubmit} />}

        {/* 结局名记录提示 */}
        {endnameToast && (
          <div style={{
            position:'absolute', top:'15%', left:'50%', transform:'translateX(-50%)', zIndex:60,
            background:'rgba(10,10,20,0.8)', backdropFilter:'blur(12px)', WebkitBackdropFilter:'blur(12px)',
            border:'1px solid rgba(255,255,255,0.15)', borderRadius:12, padding:'12px 24px',
            color:'#fbbf24', fontSize:15, fontWeight:600, letterSpacing:2, textAlign:'center',
            animation:'fadeIn .3s ease-out',
          }}>
            ⭐ 结局「{endnameToast}」
          </div>
        )}
      </div>
    );
  };

  // ===== 终端命令执行 =====
  const execTerminalCmd = (cmd: string) => {
    const parts = cmd.trim().split(/\s+/);
    if (!parts[0]) return;
    addLog('cmd', `> ${cmd}`);
    if (parts[0] === 'help') {
      addLog('info', 'help | vars | set VAR = VAL | get VAR | jump LABEL | clear | exec N | skip N');
      return;
    }
    if (parts[0] === 'clear') { setLogs([]); return; }
    if (parts[0] === 'vars') {
      const ee = Object.entries(stateRef.current.variables);
      if (ee.length === 0) addLog('info', '(无变量)');
      else ee.forEach(([k,v]) => addLog('info', `$${k} = ${v}`));
      return;
    }
    if (parts[0] === 'get' && parts[1]) {
      const val = stateRef.current.variables[parts[1]];
      addLog('info', `$${parts[1]} = ${val !== undefined ? val : '(未定义)'}`);
      return;
    }
    if (parts[0] === 'set' && parts[1] && parts[2]) {
      const vn = parts[1]; const op = parts[2]; const nv = Number(parts[3]);
      if (parts.length >= 4 && isNaN(nv)) { addLog('error', `无效数值: ${parts[3]}`); return; }
      setState(s => {
        const old = s.variables[vn] || 0;
        const res = op === '=' ? (parts.length >= 4 ? nv : Number(parts[3] || 0)) : op === '+=' ? old + nv : op === '-=' ? old - nv : op === '*=' ? old * nv : op === '/=' ? (nv !== 0 ? old / nv : 0) : nv;
        return { ...s, variables: { ...s.variables, [vn]: res } };
      });
      addLog('info', `${vn} ${op} ${nv} → ${stateRef.current.variables[vn]}`);
      return;
    }
    if (parts[0] === 'jump' && parts[1]) {
      const tl = labelMap[parts[1]];
      if (tl !== undefined) {
        setShowText(false); setTypedText(''); setTyping(false); typingRef.current = false;
        setState(s => ({ ...s, choices: null, waitingInput: false }));
        advanceRef.current(tl + 1);
        addLog('info', `跳转到 ${parts[1]} (行${tl + 1})`);
      } else addLog('error', `标签「${parts[1]}」未定义`);
      return;
    }
    if ((parts[0] === 'exec' || parts[0] === 'skip') && parts[1]) {
      const ln = Number(parts[1]) - 1;
      if (ln >= 0 && ln < lines.length) {
        setShowText(false); setTypedText(''); setTyping(false); typingRef.current = false;
        setState(s => ({ ...s, choices: null, waitingInput: false, currentLine: ln }));
        advanceRef.current(ln);
        addLog('info', `跳转到行${ln + 1}`);
      } else addLog('error', `行号超出范围 (1-${lines.length})`);
      return;
    }
    addLog('error', `未知命令: ${parts[0]}。输入 help 查看帮助`);
  };

  if (!open) return null;

  return (
    <div style={{ position:'fixed', inset:0, zIndex:9999, display:'flex', flexDirection:'column', background: bgColor }}>
      <style>{`@keyframes blink{50%{opacity:0}}`}</style>

      {/* 标题栏 */}
      <div style={{ height:32, flexShrink:0, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(12px)', display:'flex', alignItems:'center', padding:'0 12px', borderBottom:'1px solid rgba(255,255,255,0.08)' }}>
        <span style={{ fontSize:11, fontWeight:600, color:'var(--accent)' }}>{meta.title || 'PGN 调试器'}</span>
        <span style={{ flex:1 }} />
        {errorCount > 0 && <span style={{ fontSize:9, color:'#f87171', marginRight:8 }}>{errorCount} 错误</span>}
        <button onClick={() => setDebugOpen(!debugOpen)} style={{ padding:'2px 8px', fontSize:9, background: debugOpen ? 'var(--accent)' : 'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.15)', borderRadius:3, color:'#fff', cursor:'pointer', marginRight:6 }}>
          {debugOpen ? '关闭控制台' : '调试控制台'}
        </button>
        <button onClick={toggleFullscreen} style={{ padding:'2px 6px', fontSize:9, background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.15)', borderRadius:3, color:'#fff', cursor:'pointer', marginRight:6 }}>
          {fullscreen ? '⛶' : '⛶'}
        </button>
        <button onClick={onClose} style={{ padding:'2px 6px', fontSize:11, background:'rgba(248,113,113,0.2)', border:'1px solid rgba(248,113,113,0.3)', borderRadius:3, color:'#f87171', cursor:'pointer' }}>✕</button>
      </div>

      {/* 主体 */}
      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
        {/* 游戏画面 */}
        <div style={{ flex:1, position:'relative', overflow:'hidden' }}>
          {renderUI()}

          {/* ====== 叠加层面板 ====== */}
          {overlay && overlay !== 'history' && (
            <div onClick={() => setOverlay(null)} style={{ position:'absolute', inset:0, zIndex:100, background:'rgba(10,10,20,0.55)', backdropFilter:'blur(10px)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <div onClick={e => e.stopPropagation()} style={{ background:'rgba(30,30,45,0.97)', border:'1px solid rgba(255,255,255,0.15)', borderRadius:12, padding:24, minWidth:280, maxWidth:360, maxHeight:'75vh', overflowY:'auto', fontFamily:gameFontFamily, boxShadow:'0 8px 32px rgba(0,0,0,0.4)' }}>

                {/* 暂停菜单 */}
                {overlay === 'pause' && (
                  <>
                    <div style={{ fontSize:16, fontWeight:700, color:'#fff', marginBottom:16, textAlign:'center' }}>菜 单</div>
                    {[
                      { label:'继续游戏', fn: () => setOverlay(null) },
                      { label:'保存游戏', fn: () => setOverlay('save') },
                      { label:'读取存档', fn: () => setOverlay('save') },
                      { label:'游戏设置', fn: () => setOverlay('settings') },
                      { label:'返回标题', fn: () => { setGameScript(script); setCurrentChapterName('主线'); setOverlay(null); setInMenu(true); setState(createInitialState()); setShowText(false); setTypedText(''); setTyping(false); typingRef.current = false; } },
                    ].map(item => (
                      <div key={item.label} onClick={item.fn} style={{ padding:'10px 16px', fontSize:13, color:'#ccc', cursor:'pointer', borderRadius:6, textAlign:'center', marginBottom:4, background:'rgba(255,255,255,0.05)' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.12)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}>{item.label}</div>
                    ))}
                  </>
                )}

                {/* 存档 */}
                {overlay === 'save' && (
                  <>
                    <div style={{ fontSize:14, fontWeight:600, color:'#fff', marginBottom:12, textAlign:'center' }}>存档 / 读档</div>
                    {[0,1,2].map(slot => {
                      const info = saves.find(s => s.slot === slot);
                      return (
                        <div key={slot} style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 10px', marginBottom:4, background:'rgba(255,255,255,0.04)', borderRadius:6 }}>
                          <span style={{ fontSize:11, color:'#888', minWidth:36 }}>槽 {slot}</span>
                          <span style={{ flex:1, fontSize:10, color:'#666' }}>{info?.time || '空'}</span>
                          <button onClick={() => { handleSave(slot); setOverlay(null); }} style={{ padding:'3px 10px', fontSize:9, background:'rgba(96,165,250,0.15)', border:'1px solid rgba(96,165,250,0.25)', borderRadius:4, color:'#60a5fa', cursor:'pointer' }}>保存</button>
                          <button onClick={() => { handleLoad(slot); setOverlay(null); }} style={{ padding:'3px 10px', fontSize:9, background:'rgba(251,191,36,0.15)', border:'1px solid rgba(251,191,36,0.25)', borderRadius:4, color:'#fbbf24', cursor:'pointer' }}>读取</button>
                        </div>
                      );
                    })}
                    <div onClick={() => setOverlay(null)} style={{ marginTop:10, padding:'8px', fontSize:11, color:'#888', cursor:'pointer', borderRadius:6, textAlign:'center', background:'rgba(255,255,255,0.05)' }}>返回</div>
                  </>
                )}

                {/* 游戏设置 */}
                {overlay === 'settings' && (
                  <>
                    <div style={{ fontSize:14, fontWeight:600, color:'#fff', marginBottom:14, textAlign:'center' }}>游戏设置</div>
                    <div style={{ marginBottom:14 }}>
                      <div style={{ fontSize:11, color:'#888', marginBottom:6 }}>文字速度 ({textSpeed}/10)</div>
                      <input type="range" min={1} max={10} value={textSpeed} onChange={e => { const v = Number(e.target.value); setTextSpeed(v); localStorage.setItem('pf_text_speed', String(v)); }}
                        style={{ width:'100%', accentColor:'var(--accent)' }} />
                    </div>
                    <div style={{ marginBottom:14 }}>
                      <div style={{ fontSize:11, color:'#888', marginBottom:4 }}>自动模式</div>
                      <div onClick={() => setAutoMode(a => !a)} style={{ padding:'8px 14px', fontSize:12, borderRadius:6, cursor:'pointer', textAlign:'center',
                        background: autoMode ? 'rgba(96,165,250,0.2)' : 'rgba(255,255,255,0.05)', color: autoMode ? '#60a5fa' : '#888', border: autoMode ? '1px solid rgba(96,165,250,0.3)' : '1px solid transparent' }}>
                        {autoMode ? '已开启' : '已关闭'}
                      </div>
                    </div>
                    <div style={{ marginBottom:14 }}>
                      <div style={{ fontSize:11, color:'#888', marginBottom:6 }}>游戏字体</div>
                      <select value={gameFont} onChange={e => { setGameFont(e.target.value); localStorage.setItem('pf_game_font', e.target.value); }}
                        style={{ width:'100%', padding:'6px 8px', fontSize:11, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.12)', borderRadius:4, color:'#ccc', outline:'none' }}>
                        <option value="__default__">系统默认</option>
                        {fontAssets.map(f => (
                          <option key={f.name} value={f.name}>{f.name}</option>
                        ))}
                      </select>
                    </div>
                    <div onClick={() => setOverlay(null)} style={{ padding:'8px', fontSize:11, color:'#888', cursor:'pointer', borderRadius:6, textAlign:'center', background:'rgba(255,255,255,0.05)' }}>返回</div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 历史记录 — 独立全屏覆盖层 */}
          {overlay === 'history' && (
            <div onClick={() => setOverlay(null)} style={{ position:'absolute', inset:0, zIndex:101, display:'flex', flexDirection:'column', background:'rgba(0,0,0,0.88)', backdropFilter:'blur(12px)' }}>
              <div style={{ padding:'14px 20px', borderBottom:'1px solid rgba(255,255,255,0.08)', display:'flex', alignItems:'center', justifyContent:'space-between', flexShrink:0 }}>
                <span style={{ fontSize:14, fontWeight:700, color:'#fff', letterSpacing:2 }}>BACKLOG</span>
                <button onClick={() => setOverlay(null)} style={{ background:'none', border:'none', color:'#888', fontSize:16, cursor:'pointer', padding:4 }}>✕</button>
              </div>
              <div onClick={e => e.stopPropagation()} style={{ flex:1, overflowY:'auto', padding:'16px 24px' }}>
                {state.history.length === 0 ? (
                  <div style={{ color:'#555', textAlign:'center', padding:40, fontSize:12 }}>暂无对话记录</div>
                ) : (
                  state.history.map((h, i) => {
                    const isSay = h.includes('：「');
                    const idx = h.indexOf('：「');
                    const speaker = isSay ? h.slice(0, idx) : '';
                    const text = isSay ? h.slice(idx + 2, -1) : h;
                    return (
                      <div key={i} style={{ padding:'10px 0', borderBottom:'1px solid rgba(255,255,255,0.06)', opacity: i === state.history.length - 1 ? 1 : 0.75 }}>
                        {speaker && <div style={{ fontSize:11, color:'#60a5fa', fontWeight:600, marginBottom:3 }}>{speaker}</div>}
                        <div style={{ fontSize:13, color:'#ddd', lineHeight:1.7, whiteSpace:'pre-wrap' }}>{text}</div>
                      </div>
                    );
                  })
                )}
              </div>
              <div style={{ padding:'10px', textAlign:'center', borderTop:'1px solid rgba(255,255,255,0.06)', flexShrink:0 }}>
                <span style={{ fontSize:9, color:'#555' }}>点击任意处关闭</span>
              </div>
            </div>
          )}
        </div>

        {/* 调试控制台 */}
        {debugOpen && (
          <div style={{ width:320, flexShrink:0, borderLeft:'1px solid rgba(255,255,255,0.1)', background:'rgba(0,0,0,0.85)', display:'flex', flexDirection:'column' }}>
            <div style={{ display:'flex', borderBottom:'1px solid rgba(255,255,255,0.1)' }}>
              <button onClick={() => setTab('dashboard')} style={{ flex:1, padding:'5px 0', fontSize:9, background: tab === 'dashboard' ? 'rgba(255,255,255,0.05)' : 'transparent', border:'none', color: tab === 'dashboard' ? '#fff' : '#666', cursor:'pointer' }}>仪表盘</button>
              <button onClick={() => setTab('terminal')} style={{ flex:1, padding:'5px 0', fontSize:9, background: tab === 'terminal' ? 'rgba(255,255,255,0.05)' : 'transparent', border:'none', color: tab === 'terminal' ? '#fff' : '#666', cursor:'pointer' }}>终端</button>
            </div>
            {tab === 'dashboard' ? (
              <div style={{ flex:1, overflowY:'auto', padding:8, fontSize:10, color:'#ccc' }}>
                <div style={{ marginBottom:8 }}><span style={{ color:'#888' }}>变量:</span></div>
                {Object.keys(state.variables).length === 0 ? <div style={{ color:'#555', marginBottom:8 }}>无变量</div> :
                  Object.entries(state.variables).map(([k, v]) => (
                    <div key={k} style={{ marginBottom:2 }}><span style={{ color:'#60a5fa' }}>${k}</span> = <span style={{ color:'#fbbf24' }}>{v}</span></div>
                  ))}
                <div style={{ marginTop:8, color:'#888' }}>当前行: {state.currentLine + 1}</div>
                <div style={{ color:'#888' }}>结局: {state.endingName || '无'}</div>
                {/* 存档槽 */}
                <div style={{ marginTop:12, borderTop:'1px solid rgba(255,255,255,0.1)', paddingTop:8 }}>
                  <div style={{ color:'#888', marginBottom:4 }}>存档管理:</div>
                  {[0,1,2].map(slot => (
                    <div key={slot} style={{ display:'flex', gap:4, marginBottom:4 }}>
                      <span style={{ color:'#555', width:40 }}>槽 {slot}</span>
                      <button onClick={() => handleSave(slot)} style={{ flex:1, padding:'2px 4px', fontSize:8, background:'rgba(96,165,250,0.1)', border:'1px solid rgba(96,165,250,0.2)', borderRadius:3, color:'#60a5fa', cursor:'pointer' }}>保存</button>
                      <button onClick={() => handleLoad(slot)} style={{ flex:1, padding:'2px 4px', fontSize:8, background:'rgba(251,191,36,0.1)', border:'1px solid rgba(251,191,36,0.2)', borderRadius:3, color:'#fbbf24', cursor:'pointer' }}>读取</button>
                      <span style={{ fontSize:8, color:'#555', maxWidth:80, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{saves.find(s => s.slot === slot)?.time || ''}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
                <div ref={terminalRef} style={{ flex:1, overflowY:'auto', padding:8, fontFamily:'Consolas,monospace', fontSize:10, lineHeight:1.6 }}>
                  {logs.length === 0 && <div style={{ color:'#555' }}>输入 help 查看命令…</div>}
                  {logs.map((log, i) => (
                    <div key={i} style={{ color: log.type === 'error' ? '#f87171' : log.type === 'warn' ? '#f59e0b' : log.type === 'cmd' ? '#60a5fa' : '#aaa' }}>
                      <span style={{ color:'#555' }}>[{log.time}]</span> {log.msg}
                    </div>
                  ))}
                </div>
                <div style={{ borderTop:'1px solid rgba(255,255,255,0.1)', padding:'6px 8px', display:'flex', gap:6 }}>
                  <span style={{ fontSize:9, color:'#60a5fa', lineHeight:'22px' }}>&gt;</span>
                  <input value={terminalInput} onChange={e => setTerminalInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { execTerminalCmd(terminalInput); setTerminalInput(''); } }}
                    placeholder="输入命令..."
                    style={{ flex:1, padding:'3px 6px', fontSize:10, fontFamily:'Consolas,monospace', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', borderRadius:4, color:'#ccc', outline:'none' }} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ===== 输入覆盖层 =====
const InputOverlay: React.FC<{ prompt: string; onSubmit: (v: string) => void }> = ({ prompt, onSubmit }) => {
  const [val, setVal] = useState('');
  return (
    <div style={{ position:'absolute', bottom:'20%', left:'20%', width:'60%', zIndex:40, background:'rgba(0,0,0,0.8)', borderRadius:8, padding:16 }}>
      <div style={{ color:'#fff', fontSize:12, marginBottom:8 }}>{prompt}</div>
      <div style={{ display:'flex', gap:6 }}>
        <input value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onSubmit(val); }}
          style={{ flex:1, padding:'6px 10px', fontSize:12, background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.2)', borderRadius:4, color:'#fff', outline:'none' }} autoFocus />
        <button onClick={() => onSubmit(val)} style={{ padding:'6px 14px', fontSize:11, background:'var(--accent)', border:'none', borderRadius:4, color:'#fff', cursor:'pointer' }}>确定</button>
      </div>
    </div>
  );
};
