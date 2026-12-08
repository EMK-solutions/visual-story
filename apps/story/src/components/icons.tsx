/** Hand-drawn glyphs for bare legacy names (`sun`, `leaf`, …) used by the early fixtures. */
export function LegacyIcon({ name, fit = false }: { name: string; fit?: boolean }) {
  const common = {
    width: fit ? '46%' : 72,
    height: fit ? '46%' : 72,
    viewBox: '0 0 72 72',
    fill: 'none',
    stroke: 'white',
    strokeWidth: 3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (name === 'sun') {
    return (
      <svg {...common}>
        <circle cx="36" cy="36" r="12" />
        <path d="M36 10v8M36 54v8M10 36h8M54 36h8M17 17l6 6M49 49l6 6M17 55l6-6M49 23l6-6" />
      </svg>
    );
  }
  if (name === 'leaf') {
    return (
      <svg {...common}>
        <path d="M16 48c16-2 28-16 32-32-16 2-30 14-32 32z" />
        <path d="M24 40c6-6 12-12 20-16" />
      </svg>
    );
  }
  if (name === 'flag') {
    return (
      <svg {...common}>
        <path d="M18 12v48" />
        <path d="M18 14h32l-8 12 8 12H18" />
      </svg>
    );
  }
  if (name === 'users') {
    return (
      <svg {...common}>
        <circle cx="26" cy="26" r="8" />
        <circle cx="46" cy="28" r="7" />
        <path d="M10 54c2-10 10-14 16-14s14 4 16 14" />
        <path d="M42 40c8 0 14 4 16 12" />
      </svg>
    );
  }
  if (name === 'check') {
    return (
      <svg {...common}>
        <circle cx="36" cy="36" r="20" />
        <path d="M24 37l8 8 16-18" />
      </svg>
    );
  }
  if (name === 'bolt') {
    return (
      <svg {...common}>
        <path d="M40 8L18 40h16l-4 24 24-34H36l4-22z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 32L36 14l24 18v24H44V42H28v14H12V32z" />
    </svg>
  );
}
