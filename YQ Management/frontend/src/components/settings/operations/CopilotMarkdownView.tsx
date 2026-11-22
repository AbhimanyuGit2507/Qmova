import React, { useState, useEffect } from 'react';
import { Copy, Check, FileText } from 'lucide-react';

interface CopilotMarkdownViewProps {
  content: string;
  typewriter?: boolean;
  onTypewriterComplete?: () => void;
}

export function CopilotMarkdownView({
  content,
  typewriter = false,
  onTypewriterComplete,
}: CopilotMarkdownViewProps) {
  const [charCount, setCharCount] = useState<number>(typewriter ? 0 : content.length);

  useEffect(() => {
    if (!typewriter) {
      setCharCount(content.length);
      return;
    }

    let index = 0;
    // Standard fluid AI agent pace: brisk, natural, and completes in 250 - 450ms
    const totalChars = content.length;
    const targetDurationMs = Math.min(450, Math.max(160, totalChars * 0.7));
    const tickInterval = 10; // 10ms smooth tick
    const totalTicks = Math.max(1, Math.floor(targetDurationMs / tickInterval));
    const charsPerTick = Math.max(14, Math.ceil(totalChars / totalTicks));

    const interval = setInterval(() => {
      index = Math.min(content.length, index + charsPerTick);
      setCharCount(index);
      if (index >= content.length) {
        clearInterval(interval);
        if (onTypewriterComplete) onTypewriterComplete();
      }
    }, tickInterval);

    return () => clearInterval(interval);
  }, [content, typewriter, onTypewriterComplete]);

  // Click to fast-forward typewriter animation
  const handleFastForward = () => {
    if (charCount < content.length) {
      setCharCount(content.length);
      if (onTypewriterComplete) onTypewriterComplete();
    }
  };

  const displayedContent = typewriter ? content.slice(0, charCount) : content;
  const isTyping = typewriter && charCount < content.length;

  // Split content into blocks: code fences vs text blocks
  const blocks = parseBlocks(displayedContent);

  return (
    <div
      onClick={handleFastForward}
      className="space-y-2 text-[13px] leading-relaxed text-zinc-300 font-sans cursor-default"
    >
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <CodeBlock
              key={idx}
              language={block.language || 'text'}
              code={block.content}
            />
          );
        }

        return <TextBlock key={idx} text={block.content} />;
      })}

      {isTyping && (
        <span className="inline-block w-1.5 h-3.5 bg-sky-400 ml-0.5 animate-pulse rounded-xs align-middle" />
      )}
    </div>
  );
}

function parseBlocks(markdown: string) {
  const lines = markdown.split('\n');
  const blocks: Array<{ type: 'code' | 'text'; content: string; language?: string }> = [];
  let inCode = false;
  let codeLang = '';
  let currentCode: string[] = [];
  let currentText: string[] = [];

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (!inCode) {
        if (currentText.length > 0) {
          blocks.push({ type: 'text', content: currentText.join('\n') });
          currentText = [];
        }
        inCode = true;
        codeLang = line.trim().slice(3).trim();
      } else {
        inCode = false;
        blocks.push({
          type: 'code',
          content: currentCode.join('\n'),
          language: codeLang,
        });
        currentCode = [];
        codeLang = '';
      }
    } else {
      if (inCode) {
        currentCode.push(line);
      } else {
        currentText.push(line);
      }
    }
  }

  if (inCode && currentCode.length > 0) {
    blocks.push({
      type: 'code',
      content: currentCode.join('\n'),
      language: codeLang,
    });
  } else if (currentText.length > 0) {
    blocks.push({ type: 'text', content: currentText.join('\n') });
  }

  return blocks;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-zinc-800 bg-[#121214] shadow-md">
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900/90 border-b border-zinc-800/80 text-[11px] text-zinc-400 font-mono">
        <span className="uppercase text-[10px] tracking-wider font-semibold text-zinc-400">
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-white transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-[10px] text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span className="text-[10px]">Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 text-[11px] font-mono text-zinc-200 overflow-x-auto leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function TextBlock({ text }: { text: string }) {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let inTable = false;
  let tableRows: string[][] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Markdown Table check
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      inTable = true;
      const cols = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      // Skip markdown separator row like |---|---|
      if (!cols.every((c) => /^[-:]+$/.test(c))) {
        tableRows.push(cols);
      }
      continue;
    } else if (inTable) {
      inTable = false;
      elements.push(<MarkdownTable key={`table-${i}`} rows={tableRows} />);
      tableRows = [];
    }

    if (!trimmed) {
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      elements.push(
        <h3
          key={`h3-${i}`}
          className="text-xs font-bold text-zinc-100 tracking-tight pt-2 pb-0.5 border-b border-zinc-800/60"
        >
          {renderInline(trimmed.slice(4))}
        </h3>
      );
      continue;
    }
    if (trimmed.startsWith('## ')) {
      elements.push(
        <h2
          key={`h2-${i}`}
          className="text-sm font-bold text-white tracking-tight pt-3 pb-1 text-sky-400 flex items-center gap-1.5"
        >
          {renderInline(trimmed.slice(3))}
        </h2>
      );
      continue;
    }
    if (trimmed.startsWith('# ')) {
      elements.push(
        <h1
          key={`h1-${i}`}
          className="text-base font-bold text-white tracking-tight pt-3 pb-1"
        >
          {renderInline(trimmed.slice(2))}
        </h1>
      );
      continue;
    }

    // Unordered List Items
    if (trimmed.startsWith('• ') || trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      const bulletContent = trimmed.slice(2);
      elements.push(
        <div key={`bullet-${i}`} className="flex items-start gap-2 pl-1 my-1">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400/80 mt-1.5 shrink-0" />
          <span className="text-zinc-200">{renderInline(bulletContent)}</span>
        </div>
      );
      continue;
    }

    // Numbered List Items
    const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numberedMatch) {
      elements.push(
        <div key={`num-${i}`} className="flex items-start gap-2 pl-1 my-1">
          <span className="text-sky-400 font-semibold text-[11px] shrink-0 font-mono">
            {numberedMatch[1]}.
          </span>
          <span className="text-zinc-200">{renderInline(numberedMatch[2])}</span>
        </div>
      );
      continue;
    }

    // Blockquote / System Event Callout
    if (trimmed.startsWith('> ') || trimmed.startsWith('<USER_EVENT>')) {
      const calloutText = trimmed.replace(/^>\s*/, '').replace(/<\/?USER_EVENT>/g, '');
      elements.push(
        <div
          key={`quote-${i}`}
          className="my-1.5 pl-3 py-1 border-l-2 border-sky-500/60 bg-sky-500/5 text-zinc-300 italic text-[11px] rounded-r-lg"
        >
          {renderInline(calloutText)}
        </div>
      );
      continue;
    }

    // Standard Paragraph
    elements.push(
      <p key={`p-${i}`} className="my-1 text-zinc-200/90 leading-relaxed">
        {renderInline(trimmed)}
      </p>
    );
  }

  if (inTable && tableRows.length > 0) {
    elements.push(<MarkdownTable key="table-end" rows={tableRows} />);
  }

  return <div className="space-y-1">{elements}</div>;
}

