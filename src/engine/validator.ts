// ========================================
// 流程图校验器 v2 — VSCode 风格错误码
// ========================================

import type { Node, Edge } from '@xyflow/react';
import type { NodeData } from '../nodes/types';
import { NODE_DEFS } from '../nodes/types';

export interface FlowIssue {
  type: 'error' | 'warning' | 'info';
  code: string;
  nodeId?: string;
  message: string;
}

export function validateFlow(nodes: Node[], edges: Edge[]): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  if (nodes.length === 0) return issues;

  // ===== E1001-E1002: 入口检查 =====
  const entries = nodes.filter(n => (n.data as NodeData).type === 'entry');
  if (entries.length === 0) {
    issues.push({ type: 'error', code: 'E1001', message: '缺少「开始」节点' });
  } else if (entries.length > 1) {
    for (let i = 1; i < entries.length; i++)
      issues.push({ type: 'error', code: 'E1002', nodeId: entries[i].id, message: '只能有一个「开始」节点' });
  }

  // ===== E1003-E1004: 汇合检查 =====
  const inCount = new Map<string, number>();
  for (const e of edges) inCount.set(e.target, (inCount.get(e.target) || 0) + 1);
  for (const [nid, c] of inCount) {
    if (c <= 1) continue;
    const node = nodeMap.get(nid); if (!node) continue;
    const d = node.data as NodeData;
    if (d.type !== 'label') {
      const srcs = edges.filter(e => e.target === nid).map(e => {
        const sn = nodeMap.get(e.source);
        return sn ? (NODE_DEFS.find(nd => nd.type === (sn.data as NodeData).type)?.label || (sn.data as NodeData).type) : '?';
      });
      issues.push({ type: 'error', code: 'E1003', nodeId: nid, message: `禁止汇合：${c} 条路径汇聚于此（${srcs.join(', ')}）` });
      continue;
    }
    const nonBranchSources = edges.filter(e => e.target === nid).filter(e => {
      const sn = nodeMap.get(e.source); if (!sn) return false;
      const sd = sn.data as NodeData;
      if (sd.type === 'choice' || sd.type === 'if' || sd.type === 'jump') return false;
      return !e.sourceHandle?.startsWith('opt_') && e.sourceHandle !== 'true' && e.sourceHandle !== 'false' && e.sourceHandle !== 'default';
    });
    if (nonBranchSources.length > 1) {
      issues.push({ type: 'error', code: 'E1004', nodeId: nid, message: `标签「${d.name || '?'}」被 ${nonBranchSources.length} 个普通节点指向，仅 choice/if/jump 可汇入` });
    }
  }

  // ===== E1005: 一对多 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'choice' || d.type === 'if' || d.type === 'jump' || d.type === 'end' || d.type === 'endname') continue;
    const outEdges = edges.filter(e => e.source === n.id && !e.sourceHandle?.startsWith('opt_') && e.sourceHandle !== 'true' && e.sourceHandle !== 'false' && e.sourceHandle !== 'default');
    if (outEdges.length > 1)
      issues.push({ type: 'error', code: 'E1005', nodeId: n.id, message: `禁止一对多：${outEdges.length} 条出边，请用选择/条件分支` });
  }

  // ===== E1006: 标签名重复 =====
  const labelNames = new Map<string, string[]>();
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && d.name?.trim()) {
      const nm = d.name.trim();
      if (!labelNames.has(nm)) labelNames.set(nm, []);
      labelNames.get(nm)!.push(n.id);
    }
  }
  for (const [, ids] of labelNames) {
    if (ids.length > 1)
      for (const id of ids)
        issues.push({ type: 'error', code: 'E1006', nodeId: id, message: `标签名重复` });
  }

  // ===== W2001: 标签名为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && !(d.name || '').trim())
      issues.push({ type: 'warning', code: 'W2001', nodeId: n.id, message: '标签名为空' });
  }

  // ===== E1007: 结局名为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'endname' && !(d.name || '').trim())
      issues.push({ type: 'error', code: 'E1007', nodeId: n.id, message: '结局名不能为空' });
  }

  // ===== E1008: 变量名为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'set' || d.type === 'random' || d.type === 'input') && !(d.variable || '').trim())
      issues.push({ type: 'error', code: 'E1008', nodeId: n.id, message: '变量名不能为空' });
  }

  // ===== 变量收集 =====
  const definedVars = new Set<string>();
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'set' || d.type === 'random' || d.type === 'input') && (d.variable || '').trim())
      definedVars.add(d.variable.trim());
  }
  function extractRefs(text: string): string[] { const r: string[] = []; const re = /\$(\w+)/g; let m; while ((m = re.exec(text)) !== null) r.push(m[1]); return r; }

  // ===== E1009-E1010, W2002: 变量引用 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'if' && d.condition) {
      for (const v of extractRefs(d.condition))
        if (!definedVars.has(v))
          issues.push({ type: 'error', code: 'E1009', nodeId: n.id, message: `条件中变量「$${v}」未定义` });
    }
    if ((d.type === 'say' || d.type === 'narrate') && d.text) {
      for (const v of extractRefs(d.text))
        if (!definedVars.has(v))
          issues.push({ type: 'warning', code: 'W2002', nodeId: n.id, message: `文本中变量「$${v}」未定义` });
    }
    if (d.type === 'set' && String(d.value).includes('$')) {
      for (const v of extractRefs(String(d.value)))
        if (!definedVars.has(v))
          issues.push({ type: 'error', code: 'E1010', nodeId: n.id, message: `赋值中变量「$${v}」未定义` });
    }
  }

  // ===== E1011/W2003/W2004: 值检查 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'random') {
      if (d.min > d.max)
        issues.push({ type: 'error', code: 'E1011', nodeId: n.id, message: `随机数范围无效: ${d.min} > ${d.max}` });
      else if (d.min === d.max)
        issues.push({ type: 'warning', code: 'W2003', nodeId: n.id, message: `随机数恒为 ${d.min}` });
    }
    if (d.type === 'set' && d.operator === '/=' && d.value === 0)
      issues.push({ type: 'warning', code: 'W2004', nodeId: n.id, message: '除法除数为 0' });
  }

  // ===== W2005: 未使用变量 =====
  for (const v of definedVars) {
    let used = false;
    for (const n of nodes) {
      const d = n.data as NodeData;
      if ((d.type === 'if' && d.condition && extractRefs(d.condition).includes(v)) ||
          ((d.type === 'say' || d.type === 'narrate') && d.text && extractRefs(d.text).includes(v)))
        { used = true; break; }
    }
    if (!used) {
      const defNode = nodes.find(n => { const d = n.data as NodeData; return (d.type === 'set' || d.type === 'random' || d.type === 'input') && d.variable?.trim() === v; });
      if (defNode) issues.push({ type: 'warning', code: 'W2005', nodeId: defNode.id, message: `变量「$${v}」未使用` });
    }
  }

  // ===== E1012: choice 未连线 =====
  for (const n of nodes) {
    const d = n.data as NodeData; if (d.type !== 'choice') continue;
    const opts = (d as { options: { label: string; text: string }[] }).options;
    for (let i = 0; i < opts.length; i++)
      if (!edges.find(ee => ee.source === n.id && ee.sourceHandle === `opt_${i}`))
        issues.push({ type: 'error', code: 'E1012', nodeId: n.id, message: `选项${i + 1}「${opts[i].text || '?'}」未连线` });
  }

  // ===== E1013-E1014: if 未连线 =====
  for (const n of nodes) {
    const d = n.data as NodeData; if (d.type !== 'if') continue;
    if (!edges.find(e => e.source === n.id && e.sourceHandle === 'true'))
      issues.push({ type: 'error', code: 'E1013', nodeId: n.id, message: '条件「真」分支未连线' });
    if (!edges.find(e => e.source === n.id && e.sourceHandle === 'false'))
      issues.push({ type: 'warning', code: 'W2010', nodeId: n.id, message: '条件「假」分支未连线（可选）' });
  }

  // ===== E1015: jump 未连线 =====
  for (const n of nodes) {
    const d = n.data as NodeData; if (d.type !== 'jump') continue;
    if (!edges.find(e => e.source === n.id))
      issues.push({ type: 'error', code: 'E1015', nodeId: n.id, message: '跳转未连线目标' });
  }

  // ===== E1016: 目标非标签 =====
  for (const e of edges) {
    const src = nodeMap.get(e.source), tgt = nodeMap.get(e.target);
    if (!src || !tgt) continue;
    const sd = src.data as NodeData, td = tgt.data as NodeData;
    const isJumpEdge = (sd.type === 'choice' && e.sourceHandle?.startsWith('opt_')) || sd.type === 'jump' ||
      (sd.type === 'if' && (e.sourceHandle === 'true' || e.sourceHandle === 'false'));
    if (isJumpEdge && td.type !== 'label')
      issues.push({ type: 'error', code: 'E1016', nodeId: e.target, message: `目标必须为标签节点` });
  }

  // ===== W2006: 不可达 =====
  if (entries.length > 0) {
    const reachable = new Set<string>(), q = [entries[0].id];
    while (q.length) {
      const id = q.shift()!; if (reachable.has(id)) continue;
      reachable.add(id);
      for (const e of edges.filter(ee => ee.source === id))
        if (!reachable.has(e.target)) q.push(e.target);
    }
    for (const n of nodes)
      if (!reachable.has(n.id))
        issues.push({ type: 'warning', code: 'W2006', nodeId: n.id, message: '节点不可达' });
  }

  // ===== W2007: end 后有连线 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'end' && edges.some(e => e.source === n.id))
      issues.push({ type: 'warning', code: 'W2007', nodeId: n.id, message: '结束节点不应有后续连线' });
  }

  // ===== W2008: 孤立节点 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type !== 'entry' && !edges.some(e => e.target === n.id) && !edges.some(e => e.source === n.id))
      issues.push({ type: 'warning', code: 'W2008', nodeId: n.id, message: '孤立节点' });
  }

  // ===== E1017: entry 无出边 =====
  if (entries.length === 1 && !edges.some(e => e.source === entries[0].id))
    issues.push({ type: 'error', code: 'E1017', nodeId: entries[0].id, message: '开始节点无出边' });

  // ===== W2009: 文本为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'say' || d.type === 'narrate') && !d.text?.trim())
      issues.push({ type: 'warning', code: 'W2009', nodeId: n.id, message: '文本为空' });
  }

  // ===== W2010: 路径为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'bg' && !d.image.trim()) issues.push({ type: 'warning', code: 'W2010', nodeId: n.id, message: '背景路径为空' });
    if (d.type === 'char' && d.action === 'show' && !d.image?.trim()) issues.push({ type: 'warning', code: 'W2010', nodeId: n.id, message: '立绘路径为空' });
    if (d.type === 'bgm' && d.action === 'play' && !d.file?.trim()) issues.push({ type: 'warning', code: 'W2010', nodeId: n.id, message: 'BGM 路径为空' });
    if (d.type === 'sfx' && !d.file.trim()) issues.push({ type: 'warning', code: 'W2010', nodeId: n.id, message: '音效路径为空' });
    if (d.type === 'show' && !d.file.trim()) issues.push({ type: 'warning', code: 'W2010', nodeId: n.id, message: 'CG 路径为空' });
  }

  // ===== E1018: 变量名含非法字符 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'set' || d.type === 'random' || d.type === 'input') && d.variable?.trim() && !/^[a-zA-Z_]\w*$/.test(d.variable.trim()))
      issues.push({ type: 'error', code: 'E1018', nodeId: n.id, message: `变量名「${d.variable}」含非法字符` });
  }

  // ===== E1019: 标签名含非法字符 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && d.name?.trim() && !/^[a-zA-Z_]\w*$/.test(d.name.trim()))
      issues.push({ type: 'error', code: 'E1019', nodeId: n.id, message: `标签名「${d.name}」含非法字符` });
  }

  // ===== I3001: 标签未引用 =====
  const refLabels = new Set<string>();
  for (const e of edges) { const t = nodeMap.get(e.target); if (t && (t.data as NodeData).type === 'label') refLabels.add(e.target); }
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && d.name?.trim() && !refLabels.has(n.id)) {
      let hasRef = false;
      for (const nn of nodes) {
        const nd = nn.data as NodeData;
        if (nd.type === 'choice' && (nd as { options: { label: string }[] }).options.some(o => o.label === d.name)) { hasRef = true; break; }
        if (nd.type === 'if' && (nd as { condition: string }).condition?.includes(d.name)) { hasRef = true; break; }
      }
      if (!hasRef)
        issues.push({ type: 'info', code: 'I3001', nodeId: n.id, message: `标签「${d.name}」未被引用` });
    }
  }

  return issues;
}
