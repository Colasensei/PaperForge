// ========================================
// ProjectSettings — 项目设置
// 选项卡：项目信息 | 主界面外观
// ========================================

import React, { useState, useCallback, useRef } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  meta: Record<string, string> & { update: (p: Record<string, string>) => void; fields: string[]; labels: Record<string, string> };
  onSave?: () => void;
  onAddImage?: (name: string, blob: Blob, dataUrl: string) => void;
  assetDataUrls?: Record<string, string>;
}

type Tab = 'info' | 'appearance';

const getDefaults = () => [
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

export const ProjectSettings: React.FC<Props> = ({ open, onClose, meta, onSave, onAddImage, assetDataUrls }) => {
  const [tab, setTab] = useState<Tab>('info');
  const [uiControls, setUiControls] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('pf_ui_layout');
      if (saved) return JSON.parse(saved);
      const d = getDefaults();
      localStorage.setItem('pf_ui_layout', JSON.stringify(d));
      return d;
    } catch { return getDefaults(); }
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingImgTarget, setPendingImgTarget] = useState<string | null>(null);

  const saveUI = useCallback(() => {
    localStorage.setItem('pf_ui_layout', JSON.stringify(uiControls));
    onSave?.();
  }, [uiControls, onSave]);

  const bgCtrl    = uiControls.find((c: any) => c.id === 'bg_main');
  const logoCtrl  = uiControls.find((c: any) => c.id === 'logo');
  const titleCtrl = uiControls.find((c: any) => c.id === 'title');
  const bgmCtrl   = uiControls.find((c: any) => c.id === 'bgm_main');
  const [gameFont, setGameFont] = useState(() => localStorage.getItem('pf_game_font') || '__default__');
  // Font assets from imported assets
  const fontAssets: string[] = assetDataUrls ? Object.keys(assetDataUrls).filter(k => /\.(ttf|otf|woff2?)$/i.test(k)) : [];

  const updateProp = (id: string, key: string, value: string) => {
    setUiControls(prev => prev.map((c: any) => c.id === id ? { ...c, props: { ...c.props, [key]: value } } : c));
  };

  const triggerImagePick = (ctrlId: string, propKey: string) => {
    setPendingImgTarget(`${ctrlId}::${propKey}`);
    setTimeout(() => fileInputRef.current?.click(), 10);
  };

  const triggerAudioPick = (ctrlId: string, propKey: string) => {
    setPendingImgTarget(`${ctrlId}::${propKey}`);
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.mp3,.ogg,.wav';
    inp.onchange = () => {
      const file = inp.files?.[0];
      if (!file || !pendingImgTarget) return;
      const [cid, propKey2] = pendingImgTarget.split('::');
      const reader = new FileReader();
      reader.onload = () => {
        updateProp(cid, propKey2, file.name);
        if (onAddImage) onAddImage(file.name, file, reader.result as string);
        saveUI();
      };
      reader.readAsDataURL(file);
      setPendingImgTarget(null);
    };
    inp.click();
  };

  const onImgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pendingImgTarget) return;
    const [cid, propKey] = pendingImgTarget.split('::');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      updateProp(cid, propKey, file.name);
      if (onAddImage) onAddImage(file.name, file, dataUrl);
      saveUI();
    };
    reader.readAsDataURL(file);
    setPendingImgTarget(null);
    e.target.value = '';
  };

  if (!open) return null;

  const inputStyle: React.CSSProperties = {
    background: 'var(--input-bg)', border: '1px solid var(--border-strong)',
    borderRadius: 6, padding: '6px 10px', color: 'var(--fg)',
    fontSize: 12, fontFamily: 'inherit', outline: 'none', width: '100%',
  };

  return (
    <div style={{ position:'fixed', inset:0, zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.5)' }}>
      <input ref={fileInputRef} type="file" accept="image/*,audio/*" style={{ display:'none' }} onChange={onImgChange} />
      <div style={{ width:600, maxHeight:'82vh', background:'var(--bg-panel)', border:'1px solid var(--border-strong)', borderRadius:12, overflow:'hidden', boxShadow:'0 16px 48px rgba(0,0,0,0.4)', display:'flex', flexDirection:'column' }}>

        {/* Header */}
        <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <span style={{ fontSize:14, fontWeight:700, color:'var(--fg)' }}>项目设置</span>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--fg-dim)', fontSize:16, cursor:'pointer', padding:4 }}>✕</button>
        </div>

        {/* Tabs */}
        <div style={{ display:'flex', borderBottom:'1px solid var(--border)' }}>
          {([
            { key:'info', label:'项目信息' },
            { key:'appearance', label:'主界面外观' },
          ] as { key: Tab; label: string }[]).map(t => (
            <div key={t.key} onClick={() => setTab(t.key)}
              style={{ padding:'8px 20px', fontSize:12, cursor:'pointer',
                color: tab === t.key ? 'var(--accent)' : 'var(--fg-dim)',
                borderBottom: tab === t.key ? '2px solid var(--accent)' : '2px solid transparent',
                fontWeight: tab === t.key ? 600 : 400,
              }}>{t.label}</div>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex:1, overflowY:'auto', padding:20 }}>
          {tab === 'info' ? (
            <div>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:14 }}>基本信息</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                {meta.fields.map(f => (
                  <label key={f} style={{ display:'flex', flexDirection:'column', gap:3, fontSize:11, color:'var(--fg-dim)' }}>
                    {meta.labels[f]}
                    <input value={meta[f] || ''} onChange={e => meta.update({ [f]: e.target.value })} style={inputStyle} />
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:14 }}>主界面外观设置</div>

              {/* 背景 */}
              <div style={{ marginBottom:16, padding:12, background:'var(--bg-sidebar)', borderRadius:8 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:8 }}>主界面背景</div>
                <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:8 }}>
                  <button onClick={() => triggerImagePick('bg_main', 'src')}
                    style={{ padding:'6px 14px', fontSize:11, background:'rgba(96,165,250,0.1)', border:'1px solid rgba(96,165,250,0.2)', borderRadius:5, color:'#60a5fa', cursor:'pointer' }}>
                    {bgCtrl?.props.src ? '更换背景图片' : '选择背景图片'}
                  </button>
                  {bgCtrl?.props.src && (
                    <button onClick={() => { updateProp('bg_main', 'src', ''); saveUI(); }}
                      style={{ padding:'6px 12px', fontSize:11, background:'rgba(248,113,113,0.1)', border:'1px solid rgba(248,113,113,0.2)', borderRadius:5, color:'#f87171', cursor:'pointer' }}>移除</button>
                  )}
                  <span style={{ fontSize:10, color:'#666', flex:1, textAlign:'right', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {bgCtrl?.props.src || '使用纯色背景'}
                  </span>
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <span style={{ fontSize:10, color:'#888' }}>背景色</span>
                  <input type="color" value={bgCtrl?.props.color || '#1a1a2e'}
                    onChange={e => { updateProp('bg_main', 'color', e.target.value); saveUI(); }}
                    style={{ width:28, height:24, border:'1px solid var(--border)', borderRadius:4, cursor:'pointer', padding:0 }} />
                  <input value={bgCtrl?.props.color || ''} onChange={e => { updateProp('bg_main', 'color', e.target.value); saveUI(); }}
                    placeholder="#1a1a2e"
                    style={{ flex:1, padding:'4px 8px', fontSize:11, background:'var(--input-bg)', border:'1px solid var(--border-strong)', borderRadius:4, color:'var(--fg)', outline:'none' }} />
                </div>
              </div>

              {/* Logo */}
              <div style={{ marginBottom:16, padding:12, background:'var(--bg-sidebar)', borderRadius:8 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:8 }}>Logo 图片</div>
                <div style={{ fontSize:10, color:'#888', marginBottom:6 }}>设置后将替换标题文字，在屏幕上左对齐显示。</div>
                <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                  <button onClick={() => triggerImagePick('logo', 'src')}
                    style={{ padding:'6px 14px', fontSize:11, background:'rgba(96,165,250,0.1)', border:'1px solid rgba(96,165,250,0.2)', borderRadius:5, color:'#60a5fa', cursor:'pointer' }}>
                    {logoCtrl?.props.src ? '更换 Logo' : '选择 Logo 文件'}
                  </button>
                  {logoCtrl?.props.src && (
                    <button onClick={() => { updateProp('logo', 'src', ''); saveUI(); }}
                      style={{ padding:'6px 12px', fontSize:11, background:'rgba(248,113,113,0.1)', border:'1px solid rgba(248,113,113,0.2)', borderRadius:5, color:'#f87171', cursor:'pointer' }}>移除</button>
                  )}
                  <span style={{ fontSize:10, color:'#666', flex:1, textAlign:'right', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {logoCtrl?.props.src || '未设置'}
                  </span>
                </div>
              </div>

              {/* 标题文字 */}
              <div style={{ marginBottom:16, padding:12, background:'var(--bg-sidebar)', borderRadius:8 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:8 }}>标题文字</div>
                <div style={{ fontSize:10, color:'#888', marginBottom:6 }}>未设置 Logo 时显示的标题文字，左对齐。</div>
                <input value={titleCtrl?.props.text || ''} onChange={e => { updateProp('title', 'text', e.target.value); saveUI(); }} style={inputStyle} />
              </div>

              {/* BGM */}
              <div style={{ marginBottom:16, padding:12, background:'var(--bg-sidebar)', borderRadius:8 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:8 }}>主界面背景音乐</div>
                <div style={{ fontSize:10, color:'#888', marginBottom:6 }}>选择主界面播放的背景音乐文件。</div>
                <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                  <button onClick={() => triggerAudioPick('bgm_main', 'src')}
                    style={{ padding:'6px 14px', fontSize:11, background:'rgba(96,165,250,0.1)', border:'1px solid rgba(96,165,250,0.2)', borderRadius:5, color:'#60a5fa', cursor:'pointer' }}>
                    {bgmCtrl?.props?.src ? '更换 BGM' : '选择 BGM 文件'}
                  </button>
                  {bgmCtrl?.props?.src && (
                    <button onClick={() => { updateProp('bgm_main', 'src', ''); saveUI(); }}
                      style={{ padding:'6px 12px', fontSize:11, background:'rgba(248,113,113,0.1)', border:'1px solid rgba(248,113,113,0.2)', borderRadius:5, color:'#f87171', cursor:'pointer' }}>移除</button>
                  )}
                  <span style={{ fontSize:10, color:'#666', flex:1, textAlign:'right', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {bgmCtrl?.props?.src || '未设置'}
                  </span>
                </div>
              </div>

              {/* 字体 */}
              <div style={{ marginBottom:16, padding:12, background:'var(--bg-sidebar)', borderRadius:8 }}>
                <div style={{ fontSize:12, fontWeight:600, color:'var(--fg)', marginBottom:8 }}>游戏字体</div>
                <div style={{ fontSize:10, color:'#888', marginBottom:6 }}>选择已导入的字体或使用系统默认。</div>
                <select value={gameFont} onChange={e => { setGameFont(e.target.value); localStorage.setItem('pf_game_font', e.target.value); }}
                  style={{ width:'100%', padding:'6px 8px', fontSize:11, background:'var(--input-bg)', border:'1px solid var(--border-strong)', borderRadius:6, color:'var(--fg)', outline:'none' }}>
                  <option value="__default__">系统默认</option>
                  {fontAssets.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding:'10px 20px', borderTop:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <button onClick={() => {
            const d = getDefaults();
            setUiControls(d);
            localStorage.setItem('pf_ui_layout', JSON.stringify(d));
            onSave?.();
          }} style={{ padding:'6px 14px', fontSize:11, background:'rgba(248,113,113,0.08)', border:'1px solid rgba(248,113,113,0.2)', borderRadius:6, color:'#f87171', cursor:'pointer' }}>
            重置为默认
          </button>
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={onClose} style={{ padding:'6px 16px', fontSize:11, background:'transparent', border:'1px solid var(--border)', borderRadius:6, color:'var(--fg-dim)', cursor:'pointer' }}>取消</button>
            <button onClick={() => { saveUI(); onClose(); }}
              style={{ padding:'6px 20px', fontSize:11, background:'var(--accent)', border:'none', borderRadius:6, color:'#fff', cursor:'pointer', fontWeight:600 }}>保存</button>
          </div>
        </div>
      </div>
    </div>
  );
};
