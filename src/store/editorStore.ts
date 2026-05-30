// ========================================
// Editor Store — 多章节 + 高性能
// ========================================

import { create } from 'zustand';
import { type Node, type Edge, applyNodeChanges, applyEdgeChanges, type OnNodesChange, type OnEdgesChange, type Connection } from '@xyflow/react';
import type { NodeData } from '../nodes/types';
import { NODE_DEFS } from '../nodes/types';

let idCounter = 0;
function nextId(type: string) { return `${type}_${++idCounter}`; }

export interface ChapterInfo {
  id: string;
  name: string;
}

interface EditorStore {
  nodes: Node[];
  edges: Edge[];
  selectedId: string | null;
  selectedEdgeId: string | null;
  errorNodeIds: Set<string>;
  nodeTags: Record<string, string>; // nodeId → "CH1.sa-3"
  structVer: number; // 结构版本（增删节点时递增）

  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onConnect: (conn: Connection) => boolean;
  addNode: (type: string, pos: { x: number; y: number }) => void;
  updateNode: (id: string, data: Partial<NodeData>) => void;
  removeSelected: () => void;
  select: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  clear: () => void;
  deleteEdge: (id: string) => void;
  duplicateNode: (id: string) => void;
  setErrorNodeIds: (ids: Set<string>) => void;
  // 章节
  chapters: ChapterInfo[];
  activeChapterId: string;
  switchChapter: (id: string) => void;
  addChapter: (name?: string) => void;
  renameChapter: (id: string, name: string) => void;
  deleteChapter: (id: string) => void;
  rebuildTags: () => void; // 外部导入后重建节点编号
}

