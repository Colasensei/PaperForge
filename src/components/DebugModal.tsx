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
  bg: string; choices: { label: string; text: string }[] | null;
  inputPrompt: { prompt: string; variable: string } | null;
  charInfo: string; bgmInfo: string; sfxInfo: string;
}

function initState(): State {
  return { idx: 0, vars: {}, ended: false, display: null, bg: '', choices: null, inputPrompt: null, charInfo: '', bgmInfo: '', sfxInfo: '' };
}

interface Props { script: string; assets: { name: string; dataUrl: string }[]; onClose: () => void; }

export const DebugModal: React.FC<Props> = ({ script, assets, onClose }) => {
  const cmds = useMemo(() => parsePGN(script), [script]);
  const [st, setSt] = useState<State>(initState);

  const advance = useCallback(() => {
    setSt(prev => {
      if (prev.ended) return prev;
      let { idx, vars, ended, display, bg, choices, inputPrompt, charInfo, bgmInfo, sfxInfo } = prev; // shallow mutate
      display = null; choices = null; inputPrompt = null; charInfo = ''; bgmInfo = ''; sfxInfo = '';

      while (idx < cmds.length && cmds[idx].type === 'label') idx++;
      if (idx >= cmds.length) return { ...prev, ended: true, display: null, choices: null };

      const cmd = cmds[idx++];
      if (cmd.type === 'say' || cmd.type === 'narrate') {
        display = { text: subVars(cmd.text, vars), name: cmd.type === 'say' ? cmd.name : undefined, color: cmd.color };
      } else if (cmd.type === 'bg') {
        const a = assets.find(x => x.name === cmd.image || x.dataUrl.endsWith(cmd.image));
        bg = a?.dataUrl || cmd.image;
      } else if (cmd.type === 'choose') {
        choices = cmd.options.map(o => ({ ...o, text: subVars(o.text, vars) }));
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
      } else if (cmd.type === 'input') {
        inputPrompt = { prompt: cmd.prompt, variable: cmd.variable };
      } else if (cmd.type === 'char') {
        charInfo = `${cmd.action === 'show' ? '显示' : cmd.action === 'hide' ? '隐藏' : '移动'} ${cmd.name}`;
      } else if (cmd.type === 'bgm') {
        bgmInfo = `BGM ${cmd.action}${cmd.file ? ` ${cmd.file}` : ''}`;
      } else if (cmd.type === 'sfx') {
        sfxInfo = `音效 ${cmd.file}`;
      } else if (cmd.type === 'show') {
        const a = assets.find(x => x.name === cmd.file || x.dataUrl.endsWith(cmd.file));
        bg = a?.dataUrl || cmd.file;
      } else if (cmd.type === 'endname') {
        // 记录结局名，继续执行
        charInfo = `结局: ${cmd.name}`;
      } else if (cmd.type === 'end') {
        ended = true;
      }
      return { ...prev, idx, vars, ended, display, bg, choices, inputPrompt, charInfo, bgmInfo, sfxInfo };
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

  if (!cmds.length) {
    return <div style={S.overlay}><div style={S.box}><div style={{ color: '#aaa', textAlign: 'center', padding: 30 }}>无法解析脚本</div><button onClick={onClose} style={S.closeBtn}>关闭</button></div></div>;
  }

  const interactive = !!(st.choices || st.inputPrompt || st.ended);

  return (
    <div style={S.overlay}>
      <div style={S.box}>
        {st.bg && <div style={{ ...S.bg, backgroundImage: /^https?:\/\/|^data:/.test(st.bg) ? `url(${st.bg})` : undefined, backgroundColor: st.bg.startsWith('#') ? st.bg : undefined }} />}

        <div style={S.topBar}>
          <span style={{ fontSize: 10, color: '#555' }}>{Math.min(st.idx + 1, cmds.length)}/{cmds.length}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {st.charInfo && <span style={tag('#f472b6')}>{st.charInfo}</span>}
            {st.bgmInfo && <span style={tag('#fb923c')}>{st.bgmInfo}</span>}
            {st.sfxInfo && <span style={tag('#fb923c')}>{st.sfxInfo}</span>}
          </div>
          <button onClick={onClose} style={S.closeBtn}>x</button>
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

        {Object.keys(st.vars).length > 0 && (
          <div style={S.varPanel}>
            {Object.entries(st.vars).map(([k, v]) => <span key={k} style={{ marginLeft: 6 }}>${k}={v}</span>)}
          </div>
        )}
      </div>
    </div>
  );
};

const tag = (c: string): React.CSSProperties => ({ fontSize: 9, color: c, background: `${c}15`, padding: '1px 6px', borderRadius: 3 });

const S = {
  overlay: { position: 'fixed', inset: 0, zIndex: 1000, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties,
  box: { width: '100%', height: '100%', maxWidth: 900, maxHeight: 700, background: '#0f0f1a', borderRadius: 16, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' } as React.CSSProperties,
  bg: { position: 'absolute', inset: 0, backgroundSize: 'cover', backgroundPosition: 'center', opacity: 0.35, zIndex: 0 } as React.CSSProperties,
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', background: 'rgba(0,0,0,0.4)' } as React.CSSProperties,
  closeBtn: { background: 'none', border: 'none', color: '#888', fontSize: 16, cursor: 'pointer', padding: '2px 6px' } as React.CSSProperties,
  dialogue: { background: 'rgba(0,0,0,0.78)', borderRadius: 12, padding: '14px 20px', marginBottom: 12, backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.06)' } as React.CSSProperties,
  choiceBtn: { width: '100%', padding: '12px 16px', fontSize: 14, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8, color: '#f59e0b', cursor: 'pointer', textAlign: 'center' as const } as React.CSSProperties,
  input: { width: '100%', padding: '8px 12px', background: '#1a1a2e', border: '1px solid #2e2e4a', borderRadius: 6, color: '#e0e0e0', fontSize: 14, outline: 'none' } as React.CSSProperties,
  varPanel: { position: 'absolute', bottom: 6, right: 10, fontSize: 9, color: '#555', zIndex: 2, background: 'rgba(0,0,0,0.4)', padding: '2px 6px', borderRadius: 4 } as React.CSSProperties,
};
