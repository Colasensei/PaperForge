// ========================================
// PGN 导出 v7 — 按标签分段，顺序输出
// ========================================

import type { Node, Edge } from '@xyflow/react';
import type { NodeData } from '../nodes/types';

export function exportPGN(nodes: Node[], edges: Edge[]): string {
  const lines: string[] = [];
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const entry = nodes.find(n => (n.data as NodeData).type === 'entry');
  if (!entry) { lines.push('# (请添加「开始」节点)'); return lines.join('\n'); }

  let lblN = 0;
  const autoLabel = new Map<string, string>();

  function targetLabel(targetId: string): string {
    const target = nodeMap.get(targetId);
    if (!target) return 'END';
    const td = target.data as NodeData;
    if (td.type === 'label') return td.name || 'unnamed';
    const existing = autoLabel.get(targetId);
    if (existing) return existing;
    const lbl = `L${++lblN}`;
    autoLabel.set(targetId, lbl);
    return lbl;
  }

  // 获取顺序后继（非 choice/if/jump 的普通出口）
  function seqNext(id: string): string | null {
    const node = nodeMap.get(id);
    if (!node) return null;
    const d = node.data as NodeData;
    // 这些节点不走顺序边
    if (d.type === 'choice' || d.type === 'if' || d.type === 'jump' || d.type === 'end') return null;
    const e = edges.find(ee => ee.source === id && !ee.sourceHandle?.startsWith('opt_') && ee.sourceHandle !== 'true' && ee.sourceHandle !== 'false');
    return e?.target || null;
  }

  const written = new Set<string>();

  /** 沿着顺序边走，输出一条链上的所有节点，直到分叉或结束 */
  function walkChain(startId: string): void {
    let cur: string | null = startId;
    while (cur) {
      if (written.has(cur)) return;
      const node = nodeMap.get(cur);
      if (!node) return;
      const d = node.data as NodeData;

      // 标签：输出标签头，然后继续链
      if (d.type === 'label') {
        written.add(cur);
        lines.push(`${d.name || 'unnamed'}:`);
        cur = seqNext(cur);
        continue;
      }

      // 跳过 entry
      if (d.type === 'entry') {
        written.add(cur);
        cur = seqNext(cur);
        continue;
      }

      // choice / if / jump / end：输出这一行，然后处理分支
      if (d.type === 'choice' || d.type === 'if' || d.type === 'jump' || d.type === 'end') {
        written.add(cur);
        lines.push(...cmd(d, edges, cur, targetLabel, lblN, autoLabel));
        // 处理分支目标链
        const branchTargets = getBranchTargets(d, edges, cur);
        for (const bt of branchTargets) {
          walkChain(bt);
        }
        return; // choice/if/jump/end 不继续顺序链
      }

      // 普通命令
      written.add(cur);
      lines.push(...cmd(d, edges, cur, targetLabel, lblN, autoLabel));
      cur = seqNext(cur);
    }
  }

  // 从入口开始
  walkChain(entry.id);

  // 处理未被访问到的分支（孤立标签等）
  for (const n of nodes) {
    if (!written.has(n.id)) {
      walkChain(n.id);
    }
  }

  return lines.join('\n');
}

/** 获取 choice/if/jump 引用的分支目标节点 ID */
function getBranchTargets(d: NodeData, edges: Edge[], nodeId: string): string[] {
  const tgts: string[] = [];
  if (d.type === 'choice') {
    const opts = (d as { options: { label: string }[] }).options;
    for (let i = 0; i < opts.length; i++) {
      const e = edges.find(ee => ee.source === nodeId && ee.sourceHandle === `opt_${i}`);
      if (e) tgts.push(e.target);
    }
  } else if (d.type === 'if') {
    const t = edges.find(e => e.source === nodeId && e.sourceHandle === 'true');
    const f = edges.find(e => e.source === nodeId && e.sourceHandle === 'false');
    if (t) tgts.push(t.target);
    if (f) tgts.push(f.target);
  } else if (d.type === 'jump') {
    const e = edges.find(ee => ee.source === nodeId);
    if (e) tgts.push(e.target);
  }
  return tgts;
}

let _lblN = 0;
let _autoLabel: Map<string, string> = new Map();

function cmd(d: NodeData, edges: Edge[], nodeId: string, targetLabel: (id: string) => string, lblN: number, autoLabel: Map<string, string>): string[] {
  _lblN = lblN;
  _autoLabel = autoLabel;
  switch (d.type) {
    case 'say': return [[`say "${d.text}"`, d.name ? `name=${d.name}` : '', d.speed ? String(d.speed) : '', d.color || ''].filter(Boolean).join(' ')];
    case 'narrate': return [[`narrate "${d.text}"`, d.speed ? String(d.speed) : '', d.color || ''].filter(Boolean).join(' ')];
    case 'set': return [`set ${d.variable} ${d.operator} ${d.value}`];
    case 'random': return [`random ${d.variable} ${d.min} ${d.max}`];
    case 'input': return [`input "${d.prompt}" ${d.variable}`];
    case 'bg': return [`bg ${d.image}${d.fade ? ` fade=${d.fade}` : ''}`];
    case 'char': return [[`char ${d.action} ${d.name}`, d.image, d.at ? `at=${d.at}` : '', d.to ? `to=${d.to}` : '', d.layer != null ? `layer=${d.layer}` : ''].filter(Boolean).join(' ')];
    case 'bgm': return [d.action === 'play' ? `bgm play ${d.file || ''}${d.fadein ? ` fadein=${d.fadein}` : ''}` : `bgm ${d.action}${d.fadeout ? ` fadeout=${d.fadeout}` : ''}`];
    case 'sfx': return [`sfx ${d.file}`];
    case 'show': return [`show ${d.file}${d.cgName ? ` name=${d.cgName}` : ''}`];
    case 'endname': return [`endname "${d.name}"`];
    case 'end': return ['end'];
    case 'choice': {
      const opts = (d as { options: { label: string; text: string }[] }).options;
      const parts = ['choose', String(opts.length)];
      for (let i = 0; i < opts.length; i++) {
        const e = edges.find(ee => ee.source === nodeId && ee.sourceHandle === `opt_${i}`);
        parts.push(`${e ? targetLabel(e.target) : `L${++_lblN}`}:${opts[i].text}`);
      }
      return [parts.join(' ')];
    }
    case 'jump': {
      const je = edges.find(e => e.source === nodeId);
      return [`jump ${je ? targetLabel(je.target) : 'END'}`];
    }
    case 'if': {
      const te = edges.find(e => e.source === nodeId && e.sourceHandle === 'true');
      const fe = edges.find(e => e.source === nodeId && e.sourceHandle === 'false');
      return [`if ${d.condition} ${te ? targetLabel(te.target) : 'END'} ${fe ? targetLabel(fe.target) : 'END'}`];
    }
    case 'raw': return d.script.split('\n').filter(l => l.trim());
    default: return [];
  }
}

export function collectAssets(nodes: Node[]): string[] {
  const s = new Set<string>();
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'bg' && d.image) s.add(d.image);
    if (d.type === 'char' && d.image) s.add(d.image);
    if (d.type === 'bgm' && d.file) s.add(d.file);
    if (d.type === 'sfx' && d.file) s.add(d.file);
    if (d.type === 'show' && d.file) s.add(d.file);
  }
  return [...s];
}
