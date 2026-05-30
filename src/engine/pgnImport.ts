// ========================================
// PGN 导入 — 从脚本文本生成节点和边
// ========================================

import type { Node, Edge } from '@xyflow/react';
import type { NodeData } from '../nodes/types';

let _idC = 0;
function nid() { return `imp_${++_idC}`; }

interface ParseResult {
  nodes: Node[];
  edges: Edge[];
  errors: string[];
}

export function parsePGNToFlow(src: string): ParseResult {
  _idC = 0;
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const errors: string[] = [];
  const labelMap = new Map<string, string>(); // label name → nodeId

  // 待定连线：if/jump 引用了还不存在的标签
  const pendingEdges: { sourceNodeId: string; handle: string; labelName: string }[] = [];

  // 尝试连接标签：检查待定列表中是否有引用此标签的
  function resolvePending(lblName: string) {
    const targetId = labelMap.get(lblName);
    if (!targetId) return;
    for (let i = pendingEdges.length - 1; i >= 0; i--) {
      const pe = pendingEdges[i];
      if (pe.labelName === lblName) {
        edges.push({ id: `${pe.sourceNodeId}_${pe.handle}->${targetId}`, source: pe.sourceNodeId, sourceHandle: pe.handle, target: targetId });
        pendingEdges.splice(i, 1);
      }
    }
  }

  // 连接或暂存 if/jump 的目标标签
  function connectToLabel(sourceNodeId: string, handle: string, lblName: string) {
    const targetId = labelMap.get(lblName);
    if (targetId) {
      edges.push({ id: `${sourceNodeId}_${handle}->${targetId}`, source: sourceNodeId, sourceHandle: handle, target: targetId });
    } else {
      pendingEdges.push({ sourceNodeId, handle, labelName: lblName });
    }
  }

  // 先添加 entry
  const entryId = nid();
  nodes.push({ id: entryId, type: 'pvnNode', position: { x: 250, y: 60 }, data: { type: 'entry' } as NodeData });

  let prevId = entryId;
  let x = 250, y = 150;
  const Y_GAP = 100;

  const lines = src.split('\n');

  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('//')) continue;

    // 标签
    const lm = raw.match(/^(.+):$/);
    if (lm) {
      const lblName = lm[1].trim();
      if (labelMap.has(lblName)) {
        errors.push(`第 ${li + 1} 行: 标签「${lblName}」重复定义`);
        continue;
      }
      const lid = nid();
      labelMap.set(lblName, lid);
      nodes.push({ id: lid, type: 'pvnNode', position: { x, y }, data: { type: 'label', name: lblName } as NodeData });
      // 连接前一个节点到标签
      edges.push({ id: `${prevId}->${lid}`, source: prevId, target: lid });
      prevId = lid;
      y += Y_GAP;
      // 立即解析之前保留的待定连线
      resolvePending(lblName);
      continue;
    }

    // say "text" [name=xxx] [speed] [color] [voice=file]
    const sayM = raw.match(/^say\s+"([^"]*)"(?:\s+name=(\S+))?(?:\s+(\d+))?(?:\s+(#[^\s]+))?(?:\s+voice=(\S+))?/);
    if (sayM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'say', text: sayM[1], name: sayM[2] || '', speed: sayM[3] ? Number(sayM[3]) : undefined, color: sayM[4], voice: sayM[5] || '' } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // narrate "text"
    const narM = raw.match(/^narrate\s+"([^"]*)"(?:\s+(\d+))?(?:\s+(#\S+))?/);
    if (narM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'narrate', text: narM[1], speed: narM[2] ? Number(narM[2]) : undefined, color: narM[3] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // bg image [fade=1000]
    const bgM = raw.match(/^bg\s+(\S+)(?:\s+fade=(\d+))?/);
    if (bgM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'bg', image: bgM[1], fade: bgM[2] ? Number(bgM[2]) : undefined } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // choose N label:text [label2:text2 ...]
    const chM = raw.match(/^choose\s+(\d+)\s+(.*)$/);
    if (chM) {
      const n = Number(chM[1]);
      const rest = chM[2];
      const id = nid();
      const opts: { label: string; text: string }[] = [];
      // 匹配 "LABEL:任意文本 " 格式，文本可含空格（直到下一个 LABEL: 或行尾）
      const re = /(\S+):(.+?)(?=\s+\S+:|$)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(rest)) !== null) opts.push({ label: m[1], text: m[2].trim() });
      const data: any = { type: 'choice', options: opts.slice(0, Math.max(n, 2)) };
      while (data.options.length < 2) data.options.push({ label: 'L?', text: '' });
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: data as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id;
      y += Y_GAP * 2;
      continue;
    }

    // jump label
    const jmpM = raw.match(/^jump\s+(\S+)/);
    if (jmpM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'jump' } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP;
      connectToLabel(id, 'default', jmpM[1]);
      continue;
    }

    // if (condition) true_label [false_label]
    const ifM = raw.match(/^if\s+\((.+?)\)\s+(\S+)(?:\s+(\S+))?$/);
    if (ifM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'if', condition: ifM[1] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP * 1.5;
      // 真出口
      connectToLabel(id, 'true', ifM[2]);
      // 假出口（可选）
      if (ifM[3]) connectToLabel(id, 'false', ifM[3]);
      continue;
    }

    // set var = value
    const setM = raw.match(/^set\s+(\S+)\s+([+\-*/]?=)\s+(.+)/);
    if (setM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'set', variable: setM[1], operator: setM[2] as any, value: Number(setM[3]) || 0 } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // random var min max
    const rndM = raw.match(/^random\s+(\S+)\s+(\d+)\s+(\d+)/);
    if (rndM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'random', variable: rndM[1], min: Number(rndM[2]), max: Number(rndM[3]) } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // input "prompt" var
    const inpM = raw.match(/^input\s+"([^"]*)"\s+(\S+)/);
    if (inpM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'input', prompt: inpM[1], variable: inpM[2] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // char action name [image] [at=...] [scale=N] [vpos=上|中|下] [layer=N]
    const charM = raw.match(/^char\s+(\S+)\s+(\S+)(?:\s+(\S+))?(?:\s+at=(\S+))?(?:\s+scale=([\d.]+))?(?:\s+vpos=(上|中|下))?(?:\s+to=(\S+))?(?:\s+layer=(\d+))?/);
    if (charM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: {
        type: 'char', action: charM[1] as any, name: charM[2], image: charM[3] || '',
        at: charM[4] || 'center', scale: charM[5] ? Number(charM[5]) : undefined,
        vpos: charM[6] || undefined, to: charM[7] || undefined,
        layer: charM[8] ? Number(charM[8]) : undefined,
      } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // bgm action [file]
    const bgmM = raw.match(/^bgm\s+(\S+)(?:\s+(\S+))?/);
    if (bgmM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'bgm', action: bgmM[1] as any, file: bgmM[2] || '' } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // sfx file
    const sfxM = raw.match(/^sfx\s+(\S+)/);
    if (sfxM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'sfx', file: sfxM[1] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // show file
    const showM = raw.match(/^show\s+(\S+)(?:\s+name=(\S+))?/);
    if (showM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'show', file: showM[1], cgName: showM[2] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // CHAP chapter_name
    const chapM = raw.match(/^CHAP\s+(.+)/);
    if (chapM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'end', nextChapter: chapM[1] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // endname "name"
    const enM = raw.match(/^endname\s+"([^"]*)"/);
    if (enM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'endname', name: enM[1] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // end
    if (raw === 'end') {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'end' } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }
  }

  // 第二遍：处理 choice 选项到标签的连线
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'choice') {
      const opts = (d as { options: { label: string; text: string }[] }).options;
      for (let i = 0; i < opts.length; i++) {
        const targetId = labelMap.get(opts[i].label);
        if (targetId) {
          edges.push({ id: `${n.id}_opt${i}->${targetId}`, source: n.id, sourceHandle: `opt_${i}`, target: targetId });
        }
      }
    }
  }

  // 未解析的待定连线 → 记录警告
  for (const pe of pendingEdges) {
    errors.push(`标签「${pe.labelName}」被引用但未定义`);
  }

  return { nodes, edges, errors };
}
