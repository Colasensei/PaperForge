// ========================================
// 调试运行器 v3 — 纯 state 驱动，稳定可靠
// ========================================

import React, { useState, useMemo, useCallback } from 'react';

type Cmd =
  | { type: 'say'; text: string; name?: string; speed?: number; color?: string }
  | { type: 'narrate'; text: string; speed?: number; color?: string }
  | { type: 'bg'; image: string; fade?: number }
  | { type: 'choose'; count: number; options: { label: string; text: string }[] }
  | { type: 'jump'; label: string }
  | { type: 'if'; condition: string; label: string; falseLabel?: string }
  | { type: 'set'; variable: string; operator: string; value: number }
  | { type: 'random'; variable: string; min: number; max: number }
  | { type: 'input'; prompt: string; variable: string }
  | { type: 'char'; action: string; name: string; image?: string; at?: string }
  | { type: 'bgm'; action: string; file?: string }
  | { type: 'sfx'; file: string }
  | { type: 'show'; file: string; cgName?: string }
  | { type: 'endname'; name: string }
  | { type: 'end' }
  | { type: 'label'; name: string };

function parsePGN(src: string): Cmd[] {
  const cmds: Cmd[] = [];
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const lm = line.match(/^(.+):$/);
    if (lm) { cmds.push({ type: 'label', name: lm[1].trim() }); continue; }
    const sayM = line.match(/^say\s+"([^"]*)"(?:\s+name=(\S+))?(?:\s+(\d+))?(?:\s+(#\S+))?/);
    if (sayM) { cmds.push({ type: 'say', text: sayM[1], name: sayM[2], speed: sayM[3] ? Number(sayM[3]) : undefined, color: sayM[4] }); continue; }
    const narM = line.match(/^narrate\s+"([^"]*)"(?:\s+(\d+))?(?:\s+(#\S+))?/);
    if (narM) { cmds.push({ type: 'narrate', text: narM[1], speed: narM[2] ? Number(narM[2]) : undefined, color: narM[3] }); continue; }
    const bgM = line.match(/^bg\s+(\S+)(?:\s+fade=(\d+))?/);
    if (bgM) { cmds.push({ type: 'bg', image: bgM[1], fade: bgM[2] ? Number(bgM[2]) : undefined }); continue; }
    const chM = line.match(/^choose\s+(\d+)\s+(.*)$/);
    if (chM) {
      const n = Number(chM[1]), opts: { label: string; text: string }[] = [];
      const re = /(\S+):([^ ]+)/g; let m: RegExpExecArray | null;
      while ((m = re.exec(chM[2])) !== null) opts.push({ label: m[1], text: m[2] });
      cmds.push({ type: 'choose', count: n, options: opts.slice(0, n) }); continue;
    }
    const jmpM = line.match(/^jump\s+(\S+)/);
    if (jmpM) { cmds.push({ type: 'jump', label: jmpM[1] }); continue; }
    const ifM = line.match(/^if\s+(.+?)\s+(\S+)(?:\s+(\S+))?$/);
    if (ifM) { cmds.push({ type: 'if', condition: ifM[1], label: ifM[2], falseLabel: ifM[3] }); continue; }
    const setM = line.match(/^set\s+(\S+)\s+([+\-*/]?=)\s+(.+)/);
    if (setM) { cmds.push({ type: 'set', variable: setM[1], operator: setM[2], value: Number(setM[3]) || 0 }); continue; }
    const rndM = line.match(/^random\s+(\S+)\s+(\d+)\s+(\d+)/);
    if (rndM) { cmds.push({ type: 'random', variable: rndM[1], min: Number(rndM[2]), max: Number(rndM[3]) }); continue; }
    const inpM = line.match(/^input\s+"([^"]*)"\s+(\S+)/);
    if (inpM) { cmds.push({ type: 'input', prompt: inpM[1], variable: inpM[2] }); continue; }
    const charM = line.match(/^char\s+(\S+)\s+(\S+)(?:\s+(\S+))?(?:\s+at=(\S+))?/);
    if (charM) { cmds.push({ type: 'char', action: charM[1], name: charM[2], image: charM[3], at: charM[4] }); continue; }
    const bgmM = line.match(/^bgm\s+(\S+)(?:\s+(\S+))?/);
    if (bgmM) { cmds.push({ type: 'bgm', action: bgmM[1], file: bgmM[2] }); continue; }
    const sfxM = line.match(/^sfx\s+(\S+)/);
    if (sfxM) { cmds.push({ type: 'sfx', file: sfxM[1] }); continue; }
    const showM = line.match(/^show\s+(\S+)(?:\s+name=(\S+))?/);
    if (showM) { cmds.push({ type: 'show', file: showM[1], cgName: showM[2] }); continue; }
    const enM = line.match(/^endname\s+"([^"]*)"/);
    if (enM) { cmds.push({ type: 'endname', name: enM[1] }); continue; }
    if (line === 'end') { cmds.push({ type: 'end' }); continue; }
  }
  return cmds;
}

