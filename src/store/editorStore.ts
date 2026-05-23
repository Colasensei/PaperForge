// ========================================
// Editor Store — 简化版，无子画布
// ========================================

import { create } from 'zustand';
import { type Node, type Edge, applyNodeChanges, applyEdgeChanges, type OnNodesChange, type OnEdgesChange, type Connection } from '@xyflow/react';
import type { NodeData } from '../nodes/types';
import { NODE_DEFS } from '../nodes/types';

let idCounter = 0;
function nextId(type: string) { return `${type}_${++idCounter}`; }

interface EditorStore {
  nodes: Node[];
  edges: Edge[];
  selectedId: string | null;
  selectedEdgeId: string | null;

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
}

export const useStore = create<EditorStore>((set, get) => ({
  nodes: [], edges: [], selectedId: null, selectedEdgeId: null,

  onNodesChange: (ch) => set({ nodes: applyNodeChanges(ch, get().nodes) }),
  onEdgesChange: (ch) => set({ edges: applyEdgeChanges(ch, get().edges) }),

  onConnect: (conn) => {
    // choice 选项、if 分支、jump 只能连到标签
    const sourceNode = get().nodes.find(n => n.id === conn.source);
    if (sourceNode) {
      const sd = sourceNode.data as NodeData;
      const mustLabel =
        conn.sourceHandle?.startsWith('opt_') ||
        sd.type === 'jump' ||
        (sd.type === 'if' && (conn.sourceHandle === 'true' || conn.sourceHandle === 'false'));
      if (mustLabel) {
        const targetNode = get().nodes.find(n => n.id === conn.target);
        if (!targetNode) return false;
        if ((targetNode.data as NodeData).type !== 'label') return false;
      }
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
      say: { type: 'say', text: '', name: '' },
      narrate: { type: 'narrate', text: '' },
      choice: { type: 'choice', options: [{ label: '', text: '' }, { label: '', text: '' }] },
      if: { type: 'if', condition: '' },
      jump: { type: 'jump' },
      set: { type: 'set', variable: '', operator: '=', value: 0 },
      random: { type: 'random', variable: '', min: 1, max: 10 },
      input: { type: 'input', prompt: '', variable: '' },
      bg: { type: 'bg', image: '' },
      char: { type: 'char', action: 'show', name: '', image: '', at: 'center' },
      bgm: { type: 'bgm', action: 'play', file: '' },
      sfx: { type: 'sfx', file: '' },
      show: { type: 'show', file: '' },
      endname: { type: 'endname', name: '' },
      end: { type: 'end' },
      label: { type: 'label', name: '' },
      raw: { type: 'raw', script: '' },
    };
    const node: Node = { id, type: 'pvnNode', position: pos, data: (defaults[type] || { type }) as NodeData };
    set({ nodes: [...get().nodes, node] });
  },

  updateNode: (id, data) => set({ nodes: get().nodes.map(n => n.id === id ? { ...n, data: { ...n.data, ...data } } : n) }),
  removeSelected: () => {
    const sid = get().selectedId; if (!sid) return;
    set({
      nodes: get().nodes.filter(n => n.id !== sid),
      edges: get().edges.filter(e => e.source !== sid && e.target !== sid),
      selectedId: null,
    });
  },
  select: (id) => set({ selectedId: id, selectedEdgeId: null }),
  selectEdge: (id) => set({ selectedEdgeId: id, selectedId: null }),
  clear: () => set({ nodes: [], edges: [], selectedId: null, selectedEdgeId: null }),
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
    set({ nodes: [...get().nodes, dup], selectedId: newId });
  },
}));
