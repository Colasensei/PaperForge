// ========================================
// PaperForge v5 — 纸页工坊
// 标签子画布 · 资产分类导入 · 资产选择器 · 无emoji
// ========================================

import React, { useState, useCallback, useRef, useMemo, useEffect, useDeferredValue } from 'react';
import { ReactFlow, Background, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import JSZip from 'jszip';
import PvnNode from './nodes/PvnNode';
import { NODE_DEFS, CATS, type NodeData, type ImportedAsset, ASSET_CATS, type AssetCategory } from './nodes/types';
import { useStore } from './store/editorStore';
import { exportPGN, exportPGNWithMap } from './engine/pgnExport';
import { parsePGNToFlow } from './engine/pgnImport';
import { validateFlow, type FlowIssue } from './engine/validator';
import { PropEdit, PropInput } from './components/PropEdit';
import { GameDebugger } from './components/GameDebugger';
import { DocPanel } from './components/DocPanel';
import { AboutPanel } from './components/AboutPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { ProjectSettings } from './components/ProjectSettings';
import { CodeEditor } from './components/CodeEditor';
import './index.css';

const nodeTypes = Object.freeze({ pvnNode: PvnNode });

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
            background: 'var(--glass)', border: '1px solid var(--border-strong)', borderRadius: 4, color: 'var(--fg-dim)', fontSize: 13,
            cursor: 'pointer', lineHeight: 1, backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}>{b.k}</button>
      ))}
    </div>
  );
};

// 加载动画覆盖层
const LoadingOverlay: React.FC<{ show: boolean; label?: string }> = ({ show, label }) => {
  if (!show) return null;
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(10,10,20,0.75)',
      backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 16,
      animation: 'fadeIn .2s ease-out',
    }}>
      <div style={{
        width: 44, height: 44, border: '3px solid rgba(255,255,255,0.12)',
        borderTopColor: '#60a5fa', borderRadius: '50%',
        animation: 'pfSpin 0.7s linear infinite',
      }} />
      <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.5, fontWeight: 500 }}>{label || '加载中…'}</span>
      <style>{`@keyframes pfSpin{to{transform:rotate(360deg)}} @keyframes fadeIn{from{opacity:0}}`}</style>
    </div>
  );
};

const useProjectMeta = () => {
  const [meta, setMeta] = useState(() => { try { return JSON.parse(localStorage.getItem('pf_meta') || '{}'); } catch { return {}; } });
  const update = (p: Record<string, string>) => { const n = { ...meta, ...p }; setMeta(n); localStorage.setItem('pf_meta', JSON.stringify(n)); };
  const fields = ['title','author','version','description','genre','characters','website','contact','engine_ver'];
  const defaults: Record<string, string> = { title:'', author:'', version:'1.0', description:'', genre:'', characters:'', website:'', contact:'', engine_ver:'1.0' };
  const labels: Record<string, string> = { title:'游戏标题', author:'作者', version:'版本号', description:'游戏简介', genre:'游戏类型', characters:'角色数量', website:'官网地址', contact:'联系方式', engine_ver:'引擎版本' };
  const r: Record<string, string> = {};
  for (const f of fields) r[f] = meta[f] || defaults[f];
  return { ...r, update, fields, labels } as Record<string, string> & { update: (p: Record<string, string>) => void; fields: string[]; labels: Record<string, string> };
};

const MetaRow = React.memo(({ l, v, onChange }: { l: string; v: string; onChange: (x: string) => void }) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 8, fontSize: 11, color: 'var(--fg-dim)' }}>{l}<PropInput value={v} onChange={onChange} /></label>
));

