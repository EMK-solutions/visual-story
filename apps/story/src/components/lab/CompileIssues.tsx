/** Why the script in the editor does not play. */
export function CompileIssues({ issues }: { issues: readonly string[] }) {
  return (
    <ul data-testid="compile-issues" className="flex flex-col gap-1 rounded-md bg-white p-3 text-sm text-red-700">
      {issues.map((issue) => (
        <li key={issue} className="font-mono text-xs">
          {issue}
        </li>
      ))}
    </ul>
  );
}
