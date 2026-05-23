// ========================================
// PaperForge v5 — 纸页工坊
// 标签子画布 · 资产分类导入 · 资产选择器 · 无emoji
// ========================================

import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { ReactFlow, Background, MiniMap, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import JSZip from 'jszip';
import PvnNode from './nodes/PvnNode';
import { NODE_DEFS, CATS, type NodeData, type ImportedAsset, ASSET_CATS, type AssetCategory } from './nodes/types';
import { useStore } from './store/editorStore';
import { exportPGN } from './engine/pgnExport';
import { parsePGNToFlow } from './engine/pgnImport';
import { validateFlow, type FlowIssue } from './engine/validator';
import { PropEdit, PropInput } from './components/PropEdit';
import { DebugModal } from './components/DebugModal';
import { DocPanel } from './components/DocPanel';
import { AboutPanel } from './components/AboutPanel';
import './index.css';

const nodeTypes = { pvnNode: PvnNode };

// 画布内自定义控件（可用 useReactFlow）
const FlowControls: React.FC<{ onLayout: () => void; focusNodeId: string | null }> = ({ onLayout, focusNodeId }) => {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  useEffect(() => {
    if (focusNodeId) {
      fitView({ nodes: [{ id: focusNodeId }], duration: 300, maxZoom: 1.5 });
    }
  }, [focusNodeId, fitView]);
  const btns = [
    { k: '+', t: '放大', fn: () => zoomIn() },
    { k: '-', t: '缩小', fn: () => zoomOut() },
    { k: '⊡', t: '适应画布', fn: () => fitView() },
    { k: '▦', t: '整理布局', fn: onLayout },
  ];
  return (
    <div style={{ position: 'absolute', bottom: 12, left: 12, display: 'flex', flexDirection: 'column', gap: 2, zIndex: 5 }}>
      {btns.map(b => (
        <button key={b.k} onClick={b.fn} title={b.t}
          style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: '#1a1a2e', border: '1px solid #2e2e4a', borderRadius: 4, color: '#888', fontSize: 13,
            cursor: 'pointer', lineHeight: 1 }}>{b.k}</button>
      ))}
    </div>
  );
};

const useProjectMeta = () => {
  const [meta, setMeta] = useState(() => { try { return JSON.parse(localStorage.getItem('pf_meta') || '{}'); } catch { return {}; } });
  const update = (p: Partial<{ title: string; author: string; version: string }>) => { const n = { ...meta, ...p }; setMeta(n); localStorage.setItem('pf_meta', JSON.stringify(n)); };
  return { title: meta.title || '', author: meta.author || '', version: meta.version || '1.0', update };
};

const MetaRow = React.memo(({ l, v, onChange }: { l: string; v: string; onChange: (x: string) => void }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 8, fontSize: 11, color: '#8888a0' }}>{l}<PropInput value={v} onChange={onChange} /></label>
));

