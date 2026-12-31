import { safeHref } from './layout';
import Node from './node';
import Token from './token';

/** Returns the raw indented source text as-is. */
export function formatPlainText(source: string): string {
  return source;
}

function appendMarkdownLines(node: Node, level: number, lines: string[]): void {
  lines.push(`${'  '.repeat(level)}* ${node.source}\n`);
  for (const child of node.children) {
    appendMarkdownLines(child, level + 1, lines);
  }
}

/** Formats the mindmap node tree as a 2-space indented Markdown bullet list. */
export function formatMarkdown(root: Node): string {
  const lines: string[] = [];
  appendMarkdownLines(root, 0, lines);
  return lines.join('');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTokenHtml(token: Token): string {
  const href = token.hasUrl() ? safeHref(token.url) : null;
  if (href) {
    const escapedHref = escapeHtml(href);
    const escapedText = escapeHtml(token.text);
    return `<a href="${escapedHref}">${escapedText}</a>`;
  }

  let content = escapeHtml(token.text);
  if (token.isBold()) {
    content = `<strong>${content}</strong>`;
  }
  if (token.isStrikeThrough()) {
    content = `<del>${content}</del>`;
  }
  return content;
}

function formatNodeHtml(node: Node): string {
  const inlineHtml = node.tokens.map(formatTokenHtml).join('');
  const childrenHtml =
    node.children.length > 0
      ? `<ul>${node.children.map(formatNodeHtml).join('')}</ul>`
      : '';
  return `<li>${inlineHtml}${childrenHtml}</li>`;
}

/** Formats the mindmap node tree as an XSS-safe nested HTML unordered list. */
export function formatHtml(root: Node): string {
  return `<ul>${formatNodeHtml(root)}</ul>`;
}
