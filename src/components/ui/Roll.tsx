/** A figure whose digits turn like a counter when it changes. The digits on the drum are drawn, not written, so only the value is read out */
export function Roll({ value }: { value: string }) {
  return (
    <span className="roll">
      <span className="roll-value">{value}</span>
      <span className="roll-face" aria-hidden="true">
        {[...value].map((ch, i) =>
          /\d/.test(ch)
            ? <i key={value.length - i} className="roll-digit" style={{ '--d': Number(ch) } as React.CSSProperties} />
            : <i key={value.length - i} className="roll-sign" data-sign={ch} />,
        )}
      </span>
    </span>
  );
}
