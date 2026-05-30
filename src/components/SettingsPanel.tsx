// ========================================
// 设置面板 v3 — 丰富设置项
// ========================================

import React, { useState } from 'react';

interface Props { onClose: () => void; }

const themes = [
  { k:'dark', label:'深色', bg:'#1e1e1e', accent:'#0178D4' },
  { k:'light', label:'浅色', bg:'#ffffff', accent:'#0178D4' },
];

function getStr(k: string, def: string) { return localStorage.getItem(k) || def; }
function getNum(k: string, def: number) { return Number(localStorage.getItem(k) || def); }
function getBool(k: string) { return localStorage.getItem(k) !== '0'; }
function save(k: string, v: string) { localStorage.setItem(k, v); window.dispatchEvent(new CustomEvent('pfSettingsChanged')); }

export const SettingsPanel: React.FC<Props> = ({ onClose }) => {
  const [theme, setTheme] = useState(() => getStr('pf_theme', 'dark'));
  const [edgeType, setEdgeType] = useState(() => getStr('pf_edge', 'default'));
  const [snapGrid, setSnapGrid] = useState(() => getBool('pf_snap'));
  const [confirmDel, setConfirmDel] = useState(() => getBool('pf_confirmDel'));
  const [gridSize, setGridSize] = useState(() => getNum('pf_gridSize', 20));

  const applyTheme = (k: string) => { setTheme(k); save('pf_theme', k); document.documentElement.setAttribute('data-theme', k); };

  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={S.box}>
        <div style={S.hd}>设置 <button onClick={onClose} style={S.x}>✕</button></div>

        {/* 主题 */}
        <div style={S.section}>
          <div style={S.label}>主题</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {themes.map(t => (
              <button key={t.k} onClick={() => applyTheme(t.k)}
                style={{ ...S.themeBtn, borderColor: theme === t.k ? t.accent : 'var(--border)', background: theme === t.k ? `${t.accent}20` : 'var(--bg-canvas)' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <div style={{ width: 16, height: 16, borderRadius: 4, background: t.bg, border: '1px solid var(--border)' }} />
                  <span style={{ color: theme === t.k ? t.accent : 'var(--fg)', fontSize: 12 }}>{t.label}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 外观 */}
        <div style={S.section}>
          <div style={S.label}>外观</div>
          <Row label="连线样式" right={
            <select value={edgeType} onChange={e => { setEdgeType(e.target.value); save('pf_edge', e.target.value); }}
              style={{ ...S.sel }}>
              <option value="default">贝塞尔曲线</option>
              <option value="straight">直线</option>
              <option value="step">阶梯式</option>
              <option value="smoothstep">平滑阶梯</option>
            </select>
          } />
          <Row label="网格大小" right={
            <select value={gridSize} onChange={e => { setGridSize(Number(e.target.value)); save('pf_gridSize', e.target.value); }}
              style={{ ...S.sel }}>
              <option value={10}>10px（细密）</option>
              <option value={20}>20px（默认）</option>
              <option value={30}>30px</option>
              <option value={50}>50px（大格）</option>
            </select>
          } />
          <Row label="网格样式" right={
            <select value={getStr('pf_gridStyle', 'dot')} onChange={e => save('pf_gridStyle', e.target.value)}
              style={{ ...S.sel }}>
              <option value="dot">点状</option>
              <option value="line">线状</option>
              <option value="none">无</option>
            </select>
          } />
        </div>

        {/* 行为 */}
        <div style={S.section}>
          <div style={S.label}>行为</div>
          <Toggle label="网格吸附" checked={snapGrid} onChange={v => { setSnapGrid(v); save('pf_snap', v ? '1' : '0'); }} />
          <Toggle label="删除前确认" checked={confirmDel} onChange={v => { setConfirmDel(v); save('pf_confirmDel', v ? '1' : '0'); }} />
          <Toggle label="显示缩略图" checked={getBool('pf_minimap')} onChange={v => save('pf_minimap', v ? '1' : '0')} />
          <Toggle label="显示节点编号" checked={getBool('pf_showTags')} onChange={v => save('pf_showTags', v ? '1' : '0')} />
          <Toggle label="显示节点预览" checked={getBool('pf_showPreview')} onChange={v => save('pf_showPreview', v ? '1' : '0')} />
          <Toggle label="滚轮缩放" checked={getBool('pf_zoomScroll')} onChange={v => save('pf_zoomScroll', v ? '1' : '0')} />
        </div>

        {/* 快捷键 */}
        <div style={{ ...S.section, borderBottom: 'none' }}>
          <div style={S.label}>快捷键</div>
          <div style={{ fontSize: 11, color: 'var(--fg-dim)', lineHeight: 1.8 }}>
            <div><code style={S.kbd}>滚轮</code> 缩放画布</div>
            <div><code style={S.kbd}>拖拽</code> 平移 / 移动节点</div>
            <div><code style={S.kbd}>右键</code> 上下文菜单</div>
            <div><code style={S.kbd}>Delete</code> 删除选中</div>
            <div><code style={S.kbd}>Ctrl+D</code> 复制选中节点</div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; right: React.ReactNode }> = ({ label, right }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 12, color: 'var(--fg-dim)' }}>
    <span>{label}</span>{right}
  </div>
);

const Toggle: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 12, color: 'var(--fg-dim)', cursor: 'pointer' }}>
    {label}
    <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ accentColor: 'var(--accent)', width: 16, height: 16 }} />
  </label>
);

const S: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  box: { width: 460, maxHeight: '85vh', overflowY: 'auto', background: 'var(--bg-panel)', borderRadius: 12, border: '1px solid var(--border)', boxShadow: '0 16px 48px rgba(0,0,0,0.3)' },
  hd: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid var(--border)', fontSize: 14, fontWeight: 700, color: 'var(--fg)', position: 'sticky', top: 0, background: 'var(--bg-panel)', zIndex: 1, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  x: { background: 'none', border: 'none', color: 'var(--fg-dim)', fontSize: 16, cursor: 'pointer', padding: '2px 6px' },
  section: { padding: '14px 18px', borderBottom: '1px solid var(--border)' },
  label: { fontSize: 12, color: 'var(--fg-dim)', marginBottom: 8, fontWeight: 600 },
  themeBtn: { padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer', textAlign: 'left' as const, width: '100%' },
  kbd: { background: 'var(--surface)', padding: '1px 6px', borderRadius: 3, fontSize: 10, fontFamily: 'Consolas,monospace', color: 'var(--fg-dim)' },
  sel: { padding: '3px 6px', fontSize: 11, background: 'var(--input-bg)', border: '1px solid var(--input-border)', borderRadius: 4, color: 'var(--fg)', outline: 'none' },
};
