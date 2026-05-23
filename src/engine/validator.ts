// ========================================
// 流程图校验器 — 实时检查节点和连线
// ========================================

import type { Node, Edge } from '@xyflow/react';
import type { NodeData } from '../nodes/types';
import { NODE_DEFS } from '../nodes/types';

export interface FlowIssue {
  type: 'error' | 'warning' | 'info';
  nodeId?: string;
  message: string;
}

export function validateFlow(nodes: Node[], edges: Edge[]): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const dataMap = new Map(nodes.map(n => [n.id, n.data as NodeData]));

  if (nodes.length === 0) return issues;

  // ===== 1. 入口节点检查 =====
  const entries = nodes.filter(n => (n.data as NodeData).type === 'entry');
  if (entries.length === 0) {
    issues.push({ type: 'error', message: '缺少「开始」节点' });
  } else if (entries.length > 1) {
    issues.push({ type: 'error', nodeId: entries[1].id, message: '只能有一个「开始」节点' });
  }

  // ===== 1b. 禁止多对一汇合（非标签节点只能有一个入边）=====
  const inCount = new Map<string, number>();
  for (const e of edges) {
    inCount.set(e.target, (inCount.get(e.target) || 0) + 1);
  }
  for (const [nid, c] of inCount) {
    if (c <= 1) continue;
    const node = nodeMap.get(nid);
    if (!node) continue;
    const d = node.data as NodeData;
    // 标签节点允许多入边（跳转目标）
    if (d.type === 'label') continue;
    // 其他节点不允许汇合
    const srcs = edges.filter(e => e.target === nid).map(e => {
      const sn = nodeMap.get(e.source);
      return sn ? (NODE_DEFS.find(nd => nd.type === (sn.data as NodeData).type)?.label || (sn.data as NodeData).type) : '?';
    });
    issues.push({ type: 'error', nodeId: nid, message: `禁止汇合：${c} 条路径汇聚于此（来源: ${srcs.join(', ')}）。请改为各自连到独立标签` });
  }

  // ===== 1c. 禁止一对多分叉（普通节点只能有一个出边，分支请用 choice/if）=====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'choice' || d.type === 'if' || d.type === 'end' || d.type === 'endname') continue;
    const outEdges = edges.filter(e => e.source === n.id && !e.sourceHandle?.startsWith('opt_') && e.sourceHandle !== 'true' && e.sourceHandle !== 'false');
    if (outEdges.length > 1) {
      issues.push({ type: 'error', nodeId: n.id, message: `禁止一对多：该节点有 ${outEdges.length} 条出边。如需分支请使用「选择分支」或「条件判断」节点` });
    }
  }

  // ===== 2. 标签名重复 =====
  const labelNames = new Map<string, string[]>(); // name → nodeIds
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && d.name) {
      const name = d.name.trim();
      if (name) {
        if (!labelNames.has(name)) labelNames.set(name, []);
        labelNames.get(name)!.push(n.id);
      }
    }
  }
  for (const [name, ids] of labelNames) {
    if (ids.length > 1) {
      for (const id of ids) {
        issues.push({ type: 'error', nodeId: id, message: `标签名「${name}」重复` });
      }
    }
  }

  // ===== 3. 标签名为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && !(d.name || '').trim()) {
      issues.push({ type: 'warning', nodeId: n.id, message: '标签名为空，无法作为跳转目标' });
    }
  }

  // ===== 3b. 结局名检查 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'endname') {
      if (!(d.name || '').trim()) {
        issues.push({ type: 'error', nodeId: n.id, message: '「记录结局」的结局名不能为空' });
      }
    }
  }

  // ===== 4. 变量名为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'set' || d.type === 'random' || d.type === 'input') && !(d.variable || '').trim()) {
      issues.push({ type: 'error', nodeId: n.id, message: `${d.type === 'set' ? '变量赋值' : d.type === 'random' ? '随机数' : '玩家输入'}：变量名不能为空` });
    }
  }

  // ===== 4b. 变量定义收集 & 引用检查 =====
  // 收集所有定义的变量
  const definedVars = new Set<string>();
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'set' || d.type === 'random' || d.type === 'input') && (d.variable || '').trim()) {
      definedVars.add(d.variable.trim());
    }
  }

  // 提取文本/条件中的 $var 引用
  function extractRefs(text: string): string[] {
    const refs: string[] = [];
    const re = /\$(\w+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) refs.push(m[1]);
    return refs;
  }

  for (const n of nodes) {
    const d = n.data as NodeData;
    // if 条件中的变量
    if (d.type === 'if' && d.condition) {
      const refs = extractRefs(d.condition);
      for (const v of refs) {
        if (!definedVars.has(v)) {
          issues.push({ type: 'error', nodeId: n.id, message: `条件中使用的变量「$${v}」未定义（需通过变量赋值/随机数/玩家输入设置）` });
        }
      }
    }
    // say/narrate 文本中的变量
    if ((d.type === 'say' || d.type === 'narrate') && d.text) {
      const refs = extractRefs(d.text);
      for (const v of refs) {
        if (!definedVars.has(v)) {
          issues.push({ type: 'warning', nodeId: n.id, message: `文本中引用的变量「$${v}」未定义` });
        }
      }
    }
    // set 的 value 引用了变量
    if (d.type === 'set' && String(d.value).includes('$')) {
      const refs = extractRefs(String(d.value));
      for (const v of refs) {
        if (!definedVars.has(v)) {
          issues.push({ type: 'error', nodeId: n.id, message: `赋值中引用的变量「$${v}」未定义` });
        }
      }
    }
  }

  // ===== 4c. 变量类型/值检查 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'random') {
      if (d.min > d.max) {
        issues.push({ type: 'error', nodeId: n.id, message: `随机数范围无效：最小值 ${d.min} > 最大值 ${d.max}` });
      }
      if (d.min === d.max) {
        issues.push({ type: 'warning', nodeId: n.id, message: `随机数范围 ${d.min}~${d.max} 恒为 ${d.min}` });
      }
    }
    if (d.type === 'set') {
      if (d.operator === '/=' && d.value === 0) {
        issues.push({ type: 'warning', nodeId: n.id, message: '除零风险：除数为 0' });
      }
    }
  }

  // ===== 4d. 定义了但从未在 if/文本中使用的变量 =====
  for (const v of definedVars) {
    let used = false;
    for (const n of nodes) {
      const d = n.data as NodeData;
      if (d.type === 'if' && d.condition && extractRefs(d.condition).includes(v)) { used = true; break; }
      if ((d.type === 'say' || d.type === 'narrate') && d.text && extractRefs(d.text).includes(v)) { used = true; break; }
    }
    if (!used) {
      const defNode = nodes.find(n => {
        const d = n.data as NodeData;
        return (d.type === 'set' || d.type === 'random' || d.type === 'input') && d.variable?.trim() === v;
      });
      if (defNode) {
        issues.push({ type: 'warning', nodeId: defNode.id, message: `变量「$${v}」已定义但未在任何条件或文本中使用` });
      }
    }
  }

  // ===== 5. choice 选项连线检查 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type !== 'choice') continue;
    const opts = (d as { options: { label: string; text: string }[] }).options;
    for (let i = 0; i < opts.length; i++) {
      const e = edges.find(ee => ee.source === n.id && ee.sourceHandle === `opt_${i}`);
      if (!e) {
        issues.push({ type: 'error', nodeId: n.id, message: `选择分支「${opts[i].text || `选项${i + 1}`}」未连线` });
      }
    }
  }

  // ===== 6. if 分支连线检查 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type !== 'if') continue;
    const t = edges.find(e => e.source === n.id && e.sourceHandle === 'true');
    const f = edges.find(e => e.source === n.id && e.sourceHandle === 'false');
    if (!t) issues.push({ type: 'error', nodeId: n.id, message: '条件判断「真」分支未连线' });
    if (!f) issues.push({ type: 'error', nodeId: n.id, message: '条件判断「假」分支未连线' });
  }

  // ===== 7. jump 连线检查 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type !== 'jump') continue;
    const e = edges.find(ee => ee.source === n.id);
    if (!e) issues.push({ type: 'error', nodeId: n.id, message: '跳转未连线目标' });
  }

  // ===== 8. choice/if/jump 目标必须是标签（重复检查，draw.io 风格）=====
  for (const e of edges) {
    const src = nodeMap.get(e.source);
    const tgt = nodeMap.get(e.target);
    if (!src || !tgt) continue;
    const sd = src.data as NodeData;
    const td = tgt.data as NodeData;
    const isJumpEdge =
      (sd.type === 'choice' && e.sourceHandle?.startsWith('opt_')) ||
      sd.type === 'jump' ||
      (sd.type === 'if' && (e.sourceHandle === 'true' || e.sourceHandle === 'false'));
    if (isJumpEdge && td.type !== 'label') {
      issues.push({ type: 'error', nodeId: e.target, message: `「${sd.type === 'choice' ? '选择分支' : sd.type === 'if' ? '条件判断' : '跳转'}」的目标必须是标签节点` });
    }
  }

  // ===== 9. 不可达节点（从 entry BFS 可达性检查）=====
  if (entries.length > 0) {
    const reachable = new Set<string>();
    const queue = [entries[0].id];
    while (queue.length) {
      const id = queue.shift()!;
      if (reachable.has(id)) continue;
      reachable.add(id);
      const node = nodeMap.get(id);
      if (!node) continue;
      for (const e of edges.filter(ee => ee.source === id)) {
        if (!reachable.has(e.target)) queue.push(e.target);
      }
    }
    for (const n of nodes) {
      if (!reachable.has(n.id)) {
        const d = n.data as NodeData;
        issues.push({ type: 'warning', nodeId: n.id, message: `节点不可达：${d.type === 'entry' ? '开始' : d.type === 'label' ? (d.name || '标签') : d.type}` });
      }
    }
  }

  // ===== 10. end 节点后不应再有连线 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'end') {
      const outEdges = edges.filter(e => e.source === n.id);
      if (outEdges.length > 0) {
        issues.push({ type: 'warning', nodeId: n.id, message: '「结束」节点不应有后续连线' });
      }
    }
  }

  // ===== 11. 孤立节点 =====
  for (const n of nodes) {
    const hasIn = edges.some(e => e.target === n.id);
    const hasOut = edges.some(e => e.source === n.id);
    const d = n.data as NodeData;
    if (!hasIn && !hasOut && d.type !== 'entry') {
      issues.push({ type: 'warning', nodeId: n.id, message: '孤立节点，无任何连线' });
    }
  }

  // ===== 12. entry 必须有出边 =====
  if (entries.length === 1) {
    const outE = edges.filter(e => e.source === entries[0].id);
    if (outE.length === 0) {
      issues.push({ type: 'error', nodeId: entries[0].id, message: '「开始」节点必须有出边连接到第一个命令' });
    }
  }

  // ===== 13. say/narrate 文本为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'say' || d.type === 'narrate') && !(d.text || '').trim()) {
      issues.push({ type: 'warning', nodeId: n.id, message: `${d.type === 'say' ? '对话' : '旁白'}文本为空` });
    }
  }

  // ===== 14. bg/char/bgm/sfx/show 路径为空 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'bg' && !d.image.trim()) issues.push({ type: 'warning', nodeId: n.id, message: '背景图片路径为空' });
    if (d.type === 'char' && d.action === 'show' && !d.image?.trim()) issues.push({ type: 'warning', nodeId: n.id, message: '立绘图片路径为空' });
    if (d.type === 'bgm' && d.action === 'play' && !d.file?.trim()) issues.push({ type: 'warning', nodeId: n.id, message: 'BGM 文件路径为空' });
    if (d.type === 'sfx' && !d.file.trim()) issues.push({ type: 'warning', nodeId: n.id, message: '音效文件路径为空' });
    if (d.type === 'show' && !d.file.trim()) issues.push({ type: 'warning', nodeId: n.id, message: 'CG 图片路径为空' });
  }

  // ===== 15. 变量名含非法字符 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if ((d.type === 'set' || d.type === 'random' || d.type === 'input') && d.variable?.trim()) {
      if (!/^[a-zA-Z_]\w*$/.test(d.variable.trim())) {
        issues.push({ type: 'error', nodeId: n.id, message: `变量名「${d.variable}」含非法字符（仅允许字母、数字、下划线，以字母开头）` });
      }
    }
  }

  // ===== 16. 标签名含非法字符 =====
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && d.name?.trim()) {
      if (!/^[a-zA-Z_]\w*$/.test(d.name.trim())) {
        issues.push({ type: 'error', nodeId: n.id, message: `标签名「${d.name}」含非法字符（仅允许字母、数字、下划线）` });
      }
    }
  }

  // ===== 17. 未引用的标签 (info) =====
  const referencedLabels = new Set<string>();
  for (const e of edges) {
    const tgt = nodeMap.get(e.target);
    if (tgt) {
      const td = tgt.data as NodeData;
      if (td.type === 'label') referencedLabels.add(e.target);
    }
  }
  for (const n of nodes) {
    const d = n.data as NodeData;
    if (d.type === 'label' && d.name?.trim() && !referencedLabels.has(n.id)) {
      // 检查是否有 choice/if/jump 引用此标签名
      let hasRef = false;
      for (const nn of nodes) {
        const nd = nn.data as NodeData;
        if (nd.type === 'choice') {
          const opts = (nd as { options: { label: string }[] }).options;
          if (opts.some(o => o.label === d.name)) { hasRef = true; break; }
        }
        if (nd.type === 'jump') hasRef = true; // jump doesn't store label in data, only in edge
        if (nd.type === 'if' && (nd as { condition: string }).condition?.includes(d.name)) { hasRef = true; break; }
      }
      if (!hasRef) {
        issues.push({ type: 'info', nodeId: n.id, message: `标签「${d.name}」未被任何跳转/分支引用` });
      }
    }
  }

  return issues;
}
