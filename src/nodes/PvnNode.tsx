import React, { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { NodeData } from './types';
import { NODE_DEFS } from './types';

// ---- Handle 样式 ----
const SOLID = (c: string) => ({ background: c, width: 11, height: 11, border: 'none' });
const HOLLOW = (c: string) => ({ background: 'transparent', width: 11, height: 11, border: `2px solid ${c}` });
const CONCENTRIC = (c: string) => ({ background: `radial-gradient(circle, ${c} 35%, transparent 36%)`, width: 12, height: 12, border: `2px solid ${c}`, borderRadius: '50%' });

const PvnNode: React.FC<NodeProps> = ({ data, selected, id }) => {
  const d = data as NodeData;
  const def = NODE_DEFS.find(t => t.type === d.type);
  const color = def?.color || '#64748b';
  const isLabel = d.type === 'label';
  const isChoice = d.type === 'choice';
  const isIf = d.type === 'if';
  const isJump = d.type === 'jump';
  const isEntry = d.type === 'entry';
  const isEnd = d.type === 'end';

  if (isLabel) {
    return (
      <div title="标签 — 可作为跳转目标" style={{ background: '#16162a', border: `2px solid ${selected ? '#a3e635' : 'rgba(163,230,53,0.4)'}`,
        borderRadius: 12, padding: '12px 18px', minWidth: 150,
        boxShadow: selected ? '0 0 14px rgba(163,230,53,0.2)' : '0 2px 8px rgba(0,0,0,0.3)' }}>
        <Handle type="target" position={Position.Left} style={HOLLOW('#a3e635')} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a3e635" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#a3e635' }}>{(d as { name: string }).name || '未命名'}</div>
        </div>
        <Handle type="source" position={Position.Right} style={SOLID('#a3e635')} />
      </div>
    );
  }

  const preview = getPreview(d);
  return (
    <div title={def?.desc || ''} style={{ background: '#16162a', border: `2px solid ${selected ? '#fff' : color}`, borderRadius: '10px', padding: '10px 14px', minWidth: isChoice ? 200 : isIf ? 180 : 140, fontSize: '13px', color: '#e0e0e0', boxShadow: selected ? `0 0 14px ${color}44` : '0 2px 8px rgba(0,0,0,0.3)' }}>
      {!isEntry && <Handle type="target" position={Position.Left} style={HOLLOW(color)} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: preview ? 6 : 0 }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} /><span style={{ fontWeight: 600, fontSize: 12, color }}>{def?.label || d.type}</span></div>
      {isChoice ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{(d as { options: { label: string; text: string }[] }).options.map((o, i) => (<div key={i} style={{ position: 'relative', display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.04)', borderRadius: 6, padding: '5px 8px', fontSize: 11, color: '#bbb', border: '1px solid rgba(255,255,255,0.06)' }}><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.text || `选项${i + 1}`}</span><Handle type="source" position={Position.Right} id={`opt_${i}`} style={{ position: 'absolute', right: -7, top: '50%', transform: 'translateY(-50%)', ...CONCENTRIC(color) }} /></div>))}</div>
      ) : isIf ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', background: 'rgba(74,222,128,0.06)', borderRadius: 5, padding: '4px 8px', fontSize: 11, color: '#4ade80', border: '1px solid rgba(74,222,128,0.15)' }}>
            <span style={{ flex: 1 }}>真</span>
            <Handle type="source" position={Position.Right} id="true" style={{ position: 'absolute', right: -7, top: '50%', transform: 'translateY(-50%)', ...CONCENTRIC(color) }} />
          </div>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', background: 'rgba(239,68,68,0.06)', borderRadius: 5, padding: '4px 8px', fontSize: 11, color: '#ef4444', border: '1px solid rgba(239,68,68,0.15)' }}>
            <span style={{ flex: 1 }}>假</span>
            <Handle type="source" position={Position.Right} id="false" style={{ position: 'absolute', right: -7, top: '50%', transform: 'translateY(-50%)', ...CONCENTRIC(color) }} />
          </div>
          {preview && <div style={{ fontSize: 10, color: '#555', marginTop: 2 }}>{preview}</div>}
        </div>
      ) : (preview && <div style={{ fontSize: 11, color: '#8888a0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>{preview}</div>)}
      {!isEnd && !isChoice && !isIf && (isJump
        ? <Handle type="source" position={Position.Right} style={CONCENTRIC(color)} />
        : <Handle type="source" position={Position.Right} style={SOLID(color)} />
      )}
    </div>
  );
};

function getPreview(d: NodeData): string {
  switch (d.type) {
    case 'say': return (d as { text: string }).text?.slice(0, 25) || '';
    case 'narrate': return (d as { text: string }).text?.slice(0, 25) || '';
    case 'jump': return '... 连线目标';
    case 'if': return (d as { condition: string }).condition || '';
    case 'set': { const s = d as { variable: string; operator: string; value: number }; return `${s.variable} ${s.operator} ${s.value}`; }
    case 'bg': return (d as { image: string }).image?.split('/').pop() || '';
    case 'char': { const c = d as { action: string; name: string }; return `${c.action === 'show' ? '显示' : c.action === 'hide' ? '隐藏' : '移动'} ${c.name}`; }
    case 'bgm': { const b = d as { action: string; file?: string }; return b.action === 'play' ? (b.file?.split('/').pop() || '') : b.action; }
    case 'sfx': return (d as { file: string }).file?.split('/').pop() || '';
    case 'show': return (d as { file: string }).file?.split('/').pop() || '';
    case 'endname': return (d as { name: string }).name || '';
    case 'raw': return (d as { script: string }).script?.slice(0, 30) || '';
    case 'input': return (d as { prompt: string }).prompt?.slice(0, 20) || '';
    case 'random': { const r = d as { variable: string; min: number; max: number }; return `${r.variable} ${r.min}~${r.max}`; }
    default: return '';
  }
}

export default memo(PvnNode);