export const App: React.FC = () => {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, addNode, updateNode, removeSelected, selectedId, selectedEdgeId, select, selectEdge, clear, deleteEdge, duplicateNode } = useStore();
  const [assets, setAssets] = useState<ImportedAsset[]>([]);
  const [openCats, setOpenCats] = useState<Set<string>>(new Set(['流程', '演出']));
  const [importCat, setImportCat] = useState<AssetCategory>('bg');
  const [tab, setTab] = useState<'open' | 'save' | 'import' | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [scriptEdit, setScriptEdit] = useState(''); // 手动编辑的脚本
  const [scriptDirty, setScriptDirty] = useState(false); // 是否手动编辑过
  // 上下文菜单
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; type: 'node' | 'edge'; id: string } | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);

  // 实时脚本
  const liveScript = useMemo(() => exportPGN(nodes, edges), [nodes, edges]);
  const preview = scriptDirty ? scriptEdit : liveScript;

  // 实时校验
  const issues = useMemo(() => validateFlow(nodes, edges), [nodes, edges]);
  const errorCount = issues.filter(i => i.type === 'error').length;
  const warnCount = issues.filter(i => i.type === 'warning').length;
  const infoCount = issues.filter(i => i.type === 'info').length;
  const rfRef = useRef<HTMLDivElement>(null);
  const meta = useProjectMeta();

  const sel = nodes.find(n => n.id === selectedId);
  const selData = sel?.data as NodeData | undefined;
  const selEdge = edges.find(e => e.id === selectedEdgeId);

  const nameList = useMemo(() => {
    const s = new Set<string>(); for (const n of nodes) { const d = n.data as NodeData; if ((d.type === 'say' || d.type === 'char') && d.name) s.add(d.name); } return [...s];
  }, [nodes]);

  const onDragStart = (e: React.DragEvent, type: string) => e.dataTransfer.setData('nodeType', type);
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); const t = e.dataTransfer.getData('nodeType'); if (!t || !rfRef.current) return;
    const r = rfRef.current.getBoundingClientRect(); addNode(t, { x: e.clientX - r.left - 80, y: e.clientY - r.top - 25 });
  }, [addNode]);

  // 触摸设备：点击左面板节点 → 添加到画布中央
  const addAtCenter = useCallback((type: string) => {
    if (!rfRef.current) return;
    const r = rfRef.current.getBoundingClientRect();
    addNode(type, { x: r.width / 2 - 80 + Math.random() * 40, y: r.height / 2 - 25 + Math.random() * 40 });
  }, [addNode]);

  const doExport = () => { setScriptEdit(liveScript); setScriptDirty(false); };

  const downloadPGN = () => {
    const p = scriptDirty ? scriptEdit : liveScript;
    const b = new Blob([p], { type: 'text/plain' }); const u = URL.createObjectURL(b);
    const a = document.createElement('a'); a.href = u; a.download = 'game.pgn'; a.click(); URL.revokeObjectURL(u);
  };

  const downloadZIP = async () => {
    const zip = new JSZip(); zip.file('game.pgn', scriptDirty ? scriptEdit : liveScript);
    const folders: Record<string, string> = { bg: 'archive/bg/', char: 'archive/char/', cg: 'archive/cg/', bgm: 'archive/bgm/', sfx: 'archive/sfx/', video: 'archive/video/', other: 'archive/' };
    for (const a of assets) zip.file((folders[a.category] || 'archive/') + a.name, a.blob);
    const blob = await zip.generateAsync({ type: 'blob' }); const u = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = u; a.download = 'game.zip'; a.click(); URL.revokeObjectURL(u);
  };

  const handleImport = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/*,audio/*,video/*';
    inp.onchange = () => {
      Array.from(inp.files || []).forEach(file => {
        const r = new FileReader(); r.onload = () => setAssets(prev => [...prev, { name: file.name, dataUrl: r.result as string, blob: file, category: importCat }]); r.readAsDataURL(file);
      });
    }; inp.click();
  };

  const removeAsset = (i: number) => setAssets(prev => prev.filter((_, j) => j !== i));
  const importZIP = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip';
    inp.onchange = async () => {
      const file = inp.files?.[0]; if (!file) return;
      try {
        const zip = await JSZip.loadAsync(file);
        // 找 game.pgn
        const pgnFile = zip.file('game.pgn');
        if (pgnFile) {
          const pgnText = await pgnFile.async('string');
          setPreview(pgnText);
        }
        // 导入资产
        const folders = ['archive/bg/', 'archive/char/', 'archive/cg/', 'archive/bgm/', 'archive/sfx/', 'archive/video/', 'archive/'];
        for (const folder of folders) {
          const cat = folder === 'archive/bg/' ? 'bg' : folder === 'archive/char/' ? 'char' : folder === 'archive/cg/' ? 'cg' : folder === 'archive/bgm/' ? 'bgm' : folder === 'archive/sfx/' ? 'sfx' : folder === 'archive/video/' ? 'video' : 'other';
          const files = zip.folder(folder);
          if (files) {
            const entries = Object.keys(zip.files).filter(k => k.startsWith(folder) && k !== folder);
            for (const key of entries) {
              const f = zip.file(key); if (!f) continue;
              const blob = await f.async('blob');
              const dataUrl = await new Promise<string>(r => { const reader = new FileReader(); reader.onload = () => r(reader.result as string); reader.readAsDataURL(blob); });
              const name = key.replace(folder, '');
              setAssets(prev => [...prev, { name, dataUrl, blob, category: cat as AssetCategory }]);
            }
          }
        }
      } catch (e) { console.error('ZIP import failed', e); }
    }; inp.click();
  };

  const handleClear = () => { if (window.confirm('确定清空所有节点、连线和导入的资产吗？此操作不可撤销。')) { clear(); setAssets([]); setPreview(''); } };

  // 自动整理布局：BFS 分层，每层纵向排列
  const autoLayoutNodes = useCallback(() => {
    const state = useStore.getState();
    const ns = state.nodes, es = state.edges;
    if (ns.length === 0) return;

    const nodeMap = new Map(ns.map(n => [n.id, n]));
    const adj = new Map<string, string[]>();
    const inDeg = new Map<string, number>();
    for (const n of ns) { adj.set(n.id, []); inDeg.set(n.id, 0); }
    for (const e of es) {
      if (adj.has(e.source) && inDeg.has(e.target)) {
        adj.get(e.source)!.push(e.target);
        inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1);
      }
    }

    // 找根：entry 或入度为 0 的非 label 节点
    const roots = ns.filter(n => {
      const d = n.data as NodeData;
      return d.type === 'entry' || (inDeg.get(n.id) === 0 && d.type !== 'label');
    });
    const startNodes = roots.length > 0 ? roots : [ns[0]];

    // BFS 分层
    const layer = new Map<string, number>();
    const queue: string[] = [...startNodes.map(n => n.id)];
    for (const id of queue) layer.set(id, 0);
    let qi = 0;
    while (qi < queue.length) {
      const cur = queue[qi++];
      const cl = layer.get(cur) || 0;
      for (const next of (adj.get(cur) || [])) {
        if (!layer.has(next)) { layer.set(next, cl + 1); queue.push(next); }
      }
    }
    // 未访问到的节点放在最后
    let maxLayer = 0;
    for (const l of layer.values()) if (l > maxLayer) maxLayer = l;
    for (const n of ns) { if (!layer.has(n.id)) layer.set(n.id, ++maxLayer); }

    // 按层分组
    const groups = new Map<number, typeof ns>();
    for (const n of ns) {
      const l = layer.get(n.id) || 0;
      if (!groups.has(l)) groups.set(l, []);
      groups.get(l)!.push(n);
    }

    // 布局常量
    const H_GAP = 260, V_GAP = 90, START_X = 40, START_Y = 60;
    const sortedLayers = [...groups.keys()].sort((a, b) => a - b);

    const newNodes = ns.map(n => ({ ...n })); // shallow copy
    for (const l of sortedLayers) {
      const gn = groups.get(l)!;
      // 标签节点放在每层最下方，其他节点按类型排序
      gn.sort((a, b) => {
        const da = a.data as NodeData, db = b.data as NodeData;
        if (da.type === 'label' && db.type !== 'label') return 1;
        if (da.type !== 'label' && db.type === 'label') return -1;
        return 0;
      });
      const totalH = (gn.length - 1) * V_GAP;
      gn.forEach((n, i) => {
        const target = newNodes.find(nn => nn.id === n.id);
        if (target) {
          target.position = { x: START_X + l * H_GAP, y: START_Y + i * V_GAP - totalH / 2 };
        }
      });
    }
    useStore.setState({ nodes: newNodes });
  }, []);
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Delete' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
      const state = useStore.getState();
      if (state.selectedEdgeId) {
        useStore.setState({ edges: state.edges.filter(ed => ed.id !== state.selectedEdgeId), selectedEdgeId: null });
      } else {
        removeSelected();
      }
    }
  }, [removeSelected]);

  // 节点统计
  const nodeStats = useMemo(() => {
    const m = new Map<string, number>(); for (const n of nodes) { const d = n.data as NodeData; m.set(d.type, (m.get(d.type) || 0) + 1); } return m;
  }, [nodes]);

  const menuBtn: React.CSSProperties = { display: 'block', width: '100%', padding: '6px 12px', fontSize: 12, background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', textAlign: 'left', borderRadius: 4 };
  const menuBtnHover = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; };
  const menuBtnLeave = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'none'; };

  const handleDeleteNode = (nodeId: string) => {
    useStore.setState(s => ({
      nodes: s.nodes.filter(n => n.id !== nodeId),
      edges: s.edges.filter(e => e.source !== nodeId && e.target !== nodeId),
      selectedId: null,
    }));
    setCtxMenu(null);
  };

  return (
    <div className="app" onKeyDown={handleKeyDown} tabIndex={0}>
      {/* 左面板 */}
      <aside className="left-panel">
        <div className="logo" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>纸页工坊 <span style={{ fontSize: 10, color: '#555', fontWeight: 400 }}>PaperForge</span></span>
          <button onClick={() => setAboutOpen(true)} title="关于"
            style={{ padding: '2px 8px', fontSize: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid #2e2e4a', borderRadius: 4, color: '#888', cursor: 'pointer' }}>关于</button>
          <button onClick={() => setDocOpen(true)} title="查看使用文档"
            style={{ padding: '2px 8px', fontSize: 10, background: 'rgba(96,165,250,0.1)', border: '1px solid rgba(96,165,250,0.3)', borderRadius: 4, color: '#60a5fa', cursor: 'pointer' }}>文档</button>
        </div>
        <div className="accordion">
          {CATS.map(cat => (
            <div key={cat} className="acc-section">
              <div className="acc-header" onClick={() => setOpenCats(prev => { const n = new Set(prev); n.has(cat) ? n.delete(cat) : n.add(cat); return n; })} title={openCats.has(cat) ? '折叠' : '展开'}>
                <span className="acc-arrow">{openCats.has(cat) ? 'v' : '>'}</span>
                <span className="acc-label">{cat}</span>
                <span className="acc-count">{NODE_DEFS.filter(d => d.cat === cat).length}</span>
              </div>
              {openCats.has(cat) && <div className="acc-body">{NODE_DEFS.filter(d => d.cat === cat).map(d => (
                <div key={d.type} className="nitem" draggable onDragStart={e => onDragStart(e, d.type)} onClick={() => addAtCenter(d.type)} style={{ borderLeftColor: d.color }} title={d.desc + '（点击添加，或拖动到画布）'}>
                  <span className="ndot" style={{ background: d.color }} /><span className="nlbl">{d.label}</span>
                </div>
              ))}</div>}
            </div>
          ))}
        </div>

        <div className="props-section">
          <div className="props-title">属性</div>
          {(!selData || selData.type === 'entry') ? (
            <div>
              <MetaRow l="游戏标题" v={meta.title} onChange={v => meta.update({ title: v })} />
              <MetaRow l="作者" v={meta.author} onChange={v => meta.update({ author: v })} />
              <MetaRow l="版本号" v={meta.version} onChange={v => meta.update({ version: v })} />
            </div>
          ) : <PropEdit data={selData} onChange={d => selectedId && updateNode(selectedId, d)} nameList={nameList} assets={assets} />}
        </div>
      </aside>

      {/* 中间画布 */}
      <main className="canvas" ref={rfRef}>
        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, n) => { select(n.id); setCtxMenu(null); }}
          onEdgeClick={(_, e) => { selectEdge(e.id); setCtxMenu(null); }}
          onNodeContextMenu={(e, n) => { e.preventDefault(); setCtxMenu({ x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY, type: 'node', id: n.id }); }}
          onEdgeContextMenu={(e, e2) => { e.preventDefault(); setCtxMenu({ x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY, type: 'edge', id: e2.id }); }}
          onPaneClick={() => { select(null); selectEdge(null); setCtxMenu(null); }}
          onDrop={onDrop} onDragOver={e => e.preventDefault()} nodeTypes={nodeTypes} fitView
          deleteKeyCode={null}
          panOnScroll={true} zoomOnScroll={false}
          connectionRadius={30}
          nodesDraggable={true} nodesConnectable={true}
          style={{ background: '#0f0f1a' }}>
          <Background color="#1e1e3a" gap={20} />
          <FlowControls onLayout={autoLayoutNodes} focusNodeId={focusNodeId} />
          <MiniMap style={{ background: '#1a1a2e' }} nodeColor={n => NODE_DEFS.find(d => d.type === (n.data as NodeData)?.type)?.color || '#64748b'} />
        </ReactFlow>

        {/* 上下文菜单 */}
        {ctxMenu && (
          <>
            <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setCtxMenu(null)} onContextMenu={e => { e.preventDefault(); setCtxMenu(null); }} />
            <div style={{ position: 'fixed', zIndex: 100, left: ctxMenu.x, top: ctxMenu.y, background: '#1e1e3a', border: '1px solid #2e2e4a', borderRadius: 8, padding: 4, minWidth: 140, boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
            {ctxMenu.type === 'node' && (
              <>
                <button onClick={(e) => { e.stopPropagation(); select(ctxMenu.id); setCtxMenu(null); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>选中节点</button>
                <button onClick={(e) => { e.stopPropagation(); duplicateNode(ctxMenu.id); setCtxMenu(null); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>复制节点</button>
                <button onClick={(e) => { e.stopPropagation(); handleDeleteNode(ctxMenu.id); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>删除节点</button>
              </>
            )}
            {ctxMenu.type === 'edge' && (
              <button onClick={(e) => { e.stopPropagation(); deleteEdge(ctxMenu.id); setCtxMenu(null); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>删除连线</button>
            )}
          </div>
          </>
        )}
      </main>

      {/* 右面板 */}
      <aside className="right-panel">
        {/* 工具栏：三个选项卡 */}
        <div className="r-toolbar">
          <button onClick={() => setTab(t => t === 'open' ? null : 'open')} className={`r-btn ${tab === 'open' ? 'r-btn-on' : ''}`}>打开</button>
          <button onClick={() => setTab(t => t === 'save' ? null : 'save')} className={`r-btn ${tab === 'save' ? 'r-btn-on' : ''}`}>保存</button>
          <button onClick={() => setTab(t => t === 'import' ? null : 'import')} className={`r-btn ${tab === 'import' ? 'r-btn-on' : ''}`}>导入资产</button>
        </div>

        {/* 选项卡面板 */}
        {tab === 'open' && (
          <div className="r-section">
            <div className="r-section-hd">打开项目</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <button onClick={importZIP} className="r-btn" style={{ width: '100%', justifyContent: 'flex-start', padding: '6px 10px' }}>导入 ZIP 整包</button>
              <button onClick={() => { setPreview(''); alert('暂不支持直接导入 .pgn，请导入 ZIP 包。'); }} className="r-btn" style={{ width: '100%', justifyContent: 'flex-start', padding: '6px 10px' }}>导入 .pgn 脚本</button>
            </div>
          </div>
        )}
        {tab === 'save' && (
          <div className="r-section">
            <div className="r-section-hd">保存/导出</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <button onClick={doExport} className="r-btn" style={{ width: '100%', justifyContent: 'flex-start', padding: '6px 10px' }}>同步脚本（放弃手动编辑）</button>
              <button onClick={downloadPGN} className="r-btn" style={{ width: '100%', justifyContent: 'flex-start', padding: '6px 10px' }}>下载 .pgn 脚本</button>
              <button onClick={downloadZIP} className="r-btn" style={{ width: '100%', justifyContent: 'flex-start', padding: '6px 10px', color: '#4ade80' }}>下载 .zip 整包</button>
            </div>
          </div>
        )}
        {tab === 'import' && (
          <div className="r-section">
            <div className="r-section-hd">导入资产</div>
            <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
              <select value={importCat} onChange={e => setImportCat(e.target.value as AssetCategory)} className="r-sel" style={{ flex: 1 }}>
                {ASSET_CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <button onClick={handleImport} className="r-btn">选择文件</button>
            </div>
            <button onClick={importZIP} className="r-btn" style={{ width: '100%', justifyContent: 'flex-start', padding: '4px 10px', fontSize: 10 }}>从 ZIP 导入资产</button>
          </div>
        )}

        {/* 连线属性 */}
        {selectedEdgeId && selEdge && (
          <div className="r-section">
            <div className="r-section-hd">连线属性</div>
            <div style={{ fontSize: 10, color: '#888', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div><span style={{ color: '#555' }}>来源: </span>
                {(() => { const sn = nodes.find(n => n.id === selEdge.source); const sd = sn?.data as NodeData; return sd ? `${NODE_DEFS.find(d => d.type === sd.type)?.label || sd.type}${selEdge.sourceHandle ? ` (${selEdge.sourceHandle})` : ''}` : selEdge.source; })()}
              </div>
              <div><span style={{ color: '#555' }}>目标: </span>
                {(() => { const tn = nodes.find(n => n.id === selEdge.target); const td = tn?.data as NodeData; return td ? `${NODE_DEFS.find(d => d.type === td.type)?.label || td.type}` : selEdge.target; })()}
              </div>
              <div style={{ color: '#555', marginTop: 2, fontSize: 9 }}>按 Delete 删除此连线</div>
            </div>
          </div>
        )}

        {/* 资产库 */}
        <div className="r-section">
          <div className="r-section-hd">资产库 {assets.length > 0 && `(${assets.length})`}</div>
          <div className="r-assets">
            {assets.length === 0 ? <div className="r-empty">暂无资产</div> :
              ASSET_CATS.map(cat => {
                const items = assets.filter(a => a.category === cat.key);
                if (items.length === 0) return null;
                return (<div key={cat.key} className="r-asset-group">
                  <div className="r-asset-cat">{cat.label} {items.length}</div>
                  {items.map((a, i) => {
                    const idx = assets.indexOf(a);
                    return (<div key={i} className="r-asset-item" draggable onDragStart={e => e.dataTransfer.setData('text/plain', a.name)} title={a.name}>
                      {a.dataUrl.match(/^data:image/) && <img src={a.dataUrl} alt="" />}
                      <span>{a.name}</span>
                      <button onClick={() => removeAsset(idx)}>x</button>
                    </div>);
                  })}
                </div>);
              })}
          </div>
        </div>

        {/* 仪表盘 */}
        <div className="r-section">
          <div className="r-section-hd">仪表盘</div>
          <div className="r-dash">
            {[
              ['节点', nodes.length, '#60a5fa'], ['连线', edges.length, '#f59e0b'], ['资产', assets.length, '#34d399'],
              ['标签', nodeStats.get('label') || 0, '#a3e635'], ['对话', nodeStats.get('say') || 0, '#60a5fa'],
              ['选择', nodeStats.get('choice') || 0, '#f59e0b'], ['条件', nodeStats.get('if') || 0, '#ef4444'],
              ['背景', nodeStats.get('bg') || 0, '#34d399'], ['立绘', nodeStats.get('char') || 0, '#f472b6'],
              ['音乐', nodeStats.get('bgm') || 0, '#fb923c'], ['CG', nodeStats.get('show') || 0, '#e879f9'],
              ['行数', preview ? preview.split('\n').length : 0, '#8888a0'],
            ].map(([l, v, c]) => (
              <div key={l} className="r-dash-item" style={{ borderLeftColor: c as string }}>
                <span className="r-dash-val">{v as number}</span>
                <span className="r-dash-lbl">{l as string}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 脚本预览 */}
        <div className="r-section r-section-grow">
          <div className="r-section-hd" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>脚本 {preview ? `(${preview.split('\n').length} 行)` : ''}{scriptDirty && <span style={{ color: '#f59e0b', fontSize: 9 }}> 已编辑</span>}</span>
            {scriptDirty && (
              <button onClick={() => {
                const result = parsePGNToFlow(scriptEdit);
                if (result.errors.length > 0 && !window.confirm(`解析有 ${result.errors.length} 个问题:\n${result.errors.slice(0, 3).join('\n')}\n\n仍然应用？`)) return;
                useStore.setState({ nodes: result.nodes, edges: result.edges, selectedId: null });
                setScriptDirty(false);
              }} style={{ fontSize: 9, padding: '2px 6px', background: 'rgba(163,230,53,0.1)', border: '1px solid rgba(163,230,53,0.3)', borderRadius: 3, color: '#a3e635', cursor: 'pointer' }}>应用到图</button>
            )}
          </div>
          <textarea
            className="r-script"
            value={preview}
            onChange={e => { setScriptEdit(e.target.value); setScriptDirty(true); }}
            style={{ width: '100%', flex: 1, resize: 'none', border: 'none', outline: 'none',
              background: '#0a0a14', color: '#55cc88', fontFamily: 'Consolas,monospace', fontSize: 9,
              lineHeight: 1.5, padding: 6, borderRadius: 6, border: '1px solid #1e1e3a' }}
            spellCheck={false}
          />
        </div>

        {/* 调试与构建 */}
        <div className="r-section">
          <div className="r-section-hd">调试与构建 {issues.length > 0 && <span style={{ color: errorCount > 0 ? '#f87171' : warnCount > 0 ? '#f59e0b' : '#60a5fa' }}>({errorCount > 0 ? `${errorCount} 错` : ''}{errorCount > 0 && warnCount > 0 ? ' ' : ''}{warnCount > 0 ? `${warnCount} 警` : ''}{infoCount > 0 ? ` ${infoCount} 信` : ''})</span>}</div>
          <button onClick={() => setDebugOpen(true)} disabled={errorCount > 0}
            className="r-btn" style={{ width: '100%', justifyContent: 'center', padding: '5px 0', fontSize: 11, opacity: errorCount > 0 ? 0.4 : 1 }}>
            调试{errorCount > 0 ? `（${errorCount} 个错误待修复）` : ''}
          </button>
          {/* 校验问题列表 */}
          {issues.length > 0 && (
            <div style={{ marginTop: 6, maxHeight: 120, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {issues.slice(0, 8).map((iss, i) => (
                <div key={i} onClick={() => { if (iss.nodeId) { select(iss.nodeId); setFocusNodeId(iss.nodeId); } }} title="点击定位节点"
                  style={{ fontSize: 9, padding: '3px 6px', borderRadius: 3, cursor: iss.nodeId ? 'pointer' : 'default',
                    background: iss.type === 'error' ? 'rgba(248,113,113,0.08)' : iss.type === 'warning' ? 'rgba(245,158,11,0.06)' : 'rgba(96,165,250,0.05)',
                    color: iss.type === 'error' ? '#f87171' : iss.type === 'warning' ? '#f59e0b' : '#60a5fa',
                    borderLeft: `2px solid ${iss.type === 'error' ? '#f87171' : iss.type === 'warning' ? '#f59e0b' : '#60a5fa'}` }}>
                  {iss.message}
                </div>
              ))}
              {issues.length > 8 && <div style={{ fontSize: 9, color: '#555' }}>...还有 {issues.length - 8} 条</div>}
            </div>
          )}
        </div>

        <button onClick={handleClear} className="r-clear">清空全部</button>
      </aside>

      {/* 调试运行器 */}
      {debugOpen && (
        <DebugModal
          script={scriptDirty ? scriptEdit : liveScript}
          assets={assets.map(a => ({ name: a.name, dataUrl: a.dataUrl }))}
          onClose={() => setDebugOpen(false)}
        />
      )}

      {/* 文档面板 */}
      {docOpen && <DocPanel onClose={() => setDocOpen(false)} />}

      {/* 关于面板 */}
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} />}
    </div>
  );
};
