// ========================================
// PropEdit — 无emoji版，支持资产选择器
// ========================================

import React, { memo, useState, useEffect, useRef } from 'react';
import type { NodeData, ImportedAsset } from '../nodes/types';
import { useStore } from '../store/editorStore';

const si: React.CSSProperties = { background: 'var(--input-bg)', border: '1px solid var(--border-strong)', borderRadius: 6, padding: '6px 10px', color: 'var(--fg)', fontSize: 12, fontFamily: 'inherit', outline: 'none', width: '100%' };
const sd: React.CSSProperties = { background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 14, padding: '2px 6px' };
const sa: React.CSSProperties = { background: 'rgba(255,255,255,0.03)', border: '1px dashed #333', borderRadius: 6, padding: '6px', color: '#777', cursor: 'pointer', fontSize: 11, width: '100%' };

export const PropInput = memo(({ value, onChange, placeholder, rows, list }: {
  value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; list?: string;
}) => {
  const [local, setLocal] = useState(value);
  useEffect(() => { setLocal(value); }, [value]);
  const props: Record<string, unknown> = { value: local, placeholder, list, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setLocal(e.target.value), onBlur: () => { if (local !== value) onChange(local); }, style: si };
  if (rows) return <textarea {...props} rows={rows} />;
  return <input {...props} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
});

// 从资产库中选择
const AssetPicker: React.FC<{ value: string; onChange: (v: string) => void; assets: ImportedAsset[]; filter: string[] }> = ({ value, onChange, assets, filter }) => {
  const filtered = assets.filter(a => filter.some(f => a.category === f));
  if (filtered.length === 0) return <PropInput value={value} onChange={onChange} placeholder="archive/xxx.jpg" />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        <PropInput value={value} onChange={onChange} placeholder="路径 或 从下方选择" />
        {filtered.length > 0 && (
          <select value="" onChange={e => { if (e.target.value) onChange(e.target.value); }} style={{ ...si, width: 36, cursor: 'pointer' }} title="选择已导入资产">
            <option value="">+</option>
            {filtered.map(a => <option key={a.name} value={a.name}>{a.name}</option>)}
          </select>
        )}
      </div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {filtered.slice(0, 8).map(a => (
          <div key={a.name} onClick={() => onChange(a.name)} title={a.name}
            style={{ width: 48, height: 36, background: value === a.name ? 'rgba(96,165,250,0.2)' : 'var(--hover)', border: value === a.name ? '1px solid #60a5fa' : '1px solid var(--border)', borderRadius: 4, cursor: 'pointer', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all .15s' }}>
            {a.dataUrl.match(/^data:image/) ? <img src={a.dataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 8, color: '#555' }}>{a.name.split('.').pop()}</span>}
          </div>
        ))}
      </div>
    </div>
  );
};

const VoiceAssetPicker: React.FC<{ value: string; onChange: (v: string) => void; assets: ImportedAsset[] }> = ({ value, onChange, assets }) => {
  const filtered = assets.filter(a => a.category === 'voice');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const playAudio = (name: string) => {
    const asset = assets.find(a => a.name === name && a.category === 'voice');
    if (!asset) return;
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; setPlaying(false); }
    const url = asset.dataUrl;
    const audio = new Audio(url);
    audio.onended = () => { setPlaying(false); audioRef.current = null; };
    audioRef.current = audio;
    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };
  const stopAudio = () => { if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; setPlaying(false); } };
  useEffect(() => () => { if (audioRef.current) { audioRef.current.pause(); } }, []);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        <PropInput value={value} onChange={onChange} placeholder="voice/xxx.wav" list="pvn-voice" />
        {value && <button onClick={() => playing ? stopAudio() : playAudio(value)}
          style={{ width: 30, height: 28, background: playing ? 'rgba(239,68,68,0.15)' : 'rgba(96,165,250,0.1)', border: `1px solid ${playing ? 'rgba(239,68,68,0.3)' : 'rgba(96,165,250,0.2)'}`, borderRadius: 4, cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', color: playing ? '#ef4444' : '#60a5fa', flexShrink: 0 }}
          title={playing ? '停止播放' : '播放配音'}>{playing ? '■' : '▶'}</button>}
        {filtered.length > 0 && (
          <select value="" onChange={e => { if (e.target.value) onChange(e.target.value); }} style={{ ...si, width: 36, cursor: 'pointer' }} title="选择配音文件">
            <option value="">+</option>
            {filtered.map(a => <option key={a.name} value={a.name}>{a.name}</option>)}
          </select>
        )}
      </div>
      {filtered.length > 0 && <datalist id="pvn-voice">{filtered.map(a => <option key={a.name} value={a.name} />)}</datalist>}
    </div>
  );
};

