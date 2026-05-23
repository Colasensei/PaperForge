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

  // 先添加 entry
  const entryId = nid();
  nodes.push({ id: entryId, type: 'pvnNode', position: { x: 250, y: 60 }, data: { type: 'entry' } as NodeData });

  let prevId = entryId;
  let x = 250, y = 150;
  const Y_GAP = 100;

  const lines = src.split('\n');

  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li].trim();
    if (!raw || raw.startsWith('#')) continue;

    // 标签
    const lm = raw.match(/^(.+):$/);
    if (lm) {
      const lblName = lm[1].trim();
      const lid = nid();
      if (labelMap.has(lblName)) {
        errors.push(`第 ${li + 1} 行: 标签「${lblName}」重复定义`);
      }
      labelMap.set(lblName, lid);
      nodes.push({ id: lid, type: 'pvnNode', position: { x, y }, data: { type: 'label', name: lblName } as NodeData });
      // 连接前一个节点到标签
      edges.push({ id: `${prevId}->${lid}`, source: prevId, target: lid });
      prevId = lid;
      y += Y_GAP;
      continue;
    }

    // say "text" [name=xxx] [speed] [color]
    const sayM = raw.match(/^say\s+"([^"]*)"(?:\s+name=(\S+))?(?:\s+(\d+))?(?:\s+(#\S+))?/);
    if (sayM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'say', text: sayM[1], name: sayM[2] || '', speed: sayM[3] ? Number(sayM[3]) : undefined, color: sayM[4] } as NodeData });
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

    // choose N label:text ...
    const chM = raw.match(/^choose\s+(\d+)\s+(.*)$/);
    if (chM) {
      const n = Number(chM[1]);
      const rest = chM[2];
      const id = nid();
      const opts: { label: string; text: string }[] = [];
      const re = /(\S+):([^ ]+)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(rest)) !== null) opts.push({ label: m[1], text: m[2] });
      const data: any = { type: 'choice', options: opts.slice(0, Math.max(n, 2)) };
      while (data.options.length < 2) data.options.push({ label: 'L?', text: '' });
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: data as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id;
      // choice 选项连线到标签（延迟处理）
      y += Y_GAP * 2; // choice 节点较高
      continue;
    }

    // jump label
    const jmpM = raw.match(/^jump\s+(\S+)/);
    if (jmpM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'jump' } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP; continue;
    }

    // if condition true_label [false_label]
    const ifM = raw.match(/^if\s+(.+?)\s+(\S+)(?:\s+(\S+))?$/);
    if (ifM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'if', condition: ifM[1] } as NodeData });
      edges.push({ id: `${prevId}->${id}`, source: prevId, target: id });
      prevId = id; y += Y_GAP * 1.5;
      // 延迟连线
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

    // char action name [image]
    const charM = raw.match(/^char\s+(\S+)\s+(\S+)(?:\s+(\S+))?(?:\s+at=(\S+))?/);
    if (charM) {
      const id = nid();
      nodes.push({ id, type: 'pvnNode', position: { x, y }, data: { type: 'char', action: charM[1] as any, name: charM[2], image: charM[3] || '', at: charM[4] || 'center' } as NodeData });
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

  // 第二遍：处理 choice/jump/if 到标签的连线
  // 先重新解析 if 行获取 true/false 标签
  const ifTargets = new Map<string, { trueLabel?: string; falseLabel?: string }>();
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    const ifM = line.match(/^if\s+(.+?)\s+(\S+)(?:\s+(\S+))?$/);
    if (ifM) {
      // 找到对应节点（按顺序）
      for (const n of nodes) {
        if ((n.data as NodeData).type === 'if' && !ifTargets.has(n.id)) {
          ifTargets.set(n.id, { trueLabel: ifM[2], falseLabel: ifM[3] });
          break;
        }
      }
    }
  }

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
    } else if (d.type === 'if') {
      const targets = ifTargets.get(n.id);
      if (targets?.trueLabel) {
        const tid = labelMap.get(targets.trueLabel);
        if (tid) edges.push({ id: `${n.id}_true->${tid}`, source: n.id, sourceHandle: 'true', target: tid });
      }
      if (targets?.falseLabel) {
        const fid = labelMap.get(targets.falseLabel);
        if (fid) edges.push({ id: `${n.id}_false->${fid}`, source: n.id, sourceHandle: 'false', target: fid });
      }
    }
  }

  return { nodes, edges, errors };
}