// 顶部菜单栏
const TopMenu: React.FC<{
  onExport: () => void; onImport: () => void; onAbout: () => void; onDoc: () => void;
  onClear: () => void; onLayout: () => void; onDebug: () => void; onSettings: () => void;
  onNew: () => void; onExportZip: () => void; onImportZip: () => void;
  onProjectSettings: () => void; onSaveProject: () => void;
}> = ({ onExport, onImport, onAbout, onDoc, onClear, onLayout, onDebug, onSettings, onNew, onExportZip, onImportZip, onProjectSettings, onSaveProject }) => {
  const [menu, setMenu] = useState<string | null>(null);
  const items: Record<string, { label: string; fn: () => void; hotkey?: string }[]> = {
    '文件': [
      { label: '新建项目', fn: onNew },
      { label: '保存项目', fn: onSaveProject },
      { label: '导入项目', fn: onImportZip },
      { label: '导出项目', fn: onExportZip },
      { label: '清空画布', fn: onClear },
    ],
    '编辑': [
      { label: '项目设置', fn: onProjectSettings },
      { label: '适应画布', fn: onLayout },
      { label: '整理布局', fn: onLayout },
      { label: '界面设置', fn: onSettings },
    ],
    '调试': [
      { label: '运行调试', fn: onDebug },
    ],
    '帮助': [
      { label: '使用文档', fn: onDoc },
      { label: '关于', fn: onAbout },
    ],
  };
  return (
    <div className="topmenu">
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginRight: 16, letterSpacing: 1 }}>纸页工坊 PaperForge</span>
        {Object.entries(items).map(([k, subs]) => (
          <div key={k} style={{ position: 'relative' }}>
            <button onClick={() => setMenu(m => m === k ? null : k)}
              style={{ padding: '4px 12px', fontSize: 11, background: 'none', border: 'none', color: menu === k ? 'var(--fg)' : 'var(--fg-dim)', cursor: 'pointer' }}>{k}</button>
            {menu === k && (
              <div style={{ position: 'absolute', top: '100%', left: 0, background: 'var(--menu-bg)', border: '1px solid var(--border-strong)', borderRadius: 6, padding: 4, minWidth: 130, zIndex: 200, boxShadow: '0 8px 24px rgba(0,0,0,0.15)', animation: 'slideDown .15s ease-out', transformOrigin: 'top center' }}>
                {subs.map(s => (
                  <button key={s.label} onClick={() => { s.fn(); setMenu(null); }}
                    style={{ display: 'block', width: '100%', padding: '5px 12px', fontSize: 11, background: 'none', border: 'none', color: 'var(--fg)', cursor: 'pointer', textAlign: 'left', borderRadius: 3 }}
                    onMouseEnter={e => (e.target as HTMLElement).style.background = 'var(--hover)'}
                    onMouseLeave={e => (e.target as HTMLElement).style.background = 'none'}>{s.label}</button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
        <ChapterSelector />
      </div>
    </div>
  );
};


// ===== 章节选择器 =====
const ChapterSelector: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const chapters = useStore(s => s.chapters);
  const activeId = useStore(s => s.activeChapterId);
  const switchChapter = useStore(s => s.switchChapter);
  const addChapter = useStore(s => s.addChapter);
  const renameChapter = useStore(s => s.renameChapter);
  const deleteChapter = useStore(s => s.deleteChapter);
  const activeCh = chapters.find(c => c.id === activeId);
  return (
    <div style={{ position: 'relative' }}>
      <div onClick={() => setOpen(!open)}
        style={{ padding: '2px 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--glass)', color: 'var(--accent)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, userSelect: 'none', backdropFilter: 'blur(8px)', height: 22 }}>
        <span>{activeCh?.name || '主线'}</span>
        <span style={{ fontSize: 16, lineHeight: 1, opacity: 0.6 }}>▾</span>
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: 4, minWidth: 170, background: 'var(--menu-bg)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: 4, zIndex: 300, boxShadow: '0 8px 24px rgba(0,0,0,0.3)', animation: 'slideDown .15s ease-out', transformOrigin: 'top center' }}>
          {chapters.map(ch => (
            <div key={ch.id} onClick={() => { switchChapter(ch.id); setOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', fontSize: 11, cursor: 'pointer', borderRadius: 4, background: ch.id === activeId ? 'var(--hover)' : 'transparent', color: ch.id === activeId ? 'var(--accent)' : 'var(--fg)' }}>
              <span style={{ flex: 1 }}>{ch.name}</span>
              {renaming === ch.id ? (
                <input value={renameVal} onChange={e => setRenameVal(e.target.value)}
                  autoFocus onClick={e => e.stopPropagation()}
                  onBlur={() => { renameChapter(ch.id, renameVal || ch.name); setRenaming(null); }}
                  onKeyDown={e => { if (e.key === 'Enter') { renameChapter(ch.id, renameVal || ch.name); setRenaming(null); } }}
                  style={{ width: 60, padding: '1px 4px', fontSize: 10, background: 'var(--input-bg)', border: '1px solid var(--border-strong)', borderRadius: 3, color: 'var(--fg)', outline: 'none' }} />
              ) : ch.name !== '主线' && (
                <span onClick={e => { e.stopPropagation(); setRenaming(ch.id); setRenameVal(ch.name); }}
                  style={{ fontSize: 9, color: 'var(--fg-dim)', cursor: 'pointer', padding: '0 4px' }} title="重命名">改</span>
              )}
              {chapters.length > 1 && ch.name !== '主线' && (
                <span onClick={e => {
                  e.stopPropagation();
                  if (!window.confirm('确定删除章节「' + ch.name + '」？该章节的所有节点和连线将被永久删除。')) return;
                  const s = useStore.getState();
                  if (ch.id === s.activeChapterId) { switchChapter(chapters.find(o => o.id !== ch.id)?.id || ''); }
                  setTimeout(() => deleteChapter(ch.id), 0);
                }}
                  style={{ fontSize: 9, color: '#f87171', cursor: 'pointer', padding: '0 4px' }} title="删除">删</span>
              )}
            </div>
          ))}
          <div onClick={() => { addChapter(); setOpen(false); }}
            style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px', fontSize: 11, cursor: 'pointer', borderRadius: 4, color: 'var(--accent)' }}>
            <span>+ 新增章节</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ===== 节点导航器 =====
const typeOptions = NODE_DEFS.map(d => ({ value: d.type, label: d.label }));

const NodeNavigator: React.FC<{ onFocus: (id: string) => void }> = ({ onFocus }) => {
  const nodes = useStore(s => s.nodes);
  const nodeTags = useStore(s => s.nodeTags);
  const [filterType, setFilterType] = useState('');
  const [searchText, setSearchText] = useState('');
  const [open, setOpen] = useState(false);

  const matched = useMemo(() => {
    let ns = nodes;
    if (filterType) ns = ns.filter(n => (n.data as NodeData).type === filterType);
    if (searchText) {
      const q = searchText.toLowerCase();
      ns = ns.filter(n => {
        const d = n.data as NodeData;
        return nodeTags[n.id]?.toLowerCase().includes(q) ||
          JSON.stringify(d).toLowerCase().includes(q);
      });
    }
    return ns.slice(0, 50);
  }, [nodes, filterType, searchText, nodeTags]);

  if (!open) {
    return <button onClick={() => setOpen(true)} title="节点导航"
      style={{ position: 'absolute', top: 8, right: 8, zIndex: 10, background: 'var(--glass)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--fg-dim)', fontSize: 10, cursor: 'pointer', padding: '4px 8px', backdropFilter: 'blur(8px)' }}>
      导航
    </button>;
  }

  return (
    <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 10, width: 220, background: 'var(--glass)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: 8, backdropFilter: 'blur(16px)', boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 10, color: 'var(--fg-dim)', fontWeight: 600 }}>节点导航</span>
        <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--fg-dim)', cursor: 'pointer', fontSize: 12, padding: 0 }}>✕</button>
      </div>
      <select value={filterType} onChange={e => setFilterType(e.target.value)}
        style={{ width: '100%', padding: '3px 6px', fontSize: 10, background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 4, color: 'var(--fg)', outline: 'none', marginBottom: 4 }}>
        <option value="">全部类型</option>
        {typeOptions.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
      </select>
      <input value={searchText} onChange={e => setSearchText(e.target.value)}
        placeholder="搜索内容..."
        style={{ width: '100%', padding: '3px 6px', fontSize: 10, background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 4, color: 'var(--fg)', outline: 'none', marginBottom: 4 }} />
      <div style={{ maxHeight: 200, overflowY: 'auto', fontSize: 9, fontFamily: 'Consolas,monospace' }}>
        {matched.length === 0 ? <span style={{ color: 'var(--fg-dim)', padding: 4 }}>无结果</span> :
          matched.map(n => {
            const d = n.data as NodeData;
            const preview = (d as any).text || (d as any).name || (d as any).condition || (d as any).variable || '';
            const tag = nodeTags[n.id] || '';
            const def = NODE_DEFS.find(x => x.type === d.type);
            return <div key={n.id} onClick={() => { onFocus(n.id); setOpen(false); }}
              style={{ padding: '3px 4px', cursor: 'pointer', borderRadius: 3, marginBottom: 1, background: 'var(--hover)', color: 'var(--fg)' }}>
              <span style={{ color: def?.color || '#888' }}>●</span>
              <span style={{ color: 'var(--fg-dim)', margin: '0 4px', opacity: 0.6 }}>{tag}</span>
              <span style={{ color: def?.color || '#888', marginRight: 4 }}>{def?.label || d.type}</span>
              {preview && <span style={{ color: 'var(--fg-dim)', opacity: 0.6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 120, display: 'inline-block', verticalAlign: 'bottom' }}>{String(preview).slice(0, 20)}</span>}
            </div>;
          })
        }
      </div>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
      </div>
    </div>
  );
};

// ===== 画布（memo 防拖拽重渲染） =====
const FlowCanvas: React.FC<{
  rfRef: React.RefObject<HTMLDivElement | null>;
  rfInstanceRef: React.MutableRefObject<any>;
  viewportRef: React.MutableRefObject<{ x: number; y: number; zoom: number }>;
  onDrop: (e: React.DragEvent) => void;
  onConnect: any;
  autoLayoutNodes: () => void;
  focusNodeId: string | null;
  ctxMenu: any;
  setCtxMenu: (v: any) => void;
  menuBtn: React.CSSProperties;
  menuBtnHover: (e: React.MouseEvent<HTMLButtonElement>) => void;
  menuBtnLeave: (e: React.MouseEvent<HTMLButtonElement>) => void;
  select: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  deleteEdge: (id: string) => void;
  duplicateNode: (id: string) => void;
  setStatus: (msg: string) => void;
  edgeType: any;
  snapGrid: boolean;
  gridSize: number;
  handleDeleteNode: (id: string) => void;
  restoreViewport?: { x: number; y: number; zoom: number } | null;
}> = React.memo(({ rfRef, rfInstanceRef, viewportRef, onDrop, onConnect, autoLayoutNodes, focusNodeId,
  ctxMenu, setCtxMenu, menuBtn, menuBtnHover, menuBtnLeave, select, selectEdge, deleteEdge, duplicateNode,
  setStatus, edgeType, snapGrid, gridSize, handleDeleteNode, restoreViewport }) => {
  const nodes = useStore(s => s.nodes);
  const edges = useStore(s => s.edges);
  const onNodesChange = useStore(s => s.onNodesChange);
  const onEdgesChange = useStore(s => s.onEdgesChange);
  const [navFocus, setNavFocus] = useState<string | null>(null);
  useEffect(() => {
    if (navFocus && rfInstanceRef.current) {
      rfInstanceRef.current.fitView({ nodes: [{ id: navFocus }], duration: 300, maxZoom: 1.5 });
      select(navFocus);
      setNavFocus(null);
    }
  }, [navFocus, rfInstanceRef, select]);
  return (
    <main className="canvas" ref={rfRef}>
      <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
        onInit={(instance) => {
          rfInstanceRef.current = instance;
          if (restoreViewport) {
            instance.setViewport(restoreViewport);
          } else {
            instance.fitView();
          }
        }}
        onMoveEnd={(_, vp) => { viewportRef.current = vp; }}
        onConnect={onConnect}
        onNodeClick={(_, n) => { select(n.id); setCtxMenu(null); setStatus(`选中: ${NODE_DEFS.find(d => d.type === (n.data as NodeData).type)?.label || '节点'}`); }}
        onEdgeClick={(_, e) => { selectEdge(e.id); setCtxMenu(null); setStatus('选中连线'); }}
        onNodeContextMenu={(e, n) => { e.preventDefault(); setCtxMenu({ x: (e as any).clientX, y: (e as any).clientY, type: 'node', id: n.id }); }}
        onEdgeContextMenu={(e, e2) => { e.preventDefault(); setCtxMenu({ x: (e as any).clientX, y: (e as any).clientY, type: 'edge', id: e2.id }); }}
        onPaneClick={() => { select(null); selectEdge(null); setCtxMenu(null); }}
        onDrop={onDrop} onDragOver={e => e.preventDefault()} nodeTypes={nodeTypes}
        onNodeDragStop={() => setStatus('节点已移动')}
        deleteKeyCode={null}
        panOnScroll={false} zoomOnScroll={true}
          proOptions={{ hideAttribution: true }}
        snapToGrid={snapGrid} snapGrid={[gridSize, gridSize]}
        defaultEdgeOptions={{ type: edgeType }}
        connectionRadius={30}
        nodesDraggable={true} nodesConnectable={true}
        style={{ background: 'transparent' }}>
        <Background color="var(--grid-color)" gap={20} />
        <FlowControls onLayout={autoLayoutNodes} focusNodeId={focusNodeId} />
        <NodeNavigator onFocus={(id) => setNavFocus(id)} />
      </ReactFlow>
      {ctxMenu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setCtxMenu(null)} onContextMenu={e => { e.preventDefault(); setCtxMenu(null); }} />
          <div style={{ position: 'fixed', zIndex: 100, left: ctxMenu.x, top: ctxMenu.y, background: 'var(--menu-bg)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: 4, minWidth: 140, boxShadow: '0 8px 24px rgba(0,0,0,0.15)', animation: 'popIn .12s ease-out' }}>
          {ctxMenu.type === 'node' && (
            <>
              <button onClick={(e) => { e.stopPropagation(); select(ctxMenu.id); setCtxMenu(null); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>选中节点</button>
              <button onClick={(e) => { e.stopPropagation(); duplicateNode(ctxMenu.id); setCtxMenu(null); setStatus('节点已复制'); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>复制节点</button>
              <button onClick={(e) => { e.stopPropagation(); handleDeleteNode(ctxMenu.id); setStatus('节点已删除'); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>删除节点</button>
            </>
          )}
          {ctxMenu.type === 'edge' && (
            <button onClick={(e) => { e.stopPropagation(); deleteEdge(ctxMenu.id); setCtxMenu(null); setStatus('连线已删除'); }} style={menuBtn} onMouseEnter={menuBtnHover} onMouseLeave={menuBtnLeave}>删除连线</button>
          )}
          </div>
        </>
      )}
    </main>
  );
});

export const App: React.FC = () => {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, addNode, updateNode, removeSelected, selectedId, selectedEdgeId, select, selectEdge, clear, deleteEdge, duplicateNode } = useStore();
  const [assets, setAssets] = useState<ImportedAsset[]>([]);
  const [openCats, setOpenCats] = useState<Set<string>>(new Set(['流程', '演出']));
  const [importCat, setImportCat] = useState<AssetCategory>('bg');
  const [tab, setTab] = useState<'import' | null>(null);
  const [rightTab, setRightTab] = useState<'debug' | 'assets'>('debug');
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [debugOpen, setDebugOpen] = useState(false); // GameDebugger 弹出
  const [docOpen, setDocOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [scriptEdit, setScriptEdit] = useState(''); // 手动编辑的脚本
  const [scriptDirty, setScriptDirty] = useState(false); // 是否手动编辑过
  const [codeMode, setCodeMode] = useState(false); // false=流程图 true=代码
  const [pendingCodeMode, setPendingCodeMode] = useState<boolean | null>(null); // 待确认的切换
  const [debugClickCount, setDebugClickCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState('已就绪');
  const [debugConsoleOpen, setDebugConsoleOpen] = useState(false);
  const [loading, setLoading] = useState<{ show: boolean; label?: string }>({ show: false });
  const [modeSwitching, setModeSwitching] = useState(false);

  // 带加载动画的模式切换（真加载：等浏览器绘制完再隐藏）
  const switchMode = useCallback((target: boolean) => {
    // 离开流程图时保存当前视口
    if (!codeMode && target) {
      lastViewport.current = { ...viewportRef.current };
      hasViewport.current = true;
    }
    setModeSwitching(true);
    const safety = setTimeout(() => setModeSwitching(false), 800);
    setTimeout(() => {
      setCodeMode(target);
      requestAnimationFrame(() => {
        setModeSwitching(false);
        clearTimeout(safety);
      });
    }, 30);
  }, [codeMode]);

  // 初始化主题
  useEffect(() => {
    const t = localStorage.getItem('pf_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', t);
  }, []);

  // 状态栏自动恢复
  const statusTimer = useRef<ReturnType<typeof setTimeout>>();
  const setStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimer.current) clearTimeout(statusTimer.current);
    if (msg !== '已就绪') statusTimer.current = setTimeout(() => setStatusMsg('已就绪'), 4000);
  }, []);
  // 加载动画：先显示再隐藏，确保覆盖整个耗时操作
  const showLoading = useCallback((label?: string) => {
    setLoading({ show: true, label });
    return () => setLoading({ show: false });
  }, []);
  // 上下文菜单
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; type: 'node' | 'edge'; id: string } | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [focusIssue, setFocusIssue] = useState<FlowIssue | null>(null);

  // 点击任意处自动关闭错误气泡
  useEffect(() => {
    if (!focusIssue) return;
    const h = () => setFocusIssue(null);
    window.addEventListener('click', h);
    return () => window.removeEventListener('click', h);
  }, [focusIssue]);

  // 拖拽时延迟重计算 → 流畅不卡
  const lazyNodes = useDeferredValue(nodes);
  const lazyEdges = useDeferredValue(edges);

  // 实时脚本 — 不延迟：属性编辑立即反映到代码
  const { liveScript, lineMap } = useMemo(() => {
    const r = exportPGNWithMap(nodes, edges);
    return { liveScript: r.pgn, lineMap: r.lineMap };
  }, [nodes, edges]);
  // 流程图更改实时同步到代码编辑页
  useEffect(() => {
    if (!scriptDirty) setScriptEdit(liveScript);
  }, [liveScript, scriptDirty]);
  const preview = scriptDirty ? scriptEdit : liveScript;

  // 实时校验（流程图）
  const issues = useMemo(() => validateFlow(lazyNodes, lazyEdges), [lazyNodes, lazyEdges]);
  // 代码报错（完整 PGN 语法逐行校验）
  const codeIssues = useMemo(() => {
    if (!codeMode) return [];
    const result: FlowIssue[] = [];
    const lines = scriptEdit.split('\n');
    const knownCmds = new Set(['say','narrate','bg','char','choose','if','jump','set','random','input','show','bgm','sfx','endname','end','chap']);
    const bgmActs = new Set(['play','stop','pause','resume']);
    const setOps = new Set(['=','+=','-=','*=','/=']);
    const charActs = new Set(['show','hide']);
    const atVals = new Set(['left','center','right']);

    // 辅助：提取引号内文本
    const extractStr = (s: string, start: number): { text: string; end: number } | null => {
      const m = s.slice(start).match(/^"([^"]*)"/);
      return m ? { text: m[1], end: start + 1 + m[1].length + 1 } : null;
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim();
      const ln = i + 1;
      if (!raw || raw.startsWith('#') || raw.startsWith('//')) continue;
      if (/^\w[\w.]*:$/.test(raw)) continue;

      // 引号匹配
      const qc = (raw.match(/"/g) || []).length;
      if (qc % 2 !== 0) {
        result.push({ type: 'error', code: 'C2001', message: `第 ${ln} 行：引号不匹配` });
        continue;
      }

      // 提取命令名
      const cmdMatch = raw.match(/^(\w+)\b/);
      if (!cmdMatch) {
        result.push({ type: 'warning', code: 'C1002', message: `第 ${ln} 行：无法解析的内容` });
        continue;
      }
      const cmd = cmdMatch[1].toLowerCase();
      if (!knownCmds.has(cmd)) {
        result.push({ type: 'error', code: 'C1001', message: `第 ${ln} 行：未知命令「${cmd}」` });
        continue;
      }

      // 剩余内容（命令名之后）
      let pos = cmdMatch[0].length;
      const rest = raw.slice(pos);
      const tokens = rest.trim().split(/\s+/).filter(Boolean);
      const err = (code: string, msg: string) => result.push({ type: 'error', code, message: `第 ${ln} 行：${msg}` });
      const warn = (code: string, msg: string) => result.push({ type: 'warning', code, message: `第 ${ln} 行：${msg}` });

      // ---- say "text" [name=xxx] [speed] [color] [voice=xxx] ----
      if (cmd === 'say') {
        const str = extractStr(raw, cmdMatch[0].length + raw.slice(cmdMatch[0].length).indexOf('"'));
        if (!str) { err('C2002', 'say 需要 "文本"'); continue; }
        let tp = str.end;
        while (tp < raw.length) {
          while (tp < raw.length && raw[tp] === ' ') tp++;
          if (tp >= raw.length) break;
          const seg = raw.slice(tp);
          if (/^name=/.test(seg)) {
            tp += seg.indexOf(' ') > 0 ? seg.indexOf(' ') : seg.length;
          } else if (/^\d+/.test(seg)) {
            tp += seg.match(/^\d+/)![0].length;
          } else if (/^#[0-9a-fA-F]+/.test(seg)) {
            tp += seg.match(/^#[0-9a-fA-F]+/)![0].length;
          } else if (/^voice=/.test(seg)) {
            tp += seg.indexOf(' ') > 0 ? seg.indexOf(' ') : seg.length;
          } else {
            err('C2101', `say 含未知参数「${seg.split(/\s/)[0]}」`);
            break;
          }
        }
      }
      // ---- narrate "text" [speed] [color] ----
      else if (cmd === 'narrate') {
        const str = extractStr(raw, cmdMatch[0].length + raw.slice(cmdMatch[0].length).indexOf('"'));
        if (!str) { err('C2003', 'narrate 需要 "文本"'); continue; }
        let tp = str.end;
        while (tp < raw.length) {
          while (tp < raw.length && raw[tp] === ' ') tp++;
          if (tp >= raw.length) break;
          const seg = raw.slice(tp);
          if (/^\d+/.test(seg)) {
            tp += seg.match(/^\d+/)![0].length;
          } else if (/^#[0-9a-fA-F]+/.test(seg)) {
            tp += seg.match(/^#[0-9a-fA-F]+/)![0].length;
          } else {
            err('C2102', `narrate 含未知参数「${seg.split(/\s/)[0]}」`);
            break;
          }
        }
      }
      // ---- bg image [fade=N] ----
      else if (cmd === 'bg') {
        if (tokens.length < 1) { err('C2004', 'bg 需要图片名'); continue; }
        for (let ti = 1; ti < tokens.length; ti++) {
          if (!/^fade=\d+$/.test(tokens[ti]))
            err('C2103', `bg 含未知参数「${tokens[ti]}」，仅支持 fade=毫秒`);
        }
      }
      // ---- char show|hide name [image] [at=left|center|right] [scale=N] [vpos=上|中|下] ----
      else if (cmd === 'char') {
        if (tokens.length < 2) { err('C2005', 'char 需要 show/hide 和角色名'); continue; }
        if (!charActs.has(tokens[0])) { err('C2005', `char 第一个参数必须是 show 或 hide，而非「${tokens[0]}」`); continue; }
        for (let ti = 2; ti < tokens.length; ti++) {
          if (/^at=/.test(tokens[ti])) {
            const v = tokens[ti].split('=')[1];
            if (!atVals.has(v)) warn('C2201', `char at 值「${v}」不在 left/center/right 中`);
          } else if (/^scale=/.test(tokens[ti])) {
            const v = parseFloat(tokens[ti].split('=')[1]);
            if (isNaN(v) || v <= 0) warn('C2203', `char scale 值「${tokens[ti].split('=')[1]}」无效，应为正数`);
          } else if (/^vpos=/.test(tokens[ti])) {
            const v = tokens[ti].split('=')[1];
            if (!['上','中','下'].includes(v)) warn('C2204', `char vpos 值「${v}」不在 上/中/下 中`);
          } else if (ti === 2 && !tokens[ti].includes('=')) {
            // image name, OK
          } else {
            err('C2104', `char 含未知参数「${tokens[ti]}」`);
          }
        }
      }
      // ---- choose N label:text [label2:text2 ...] ----
      else if (cmd === 'choose') {
        if (tokens.length < 2) { err('C2006', 'choose 需要选项数量'); continue; }
        const n = parseInt(tokens[0]);
        if (isNaN(n)) { err('C2006', 'choose 第一个参数必须是数字'); continue; }
        const pairs = tokens.slice(1).filter(t => t.includes(':'));
        if (pairs.length < n) err('C2006', `choose 需要 ${n} 个选项，实际只有 ${pairs.length} 个`);
        for (const t of tokens.slice(1)) {
          if (!t.includes(':')) warn('C2202', `choose 选项「${t}」格式应为 标签名:文本`);
        }
      }
      // ---- if (condition) trueLabel [falseLabel] ----
      else if (cmd === 'if') {
        const parenMatch = raw.match(/^if\s+\((.+?)\)/);
        if (!parenMatch) { err('C2007', 'if 的条件必须用括号包裹，格式：if (条件) 真标签 [假标签]'); continue; }
        const afterParen = raw.slice(parenMatch[0].length).trim();
        const restTokens = afterParen.split(/\s+/).filter(Boolean);
        if (restTokens.length < 1) { err('C2007', 'if 需要真标签'); continue; }
        if (restTokens.length > 2) warn('C2203', 'if 多余参数将被忽略');
      }
      // ---- jump label ----
      else if (cmd === 'jump') {
        if (tokens.length < 1) { err('C2008', 'jump 需要目标标签'); continue; }
        if (tokens.length > 1) warn('C2204', 'jump 多余参数');
      }
      // ---- set var [+-*/]=|value ----
      else if (cmd === 'set') {
        if (tokens.length < 3) { err('C2009', 'set 需要 变量 运算符 值'); continue; }
        if (!setOps.has(tokens[1])) { err('C2009', `set 运算符「${tokens[1]}」无效，应为 = += -= *= /=`); continue; }
        if (!/^[a-zA-Z_]\w*$/.test(tokens[0])) err('C2009', `set 变量名「${tokens[0]}」无效，需英文开头不含空格`);
        if (tokens.length > 3) warn('C2205', 'set 多余参数');
      }
      // ---- random var min max ----
      else if (cmd === 'random') {
        if (tokens.length < 3) { err('C2010', 'random 需要 变量 最小值 最大值'); continue; }
        if (!/^[a-zA-Z_]\w*$/.test(tokens[0])) err('C2009', `random 变量名「${tokens[0]}」无效`);
        const min = parseInt(tokens[1]), max = parseInt(tokens[2]);
        if (isNaN(min) || isNaN(max)) err('C2010', 'random 最小/最大值必须是数字');
        else if (min > max) err('C2010', `random 最小值(${min})不能大于最大值(${max})`);
        if (tokens.length > 3) warn('C2206', 'random 多余参数');
      }
      // ---- input "prompt" var ----
      else if (cmd === 'input') {
        const str = extractStr(raw, cmdMatch[0].length + raw.slice(cmdMatch[0].length).indexOf('"'));
        if (!str) { err('C2011', 'input 需要 "提示" 文本'); continue; }
        let tp = str.end;
        while (tp < raw.length && raw[tp] === ' ') tp++;
        if (tp >= raw.length) { err('C2011', 'input 需要变量名'); continue; }
        const rest2 = raw.slice(tp);
        const vMatch = rest2.match(/^[a-zA-Z_]\w*/);
        if (!vMatch) { err('C2011', `input 变量名「${rest2.split(/\s/)[0]}」无效`); continue; }
        tp += vMatch[0].length;
        if (tp < raw.length && raw.slice(tp).trim()) warn('C2207', 'input 多余参数');
      }
      // ---- show file [name=xxx] ----
      else if (cmd === 'show') {
        if (tokens.length < 1) { err('C2012', 'show 需要图片名'); continue; }
        for (let ti = 1; ti < tokens.length; ti++) {
          if (!/^name=/.test(tokens[ti])) err('C2105', `show 含未知参数「${tokens[ti]}」，仅支持 name=CG名`);
        }
      }
      // ---- bgm play|stop|pause|resume [file] ----
      else if (cmd === 'bgm') {
        if (tokens.length < 1) { err('C2013', 'bgm 需要 play/stop/pause/resume'); continue; }
        if (!bgmActs.has(tokens[0])) { err('C2013', `bgm 操作「${tokens[0]}」无效，应为 play/stop/pause/resume`); continue; }
        if ((tokens[0] === 'play' || tokens[0] === 'resume') && tokens.length < 2)
          err('C2013', `bgm ${tokens[0]} 需要文件名`);
        if (tokens.length > 2) warn('C2208', 'bgm 多余参数');
      }
      // ---- sfx file ----
      else if (cmd === 'sfx') {
        if (tokens.length < 1) { err('C2014', 'sfx 需要文件名'); continue; }
        if (tokens.length > 1) warn('C2209', 'sfx 多余参数');
      }
      // ---- endname "name" ----
      else if (cmd === 'endname') {
        const str = extractStr(raw, cmdMatch[0].length + raw.slice(cmdMatch[0].length).indexOf('"'));
        if (!str) { err('C2015', 'endname 需要 "结局名"'); continue; }
        if (str.end < raw.length && raw.slice(str.end).trim()) warn('C2210', 'endname 多余参数');
      }
      // ---- end ----
      else if (cmd === 'end') {
        if (tokens.length > 0) warn('C2211', 'end 不需要参数');
      }
    }
    return result;
  }, [scriptEdit, codeMode]);
  const errorCount = issues.filter(i => i.type === 'error').length;
  const warnCount = issues.filter(i => i.type === 'warning').length;
  const infoCount = issues.filter(i => i.type === 'info').length;

  // 同步错误节点到 store（供 PvnNode 红色发光用）
  useEffect(() => {
    const errIds = new Set(issues.filter(i => i.type === 'error' && i.nodeId).map(i => i.nodeId!));
    useStore.getState().setErrorNodeIds(errIds);
  }, [issues]);
  const rfRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef({ x: 0, y: 0, zoom: 1 });
  const rfInstanceRef = useRef<any>(null);
  const lastViewport = useRef({ x: 0, y: 0, zoom: 1 });
  const hasViewport = useRef(false);
  const meta = useProjectMeta();

  const sel = nodes.find(n => n.id === selectedId);
  const selData = sel?.data as NodeData | undefined;
  const selEdge = edges.find(e => e.id === selectedEdgeId);

  // 读取设置（响应式：SettingsPanel 关闭时派发事件刷新）
  const [edgeType, setEdgeType] = useState(() => (localStorage.getItem('pf_edge') || 'default') as any);
  const [snapGrid, setSnapGrid] = useState(() => localStorage.getItem('pf_snap') !== '0');
  const [gridSize, setGridSize] = useState(() => Number(localStorage.getItem('pf_gridSize') || 20));
  const [confirmDel, setConfirmDel] = useState(() => localStorage.getItem('pf_confirmDel') !== '0');
  const [bgImage, setBgImage] = useState(() => localStorage.getItem('pf_bgImage') || '');

  useEffect(() => {
    const handler = () => {
      setEdgeType((localStorage.getItem('pf_edge') || 'default') as any);
      setSnapGrid(localStorage.getItem('pf_snap') !== '0');
      setGridSize(Number(localStorage.getItem('pf_gridSize') || 20));
      setConfirmDel(localStorage.getItem('pf_confirmDel') !== '0');
      setBgImage(localStorage.getItem('pf_bgImage') || '');
    };
    window.addEventListener('pfSettingsChanged', handler);
    return () => window.removeEventListener('pfSettingsChanged', handler);
  }, []);

  // 背景图应用到全局 #root
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;
    if (bgImage && /^https?:\/\/|^data:/.test(bgImage)) {
      root.style.backgroundImage = `url(${bgImage})`;
    } else {
      root.style.backgroundImage = '';
    }
  }, [bgImage]);

  const nameList = useMemo(() => {
    const s = new Set<string>(); for (const n of nodes) { const d = n.data as NodeData; if ((d.type === 'say' || d.type === 'char') && d.name) s.add(d.name); } return [...s];
  }, [nodes]);

  const onDragStart = (e: React.DragEvent, type: string) => e.dataTransfer.setData('nodeType', type);
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); const t = e.dataTransfer.getData('nodeType'); if (!t || !rfRef.current) return;
    const r = rfRef.current.getBoundingClientRect();
    const vp = rfInstanceRef.current?.getViewport() || viewportRef.current;
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    const fx = (sx - vp.x) / vp.zoom;
    const fy = (sy - vp.y) / vp.zoom;
    addNode(t, { x: fx - 70, y: fy - 20 });
  }, [addNode]);

  // 点击左面板节点 → 添加到用户可视区域正中央
  const addAtCenter = useCallback((type: string) => {
    if (!rfRef.current) { addNode(type, { x: 300, y: 150 }); return; }
    const r = rfRef.current.getBoundingClientRect();
    const vp = rfInstanceRef.current?.getViewport() || viewportRef.current;
    const sx = window.innerWidth / 2 - r.left;
    const sy = window.innerHeight / 2 - r.top;
    const fx = (sx - vp.x) / vp.zoom;
    const fy = (sy - vp.y) / vp.zoom;
    addNode(type, { x: fx - 70, y: fy - 20 });
  }, [addNode]);

  // 单章 PGN 导出（供脚本预览用）
  const currentChapterScript = useMemo(() => {
    return exportPGN(nodes, edges);
  }, [nodes, edges]);

  // 所有章节的 PGN 脚本（供 GameDebugger CHAP 跳转用）
  const chapterScripts = useMemo(() => {
    const result: Record<string, string> = {};
    const store = useStore.getState();
    const chData: Record<string, { nodes: Node[]; edges: Edge[] }> = (store as any)._chData || {};
    chData[store.activeChapterId] = { nodes, edges };
    for (const ch of store.chapters) {
      const d = chData[ch.id] || { nodes: [], edges: [] };
      result[ch.name] = exportPGN(d.nodes, d.edges);
    }
    return result;
  }, [nodes, edges]);

  // 生成高级属性 JSON（meta + UI 布局）
  const buildProjectJSON = useCallback(() => {
    try {
      const uiLayout = JSON.parse(localStorage.getItem('pf_ui_layout') || 'null');
      return JSON.stringify({ meta: meta.fields.reduce((o: Record<string,string>, f: string) => { o[f] = meta[f] || ''; return o; }, {}), uiLayout }, null, 2);
    } catch { return '{}'; }
  }, [meta]);

  // 导出 ZIP：project.json + 每个章节一个 .pgn 文件 + 资产
  // 保存文件句柄（覆盖保存用）
  const fileHandleRef = useRef<FileSystemFileHandle | null>(null);

  // 生成 ZIP blob
  const buildZIP = useCallback(async (): Promise<Blob> => {
    const zip = new JSZip();
    // 高级属性配置
    zip.file('project.json', buildProjectJSON());
    // 每个章节独立 PGN
    const store = useStore.getState();
    const chData: Record<string, { nodes: Node[]; edges: Edge[] }> = (store as any)._chData || {};
    chData[store.activeChapterId] = { nodes, edges };
    for (const ch of store.chapters) {
      const d = chData[ch.id] || { nodes: [], edges: [] };
      const pgn = exportPGN(d.nodes, d.edges);
      const fn = ch.name === '主线' ? 'main.pgn' : `${ch.name}.pgn`;
      zip.file(fn, pgn);
    }
    // 资产
    const folders: Record<string, string> = { bg: 'archive/bg/', char: 'archive/char/', cg: 'archive/cg/', bgm: 'archive/bgm/', sfx: 'archive/sfx/', voice: 'archive/voice/', video: 'archive/video/', other: 'archive/' };
    for (const a of assets) zip.file((folders[a.category] || 'archive/') + a.name, a.blob);
    return await zip.generateAsync({ type: 'blob' });
  }, [assets, nodes, edges, buildProjectJSON]);

  // 导出为新的 ZIP（下载）
  const exportZIP = async () => {
    const hide = showLoading('正在导出…');
    try {
      const blob = await buildZIP();
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = u; a.download = 'game.zip'; a.click(); URL.revokeObjectURL(u);
      setStatus('项目已导出');
    } finally { hide(); }
  };

  // 保存项目（覆盖已有文件或新建）
  const saveProject = async () => {
    const hide = showLoading('正在保存…');
    try {
      const blob = await buildZIP();
      // 尝试使用 File System Access API
      try {
        if (!fileHandleRef.current) {
          const handle = await (window as any).showSaveFilePicker?.({
            suggestedName: 'game.zip', types: [{ description: 'ZIP 项目', accept: { 'application/zip': ['.zip'] } }]
          });
          if (!handle) { setStatus('保存取消'); hide(); return; }
          fileHandleRef.current = handle;
        }
        const writable = await fileHandleRef.current.createWritable();
        await writable.write(blob);
        await writable.close();
        setStatus('项目已保存');
      } catch {
        // 降级：直接下载
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = u; a.download = 'game.zip'; a.click(); URL.revokeObjectURL(u);
        setStatus('项目已保存（下载）');
      }
    } finally { hide(); }
  };

  const handleImport = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = importCat === 'font' ? '.ttf,.otf,.woff,.woff2' : 'image/*,audio/*,video/*';
    inp.onchange = () => {
      Array.from(inp.files || []).forEach(file => {
        const r = new FileReader(); r.onload = () => { setAssets(prev => [...prev, { name: file.name, dataUrl: r.result as string, blob: file, category: importCat }]); setStatus(`已导入: ${file.name}`); }; r.readAsDataURL(file);
      });
    }; inp.click();
  };

  const removeAsset = (i: number) => { setAssets(prev => prev.filter((_, j) => j !== i)); setStatus('资产已移除'); };
  // ZIP 导入：data.cfg → meta，每个 .pgn → 章节
  const importZIP = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip';
    inp.onchange = async () => {
      const file = inp.files?.[0]; if (!file) return;
      try {
        const zip = await JSZip.loadAsync(file);
        const hide = showLoading('正在导入…');
        try {
        // 读 project.json 高级属性配置
        const projFile = zip.file('project.json');
        if (projFile) {
          try {
            const jsonText = await projFile.async('string');
            const proj = JSON.parse(jsonText);
            if (proj.meta) meta.update(proj.meta);
            if (proj.uiLayout) {
              localStorage.setItem('pf_ui_layout', JSON.stringify(proj.uiLayout));
              localStorage.setItem('pf_layout_ver', String(Date.now()));
              localStorage.setItem('pf_ui_ver', '2');
            }
          } catch {}
        }
        // 读各章节 PGN 文件
        const store = useStore.getState();
        const pgnFiles = Object.keys(zip.files).filter(k => k.endsWith('.pgn'));
        if (pgnFiles.length > 0) {
          // 保留主线，清空其余章节
          const chData: Record<string, any> = (store as any)._chData || {};
          (store as any)._chData = chData;
          for (const ch of store.chapters) {
            if (ch.id !== 'ch_main') delete chData[ch.id];
          }
          // 解析每个 pgn
          let mainResult: { nodes: any[]; edges: any[] } | null = null;
          const newChapters: { id: string; name: string }[] = [];
          for (const pfn of pgnFiles) {
            const f = zip.file(pfn);
            if (!f) continue;
            const text = await f.async('string');
            const result = parsePGNToFlow(text);
            const chName = pfn.replace(/\.pgn$/i, '');
            if (chName === 'main') {
              mainResult = result;
              newChapters.unshift({ id: 'ch_main', name: '主线' });
            } else {
              const chId = `ch_${Math.random().toString(36).slice(2,8)}`;
              newChapters.push({ id: chId, name: chName });
              chData[chId] = { nodes: result.nodes, edges: result.edges };
            }
          }
          if (mainResult) {
            useStore.setState({
              chapters: newChapters.length > 0 ? newChapters : [{ id: 'ch_main', name: '主线' }],
              activeChapterId: 'ch_main',
              nodes: mainResult.nodes,
              edges: mainResult.edges,
              selectedId: null,
            });
            useStore.getState().rebuildTags();
            setScriptEdit(exportPGN(mainResult.nodes, mainResult.edges));
          }
        }
        // 导入资产
        const folders = ['archive/bg/', 'archive/char/', 'archive/cg/', 'archive/bgm/', 'archive/sfx/', 'archive/voice/', 'archive/video/', 'archive/'];
        for (const folder of folders) {
          const cat = folder === 'archive/bg/' ? 'bg' : folder === 'archive/char/' ? 'char' : folder === 'archive/cg/' ? 'cg' : folder === 'archive/bgm/' ? 'bgm' : folder === 'archive/sfx/' ? 'sfx' : folder === 'archive/voice/' ? 'voice' : folder === 'archive/video/' ? 'video' : 'other';
          const entries = Object.keys(zip.files).filter(k => k.startsWith(folder) && k !== folder);
          for (const key of entries) {
            const f = zip.file(key); if (!f) continue;
            const blob = await f.async('blob');
            const dataUrl = await new Promise<string>(r => { const reader = new FileReader(); reader.onload = () => r(reader.result as string); reader.readAsDataURL(blob); });
            const name = key.replace(folder, '');
            setAssets(prev => [...prev, { name, dataUrl, blob, category: cat as AssetCategory }]);
          }
        }
        setStatus(`已导入 ${pgnFiles.length} 个章节`);
        } finally { hide(); }
      } catch (e) { console.error('ZIP import failed', e); }
    };
    inp.click();
  };

  const handleClear = () => { if (confirmDel && !window.confirm('确定清空全部？')) return; const hide = showLoading('清空…'); clear(); setAssets([]); setScriptEdit(''); setScriptDirty(false); setStatus('已清空'); hide(); };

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
        setStatus('连线已删除');
      } else {
        removeSelected(); setStatus('节点已删除');
      }
    }
  }, [removeSelected]);

  // Tab 键全局切换代码/流程图（不依赖 div 焦点）
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      if (codeMode && scriptDirty) { setPendingCodeMode(false); return; }
      switchMode(!codeMode);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [scriptDirty, codeMode, switchMode]);

  // 节点统计
  const nodeStats = useMemo(() => {
    const m = new Map<string, number>(); for (const n of nodes) { const d = n.data as NodeData; m.set(d.type, (m.get(d.type) || 0) + 1); } return m;
  }, [nodes]);

  const menuBtn: React.CSSProperties = { display: 'block', width: '100%', padding: '6px 12px', fontSize: 12, background: 'none', border: 'none', color: 'var(--fg)', cursor: 'pointer', textAlign: 'left', borderRadius: 4 };
  const menuBtnHover = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--hover)'; };
  const menuBtnLeave = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'none'; };
  const badge = (c: string): React.CSSProperties => ({ fontSize: 9, color: c, background: `${c}18`, padding: '1px 6px', borderRadius: 8 });

  const handleDeleteNode = (nodeId: string) => {
    useStore.setState(s => ({
      nodes: s.nodes.filter(n => n.id !== nodeId),
      edges: s.edges.filter(e => e.source !== nodeId && e.target !== nodeId),
      selectedId: null,
    }));
    setCtxMenu(null);
  };

  // 错误建议
  const suggestion = (code: string): string => {
    const tips: Record<string, string> = {
      E1001: '从左侧「流程」分类中拖入一个「开始」节点到画布上。',
      E1002: '删除多余的开始节点，每个流程图只能有一个入口。',
      E1003: '让两条路径各自连接到不同的标签节点，不要在中间汇合。',
      E1004: '只允许选择分支/条件判断/跳转指向同一个标签，普通节点请各自连到不同标签。',
      E1005: '普通节点只能有一个出口。如果需要分支，请使用「选择分支」或「条件判断」。',
      E1006: '修改其中一个标签的名字，让它们各不相同。',
      E1007: '在属性面板中给结局节点填写一个名称。',
      E1008: '在属性面板中填写变量名（英文开头，不含空格）。',
      E1009: '先添加一个「变量赋值」或「随机数」节点来定义这个变量。',
      E1010: '请确保被引用的变量已经通过 set/random/input 定义过。',
      E1011: '将最小值改为小于等于最大值的数字。',
      E1012: '从选项右侧的同心圆拖出一条连线，连接到目标「标签」节点。',
      E1013: '从条件判断的「真」出口拖一条连线到目标标签。',
      E1014: '从条件判断的「假」出口拖一条连线到目标标签。',
      E1015: '从跳转节点右侧拖一条连线到目标「标签」节点。',
      E1016: '将此连线的目标改为一个「标签」类型的节点。',
      E1017: '从开始节点右侧的绿色圆点拖一条线到第一个命令节点。',
      E1018: '变量名只能包含英文字母、数字和下划线，且必须以字母开头。',
      E1019: '标签名只能包含英文字母、数字和下划线。',
      W2001: '给标签取一个名字，否则无法被跳转引用。',
      W2002: '可以在文本中直接写死数值，或者先用 set 定义变量。',
      W2003: '如果不需要随机，可以直接用「变量赋值」设为固定值。',
      W2004: '检查除数是否可能为零，或者改用其他运算符。',
      W2005: '如果不需要这个变量，可以删除对应的赋值节点。',
      W2006: '将这个节点连入流程图的主路径中。',
      W2007: '删除结束节点后面的连线。游戏在 end 处终止。',
      W2008: '将这个节点连入流程图中，或者删除它。',
      W2009: '在属性面板中填写对话或旁白的文本内容。',
      W2010: '在属性面板中填写资源文件路径，或先导入资产。',
      I3001: '如果这个标签确实被使用（通过 choice/if 的条件引用），可以忽略此提示。',
    };
    return tips[code] || '请根据错误提示修复对应节点。';
  };

  // PGN 语法高亮
  const highlightPGN = (src: string) => {
    const lines = src.split('\n');
    return lines.map((line, i) => {
      const trimmed = line.trim();
      let cls = 'pgn-line';
      let content: React.ReactNode = line;
      if (!trimmed || trimmed.startsWith('#')) {
        cls = 'pgn-comment';
      } else if (/^[A-Za-z_]\w*:$/.test(trimmed)) {
        cls = 'pgn-label';
        content = <><span className="pgn-label-marker">{trimmed}</span></>;
      } else {
        const cmd = trimmed.split(/\s+/)[0];
        const rest = trimmed.slice(cmd.length);
        // 高亮字符串和变量
        const parts: React.ReactNode[] = [];
        let j = 0;
        const re = /("[^"]*"|\$\w+|\b\d+\b)/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(rest)) !== null) {
          if (m.index > j) parts.push(rest.slice(j, m.index));
          const token = m[0];
          if (token.startsWith('"')) parts.push(<span key={m.index} className="pgn-str">{token}</span>);
          else if (token.startsWith('$')) parts.push(<span key={m.index} className="pgn-var">{token}</span>);
          else parts.push(<span key={m.index} className="pgn-num">{token}</span>);
          j = m.index + token.length;
        }
        if (j < rest.length) parts.push(rest.slice(j));
        content = <><span className="pgn-cmd">{cmd}</span>{parts}</>;
      }
      return <div key={i} className={cls}>{content}</div>;
    });
  };

  return (
    <div className="app" onKeyDown={handleKeyDown} tabIndex={0}>
      {/* ===== 顶部菜单栏 ===== */}
      <TopMenu
        onExport={exportZIP}
        onImport={importZIP}
        onAbout={() => setAboutOpen(true)}
        onDoc={() => setDocOpen(true)}
        onClear={handleClear}
        onLayout={autoLayoutNodes}
        onDebug={() => { if (!codeMode) { switchMode(true); } else { setDebugOpen(true); } }}
        onSettings={() => setSettingsOpen(true)}
        onNew={() => { if (window.confirm('确定新建项目？当前修改将丢失。')) { handleClear(); setScriptEdit(''); setScriptDirty(false); setStatus('已新建项目'); fileHandleRef.current = null; } }}
        onExportZip={exportZIP}
        onImportZip={importZIP}
        onProjectSettings={() => setProjectSettingsOpen(true)}
        onSaveProject={saveProject}
      />


      <div className="app-body">
      <LoadingOverlay show={loading.show || modeSwitching} label={modeSwitching ? '切换界面…' : loading.label} />
      {codeMode ? (
      <>
        <CodeEditor value={scriptEdit} onChange={v => { setScriptEdit(v); setScriptDirty(true); }} assets={assets} nameList={nameList}
          chapters={useStore.getState().chapters}
          activeChapterId={useStore.getState().activeChapterId}
          switchChapter={id => useStore.getState().switchChapter(id)} />
        {/* ===== 代码区右面板 ===== */}
      <aside className="right-panel">
        <div className="r-toolbar">
          <button onClick={() => setRightTab('debug')} className={`r-tab ${rightTab === 'debug' ? 'r-tab-on' : ''}`}>调试</button>
          <button onClick={() => setRightTab('assets')} className={`r-tab ${rightTab === 'assets' ? 'r-tab-on' : ''}`}>资产管理</button>
        </div>

        {rightTab === 'debug' ? (
          <>
            {/* 调试与构建（上方，紧凑） */}
            <div className="r-section" style={{ flexShrink: 0 }}>
              <div className="r-section-hd">调试与构建</div>
              <button onClick={() => setDebugOpen(true)}
                className="r-btn" style={{ width: '100%', justifyContent: 'center', padding: '5px 0', fontSize: 11 }}>
                调试运行
              </button>
            </div>

            {/* 报错栏（撑满剩余空间） */}
            <div className="r-section r-section-grow" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="r-section-hd">报错栏 <span style={{ display:'inline-flex', gap:4 }}>
                {codeIssues.length === 0 ? <span style={{ fontSize:9,color:'#4ade80',background:'rgba(74,222,128,0.15)',padding:'1px 6px',borderRadius:8 }}>当前没有问题</span> : <>
                  {codeIssues.filter(i=>i.type==='error').length > 0 && <span style={badge('#f87171')}>{codeIssues.filter(i=>i.type==='error').length} 错误</span>}
                  {codeIssues.filter(i=>i.type==='warning').length > 0 && <span style={badge('#f59e0b')}>{codeIssues.filter(i=>i.type==='warning').length} 警告</span>}
                  {codeIssues.filter(i=>i.type==='info').length > 0 && <span style={badge('#60a5fa')}>{codeIssues.filter(i=>i.type==='info').length} 信息</span>}
                </>}
              </span></div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {codeIssues.length === 0 ? (
                  <div className="r-empty" style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>暂无报错</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {codeIssues.map((iss, i) => (
                      <div key={i}
                        style={{ fontSize: 9, padding: '3px 6px', borderRadius: 3,
                          background: iss.type === 'error' ? 'rgba(248,113,113,0.08)' : iss.type === 'warning' ? 'rgba(245,158,11,0.06)' : 'rgba(96,165,250,0.05)',
                          color: iss.type === 'error' ? '#f87171' : iss.type === 'warning' ? '#f59e0b' : '#60a5fa',
                          borderLeft: `2px solid ${iss.type === 'error' ? '#f87171' : iss.type === 'warning' ? '#f59e0b' : '#60a5fa'}` }}>
                        <span style={{ fontWeight: 600, marginRight: 4 }}>{iss.code}</span>{iss.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* 资产管理台 */}
            <div className="r-section">
              <div className="r-section-hd">导入资产</div>
              <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                <select value={importCat} onChange={e => setImportCat(e.target.value as AssetCategory)} className="r-sel" style={{ flex: 1 }}>
                  {ASSET_CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                <button onClick={handleImport} className="r-btn">选择文件</button>
              </div>
              <button onClick={importZIP} className="r-btn" style={{ width: '100%', fontSize: 10, padding: '4px 0' }}>从 ZIP 导入资产</button>
            </div>

            {/* 资产一览 + 缩略图 */}
            <div className="r-section r-section-grow" style={{ overflowY: 'auto' }}>
              <div className="r-section-hd">资产管理台 {assets.length > 0 && `(${assets.length})`}</div>
              {assets.length === 0 ? <div className="r-empty">暂无资产。点击上方导入。</div> :
                ASSET_CATS.map(cat => {
                  const items = assets.filter(a => a.category === cat.key);
                  if (items.length === 0) return null;
                  return (<div key={cat.key} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 9, color: '#555', marginBottom: 3 }}>{cat.label} ({items.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {items.map((a, i) => {
                        const idx = assets.indexOf(a); const isImg = /^data:image/.test(a.dataUrl); const isAudio = /\.(mp3|ogg|wav)$/i.test(a.name);
                        return (<div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', background: 'var(--surface)', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}
                          title={a.name} onClick={() => setStatus(`选中资产: ${a.name}`)}>
                          {isImg && <img src={a.dataUrl} alt="" style={{ width: 40, height: 30, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }} />}
                          {isAudio && <div style={{ width: 40, height: 30, borderRadius: 3, flexShrink: 0, background: 'rgba(96,165,250,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>♪</div>}
                          {!isImg && !isAudio && <div style={{ width: 40, height: 30, borderRadius: 3, flexShrink: 0, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: '#666' }}>{a.name.split('.').pop()}</div>}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 9, color: '#ccc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                          </div>
                          <button onClick={e => { e.stopPropagation(); removeAsset(idx); setStatus(`已移除: ${a.name}`); }}
                            style={{ background: 'none', border: 'none', color: '#f87171', fontSize: 11, cursor: 'pointer', padding: '2px 6px', flexShrink: 0 }}>x</button>
                        </div>);
                      })}
                    </div>
                  </div>);
                })}
            </div>
          </>
        )}

      </aside>
      </>
      ) : (
      <>
      {/* ===== 左面板 ===== */}
      <aside className="left-panel">
        <div className="accordion">
          {CATS.map(cat => (
            <div key={cat} className="acc-section">
              <div className="acc-header" onClick={() => setOpenCats(prev => { const n = new Set(prev); n.has(cat) ? n.delete(cat) : n.add(cat); return n; })}>
                <span className="acc-arrow">{openCats.has(cat) ? '▾' : '▸'}</span>
                <span className="acc-label">{cat}</span>
                <span className="acc-count">{NODE_DEFS.filter(d => d.cat === cat).length}</span>
              </div>
              {openCats.has(cat) && <div className="acc-body">{NODE_DEFS.filter(d => d.cat === cat).map(d => (
                <div key={d.type} className="nitem" draggable onDragStart={e => onDragStart(e, d.type)} onClick={() => { addAtCenter(d.type); setStatus(`已添加: ${d.label}`); }} style={{ borderLeftColor: d.color }} title={d.desc}>
                  <span className="ndot" style={{ background: d.color }} /><span className="nlbl">{d.label}</span>
                </div>
              ))}</div>}
            </div>
          ))}
        </div>

        <div className="props-section">
          <div className="props-title">属性</div>
          {selectedEdgeId && selEdge ? (
            <div style={{ fontSize: 10, color: '#888', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="props-title" style={{ marginBottom: 2 }}>连线</div>
              <div><span style={{ color: '#555' }}>来源: </span>{(() => { const sn = nodes.find(n => n.id === selEdge.source); const sd = sn?.data as NodeData; return sd ? `${NODE_DEFS.find(d => d.type === sd.type)?.label || sd.type}${selEdge.sourceHandle ? ` (${selEdge.sourceHandle})` : ''}` : selEdge.source; })()}</div>
              <div><span style={{ color: '#555' }}>目标: </span>{(() => { const tn = nodes.find(n => n.id === selEdge.target); const td = tn?.data as NodeData; return td ? `${NODE_DEFS.find(d => d.type === td.type)?.label || td.type}` : selEdge.target; })()}</div>
              <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                <button onClick={() => { select(selEdge.source); setFocusNodeId(selEdge.source); setStatus('已定位到上游节点'); }} style={{ flex: 1, padding: '4px 0', fontSize: 9, background: 'rgba(96,165,250,0.1)', border: '1px solid rgba(96,165,250,0.2)', borderRadius: 4, color: '#60a5fa', cursor: 'pointer' }}>↑ 跳转上游</button>
                <button onClick={() => { select(selEdge.target); setFocusNodeId(selEdge.target); setStatus('已定位到下游节点'); }} style={{ flex: 1, padding: '4px 0', fontSize: 9, background: 'rgba(96,165,250,0.1)', border: '1px solid rgba(96,165,250,0.2)', borderRadius: 4, color: '#60a5fa', cursor: 'pointer' }}>↓ 跳转下游</button>
              </div>
              <button onClick={() => { deleteEdge(selEdge.id); setStatus('连线已删除'); }} style={{ marginTop: 4, padding: '5px 0', fontSize: 10, background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 4, color: '#f87171', cursor: 'pointer' }}>删除连线</button>
            </div>
          ) : (!selData || selData.type === 'entry') ? (
            <div style={{ fontSize: 11, color: 'var(--fg-dim)' }}>
              {!selData ? (<>
                <p style={{ marginBottom: 10 }}>请选择一个节点</p>
                <button onClick={() => setProjectSettingsOpen(true)}
                  style={{ padding:'6px 12px', fontSize:11, background:'var(--accent)', border:'none', borderRadius:6, color:'#fff', cursor:'pointer', width:'100%' }}>
                  编辑项目设置
                </button>
              </>) : (<>
                <MetaRow l="游戏标题" v={meta.title} onChange={v => meta.update({ title: v })} />
              <MetaRow l="作者" v={meta.author} onChange={v => meta.update({ author: v })} />
              <MetaRow l="版本号" v={meta.version} onChange={v => meta.update({ version: v })} />
              <MetaRow l="游戏简介" v={meta.description} onChange={v => meta.update({ description: v })} />
              <MetaRow l="游戏类型" v={meta.genre} onChange={v => meta.update({ genre: v })} />
              <MetaRow l="角色数量" v={meta.characters} onChange={v => meta.update({ characters: v })} />
              <MetaRow l="官网地址" v={meta.website} onChange={v => meta.update({ website: v })} />
              <MetaRow l="联系方式" v={meta.contact} onChange={v => meta.update({ contact: v })} />
              <MetaRow l="引擎版本" v={meta.engine_ver} onChange={v => meta.update({ engine_ver: v })} />
              </>)}
            </div>
          ) : <PropEdit data={selData} onChange={d => selectedId && updateNode(selectedId, d)} nameList={nameList} assets={assets} />}
        </div>
      </aside>
      <FlowCanvas rfRef={rfRef} rfInstanceRef={rfInstanceRef} viewportRef={viewportRef}
        onDrop={onDrop} onConnect={onConnect} autoLayoutNodes={autoLayoutNodes}
        focusNodeId={focusNodeId} ctxMenu={ctxMenu} setCtxMenu={setCtxMenu}
        menuBtn={menuBtn} menuBtnHover={menuBtnHover} menuBtnLeave={menuBtnLeave}
        select={select} selectEdge={selectEdge} deleteEdge={deleteEdge}
        duplicateNode={duplicateNode} setStatus={setStatus}
        edgeType={edgeType} snapGrid={snapGrid} gridSize={gridSize}
        handleDeleteNode={handleDeleteNode}
        restoreViewport={hasViewport.current ? lastViewport.current : null} />
      {focusIssue && focusIssue.nodeId && 
          <div style={{ position: 'absolute', zIndex: 15, top: 40, left: '50%', transform: 'translateX(-50%)', background: 'var(--bg-panel)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', maxWidth: 400, boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: focusIssue.type === 'error' ? '#f87171' : focusIssue.type === 'warning' ? '#f59e0b' : '#60a5fa', background: focusIssue.type === 'error' ? 'rgba(248,113,113,0.12)' : focusIssue.type === 'warning' ? 'rgba(245,158,11,0.12)' : 'rgba(96,165,250,0.12)', padding: '2px 8px', borderRadius: 4 }}>{focusIssue.code}</span>
              <button onClick={() => setFocusIssue(null)} style={{ background: 'none', border: 'none', color: 'var(--fg-dim)', cursor: 'pointer', fontSize: 14, padding: 0, lineHeight: 1 }}>✕</button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--fg)', lineHeight: 1.5, marginBottom: 6 }}>{focusIssue.message}</div>
            <div style={{ fontSize: 11, color: 'var(--fg-dim)', lineHeight: 1.4, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
              {suggestion(focusIssue.code)}
            </div>
          </div>}

      {/* ===== 右面板 — 双标签 ===== */}
      <aside className="right-panel">
        <div className="r-toolbar">
          <button onClick={() => setRightTab('debug')} className={`r-tab ${rightTab === 'debug' ? 'r-tab-on' : ''}`}>调试</button>
          <button onClick={() => setRightTab('assets')} className={`r-tab ${rightTab === 'assets' ? 'r-tab-on' : ''}`}>资产管理</button>
        </div>

        {rightTab === 'debug' ? (
          <>
            {/* 脚本预览（顶部，占满剩余空间） */}
            <div className="r-section r-section-grow">
              <div className="r-section-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>脚本 {preview ? `(${preview.split('\n').length} 行)` : ''}{scriptDirty && <span style={{ color: '#f59e0b', fontSize: 9 }}> 已编辑</span>}</span>
                {scriptDirty && (
                  <button onClick={() => {
                    const hide = showLoading('正在解析脚本…');
                    setTimeout(() => {
                      const result = parsePGNToFlow(scriptEdit);
                      if (result.errors.length > 0 && !window.confirm(`解析有 ${result.errors.length} 个问题，仍然应用？`)) { hide(); return; }
                      useStore.setState({ nodes: result.nodes, edges: result.edges, selectedId: null });
                      useStore.getState().rebuildTags();
                      setScriptDirty(false); setStatus('脚本已应用到图'); hide();
                    }, 50);
                  }} style={{ fontSize: 9, padding: '2px 6px', background: 'rgba(163,230,53,0.1)', border: '1px solid rgba(163,230,53,0.3)', borderRadius: 3, color: '#a3e635', cursor: 'pointer' }}>应用</button>
                )}
              </div>
              <div className="r-script" style={{ position: 'relative', overflow: 'auto' }}>
                <pre style={{ margin: 0, fontSize: 9, fontFamily: 'Consolas,monospace', lineHeight: 1.5, color: 'var(--fg)', whiteSpace: 'pre', wordBreak: 'normal' }}>
                  {liveScript.split('\n').map((l, i) => (
                    <span key={i}
                      onClick={() => {
                        const nid = lineMap[i];
                        if (nid) { select(nid); setFocusNodeId(nid); setStatus(`已定位到节点 ${nid}`); }
                      }}
                      style={{ cursor: lineMap[i] ? 'pointer' : 'default', display: 'block', whiteSpace: 'pre' }}
                      title={lineMap[i] ? `点击跳转到节点 ${lineMap[i]}` : undefined}
                      dangerouslySetInnerHTML={{ __html: hlPGN(l) }} />
                  ))}
                </pre>
              </div>
            </div>

            {/* 调试与构建（中间） */}
            <div className="r-section" style={{ flexShrink: 0 }}>
              <div className="r-section-hd">调试与构建</div>
              <button onClick={() => {
                const hide = showLoading('正在启动调试器…');
                if (!codeMode) { setCodeMode(true); }
                setTimeout(() => { setDebugOpen(true); hide(); }, 400);
              }}
                className="r-btn" style={{ width: '100%', justifyContent: 'center', padding: '5px 0', fontSize: 11 }}>
                调试运行
              </button>
            </div>

            {/* 报错栏（底部，固定比例） */}
            <div className="r-section" style={{ height: '30%', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
              <div className="r-section-hd">报错栏 <span style={{ display:'inline-flex', gap:4 }}>
                {issues.length === 0 ? <span style={{ fontSize:9,color:'#4ade80',background:'rgba(74,222,128,0.15)',padding:'1px 6px',borderRadius:8 }}>当前没有问题</span> : <>
                  {errorCount > 0 && <span style={badge('#f87171')}>{errorCount} 错误</span>}
                  {warnCount > 0 && <span style={badge('#f59e0b')}>{warnCount} 警告</span>}
                  {infoCount > 0 && <span style={badge('#60a5fa')}>{infoCount} 信息</span>}
                </>}
              </span></div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {issues.length === 0 ? (
                  <div className="r-empty" style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>暂无报错</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {issues.map((iss, i) => (
                      <div key={i} onClick={() => { if (iss.nodeId) { select(iss.nodeId); setFocusNodeId(iss.nodeId); setFocusIssue(iss); setStatus(`${iss.code}: ${iss.message}`); } }}
                        style={{ fontSize: 9, padding: '3px 6px', borderRadius: 3, cursor: iss.nodeId ? 'pointer' : 'default',
                          background: iss.type === 'error' ? 'rgba(248,113,113,0.08)' : iss.type === 'warning' ? 'rgba(245,158,11,0.06)' : 'rgba(96,165,250,0.05)',
                          color: iss.type === 'error' ? '#f87171' : iss.type === 'warning' ? '#f59e0b' : '#60a5fa',
                          borderLeft: `2px solid ${iss.type === 'error' ? '#f87171' : iss.type === 'warning' ? '#f59e0b' : '#60a5fa'}` }}>
                        <span style={{ fontWeight: 600, marginRight: 4 }}>{iss.code}</span>{iss.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* 资产管理台 */}
            <div className="r-section">
              <div className="r-section-hd">导入资产</div>
              <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                <select value={importCat} onChange={e => setImportCat(e.target.value as AssetCategory)} className="r-sel" style={{ flex: 1 }}>
                  {ASSET_CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                <button onClick={handleImport} className="r-btn">选择文件</button>
              </div>
              <button onClick={importZIP} className="r-btn" style={{ width: '100%', fontSize: 10, padding: '4px 0' }}>从 ZIP 导入资产</button>
            </div>

            {/* 资产一览 + 缩略图 */}
            <div className="r-section r-section-grow" style={{ overflowY: 'auto' }}>
              <div className="r-section-hd">资产管理台 {assets.length > 0 && `(${assets.length})`}</div>
              {assets.length === 0 ? <div className="r-empty">暂无资产。点击上方导入。</div> :
                ASSET_CATS.map(cat => {
                  const items = assets.filter(a => a.category === cat.key);
                  if (items.length === 0) return null;
                  return (<div key={cat.key} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 9, color: '#555', marginBottom: 3 }}>{cat.label} ({items.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {items.map((a, i) => {
                        const idx = assets.indexOf(a); const isImg = /^data:image/.test(a.dataUrl); const isAudio = /\.(mp3|ogg|wav)$/i.test(a.name);
                        return (<div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', background: 'var(--surface)', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer' }}
                          title={a.name} onClick={() => setStatus(`选中资产: ${a.name}`)}>
                          {isImg && <img src={a.dataUrl} alt="" style={{ width: 40, height: 30, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }} />}
                          {isAudio && <div style={{ width: 40, height: 30, borderRadius: 3, flexShrink: 0, background: 'rgba(96,165,250,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>♪</div>}
                          {!isImg && !isAudio && <div style={{ width: 40, height: 30, borderRadius: 3, flexShrink: 0, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: '#666' }}>{a.name.split('.').pop()}</div>}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 9, color: '#ccc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                          </div>
                          <button onClick={e => { e.stopPropagation(); removeAsset(idx); setStatus(`已移除: ${a.name}`); }}
                            style={{ background: 'none', border: 'none', color: '#f87171', fontSize: 11, cursor: 'pointer', padding: '2px 6px', flexShrink: 0 }}>x</button>
                        </div>);
                      })}
                    </div>
                  </div>);
                })}
            </div>
          </>
        )}

      </aside>
      </>
      )}
      </div>

      {/* ===== 状态栏 ===== */}
      <div className="statusbar">
        <span style={{ flex: 1 }}>{statusMsg}</span>
        <span>节点 {nodes.length}</span>
        <span className="stat-sep">|</span>
        <span>连线 {edges.length}</span>
        {codeMode
          ? (codeIssues.filter(i=>i.type==='error').length > 0 && <span style={{ color: '#f87171', marginLeft: 4 }}>{codeIssues.filter(i=>i.type==='error').length} 错</span>)
          : (errorCount > 0 && <span style={{ color: '#f87171', marginLeft: 4 }}>{errorCount} 错</span>)}
        {codeMode
          ? (codeIssues.filter(i=>i.type==='warning').length > 0 && <span style={{ color: '#f59e0b', marginLeft: 4 }}>{codeIssues.filter(i=>i.type==='warning').length} 警</span>)
          : (warnCount > 0 && <span style={{ color: '#f59e0b', marginLeft: 4 }}>{warnCount} 警</span>)}
        <div className="stat-sep" />
        <div style={{ display:'flex', borderRadius:10, border:'1px solid var(--border)', overflow:'hidden', fontSize:9 }}>
          <div onClick={() => {
            if (codeMode && scriptDirty) { setPendingCodeMode(false); return; }
            switchMode(false);
          }} style={{ cursor:'pointer', padding:'2px 8px', color: codeMode ? 'var(--fg-dim)' : 'var(--fg)', background: codeMode ? 'transparent' : 'var(--accent)', fontWeight: codeMode ? 400 : 600 }}>流程图</div>
          <div onClick={() => {
            switchMode(true);
          }} style={{ cursor:'pointer', padding:'2px 8px', color: codeMode ? 'var(--fg)' : 'var(--fg-dim)', background: codeMode ? 'var(--accent)' : 'transparent', fontWeight: codeMode ? 600 : 400 }}>代码</div>
        </div>
      </div>

      {/* ===== 模式切换确认弹窗 ===== */}
      {pendingCodeMode !== null && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)' }}>
          <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-strong)', borderRadius: 12, padding: '20px 24px', minWidth: 300, boxShadow: '0 16px 48px rgba(0,0,0,0.4)' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg)', marginBottom: 8 }}>脚本已修改</div>
            <div style={{ fontSize: 11, color: 'var(--fg-dim)', marginBottom: 16 }}>切换模式前，是否将修改应用到流程图？</div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => {
                // 取消：还原脚本
                setScriptEdit(currentChapterScript);
                setScriptDirty(false);
                const target = pendingCodeMode as boolean;
                setPendingCodeMode(null);
                switchMode(target);
                setStatus('已取消修改');
              }} style={{ padding: '6px 16px', fontSize: 11, background: 'transparent', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--fg-dim)', cursor: 'pointer' }}>取消</button>
              <button onClick={() => {
                const target = pendingCodeMode as boolean;
                setPendingCodeMode(null);
                const hide = showLoading('正在解析脚本…');
                setTimeout(() => {
                  const result = parsePGNToFlow(scriptEdit);
                  if (result.errors.length > 0 && !window.confirm(`解析有 ${result.errors.length} 个问题，仍然应用？`)) { hide(); return; }
                  useStore.setState({ nodes: result.nodes, edges: result.edges, selectedId: null });
                  useStore.getState().rebuildTags();
                  setScriptDirty(false);
                  setCodeMode(target);
                  setStatus('脚本已应用到图'); hide();
                }, 60);
              }} style={{ padding: '6px 16px', fontSize: 11, background: 'var(--accent)', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>应用</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 弹窗 ===== */}
      {/* 调试运行（暂不可用，保留入口） */}
      {docOpen && <DocPanel onClose={() => setDocOpen(false)} />}
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} />}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
      <ProjectSettings open={projectSettingsOpen} onClose={() => setProjectSettingsOpen(false)} meta={meta}
        onSave={() => { localStorage.setItem('pf_meta', JSON.stringify(meta.fields.reduce((o:Record<string,string>,f:string)=>{o[f]=meta[f]||'';return o;},{}))); }}
        onAddImage={(name, blob, dataUrl) => {
          setAssets(prev => [...prev.filter(a => a.name !== name), { name, dataUrl, blob, category: 'other' as AssetCategory }]);
          setStatus(`已导入: ${name}`);
        }}
        assetDataUrls={Object.fromEntries(assets.map(a => [a.name, a.dataUrl]))} />
      <GameDebugger open={debugOpen} onClose={() => setDebugOpen(false)}
        script={chapterScripts['主线'] || liveScript} chapterScripts={chapterScripts} assets={assets}
        meta={meta.fields.reduce((o:Record<string,string>,f:string)=>{o[f]=meta[f]||'';return o;}, {})} />
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
      </div>
    </div>
  );
};

// PGN 语法高亮（右栏脚本预览用）
function hlPGN(src: string): string {
  return src.split('\n').map(line => {
    const s = line.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    if (!s.trim() || s.trimStart().startsWith('#')) return `<span class="pgn-comment">${s}</span>`;
    if (/^\s*\w[\w.]*:\s*$/.test(s)) return s.replace(/(\w[\w.]*:)/, '<span class="pgn-label">$1</span>');
    const cm = s.match(/^(\s*)(\w[\w]*)\b(.*)$/);
    if (cm) return cm[1] + '<span class="pgn-cmd">' + cm[2] + '</span>' + cm[3].replace(/"([^"]*)"/g, '<span class="pgn-str">"$1"</span>');
    return s;
  }).join('\n');
}