export const useStore = create<EditorStore>((set, get) => {
  const mainId = 'ch_main';
  const TYPE_CODE: Record<string, string> = {
    entry:'en', say:'sa', narrate:'na', choice:'ch', if:'if',
    jump:'jp', set:'st', random:'rd', input:'in', bg:'bg',
    char:'ca', bgm:'bm', sfx:'sf', show:'sh', endname:'ne',
    end:'ed', label:'lb', raw:'rw'
  };
  function buildTags(ns: Node[]) {
    const tags: Record<string, string> = {};
    const chIdx = (get().chapters.findIndex(c => c.id === get().activeChapterId) + 1) || 1;
    const cnt: Record<string, number> = {};
    for (const n of ns) {
      const t = (n.data as NodeData).type;
      const code = TYPE_CODE[t] || '??';
      cnt[t] = (cnt[t] || 0) + 1;
      tags[n.id] = `CH${chIdx}.${code}-${cnt[t]}`;
    }
    return tags;
  }
  return {
  nodes: [], edges: [], selectedId: null, selectedEdgeId: null, errorNodeIds: new Set(), nodeTags: {}, structVer: 0,
  chapters: [{ id: mainId, name: '主线' }],
  activeChapterId: mainId,

  onNodesChange: (ch) => set({ nodes: applyNodeChanges(ch, get().nodes) }),
  onEdgesChange: (ch) => set({ edges: applyEdgeChanges(ch, get().edges) }),

  onConnect: (conn) => {
    const sourceNode = get().nodes.find(n => n.id === conn.source);
    const targetNode = get().nodes.find(n => n.id === conn.target);
    if (!sourceNode || !targetNode) return false;
    const sd = sourceNode.data as NodeData;
    const td = targetNode.data as NodeData;
    // 重复连线检查
    const dup = get().edges.find(e => e.source === conn.source && e.target === conn.target && e.sourceHandle === (conn.sourceHandle || null));
    if (dup) { console.warn('连线已存在'); return false; }
    // 自连检查
    if (conn.source === conn.target) return false;
    // 入口节点不可有入边
    if (td.type === 'entry') return false;
    // 结束节点不可有出边
    if (sd.type === 'end') return false;
    // choice/if/jump 必须连到标签
    const mustLabel =
      conn.sourceHandle?.startsWith('opt_') ||
      sd.type === 'jump' ||
      (sd.type === 'if' && (conn.sourceHandle === 'true' || conn.sourceHandle === 'false'));
    if (mustLabel) {
      if (td.type !== 'label') return false;
    }
    set({ edges: [...get().edges, { ...conn, id: `${conn.source}${conn.sourceHandle||''}->${conn.target}` } as Edge] });
    return true;
  },

  addNode: (type, pos) => {
    const def = NODE_DEFS.find(d => d.type === type);
    if (!def) return;
    const id = nextId(type);
    const defaults: Record<string, unknown> = {
      entry: { type: 'entry' },
      say: { type: 'say', text: '', name: '', voice: '' },
      narrate: { type: 'narrate', text: '' },
      choice: { type: 'choice', options: [{ label: '', text: '' }, { label: '', text: '' }] },
      if: { type: 'if', condition: '' },
      jump: { type: 'jump' },
      set: { type: 'set', variable: '', operator: '=', value: 0 },
      random: { type: 'random', variable: '', min: 1, max: 10 },
      input: { type: 'input', prompt: '', variable: '' },
      bg: { type: 'bg', image: '' },
      char: { type: 'char', action: 'show', name: '', image: '', at: 'center', scale: 2.5, vpos: '上' },
      bgm: { type: 'bgm', action: 'play', file: '' },
      sfx: { type: 'sfx', file: '' },
      show: { type: 'show', file: '' },
      endname: { type: 'endname', name: '' },
      end: { type: 'end' },
      label: { type: 'label', name: '' },
      raw: { type: 'raw', script: '' },
    };
    const node: Node = { id, type: 'pvnNode', position: pos, data: (defaults[type] || { type }) as NodeData };
    const ns = [...get().nodes, node];
    set({ nodes: ns, selectedId: id, structVer: get().structVer + 1, nodeTags: buildTags(ns) });
  },

  updateNode: (id, data) => set({ nodes: get().nodes.map(n => n.id === id ? { ...n, data: { ...n.data, ...data } } : n) }),
  removeSelected: () => {
    const sid = get().selectedId; if (!sid) return;
    const ns = get().nodes.filter(n => n.id !== sid);
    set({
      nodes: ns,
      edges: get().edges.filter(e => e.source !== sid && e.target !== sid),
      selectedId: null,
      structVer: get().structVer + 1,
      nodeTags: buildTags(ns),
    });
  },
  select: (id) => set({ selectedId: id, selectedEdgeId: null }),
  selectEdge: (id) => set({ selectedEdgeId: id, selectedId: null }),
  clear: () => set({ nodes: [], edges: [], selectedId: null, selectedEdgeId: null, structVer: get().structVer + 1, nodeTags: {} }),
  deleteEdge: (id) => set({ edges: get().edges.filter(e => e.id !== id), selectedEdgeId: null }),
  duplicateNode: (id) => {
    const src = get().nodes.find(n => n.id === id);
    if (!src) return;
    const newId = nextId((src.data as NodeData).type);
    const dup: Node = {
      ...src, id: newId,
      position: { x: src.position.x + 40, y: src.position.y + 40 },
      data: { ...src.data },
      selected: false,
    };
    const ns = [...get().nodes, dup];
    set({ nodes: ns, selectedId: newId, structVer: get().structVer + 1, nodeTags: buildTags(ns) });
  },
  setErrorNodeIds: (ids) => set({ errorNodeIds: ids }),

  // ---- 章节系统 ----
  switchChapter: (id) => {
    const s = get();
    const chData: Record<string, { nodes: Node[]; edges: Edge[] }> = (s as any)._chData || {};
    (s as any)._chData = chData;
    chData[s.activeChapterId] = { nodes: s.nodes, edges: s.edges };
    const data = chData[id] || { nodes: [], edges: [] };
    const ns = data.nodes;
    set({ activeChapterId: id, nodes: ns, edges: data.edges, selectedId: null, selectedEdgeId: null, structVer: s.structVer + 1, nodeTags: buildTags(ns) });
  },
  addChapter: (name) => {
    const s = get();
    // 保存当前章节数据
    const chData: Record<string, { nodes: Node[]; edges: Edge[] }> = (s as any)._chData || {};
    chData[s.activeChapterId] = { nodes: s.nodes, edges: s.edges };
    (s as any)._chData = chData;
    // 新建空章节
    const id = `ch_${Math.random().toString(36).slice(2, 8)}`;
    set({ chapters: [...s.chapters, { id, name: name || `第${s.chapters.length + 1}章` }],
      activeChapterId: id, nodes: [], edges: [], selectedId: null, selectedEdgeId: null,
      structVer: s.structVer + 1, nodeTags: buildTags([]) });
  },
  renameChapter: (id, name) => { set({ chapters: get().chapters.map(c => c.id === id ? { ...c, name } : c) }); },
  deleteChapter: (id) => {
    const s = get();
    if (s.chapters.length <= 1) return;
    const rest = s.chapters.filter(c => c.id !== id);
    const chData: Record<string, { nodes: Node[]; edges: Edge[] }> = (s as any)._chData || {};
    chData[s.activeChapterId] = { nodes: s.nodes, edges: s.edges };
    delete chData[id];
    const newId = s.activeChapterId === id ? rest[0].id : s.activeChapterId;
    const data = chData[newId] || { nodes: [], edges: [] };
    const ns = data.nodes;
    set({ chapters: rest, activeChapterId: newId, nodes: ns, edges: data.edges, selectedId: null, selectedEdgeId: null, structVer: s.structVer + 1, nodeTags: buildTags(ns) });
  },
  rebuildTags: () => { const s = get(); set({ structVer: s.structVer + 1, nodeTags: buildTags(s.nodes) }); },
};});
