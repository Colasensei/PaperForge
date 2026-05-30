// ========================================
// CodeEditor — PGN 脚本代码编辑器
// 章节选择 + 语法高亮 + 左栏命令补全
// ========================================

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import type { ImportedAsset } from '../nodes/types';
import { NODE_DEFS, ASSET_CATS } from '../nodes/types';

interface ChapterInfo {
  id: string;
  name: string;
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  assets: ImportedAsset[];
  nameList: string[];
  chapters?: ChapterInfo[];
  activeChapterId?: string;
  switchChapter?: (id: string) => void;
}

// PGN 命令定义
const CMD_DEFS = [
  { cmd: 'say "文本" name=角色', desc: '对话（指定说话人）', params: ['name='] },
  { cmd: 'narrate "文本"', desc: '旁白/叙述', params: [] },
  { cmd: 'bg 图片名 fade=500', desc: '切换背景', params: [] },
  { cmd: 'char show 角色名 图片 at=center scale=2.5 vpos=上', desc: '显示立绘', params: ['at=left', 'at=center', 'at=right', 'scale=', 'vpos=上', 'vpos=中', 'vpos=下'] },
  { cmd: 'char hide 角色名', desc: '隐藏立绘', params: [] },
  { cmd: 'choose N label:文本 label2:文本2', desc: '选择分支', params: [] },
  { cmd: 'if 条件 真标签 假标签', desc: '条件判断', params: [] },
  { cmd: 'jump 标签', desc: '跳转到标签', params: [] },
  { cmd: 'set 变量 = 值', desc: '变量赋值', params: ['=', '+=', '-=', '*=', '/='] },
  { cmd: 'random 变量 最小 最大', desc: '随机数', params: [] },
  { cmd: 'input "提示" 变量', desc: '玩家输入', params: [] },
  { cmd: 'show 图片名', desc: '展示CG', params: [] },
  { cmd: 'bgm play 文件名 fadein=1000', desc: '播放BGM', params: ['play', 'stop', 'pause', 'resume'] },
  { cmd: 'sfx 文件名', desc: '播放音效', params: [] },
  { cmd: 'endname "结局名"', desc: '记录结局', params: [] },
  { cmd: 'end', desc: '结束游戏', params: [] },
  { cmd: 'CHAP 章节名', desc: '跳转到指定章节', params: [] },
  { cmd: 'LABEL:', desc: '标签定义', params: [] },
];

