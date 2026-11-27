import { Fragment, type ReactNode } from 'react';
import styles from './Markdown.module.css';

/*
 * Renders the subset the memory pipeline writes: "#" headings, "- " bullets, **bold**,
 * `code`, and plain "Key: value" lines. No HTML is ever injected.
 */

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter((part) => part !== '').map((part, index) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

interface MarkdownProps {
  text: string;
  className?: string;
}

export function Markdown({ text, className }: MarkdownProps) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (key: string) => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={key} className={styles.list}>
        {bullets.map((item, index) => (
          <li key={index}>{inline(item)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((raw, index) => {
      const line = raw.trimEnd();
      const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
      if (bullet) {
        bullets.push(bullet[1]);
        return;
      }
      flushBullets(`ul-${index}`);
      if (line.trim() === '') return;
      const heading = /^(#{1,3})\s+(.*)$/.exec(line);
      if (heading) {
        const level = heading[1].length;
        const headingClass = level === 1 ? styles.h1 : level === 2 ? styles.h2 : styles.h3;
        blocks.push(
          <p key={`h-${index}`} className={headingClass}>
            {inline(heading[2])}
          </p>,
        );
        return;
      }
      blocks.push(
        <p key={`p-${index}`} className={styles.p}>
          {inline(line)}
        </p>,
      );
    });
  flushBullets('ul-end');

  return <div className={[styles.root, className].filter(Boolean).join(' ')}>{blocks}</div>;
}