function resolveVars(text: string, vars: Record<string, number>): string {
  let s = text.replace(/\$(\w+)/g, (_, v) => String(vars[v] ?? 0));
  for (const [k, v] of Object.entries(vars)) {
    s = s.replace(new RegExp(`\\b${k}\\b`, 'g'), String(v));
  }
  return s;
}

function evalCond(cond: string, vars: Record<string, number>): boolean {
  try {
    const expr = resolveVars(cond, vars);
    return !!Function(`"use strict"; return (${expr})`)();
  } catch { return false; }
}

function subVars(text: string, vars: Record<string, number>): string {
  return resolveVars(text, vars);
}

interface State {
  idx: number; vars: Record<string, number>; ended: boolean;
  display: { text: string; name?: string; color?: string } | null;
  bg: string; cg: string; choices: { label: string; text: string }[] | null;
  inputPrompt: { prompt: string; variable: string } | null;
  chars: { name: string; image: string; position: string }[];
  charInfo: string; bgmInfo: string; sfxInfo: string;
}

function initState(): State {
  return { idx: 0, vars: {}, ended: false, display: null, bg: '', cg: '', choices: null, inputPrompt: null, chars: [], charInfo: '', bgmInfo: '', sfxInfo: '' };
}

interface Props { script: string; assets: { name: string; dataUrl: string }[]; onClose: () => void; }

