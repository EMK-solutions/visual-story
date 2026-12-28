const faultsText = (count: number): string => (count === 0 ? 'no faults' : `${count} ${count === 1 ? 'fault' : 'faults'}`);

/** What the checks found in each answer of a run: why the model was asked again. Nothing is shown when nothing was found. */
export function AnswerFaults({ answers }: { answers: readonly (readonly string[])[] }) {
  if (answers.every((faults) => faults.length === 0)) return null;
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer">{`What the corrections were for (${answers.length} ${answers.length === 1 ? 'answer' : 'answers'})`}</summary>
      <ol className="mt-1 space-y-1">
        {answers.map((faults, index) => (
          <li key={index}>
            <p className="font-medium">{`Answer ${index + 1}: ${faultsText(faults.length)}`}</p>
            {faults.length > 0 && (
              <ul className="list-disc pl-5">
                {faults.map((fault, place) => (
                  <li key={place}>{fault}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
