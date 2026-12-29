import React, { useMemo } from 'react';
import katex from 'katex';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLatex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

function renderInlineMarkdown(raw: string): string {
  const tokens: string[] = [];
  const stash = (html: string) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000TOK${idx}\u0000`;
  };

  let s = raw;

  // Inline code `...`
  s = s.replace(/`([^`\n]+)`/g, (_m, code) => stash(`<code>${escapeHtml(code)}</code>`));

  // Display math $$...$$ or \[...\] inside paragraph
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => stash(renderLatex(tex, true)));
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_m, tex) => stash(renderLatex(tex, true)));

  // Inline math $...$ or \(...\)
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_m, tex) => stash(renderLatex(tex, false)));
  s = s.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$/g, (_m, tex) => stash(renderLatex(tex, false)));

  // Escape remaining text
  s = escapeHtml(s);

  // Bold & italic
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');

  // Restore tokens
  s = s.replace(/\u0000TOK(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] || '');
  return s;
}

function markdownMathToHtml(input: string): string {
  if (!input) return '';
  const text = input.replace(/\r\n/g, '\n');

  // Split out fenced code blocks first so nothing inside code gets KaTeX-parsed
  const codeBlocks: string[] = [];
  let work = text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_m, lang, code) => {
    const idx = codeBlocks.length;
    const langTag = lang
      ? `<div class="text-[11px] uppercase tracking-wider text-[var(--fg-subtle)] mb-1.5 font-mono">${escapeHtml(lang)}</div>`
      : '';
    codeBlocks.push(`<pre>${langTag}<code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre>`);
    return `\n\n\u0001CODE${idx}\u0001\n\n`;
  });

  // Extract standalone display math blocks $$...$$
  const mathBlocks: string[] = [];
  work = work.replace(/\n?\$\$([\s\S]+?)\$\$\n?/g, (_m, tex) => {
    const idx = mathBlocks.length;
    mathBlocks.push(`<div class="my-2 overflow-x-auto">${renderLatex(tex, true)}</div>`);
    return `\n\n\u0001MATH${idx}\u0001\n\n`;
  });

  // Ensure markdown headings always occupy their own paragraph block
  work = work.replace(/(^|\n)(#{1,4}\s+[^\n]+)(?=\n|$)/g, '\n\n$2\n\n');

  const blocks = work.split(/\n{2,}/);
  const out: string[] = [];

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block) continue;

    const codeMatch = block.match(/^\u0001CODE(\d+)\u0001$/);
    if (codeMatch) {
      out.push(codeBlocks[Number(codeMatch[1])]);
      continue;
    }

    const mathMatch = block.match(/^\u0001MATH(\d+)\u0001$/);
    if (mathMatch) {
      out.push(mathBlocks[Number(mathMatch[1])]);
      continue;
    }

    const lines = block.split('\n');
    // Headings
    if (lines.length === 1 && /^#{1,4}\s+/.test(lines[0])) {
      const level = lines[0].match(/^(#{1,4})/)?.[1].length || 3;
      const content = lines[0].replace(/^#{1,4}\s+/, '');
      const tag = level <= 2 ? 'h3' : 'h4';
      out.push(`<${tag}>${renderInlineMarkdown(content)}</${tag}>`);
      continue;
    }

    // Blockquote
    if (lines.every((l) => l.trim().startsWith('>'))) {
      const inner = lines.map((l) => renderInlineMarkdown(l.replace(/^\s*>\s?/, ''))).join('<br/>');
      out.push(`<blockquote>${inner}</blockquote>`);
      continue;
    }

    // Unordered list
    if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
      const items = lines
        .map((l) => `<li>${renderInlineMarkdown(l.replace(/^\s*[-*]\s+/, ''))}</li>`)
        .join('');
      out.push(`<ul>${items}</ul>`);
      continue;
    }

    // Ordered list
    if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
      const items = lines
        .map((l) => `<li>${renderInlineMarkdown(l.replace(/^\s*\d+\.\s+/, ''))}</li>`)
        .join('');
      out.push(`<ol>${items}</ol>`);
      continue;
    }

    // Normal paragraph (preserve single line breaks)
    const para = lines
      .map((l) => {
        const cm = l.trim().match(/^\u0001CODE(\d+)\u0001$/);
        if (cm) return codeBlocks[Number(cm[1])];
        const mm = l.trim().match(/^\u0001MATH(\d+)\u0001$/);
        if (mm) return mathBlocks[Number(mm[1])];
        return renderInlineMarkdown(l);
      })
      .join('<br/>');
    out.push(`<p>${para}</p>`);
  }

  return out.join('');
}

interface MathTextProps {
  content: string;
  className?: string;
}

export const MathText: React.FC<MathTextProps> = ({ content, className = '' }) => {
  const html = useMemo(() => markdownMathToHtml(content || ''), [content]);
  return (
    <div
      className={`math-prose break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
