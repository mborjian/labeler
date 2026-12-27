import { ReactNode } from "react";

const INLINE = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
const HEADING = /^(#{1,4})\s+(.*)$/;
const LIST_ITEM = /^\s*(?:[-*]|\d+\.)\s+/;
const QUOTE = /^\s*>\s?/;

function inline(text: string, prefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let index = 0;
  let match = INLINE.exec(text);
  while (match) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${prefix}-${index}`;
    index += 1;
    if (token.startsWith("**")) {
      nodes.push(<strong key={key} className="font-black text-slate-800">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key} className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">{token.slice(1, -1)}</code>);
    } else if (token.startsWith("[")) {
      const split = token.indexOf("](");
      const label = token.slice(1, split);
      const href = token.slice(split + 2, -1);
      nodes.push(
        /^(https?:\/\/|\/|#)/.test(href) ? (
          <a key={key} href={href} target="_blank" rel="noreferrer" className="font-bold text-brand-600 underline">
            {label}
          </a>
        ) : (
          label
        ),
      );
    } else {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    last = match.index + token.length;
    match = INLINE.exec(text);
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let cursor = 0;
  let key = 0;
  while (cursor < lines.length) {
    const line = lines[cursor];
    if (!line.trim()) {
      cursor += 1;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const level = heading[1].length;
      const sizes = ["text-base", "text-sm", "text-xs font-black", "text-xs font-bold"];
      blocks.push(
        <p key={key} className={`${sizes[level - 1]} font-black text-slate-900`}>
          {inline(heading[2], `${key}`)}
        </p>,
      );
      key += 1;
      cursor += 1;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (cursor < lines.length && LIST_ITEM.test(lines[cursor])) {
        items.push(lines[cursor].replace(LIST_ITEM, ""));
        cursor += 1;
      }
      const rows = items.map((item, position) => <li key={position}>{inline(item, `${key}-${position}`)}</li>);
      blocks.push(
        ordered ? (
          <ol key={key} className="list-decimal space-y-1 ps-5">{rows}</ol>
        ) : (
          <ul key={key} className="list-disc space-y-1 ps-5">{rows}</ul>
        ),
      );
      key += 1;
      continue;
    }
    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (cursor < lines.length && QUOTE.test(lines[cursor])) {
        quoted.push(lines[cursor].replace(QUOTE, ""));
        cursor += 1;
      }
      blocks.push(
        <blockquote key={key} className="border-s-2 border-brand-200 ps-3 text-slate-500">
          {quoted.map((row, position) => (
            <span key={position}>
              {position > 0 ? <br /> : null}
              {inline(row, `${key}-${position}`)}
            </span>
          ))}
        </blockquote>,
      );
      key += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (
      cursor < lines.length &&
      lines[cursor].trim() &&
      !HEADING.test(lines[cursor]) &&
      !LIST_ITEM.test(lines[cursor]) &&
      !QUOTE.test(lines[cursor])
    ) {
      paragraph.push(lines[cursor]);
      cursor += 1;
    }
    blocks.push(
      <p key={key}>
        {paragraph.map((row, position) => (
          <span key={position}>
            {position > 0 ? <br /> : null}
            {inline(row, `${key}-${position}`)}
          </span>
        ))}
      </p>,
    );
    key += 1;
  }
  return <div className={`space-y-2 text-xs leading-7 text-slate-600 ${className ?? ""}`}>{blocks}</div>;
}