export const DebugModal: React.FC<Props> = ({ script, assets, onClose }) => {
  const cmds = useMemo(() => parsePGN(script), [script]);
  const [st, setSt] = useState<State>(initState);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [cmdLog, setCmdLog] = useState<string[]>([]);
  const [conInput, setConInput] = useState('');

  const advance = useCallback(() => {
    setSt(prev => {
      if (prev.ended) return prev;
      let { idx, vars, ended, display, bg, cg, choices, inputPrompt, chars, charInfo, bgmInfo, sfxInfo } = prev;
      display = null; choices = null; inputPrompt = null; charInfo = ''; bgmInfo = ''; sfxInfo = '';

      // 循环处理后台命令，直到遇到需要用户看的命令
      while (true) {
        while (idx < cmds.length && cmds[idx].type === 'label') idx++;
        if (idx >= cmds.length) return { ...prev, ended: true, display: null, choices: null };

        const cmd = cmds[idx++];
        const log = `[${idx}] ${cmd.type}${cmd.type === 'say' || cmd.type === 'narrate' ? ` "${(cmd as any).text?.slice(0, 30)}"` : ''}${cmd.type === 'if' ? ` ${(cmd as any).condition}` : ''}`;
        setCmdLog(p => [...p.slice(-49), log]);

        // 视觉命令 → 停下来让用户看
        if (cmd.type === 'say' || cmd.type === 'narrate') {
          display = { text: subVars(cmd.text, vars), name: cmd.type === 'say' ? cmd.name : undefined, color: cmd.color };
          return { ...prev, idx, vars, ended, display, bg, cg, choices, inputPrompt, chars, charInfo, bgmInfo, sfxInfo };
        }
        if (cmd.type === 'choose') {
          choices = cmd.options.map(o => ({ ...o, text: subVars(o.text, vars) }));
          return { ...prev, idx, vars, ended, display, bg, cg, choices, inputPrompt, chars, charInfo, bgmInfo, sfxInfo };
        }
        if (cmd.type === 'input') {
          inputPrompt = { prompt: cmd.prompt, variable: cmd.variable };
          return { ...prev, idx, vars, ended, display, bg, cg, choices, inputPrompt, chars, charInfo, bgmInfo, sfxInfo };
        }
        if (cmd.type === 'end') {
          ended = true;
          return { ...prev, idx, vars, ended, display, bg, cg, choices, inputPrompt, chars, charInfo, bgmInfo, sfxInfo };
        }

        // 后台命令 → 立即执行，继续循环
        if (cmd.type === 'bg') {
          const a = assets.find(x => x.name === cmd.image || x.dataUrl.endsWith(cmd.image));
          bg = a?.dataUrl || cmd.image;
        } else if (cmd.type === 'jump') {
          const t = cmds.findIndex(c => c.type === 'label' && c.name === cmd.label);
          idx = t >= 0 ? t : cmds.length;
        } else if (cmd.type === 'if') {
          if (evalCond(cmd.condition, vars)) {
            const t = cmds.findIndex(c => c.type === 'label' && c.name === cmd.label);
            idx = t >= 0 ? t : idx;
          } else if (cmd.falseLabel) {
            const f = cmds.findIndex(c => c.type === 'label' && c.name === cmd.falseLabel);
            idx = f >= 0 ? f : idx;
          }
        } else if (cmd.type === 'set') {
          const cur = vars[cmd.variable] || 0, v = cmd.value;
          vars = { ...vars };
          if (cmd.operator === '=') vars[cmd.variable] = v;
          else if (cmd.operator === '+=') vars[cmd.variable] = cur + v;
          else if (cmd.operator === '-=') vars[cmd.variable] = cur - v;
          else if (cmd.operator === '*=') vars[cmd.variable] = cur * v;
          else if (cmd.operator === '/=') vars[cmd.variable] = v !== 0 ? cur / v : cur;
        } else if (cmd.type === 'random') {
          vars = { ...vars, [cmd.variable]: Math.floor(Math.random() * (cmd.max - cmd.min + 1)) + cmd.min };
        } else if (cmd.type === 'char') {
          const img = cmd.image || '';
          const pos = cmd.at || 'center';
          if (cmd.action === 'show') {
            chars = chars.filter(c => c.name !== cmd.name);
            const a = cmd.image ? assets.find(x => x.name === cmd.image || x.dataUrl.endsWith(cmd.image)) : null;
            chars = [...chars, { name: cmd.name, image: a?.dataUrl || '', position: pos }];
            charInfo = `显示 ${cmd.name}${img ? ` (${img})` : ''}`;
          } else if (cmd.action === 'hide') {
            chars = chars.filter(c => c.name !== cmd.name);
            charInfo = `隐藏 ${cmd.name}`;
          } else if (cmd.action === 'move') {
            chars = chars.map(c => c.name === cmd.name ? { ...c, position: pos } : c);
            charInfo = `移动 ${cmd.name} → ${pos}`;
          }
        } else if (cmd.type === 'bgm') {
          bgmInfo = `BGM ${cmd.action}${cmd.file ? ` ${cmd.file}` : ''}`;
        } else if (cmd.type === 'sfx') {
          sfxInfo = `音效 ${cmd.file}`;
        } else if (cmd.type === 'show') {
          const a = assets.find(x => x.name === cmd.file || x.dataUrl.endsWith(cmd.file));
          cg = a?.dataUrl || cmd.file;
          // CG 全亮度覆盖背景
          return { ...prev, idx, vars, ended, display, bg, cg, choices, inputPrompt, chars, charInfo, bgmInfo, sfxInfo };
        } else if (cmd.type === 'endname') {
          charInfo = `结局: ${cmd.name}`;
        }
        // 继续循环到下一个命令
      }
    });
  }, [cmds, assets]);

  const chooseLabel = useCallback((label: string) => {
    setSt(prev => {
      const t = cmds.findIndex(c => c.type === 'label' && c.name === label);
      return { ...prev, idx: t >= 0 ? t : prev.idx, choices: null };
    });
  }, [cmds]);

  const submitInput = useCallback((val: string) => {
    setSt(prev => {
      if (!prev.inputPrompt) return prev;
      return { ...prev, vars: { ...prev.vars, [prev.inputPrompt.variable]: Number(val) || 0 }, inputPrompt: null };
    });
  }, []);

  // 控制台命令
  const runConsoleCmd = useCallback((input: string) => {
    const raw = input.trim();
    if (!raw) return;
    setCmdLog(prev => [...prev.slice(-49), `> ${raw}`]);
    setConInput('');

    if (raw === 'help') {
      const lines = ['命令列表:', '  set <变量> = <值>  — 修改变量', '  vars             — 列出变量', '  jump <标签>      — 跳转到标签', '  go               — 继续执行', '  bg <图片名>      — 换背景', '  say <名字> <文本>— 显示对话', '  clear            — 清屏', '  help             — 帮助'];
      setCmdLog(prev => [...prev.slice(-49), ...lines]);
      return;
    }
    if (raw === 'vars') {
      setSt(prev => {
        const lines = Object.entries(prev.vars).length === 0 ? ['(无变量)'] : Object.entries(prev.vars).map(([k, v]) => `$${k} = ${v}`);
        setCmdLog(p => [...p.slice(-49), ...lines]);
        return prev;
      });
      return;
    }
    if (raw.startsWith('set ')) {
      const m = raw.match(/^set\s+(\S+)\s*=\s*(.+)/);
      if (m) {
        setSt(prev => ({ ...prev, vars: { ...prev.vars, [m[1]]: Number(m[2]) || 0 } }));
        setCmdLog(p => [...p.slice(-49), `  $${m[1]} = ${Number(m[2]) || 0}`]);
      } else { setCmdLog(p => [...p.slice(-49), '  用法: set <变量> = <值>']); }
      return;
    }
    if (raw.startsWith('jump ')) {
      const label = raw.slice(5).trim();
      const t = cmds.findIndex(c => c.type === 'label' && c.name === label);
      setSt(prev => ({ ...prev, idx: t >= 0 ? t : prev.idx, choices: null, inputPrompt: null, ended: false }));
      setCmdLog(p => [...p.slice(-49), `  跳转到: ${label} (${t >= 0 ? '找到' : '未找到'})`]);
      return;
    }
    if (raw === 'go') {
      setCmdLog(p => [...p.slice(-49), '  继续执行...']);
      advance();
      return;
    }
    if (raw.startsWith('bg ')) {
      const img = raw.slice(3).trim();
      const a = assets.find(x => x.name === img || x.dataUrl.endsWith(img));
      setSt(prev => ({ ...prev, bg: a?.dataUrl || img }));
      setCmdLog(p => [...p.slice(-49), `  背景: ${img}`]);
      return;
    }
    if (raw.startsWith('say ')) {
      const m = raw.match(/^say\s+(\S+)\s+(.+)/);
      if (m) {
        setSt(prev => ({ ...prev, display: { text: m[2], name: m[1], color: '#60a5fa' }, choices: null, inputPrompt: null }));
      } else { setCmdLog(p => [...p.slice(-49), '  用法: say <名字> <文本>']); }
      return;
    }
    if (raw === 'clear') { setCmdLog([]); return; }
    setCmdLog(p => [...p.slice(-49), `  未知命令: ${raw} (输入 help 查看帮助)`]);
  }, [cmds, assets, advance]);

  if (!cmds.length) {
    return <div style={S.overlay}><div style={S.box}><div style={{ color: '#aaa', textAlign: 'center', padding: 30 }}>无法解析脚本</div><button onClick={onClose} style={S.closeBtn}>✕</button></div></div>;
  }

  const interactive = !!(st.choices || st.inputPrompt || st.ended);

  return (
    <div style={S.overlay}>
      <div style={S.box}>
        {st.bg && <div style={{ ...S.bg, backgroundImage: /^https?:\/\/|^data:/.test(st.bg) ? `url(${st.bg})` : undefined, backgroundColor: st.bg.startsWith('#') ? st.bg : undefined }} />}
        {st.cg && <div style={{ ...S.cg, backgroundImage: /^https?:\/\/|^data:/.test(st.cg) ? `url(${st.cg})` : undefined, backgroundColor: st.cg.startsWith('#') ? st.cg : undefined }} />}

        {/* 角色立绘层 */}
        {st.chars.map((ch, i) => (
          <div key={i} style={{
            position: 'absolute',
            top: '50%',
            left: ch.position === 'left' ? '5%' : ch.position === 'right' ? 'auto' : '50%',
            right: ch.position === 'right' ? '10%' : 'auto',
            transform: ch.position === 'center' ? 'translate(-50%, -50%)' : 'translateY(-50%)',
            height: '60%', maxWidth: ch.position === 'center' ? '40%' : '35%',
            zIndex: 2,
            pointerEvents: 'none',
          }}>
            {ch.image ? (
              <img src={ch.image} alt={ch.name} style={{ height: '100%', maxWidth: '100%', objectFit: 'contain', objectPosition: 'center' }} />
            ) : (
              <div style={{
                height: '100%', minWidth: 120,
                background: 'linear-gradient(to top, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 60%, transparent 100%)',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '12px 24px',
              }}>
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14, fontWeight: 600, writingMode: 'vertical-rl' as any, letterSpacing: 4 }}>
                  {ch.name}
                </span>
              </div>
            )}
          </div>
        ))}

        <div style={S.topBar}>
          <span style={{ fontSize: 10, color: '#555' }}>{Math.min(st.idx + 1, cmds.length)}/{cmds.length}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {st.charInfo && <span style={tag('#f472b6')}>{st.charInfo}</span>}
            {st.bgmInfo && <span style={tag('#fb923c')}>{st.bgmInfo}</span>}
            {st.sfxInfo && <span style={tag('#fb923c')}>{st.sfxInfo}</span>}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button onClick={() => setConsoleOpen(!consoleOpen)} title="调试控制台"
              style={{ background: consoleOpen ? 'rgba(96,165,250,0.2)' : 'var(--hover)', border: '1px solid var(--border-strong)', borderRadius: 4, color: consoleOpen ? '#60a5fa' : 'var(--fg-dim)', fontSize: 10, cursor: 'pointer', padding: '2px 6px' }}>调试</button>
            <button onClick={onClose} style={S.closeBtn}>✕</button>
          </div>
        </div>

        <div onClick={interactive ? undefined : advance}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: '40px 20px 20px', position: 'relative', zIndex: 1, cursor: interactive ? 'default' : 'pointer' }}>

          {st.display && (
            <div style={S.dialogue}>
              {st.display.name && <div style={{ fontSize: 12, color: st.display.color || '#60a5fa', fontWeight: 600, marginBottom: 6 }}>{st.display.name}</div>}
              <div style={{ fontSize: 16, color: '#e0e0e0', lineHeight: 1.65 }}>{st.display.text}</div>
            </div>
          )}

          {st.choices && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {st.choices.map((c, i) => (
                <button key={i} onClick={e => { e.stopPropagation(); chooseLabel(c.label); }} style={S.choiceBtn}>{c.text}</button>
              ))}
            </div>
          )}

          {st.inputPrompt && (
            <div style={S.dialogue} onClick={e => e.stopPropagation()}>
              <div style={{ fontSize: 13, color: '#a78bfa', marginBottom: 8 }}>{st.inputPrompt.prompt}</div>
              <input autoFocus style={S.input}
                onKeyDown={e => { if (e.key === 'Enter') { submitInput((e.target as HTMLInputElement).value); } }} />
            </div>
          )}

          {st.ended && (
            <div style={{ textAlign: 'center', padding: 30 }}>
              <div style={{ fontSize: 24, color: '#fff', fontWeight: 700, marginBottom: 16 }}>— 结束 —</div>
              <button onClick={onClose} style={{ ...S.choiceBtn, width: 'auto', padding: '8px 24px', margin: '0 auto', display: 'inline-block' }}>返回编辑器</button>
            </div>
          )}

          {!interactive && !st.ended && st.idx === 0 && (
            <div style={{ textAlign: 'center', color: '#888', fontSize: 13, marginBottom: 20 }}>点击任意位置开始</div>
          )}
          {!interactive && !st.ended && st.idx > 0 && (
            <div style={{ textAlign: 'center', color: '#555', fontSize: 11, marginTop: 8 }}>点击继续...</div>
          )}
        </div>

        {/* 调试控制台（游戏内 F12） */}
        {consoleOpen && (
          <div style={{ borderTop: '1px solid var(--border-strong)', background: 'var(--glass)', height: 160, display: 'flex', flexDirection: 'column', zIndex: 2, position: 'relative', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' }}>
            <div style={{ display: 'flex', padding: '4px 8px', gap: 8, borderBottom: '1px solid var(--border)', fontSize: 10, color: 'var(--fg-dim)', background: 'var(--surface)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}>
              <span>变量</span>
              <span>|</span>
              <span>控制台</span>
            </div>
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* 变量面板 */}
              <div style={{ width: 140, borderRight: '1px solid var(--border)', padding: 6, overflowY: 'auto', fontSize: 10, color: 'var(--fg-dim)' }}>
                {Object.keys(st.vars).length === 0 ? <span style={{ color: 'var(--fg-dim)' }}>无变量</span> :
                  Object.entries(st.vars).map(([k, v]) => (
                    <div key={k} style={{ marginBottom: 2 }}><span style={{ color: '#60a5fa' }}>${k}</span> = <span style={{ color: '#34d399' }}>{v}</span></div>
                  ))
                }
              </div>
              {/* 命令日志 */}
              <div style={{ flex: 1, padding: 6, overflowY: 'auto', fontSize: 9, fontFamily: 'Consolas,monospace', lineHeight: 1.4 }}>
                {cmdLog.length === 0 ? <span style={{ color: 'var(--fg-dim)' }}>等待执行... 输入 help 查看命令</span> :
                  cmdLog.map((l, i) => <div key={i} style={{ color: l.startsWith('>') ? '#f59e0b' : i >= cmdLog.length - 5 ? 'var(--fg)' : 'var(--fg-dim)' }}>{l}</div>)
                }
              </div>
            </div>
            {/* 命令输入 */}
            <div style={{ borderTop: '1px solid var(--border)', padding: '4px 6px', display: 'flex', gap: 4, background: 'var(--surface)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}>
              <span style={{ color: '#f59e0b', fontSize: 10, fontFamily: 'Consolas,monospace', lineHeight: '26px' }}>&gt;</span>
              <input value={conInput} onChange={e => setConInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') runConsoleCmd(conInput); }}
                placeholder="输入命令 (help)..."
                style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--fg)', fontSize: 10, fontFamily: 'Consolas,monospace', outline: 'none', padding: '4px 0' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const tag = (c: string): React.CSSProperties => ({ fontSize: 9, color: c, background: `${c}15`, padding: '1px 6px', borderRadius: 3 });

const S = {
  overlay: { position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as React.CSSProperties,
  box: { width: '100%', height: '100%', maxWidth: 900, maxHeight: 700, background: 'rgba(15,15,26,0.82)', borderRadius: 16, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(255,255,255,0.06)' } as React.CSSProperties,
  bg: { position: 'absolute', inset: 0, backgroundSize: 'cover', backgroundPosition: 'center', opacity: 0.35, zIndex: 0 } as React.CSSProperties,
  cg: { position: 'absolute', inset: 0, backgroundSize: 'contain', backgroundPosition: 'center', backgroundRepeat: 'no-repeat', background: '#000', opacity: 1, zIndex: 1 } as React.CSSProperties,
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as React.CSSProperties,
  closeBtn: { background: 'none', border: 'none', color: '#888', fontSize: 16, cursor: 'pointer', padding: '2px 6px' } as React.CSSProperties,
  dialogue: { background: 'var(--glass)', borderRadius: 12, padding: '14px 20px', marginBottom: 12, backdropFilter: 'blur(8px)', border: '1px solid var(--border)' } as React.CSSProperties,
  choiceBtn: { width: '100%', padding: '12px 16px', fontSize: 14, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, color: '#f59e0b', cursor: 'pointer', textAlign: 'center' as const } as React.CSSProperties,
  input: { width: '100%', padding: '8px 12px', background: 'var(--input-bg)', border: '1px solid var(--border-strong)', borderRadius: 6, color: 'var(--fg)', fontSize: 14, outline: 'none' } as React.CSSProperties,
  varPanel: { position: 'absolute', bottom: 6, right: 10, fontSize: 9, color: '#555', zIndex: 2, background: 'rgba(0,0,0,0.4)', padding: '2px 6px', borderRadius: 4 } as React.CSSProperties,
};
