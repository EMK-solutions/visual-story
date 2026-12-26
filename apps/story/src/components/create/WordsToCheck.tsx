/** Lines of a scene's words that would not be spoken. */
export function WordsToCheck({ problems }: { problems: readonly string[] }) {
  if (problems.length === 0) return null;
  return (
    <div role="note" className="max-h-32 shrink-0 overflow-y-auto rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
      <p className="font-semibold">Check the words</p>
      <ul className="list-disc pl-4">
        {problems.map((problem, index) => (
          <li key={index}>{problem}</li>
        ))}
      </ul>
    </div>
  );
}
