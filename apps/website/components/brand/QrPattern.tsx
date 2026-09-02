/** Brand QR grid pattern — shared across hero and phone demo */
export function QrPattern({ className = '' }: { className?: string }) {
  const cells = [
    [1, 1, 1, 0, 1, 0, 1],
    [1, 0, 1, 1, 0, 1, 1],
    [1, 1, 1, 0, 1, 1, 0],
    [0, 1, 0, 1, 1, 0, 1],
    [1, 0, 1, 0, 1, 1, 1],
    [1, 1, 0, 1, 0, 1, 0],
    [0, 1, 1, 1, 1, 0, 1],
  ];
  return (
    <svg viewBox="0 0 70 70" className={className} aria-hidden>
      <rect x="2" y="2" width="66" height="66" rx="4" fill="var(--color-deep-navy)" stroke="var(--color-qrio-teal)" strokeWidth="1.5" />
      {cells.flatMap((row, y) =>
        row.map((on, x) =>
          on ? (
            <rect
              key={`${x}-${y}`}
              x={8 + x * 8}
              y={8 + y * 8}
              width="6"
              height="6"
              fill="var(--color-qrio-teal)"
              opacity={0.85 + (x % 3) * 0.05}
            />
          ) : null,
        ),
      )}
      <rect x="8" y="8" width="18" height="18" fill="none" stroke="var(--color-aqua-teal)" strokeWidth="2" rx="2" />
      <rect x="44" y="8" width="18" height="18" fill="none" stroke="var(--color-aqua-teal)" strokeWidth="2" rx="2" />
      <rect x="8" y="44" width="18" height="18" fill="none" stroke="var(--color-aqua-teal)" strokeWidth="2" rx="2" />
    </svg>
  );
}
