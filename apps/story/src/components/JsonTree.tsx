'use client';

import { useState, type ReactNode } from 'react';

/**
 * JSON as a tree: objects and arrays open and close, the first levels open. Long text is cut in the summary, never in the value.
 * A node draws its children only while it is open, so a closed tree costs one line per node shown (TM P7.fix).
 */
export function JsonTree({ value, name, depth = 0, openDepth = 2 }: { value: unknown; name?: string; depth?: number; openDepth?: number }) {
  const label = name === undefined ? null : <span className="text-slate-500">{name}: </span>;
  if (value === null || typeof value !== 'object') {
    return (
      <div className="pl-4 font-mono text-xs leading-5">
        {label}
        <Leaf value={value} />
      </div>
    );
  }
  return <JsonNode value={value} label={label} depth={depth} openDepth={openDepth} />;
}

function JsonNode({ value, label, depth, openDepth }: { value: object; label: ReactNode; depth: number; openDepth: number }) {
  const [isOpen, setOpen] = useState(depth < openDepth);
  const entries: Array<[string, unknown]> = Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);
  const size = Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`;
  return (
    <details open={isOpen} onToggle={(event) => setOpen(event.currentTarget.open)} className="pl-4 font-mono text-xs leading-5">
      <summary className="cursor-pointer select-none">
        {label}
        <span className="text-slate-400">{size}</span>
        {Array.isArray(value) ? null : <span className="text-slate-400"> {preview(value as Record<string, unknown>)}</span>}
      </summary>
      {isOpen ? entries.map(([key, item]) => <JsonTree key={key} name={key} value={item} depth={depth + 1} openDepth={openDepth} />) : null}
    </details>
  );
}

function Leaf({ value }: { value: unknown }) {
  if (typeof value === 'string') return <span className="break-all text-emerald-700">&quot;{value}&quot;</span>;
  if (typeof value === 'number') return <span className="text-blue-700">{value}</span>;
  if (typeof value === 'boolean') return <span className="text-purple-700">{String(value)}</span>;
  return <span className="text-slate-400">null</span>;
}

/** A hint of what an object is: its id, name, layout or kind. */
function preview(value: Record<string, unknown>): string {
  const parts = ['layout', 'kind', 'name', 'id', 'label']
    .map((key) => (typeof value[key] === 'string' ? `${key} ${String(value[key])}` : null))
    .filter((part): part is string => part !== null);
  const text = parts.slice(0, 2).join(' · ');
  return text.length > 60 ? `${text.slice(0, 59)}…` : text;
}
