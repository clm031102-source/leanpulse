import React from 'react';

function renderInlineTokens(text: string, depth = 0): React.ReactNode[] {
  // Tokenize **bold**, `code`, and *italic* cleanly without dangerouslySetInnerHTML
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = text.split(tokenRe);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {depth < 2 ? renderInlineTokens(inner, depth + 1) : inner}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="mx-0.5 rounded-md bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const inner = part.slice(1, -1);
      return (
        <em key={idx} className="italic text-[var(--text-secondary)]">
          {depth < 2 ? renderInlineTokens(inner, depth + 1) : inner}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Safe, zero-dependency Markdown renderer for AI Coach replies
 */
export function RichChatText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed sm:text-[13px]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        // Sub-bullet (indented or leading -)
        if (rawLine.startsWith('   - ') || rawLine.startsWith('  - ') || line.startsWith('- ')) {
          const body = line.replace(/^-\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-3 text-[var(--text-secondary)]">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500/70" />
              <span className="min-w-0 flex-1">{renderInlineTokens(body)}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="break-words text-[var(--text-primary)]">
            {renderInlineTokens(line)}
          </p>
        );
      })}
    </div>
  );
}
