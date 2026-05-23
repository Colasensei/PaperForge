// ========================================
// 关于面板
// ========================================

import React from 'react';

interface Props { onClose: () => void; }

export const AboutPanel: React.FC<Props> = ({ onClose }) => {
  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={S.box}>
        <button onClick={onClose} style={S.x}>x</button>

        <div style={S.icon}>📄</div>
        <h2 style={S.h2}>PaperForge</h2>
        <div style={S.sub}>纸页工坊 — 可视化视觉小说编辑器</div>

        <div style={S.divider} />

        <div style={S.row}><span style={S.lbl}>版本</span><span style={S.val}>1.0.0</span></div>
        <div style={S.row}><span style={S.lbl}>引擎</span><span style={S.val}>PaperVisualNovel &middot; PGN v2</span></div>
        <div style={S.row}><span style={S.lbl}>构建</span><span style={S.val}>React 18 + TypeScript + Vite + Capacitor</span></div>

        <div style={S.divider} />

        <div style={S.row}><span style={S.lbl}>作者</span><span style={S.val}>@ColaSensei</span></div>
        <div style={S.row}><span style={S.lbl}>Bilibili</span><a href="https://space.bilibili.com/ColaSensei" target="_blank" rel="noopener noreferrer" style={S.link}>space.bilibili.com/ColaSensei</a></div>
        <div style={S.row}><span style={S.lbl}>GitHub</span><a href="https://github.com/ColaSensei" target="_blank" rel="noopener noreferrer" style={S.link}>github.com/ColaSensei</a></div>

        <div style={S.divider} />

        <p style={S.copy}>
          PaperForge 是一款免费、开源的视觉小说编辑工具。<br />
          你可以用它制作故事、对话、分支剧情，并打包为 Android APP。
        </p>
        <p style={S.copySmall}>Copyright &copy; 2026 ColaSensei. MIT License.</p>
      </div>
    </div>
  );
};

const S = {
  overlay: { position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties,
  box: { width: 360, background: '#16162a', borderRadius: 16, padding: '32px 28px 24px', position: 'relative', textAlign: 'center' as const, border: '1px solid #2e2e4a', boxShadow: '0 16px 48px rgba(0,0,0,0.5)' } as React.CSSProperties,
  x: { position: 'absolute', top: 8, right: 12, background: 'none', border: 'none', color: '#555', fontSize: 18, cursor: 'pointer' } as React.CSSProperties,
  icon: { fontSize: 48, marginBottom: 8 } as React.CSSProperties,
  h2: { fontSize: 22, color: '#e0e0e0', fontWeight: 700, margin: '0 0 4px' } as React.CSSProperties,
  sub: { fontSize: 12, color: '#888', marginBottom: 12 } as React.CSSProperties,
  divider: { height: 1, background: '#2e2e4a', margin: '14px 0' } as React.CSSProperties,
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 13, gap: 12 } as React.CSSProperties,
  lbl: { color: '#888', textAlign: 'left' as const, flexShrink: 0 } as React.CSSProperties,
  val: { color: '#ccc', textAlign: 'right' as const } as React.CSSProperties,
  link: { color: '#60a5fa', textDecoration: 'none', textAlign: 'right' as const, fontSize: 12 } as React.CSSProperties,
  copy: { fontSize: 12, color: '#888', lineHeight: 1.6, textAlign: 'left' as const, margin: '12px 0 6px' } as React.CSSProperties,
  copySmall: { fontSize: 10, color: '#555', textAlign: 'center' as const, margin: '10px 0 0' } as React.CSSProperties,
};