export const CodeEditor: React.FC<Props> = ({ value, onChange, assets, nameList, chapters, activeChapterId, switchChapter }) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const lineNumRef = useRef<HTMLDivElement>(null);
  const [cursorLine, setCursorLine] = useState(0);
  const [suggestions, setSuggestions] = useState<typeof CMD_DEFS>([]);
  const [showParams, setShowParams] = useState<typeof CMD_DEFS[0]['params']>([]);
  const [filter, setFilter] = useState('');

  const syncScroll = useCallback(() => {
    const ta = textRef.current;
    const pre = highlightRef.current;
    const ln = lineNumRef.current;
    if (!ta) return;
    if (pre) { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; }
    if (ln) { ln.scrollTop = ta.scrollTop; }
  }, []);

  const updateCursor = useCallback(() => {
    const ta = textRef.current;
    if (!ta) return;
    const text = ta.value;
    const pos = ta.selectionStart;
    const line = text.slice(0, pos).split('\n').length;
    setCursorLine(line);

    // 获取当前行的内容
    const lines = text.split('\n');
    const curLine = lines[line - 1] || '';
    const trimmed = curLine.trim();

    // 如果当前行为空或只有空白，显示全部命令
    if (!trimmed) {
      setSuggestions(CMD_DEFS);
      setShowParams([]);
      setFilter('');
      return;
    }

    // 已输入部分文字，过滤命令
    const firstWord = trimmed.split(/\s+/)[0].toLowerCase();
    if (!trimmed.includes(' ')) {
      // 正在输入命令名
      setSuggestions(CMD_DEFS.filter(c => c.cmd.toLowerCase().startsWith(firstWord) || c.desc.includes(firstWord)));
      setShowParams([]);
      setFilter(firstWord);
    } else {
      // 已打出命令，显示参数建议
      const matched = CMD_DEFS.find(c => c.cmd.startsWith(firstWord) || c.cmd.split(' ')[0] === firstWord);
      if (matched) {
        setSuggestions([]);
        setShowParams(matched.params);
        setFilter('');
      } else {
        setSuggestions([]);
        setShowParams([]);
        setFilter('');
      }
    }
  }, []);

  const insertAtCursor = useCallback((text: string) => {
    const ta = textRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const lines = value.split('\n');
    const line = value.slice(0, start).split('\n').length - 1;
    const lineContent = lines[line];
    const indent = lineContent.match(/^\s*/)?.[0] || '';
    const newText = value.slice(0, start) + indent + text + value.slice(end);
    onChange(newText);
    setTimeout(() => {
      ta.focus();
      const pos = start + indent.length + text.length;
      ta.setSelectionRange(pos, pos);
    }, 0);
  }, [value, onChange]);

  const insertParam = useCallback((param: string) => {
    const ta = textRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const newText = value.slice(0, pos) + ' ' + param + value.slice(pos);
    onChange(newText);
    setTimeout(() => {
      ta.focus();
      const np = pos + 1 + param.length;
      ta.setSelectionRange(np, np);
    }, 0);
  }, [value, onChange]);

  // PGN 语法高亮
  const highlighted = useMemo(() => {
    const lines = value.split('\n');
    return lines.map((line, i) => {
      // 注释
      if (line.trimStart().startsWith('#')) {
        return `<span class="pgn-comment">${escapeHtml(line)}</span>`;
      }
      // 标签定义 (LABEL:)
      const labelMatch = line.match(/^(\s*)(\w[\w]*):\s*$/);
      if (labelMatch) {
        return `${escapeHtml(labelMatch[1])}<span class="pgn-label">${escapeHtml(labelMatch[2])}:</span>`;
      }
      // 命令行
      const cmdMatch = line.match(/^(\s*)(\w[\w]*)\b(.*)$/);
      if (cmdMatch) {
        const indent = escapeHtml(cmdMatch[1]);
        const cmd = escapeHtml(cmdMatch[2]);
        const rest = escapeHtml(cmdMatch[3]);
        // 高亮字符串 "xxx"
        const highlightedRest = rest.replace(/"([^"]*)"/g, '<span class="pgn-str">"$1"</span>');
        return `${indent}<span class="pgn-cmd">${cmd}</span>${highlightedRest}`;
      }
      return escapeHtml(line);
    });
  }, [value]);

  function escapeHtml(s: string) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  const lineNum = value.split('\n').length;

  return (
    <div style={{ display: 'flex', height: '100%', position: 'relative', flex: 1 }}>
      {/* 左栏：命令帮助/补全（章节管理在顶部工具栏） */}
      <div style={{ width: 200, flexShrink: 0, borderRight: '1px solid var(--border)', background: 'var(--glass)', overflowY: 'auto', backdropFilter: 'blur(8px)' }}>
        <div style={{ padding: '6px 8px', fontSize: 10, color: 'var(--fg-dim)', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>
          {suggestions.length > 0 ? `命令 (${suggestions.length})` : showParams.length > 0 ? '参数' : '命令列表'}
        </div>
        {suggestions.length > 0 ? suggestions.map((c, i) => (
          <div key={i} onClick={() => {
            const cmdName = c.cmd.split(' ')[0];
            insertAtCursor(cmdName + ' ');
          }}
            style={{ padding: '5px 8px', fontSize: 10, cursor: 'pointer', borderBottom: '1px solid var(--border)', color: 'var(--fg)' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
            <div style={{ fontFamily: 'Consolas,monospace', color: 'var(--accent)' }}>{c.cmd.split(' ')[0]}</div>
            <div style={{ color: 'var(--fg-dim)', marginTop: 1 }}>{c.desc}</div>
          </div>
        )) : showParams.length > 0 ? (
          <>
            {showParams.map((p, i) => (
              <div key={i} onClick={() => insertParam(p)}
                style={{ padding: '5px 8px', fontSize: 10, cursor: 'pointer', borderBottom: '1px solid var(--border)', color: 'var(--fg)', fontFamily: 'Consolas,monospace' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                {p}
              </div>
            ))}
            {/* 资产参数 */}
            {nameList.length > 0 && <div style={{ padding: '4px 8px', fontSize: 9, color: 'var(--fg-dim)' }}>角色</div>}
            {nameList.map((n, i) => (
              <div key={i} onClick={() => insertParam(`name=${n}`)}
                style={{ padding: '3px 8px', fontSize: 10, cursor: 'pointer', color: '#f472b6' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                name={n}
              </div>
            ))}
            {assets.length > 0 && <div style={{ padding: '4px 8px', fontSize: 9, color: 'var(--fg-dim)' }}>资产</div>}
            {assets.slice(0, 20).map((a, i) => (
              <div key={i} onClick={() => insertParam(a.name)}
                style={{ padding: '3px 8px', fontSize: 10, cursor: 'pointer', color: '#60a5fa' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                {a.name}
              </div>
            ))}
          </>
        ) : (
          CMD_DEFS.map((c, i) => (
            <div key={i} onClick={() => {
              const cmdName = c.cmd.split(' ')[0];
              insertAtCursor(cmdName + ' ');
            }}
              style={{ padding: '5px 8px', fontSize: 10, cursor: 'pointer', borderBottom: '1px solid var(--border)', color: 'var(--fg)' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
              <div style={{ fontFamily: 'Consolas,monospace', color: 'var(--accent)' }}>{c.cmd.split(' ')[0]}</div>
              <div style={{ color: 'var(--fg-dim)', marginTop: 1 }}>{c.desc}</div>
            </div>
          ))
        )}
      </div>

      {/* 中央编辑器 */}
      <div style={{ flex: 1, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        <div ref={lineNumRef} style={{ width: 36, flexShrink: 0, background: 'var(--surface)', borderRight: '1px solid var(--border)', padding: '6px 0', textAlign: 'center', overflow: 'hidden', fontSize: 11, fontFamily: 'Consolas,monospace', lineHeight: 1.5, color: 'var(--fg-dim)', position: 'relative', zIndex: 3 }}>
          {Array.from({ length: lineNum }, (_, i) => (
            <div key={i} style={{ opacity: i + 1 === cursorLine ? 1 : 0.4 }}>{i + 1}</div>
          ))}
        </div>
        <div style={{ flex: 1, position: 'relative' }}>
          <textarea ref={textRef} value={value} onChange={e => onChange(e.target.value)}
            onKeyUp={updateCursor} onClick={updateCursor} onScroll={syncScroll}
            spellCheck={false}
            style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: 'transparent', border: 'none', outline: 'none', color: 'transparent', caretColor: 'var(--fg)', fontFamily: 'Consolas,monospace', fontSize: 11, lineHeight: 1.5, padding: '6px 8px', resize: 'none', zIndex: 2, whiteSpace: 'pre', overflow: 'auto' }} />
          <pre ref={highlightRef} dangerouslySetInnerHTML={{ __html: highlighted.join('\n') }}
            style={{ margin: 0, padding: '6px 8px', background: 'var(--bg-canvas)', border: 'none', fontFamily: 'Consolas,monospace', fontSize: 11, lineHeight: 1.5, color: 'var(--fg)', position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none', whiteSpace: 'pre', overflow: 'hidden' }} />
        </div>
      </div>
    </div>
  );
};