function MarkdownTable({ rows }: { rows: string[][] }) {
  if (rows.length === 0) return null;
  const [header, ...body] = rows;

  return (
    <div className="my-2.5 overflow-x-auto rounded-xl border border-zinc-800 bg-[#121214]">
      <table className="w-full text-left text-[11px]">
        <thead className="bg-zinc-900 border-b border-zinc-800 text-zinc-300 font-semibold">
          <tr>
            {header.map((col, idx) => (
              <th key={idx} className="p-2 font-medium">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60">
          {body.map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-zinc-900/40 transition-colors">
              {row.map((col, cIdx) => (
                <td key={cIdx} className="p-2 text-zinc-300 font-mono">
                  {col}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  // Parse inline elements: `code`, **bold**, *italic*, file badges [file.ext]
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let keyIdx = 0;

  while (remaining.length > 0) {
    // 1. Inline Code `...`
    const codeMatch = remaining.match(/^`([^`]+)`/);
    if (codeMatch) {
      parts.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-zinc-800/90 text-amber-300/90 font-mono text-[11px] border border-white/5"
        >
          {codeMatch[1]}
        </code>
      );
      remaining = remaining.slice(codeMatch[0].length);
      continue;
    }

    // 2. Bold **...**
    const boldMatch = remaining.match(/^\*\*([^*]+)\*\*/);
    if (boldMatch) {
      parts.push(
        <strong key={keyIdx++} className="font-semibold text-white">
          {boldMatch[1]}
        </strong>
      );
      remaining = remaining.slice(boldMatch[0].length);
      continue;
    }

    // 3. File Links [file.ts] or [file.ts](...)
    const fileMatch = remaining.match(/^\[([^\]]+\.(?:ts|tsx|js|json|prisma|md|css))\](?:\(([^)]+)\))?/);
    if (fileMatch) {
      parts.push(
        <span
          key={keyIdx++}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md bg-zinc-800 hover:bg-zinc-700/80 text-zinc-300 font-mono text-[10px] border border-zinc-700/60 transition-colors cursor-pointer"
          title={fileMatch[2] || fileMatch[1]}
        >
          <FileText className="w-2.5 h-2.5 text-sky-400" />
          <span>{fileMatch[1]}</span>
        </span>
      );
      remaining = remaining.slice(fileMatch[0].length);
      continue;
    }

    // Plain text character chunk
    const nextSpecial = remaining.search(/[`*\[]/);
    if (nextSpecial === -1) {
      parts.push(remaining);
      break;
    } else if (nextSpecial === 0) {
      // Single delimiter without match
      parts.push(remaining[0]);
      remaining = remaining.slice(1);
    } else {
      parts.push(remaining.slice(0, nextSpecial));
      remaining = remaining.slice(nextSpecial);
    }
  }

  return <>{parts}</>;
}