const L = ({ l, c }: { l: string; c: React.ReactNode }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 10, fontSize: 11, color: 'var(--fg-dim)' }}>{l}{c}</label>
);

export const PropEdit: React.FC<{ data: NodeData; onChange: (d: Partial<NodeData>) => void; nameList: string[]; assets: ImportedAsset[] }> = ({ data, onChange, nameList, assets }) => {
  const f = (k: string, v: unknown) => onChange({ [k]: v } as Partial<NodeData>);
  const d = data as Record<string, unknown>;

  switch (data.type) {
    case 'say':
    case 'narrate':
      return <>
        <L l="文本内容" c={<PropInput value={(d.text as string) || ''} onChange={v => f('text', v)} rows={3} />} />
        {data.type === 'say' && <L l="说话人" c={<>
          <PropInput value={(d.name as string) || ''} onChange={v => f('name', v)} list="pvn-names" placeholder="输入或选择已有角色" />
          {nameList.length > 0 && <datalist id="pvn-names">{nameList.map(n => <option key={n} value={n} />)}</datalist>}
        </>} />}
        <L l="打字速度 (秒/字)" c={<input type="number" step="0.1" min="0" value={(d.speed as number) || ''} onChange={e => f('speed', parseFloat(e.target.value) || undefined)} style={si} placeholder="0.5" />} />
        <L l="文字颜色" c={<PropInput value={(d.color as string) || ''} onChange={v => f('color', v)} placeholder="red / blue / #ff5555" />} />
        {data.type === 'say' && <L l="配音" c={<VoiceAssetPicker value={(d.voice as string) || ''} onChange={v => f('voice', v)} assets={assets} />} />}
      </>;

    case 'choice':
      return <>{(data as { options: { label: string; text: string }[] }).options.map((o, i) => (
        <div key={i} style={{ background: 'rgba(255,255,255,0.02)', borderRadius: 8, padding: 8, marginBottom: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: 10, color: '#555' }}>选项 {i + 1}</span>
            <button onClick={() => f('options', (data as { options: unknown[] }).options.filter((_, j) => j !== i))} style={sd} title="删除">x</button>
          </div>
          <PropInput value={o.text} onChange={v => { const op = [...(data as { options: { label: string; text: string }[] }).options]; op[i] = { ...op[i], text: v }; f('options', op); }} placeholder="选项显示文字" />
          <div style={{ fontSize: 10, color: '#555', marginTop: 2 }}>连线到目标节点即可</div>
        </div>
      ))}<button onClick={() => f('options', [...(data as { options: unknown[] }).options, { label: '', text: '' }])} style={sa}>+ 添加选项</button></>;

    case 'if':
      return <>
        <L l="条件表达式" c={<PropInput value={(d.condition as string) || ''} onChange={v => f('condition', v)} placeholder="score >= 80 && flag == 1" />} />
        <div style={{ fontSize: 10, color: '#555', marginTop: -6, marginBottom: 8 }}>支持: == != &lt; &gt; &lt;= &gt;= && || ( )</div>
      </>;

    case 'set':
      return <>
        <L l="变量名" c={<PropInput value={(d.variable as string) || ''} onChange={v => f('variable', v)} placeholder="score" />} />
        <L l="运算符" c={<select value={(d.operator as string) || '='} onChange={e => f('operator', e.target.value)} style={si}>{['=', '+=', '-=', '*=', '/='].map(o => <option key={o}>{o}</option>)}</select>} />
        <L l="数值" c={<input type="number" value={(d.value as number) || 0} onChange={e => f('value', parseInt(e.target.value) || 0)} style={si} />} />
      </>;

    case 'random':
      return <>
        <L l="变量名" c={<PropInput value={(d.variable as string) || ''} onChange={v => f('variable', v)} placeholder="dice" />} />
        <div style={{ display: 'flex', gap: 8 }}><L l="最小" c={<input type="number" value={(d.min as number) || 1} onChange={e => f('min', parseInt(e.target.value) || 0)} style={si} />} /><L l="最大" c={<input type="number" value={(d.max as number) || 10} onChange={e => f('max', parseInt(e.target.value) || 0)} style={si} />} /></div>
      </>;

    case 'input':
      return <>
        <L l="提示文字" c={<PropInput value={(d.prompt as string) || ''} onChange={v => f('prompt', v)} placeholder="请输入你的名字" />} />
        <L l="存入变量" c={<PropInput value={(d.variable as string) || ''} onChange={v => f('variable', v)} placeholder="player_name" />} />
      </>;

    case 'bg':
      return <>
        <L l="背景图片" c={<AssetPicker value={(d.image as string) || ''} onChange={v => f('image', v)} assets={assets} filter={['bg']} />} />
        <L l="淡入时间 (ms)" c={<input type="number" min="0" value={(d.fade as number) || ''} onChange={e => f('fade', parseInt(e.target.value) || undefined)} style={si} placeholder="500" />} />
      </>;

    case 'char':
      return <>
        <L l="动作" c={<select value={(d.action as string) || 'show'} onChange={e => f('action', e.target.value)} style={si}>{[{ v: 'show', l: '显示' }, { v: 'hide', l: '隐藏' }, { v: 'move', l: '移动' }].map(a => <option key={a.v} value={a.v}>{a.l}</option>)}</select>} />
        <L l="角色名" c={<PropInput value={(d.name as string) || ''} onChange={v => f('name', v)} list="pvn-names" placeholder="林晓风" />} />
        {(d.action as string) === 'show' && <L l="立绘图片" c={<AssetPicker value={(d.image as string) || ''} onChange={v => f('image', v)} assets={assets} filter={['char']} />} />}
        {(d.action as string) === 'show' && <L l="位置" c={<select value={(d.at as string) || 'center'} onChange={e => f('at', e.target.value)} style={si}>{[{ v: 'left', l: '左侧' }, { v: 'center', l: '中央' }, { v: 'right', l: '右侧' }].map(a => <option key={a.v} value={a.v}>{a.l}</option>)}</select>} />}
        {(d.action as string) === 'show' && <L l="缩放比例" c={<input type="number" step="0.1" min="0.5" max="5" value={(d.scale as number) ?? 2.5} onChange={e => f('scale', parseFloat(e.target.value) || 2.5)} style={si} />} />}
        {(d.action as string) === 'show' && <L l="垂直对齐（头在中间用「上」）" c={<select value={(d.vpos as string) || '上'} onChange={e => f('vpos', e.target.value)} style={si}>{[{ v: '上', l: '上（顶部对齐，头在中间）' }, { v: '中', l: '中（居中）' }, { v: '下', l: '下（底部对齐）' }].map(a => <option key={a.v} value={a.v}>{a.l}</option>)}</select>} />}
        {(d.action as string) === 'move' && <L l="目标位置" c={<select value={(d.to as string) || 'center'} onChange={e => f('to', e.target.value)} style={si}>{[{ v: 'left', l: '左侧' }, { v: 'center', l: '中央' }, { v: 'right', l: '右侧' }].map(a => <option key={a.v} value={a.v}>{a.l}</option>)}</select>} />}
        <L l="层级" c={<input type="number" min="0" value={(d.layer as number) || ''} onChange={e => f('layer', parseInt(e.target.value) || undefined)} style={si} placeholder="1" />} />
      </>;

    case 'bgm':
      return <>
        <L l="动作" c={<select value={(d.action as string) || 'play'} onChange={e => f('action', e.target.value)} style={si}>{[{ v: 'play', l: '播放' }, { v: 'stop', l: '停止' }, { v: 'pause', l: '暂停' }, { v: 'resume', l: '继续' }].map(a => <option key={a.v} value={a.v}>{a.l}</option>)}</select>} />
        {(d.action as string) === 'play' && <L l="音频文件" c={<AssetPicker value={(d.file as string) || ''} onChange={v => f('file', v)} assets={assets} filter={['bgm']} />} />}
        {(d.action as string) === 'play' && <L l="淡入 (ms)" c={<input type="number" min="0" value={(d.fadein as number) || ''} onChange={e => f('fadein', parseInt(e.target.value) || undefined)} style={si} />} />}
        {(d.action as string) === 'stop' && <L l="淡出 (ms)" c={<input type="number" min="0" value={(d.fadeout as number) || ''} onChange={e => f('fadeout', parseInt(e.target.value) || undefined)} style={si} />} />}
      </>;

    case 'sfx':
      return <L l="音效文件" c={<AssetPicker value={(d.file as string) || ''} onChange={v => f('file', v)} assets={assets} filter={['sfx']} />} />;

    case 'show':
      return <>
        <L l="CG图片" c={<AssetPicker value={(d.file as string) || ''} onChange={v => f('file', v)} assets={assets} filter={['cg']} />} />
        <L l="CG名称 (画廊用)" c={<PropInput value={(d.cgName as string) || ''} onChange={v => f('cgName', v)} placeholder="初遇" />} />
      </>;

    case 'endname':
      return <L l="结局名称" c={<PropInput value={(d.name as string) || ''} onChange={v => f('name', v)} placeholder="真结局" />} />;

    case 'end':
      const chapters = useStore.getState().chapters;
      const nc = d.nextChapter as string | undefined;
      const otherChs = chapters.filter(c => c.id !== useStore.getState().activeChapterId);
      return <div style={{ display:'flex', flexDirection:'column', gap:8, fontSize:12 }}>
        <div style={{ fontSize:10, color:'var(--fg-dim)', fontWeight:600 }}>节点行为</div>
        <select value={nc || ''} onChange={e => f('nextChapter', e.target.value || undefined)}
          style={{ width:'100%', padding:'5px 8px', fontSize:12, background:'var(--input-bg)', border:'1px solid var(--input-border)', borderRadius:4, color:'var(--fg)', outline:'none' }}>
          <option value="">结束游戏</option>
          {otherChs.map(ch => <option key={ch.id} value={ch.id}>跳转到章节 → {ch.name}</option>)}
        </select>
        {nc && otherChs.length === 0 && <div style={{ fontSize:10, color:'#f59e0b' }}>没有其他章节可供跳转</div>}
      </div>;

    case 'label':
      return <L l="标签名 (同一标签名=同一子画布)" c={<PropInput value={(d.name as string) || ''} onChange={v => f('name', v)} placeholder="CHAPTER1" />} />;

    case 'raw':
      return <L l="PGN脚本片段" c={<PropInput value={(d.script as string) || ''} onChange={v => f('script', v)} rows={8} placeholder="直接输入 PGN 命令..." />} />;

    default:
      return <p style={{ color: '#555', fontSize: 12 }}>此节点无额外属性</p>;
  }
};
