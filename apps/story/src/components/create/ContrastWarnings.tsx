/** A small disclosure of the words that show little in their colour: for the author's review, nothing the model saw. */
export function ContrastWarnings({ warnings }: { warnings: readonly string[] }) {
  if (warnings.length === 0) return null;
  return (
    <details className="text-xs text-amber-800">
      <summary className="cursor-pointer">{warnings.length === 1 ? '1 contrast warning' : `${warnings.length} contrast warnings`}</summary>
      <ul className="mt-1 list-disc pl-5">
        {warnings.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}
