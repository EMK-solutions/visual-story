/** A small disclosure of what is worth a look in review: words that show little in their colour, a picture with an empty band. Nothing here cost another answer. */
export function ContrastWarnings({ warnings }: { warnings: readonly string[] }) {
  if (warnings.length === 0) return null;
  return (
    <details className="text-xs text-amber-800">
      <summary className="cursor-pointer">{warnings.length === 1 ? '1 thing to check' : `${warnings.length} things to check`}</summary>
      <ul className="mt-1 list-disc pl-5">
        {warnings.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}
