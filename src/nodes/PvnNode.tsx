import React, { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { NodeData } from './types';
import { NODE_DEFS } from './types';
import { useStore } from '../store/editorStore';

const SOLID = (c: string) => ({ background: c, width: 10, height: 10, border: 'none' });
const HOLLOW = (c: string) => ({ background: 'transparent', width: 10, height: 10, border: `2px solid ${c}`, borderRadius: '50%' });
const CONCENTRIC = (c: string) => ({ background: `radial-gradient(circle, ${c} 35%, transparent 36%)`, width: 11, height: 11, border: `2px solid ${c}`, borderRadius: '50%' });

const PvnNode: React.FC<NodeProps> = ({ data, selected, id }) => {
  const d = data as NodeData;
  const def = NODE_DEFS.find(t => t.type === d.type);
  const color = def?.color || '#64748b';
  const hasError = useStore(s => s.errorNodeIds.has(id));
  const nodeTag = useStore(s => s.nodeTags[id] || '');
  const chapters = useStore(s => s.chapters);
  const isLabel = d.type === 'label', isChoice = d.type === 'choice', isIf = d.type === 'if';
  const isJump = d.type === 'jump', isEntry = d.type === 'entry', isEnd = d.type === 'end';
  const endNextCh = isEnd ? chapters.find(c => c.id === (d as any).nextChapter) : null;

  const selBorder = selected ? 'var(--accent)' : hasError ? '#ef4444' : color;
  const errBorder = hasError ? '#ef4444' : color;
  const selShadow = selected ? `0 0 0 2px ${color}44` : hasError ? '0 0 12px 2px rgba(239,68,68,0.6)' : '0 1px 4px rgba(0,0,0,0.2)';
  const errAnim = hasError ? 'errPulse 1.5s ease-in-out infinite' : 'none';

  if (isLabel) return (
    <div style={{ background:'var(--node-bg)', border:`2px solid ${selected ? color : hasError ? '#ef4444' : `${color}44`}`, borderRadius:6, padding:'10px 16px', minWidth:130, position:'relative', boxShadow:selShadow, animation:errAnim }}>
      {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,color:'var(--fg-dim)',fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
      <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
      <div style={{ display:'flex',alignItems:'center',gap:6 }}>
        <span style={{ fontSize:24,fontWeight:700,color }}>◇</span>
        <span style={{ fontWeight:700,fontSize:12,color }}>{(d as any).name || '未命名'}</span>
      </div>
      <Handle type="source" position={Position.Right} style={SOLID(color)} />
    </div>
  );

  if (isEntry) return (
    <div style={{ background:color, border:`2px solid ${selected ? selBorder : hasError ? '#ef4444' : color}`, borderRadius:6, padding:'7px 22px', boxShadow:selShadow, animation:errAnim }}>
      <span style={{ fontWeight:700,fontSize:13,color:'#fff' }}>开始</span>
      <Handle type="source" position={Position.Right} style={{ background:'#fff', width:10, height:10, border:'none' }} />
    </div>
  );

  if (isEnd) return (
    <div style={{ background:'var(--node-bg)', border:`2px solid ${selected ? selBorder : errBorder}`, borderRadius:6, padding:'7px 16px', position:'relative', boxShadow:selShadow, animation:errAnim }}>
      {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
      {endNextCh && <span style={{ position:'absolute',bottom:-9,right:6,fontSize:7,color:'#fbbf24',background:'rgba(251,191,36,0.12)',padding:'0 4px',borderRadius:3,border:'1px solid rgba(251,191,36,0.2)' }}>→ {endNextCh.name}</span>}
      <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
      <span style={{ fontWeight:700,fontSize:12,color:endNextCh?'#fbbf24':color }}>{endNextCh?'→ '+endNextCh.name:'结束'}</span>
    </div>
  );

  const preview = getPreview(d);

  if (isChoice) {
    const opts = (d as any).options as { label: string; text: string }[];
    return (
      <div title="选择分支" style={{ background:'var(--node-bg)', border:`2px solid ${selected ? selBorder : errBorder}`, borderRadius:6, padding:'8px 0', minWidth:200, position:'relative', boxShadow:selShadow, animation:errAnim, color:hasError?'#fca5a5':'var(--fg)' }}>
        {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
        <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
        <div style={{ padding:'0 12px 6px', display:'flex',alignItems:'center',gap:6 }}><span style={{ width:7,height:7,borderRadius:'50%',background:color,flexShrink:0 }} /><span style={{ fontWeight:600,fontSize:11,color }}>选择分支</span></div>
        {opts.map((o,i) => (
          <div key={i} style={{ position:'relative',display:'flex',alignItems:'center',padding:'4px 12px',borderTop:'1px solid var(--border)' }}>
            <span style={{ flex:1,fontSize:10,color:'var(--fg-dim)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{o.text||`选项${i+1}`}</span>
            <Handle type="source" position={Position.Right} id={`opt_${i}`} style={{ position:'absolute',right:-7,top:'50%',transform:'translateY(-50%)',...CONCENTRIC(color) }} />
          </div>
        ))}
      </div>);
  }

  if (isIf) return (
    <div title="条件判断" style={{ background:'var(--node-bg)', border:`2px solid ${selected?selBorder:errBorder}`, borderRadius:6, padding:'6px 0', minWidth:160, position:'relative', boxShadow:selShadow, animation:errAnim, color:hasError?'#fca5a5':'var(--fg)' }}>
      {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
      <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
      <div style={{ padding:'0 12px 4px',display:'flex',alignItems:'center',gap:6 }}><span style={{ width:7,height:7,borderRadius:'50%',background:color,flexShrink:0 }} /><span style={{ fontWeight:600,fontSize:11,color }}>条件判断</span></div>
      {preview&&<div style={{ fontSize:9,opacity:.45,padding:'0 12px 2px',fontFamily:'Consolas,monospace',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{preview}</div>}
      <div style={{ position:'relative',display:'flex',alignItems:'center',padding:'3px 12px',borderTop:'1px solid var(--border)' }}><span style={{ fontSize:10,fontWeight:600,color:'#4ade80' }}>真</span><Handle type="source" position={Position.Right} id="true" style={{ position:'absolute',right:-7,top:'50%',transform:'translateY(-50%)',...CONCENTRIC('#4ade80') }} /></div>
      <div style={{ position:'relative',display:'flex',alignItems:'center',padding:'3px 12px',borderTop:'1px solid var(--border)' }}><span style={{ fontSize:10,fontWeight:600,color:'#ef4444' }}>假</span><Handle type="source" position={Position.Right} id="false" style={{ position:'absolute',right:-7,top:'50%',transform:'translateY(-50%)',...CONCENTRIC('#ef4444') }} /></div>
    </div>);

  if (isJump) return (
    <div style={{ background:'var(--node-bg)', border:`2px solid ${selected?selBorder:errBorder}`, borderRadius:6, padding:'7px 14px', minWidth:70, position:'relative', boxShadow:selShadow, animation:errAnim }}>
      {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
      <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
      <span style={{ fontWeight:600,fontSize:11,color }}>↳ 跳转</span>
      <Handle type="source" position={Position.Right} style={CONCENTRIC(color)} />
    </div>);

  // 记录结局：显要展示结局名称
  if (d.type === 'endname') {
    const enName = (d as any).name || '';
    return (
      <div style={{ background:'var(--node-bg)', border:`2px solid ${selected?selBorder:errBorder}`, borderRadius:6, padding:'7px 11px', minWidth:120, position:'relative', boxShadow:selShadow, animation:errAnim, color:hasError?'#fca5a5':'var(--fg)' }}>
        {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
        <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
        <div style={{ display:'flex',alignItems:'center',gap:6,marginBottom:2 }}><span style={{ width:7,height:7,borderRadius:'50%',background:color,flexShrink:0 }} /><span style={{ fontWeight:600,fontSize:11,color }}>记录结局</span></div>
        {enName ? <div style={{ fontSize:10,fontWeight:700,color:'#f0abfc',background:'rgba(236,72,153,0.1)',border:'1px solid rgba(236,72,153,0.2)',borderRadius:4,padding:'2px 6px',marginTop:2,textAlign:'center',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>🏆 {enName}</div>
          : <div style={{ fontSize:9,color:'var(--fg-dim)',fontStyle:'italic',marginTop:2 }}>未命名结局</div>}
        <Handle type="source" position={Position.Right} style={SOLID(color)} />
      </div>);
  }

  return (
    <div title={def?.desc||''} style={{ background:'var(--node-bg)', border:`2px solid ${selected?selBorder:errBorder}`, borderRadius:6, padding:'7px 11px', minWidth:120, position:'relative', boxShadow:selShadow, animation:errAnim, color:hasError?'#fca5a5':'var(--fg)' }}>
      {nodeTag && <span style={{ position:'absolute',top:2,right:5,fontSize:7,opacity:.35,fontFamily:'Consolas,monospace' }}>{nodeTag}</span>}
      <Handle type="target" position={Position.Left} style={HOLLOW(color)} />
      <div style={{ display:'flex',alignItems:'center',gap:6,marginBottom:preview?3:0 }}><span style={{ width:7,height:7,borderRadius:'50%',background:color,flexShrink:0 }} /><span style={{ fontWeight:600,fontSize:11,color }}>{def?.label||d.type}</span></div>
      {preview&&<div style={{ fontSize:10,color:'var(--fg-dim)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:150 }}>{preview}</div>}
      <Handle type="source" position={Position.Right} style={SOLID(color)} />
    </div>);
};

function getPreview(d: NodeData): string {
  switch (d.type) {
    case 'say': return (d as any).text?.slice(0,30)||'';
    case 'narrate': return (d as any).text?.slice(0,30)||'';
    case 'set':{const s=d as any;return `${s.variable||'?'} ${s.operator||'='} ${s.value??0}`}
    case 'bg': return (d as any).image?.split('/').pop()||'';
    case 'char':{const c=d as any;return `${c.action} ${c.name||''}${c.at?' @'+c.at:''}`}
    case 'bgm':{const b=d as any;return `${b.action}${b.file?' '+b.file.split('/').pop():''}`}
    case 'sfx': return (d as any).file?.split('/').pop()||'';
    case 'show': return (d as any).file?.split('/').pop()||'';
    case 'input': return (d as any).prompt?.slice(0,25)||'';
    case 'random':{const r=d as any;return `${r.variable||'?'} ∈ [${r.min??0},${r.max??10}]`}
    case 'if': return (d as any).condition?.slice(0,35)||'';
    case 'raw': return (d as any).script?.slice(0,30)||'';
    default: return '';
  }
}

export default memo(PvnNode);
