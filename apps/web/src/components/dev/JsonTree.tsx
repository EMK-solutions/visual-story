'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

const LONG_STRING = 120;

/** Collapsible, syntax-coloured JSON. Objects and arrays above `openDepth` start open. */
export function JsonTree({ value, openDepth = 2 }: { value: unknown; openDepth?: number }) {
  return <JsonValue value={value} depth={0} openDepth={openDepth} />;
}

interface NodeProps {
  depth: number;
  openDepth: number;
}

function JsonValue({ value, depth, openDepth }: NodeProps & { value: unknown }) {
  if (value === null) return <span className="text-orange-400">null</span>;
  if (typeof value === 'boolean') return <span className="text-amber-400">{String(value)}</span>;
  if (typeof value === 'number') return <span className="text-emerald-400">{String(value)}</span>;
  if (typeof value === 'string') {
    const display = value.length > LONG_STRING ? `${value.slice(0, LONG_STRING)}…` : value;
    return <span className="text-sky-300">&quot;{display}&quot;</span>;
  }
  if (Array.isArray(value)) return <JsonBranch entries={value.map((item, index) => [String(index), item])} isArray depth={depth} openDepth={openDepth} />;
  if (typeof value === 'object') {
    return <JsonBranch entries={Object.entries(value as Record<string, unknown>)} isArray={false} depth={depth} openDepth={openDepth} />;
  }
  return <span className="text-gray-500">{String(value)}</span>;
}

function JsonBranch({ entries, isArray, depth, openDepth }: NodeProps & { entries: Array<[string, unknown]>; isArray: boolean }) {
  const [isOpen, setIsOpen] = useState(depth < openDepth);
  const [start, end] = isArray ? ['[', ']'] : ['{', '}'];
  if (entries.length === 0) return <span className="text-gray-500">{start + end}</span>;
  const preview = isArray
    ? `${entries.length}`
    : entries
        .slice(0, 3)
        .map(([key]) => key)
        .join(', ') + (entries.length > 3 ? ', …' : '');

  return (
    <span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-0.5 text-gray-400 transition-colors hover:text-white"
      >
        {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <span className="text-gray-500">{start}</span>
        {!isOpen && <span className="ml-1 text-xs text-gray-500">{preview}</span>}
      </button>
      {isOpen && (
        <div className="ml-4 border-l border-white/5 pl-3">
          {entries.map(([key, item], index) => (
            <div key={key} className="py-0.5">
              {isArray ? (
                <span className="mr-2 select-none text-xs text-gray-600">{key}</span>
              ) : (
                <>
                  <span className="text-violet-400">&quot;{key}&quot;</span>
                  <span className="text-gray-500">: </span>
                </>
              )}
              <JsonValue value={item} depth={depth + 1} openDepth={openDepth} />
              {index < entries.length - 1 && <span className="text-gray-600">,</span>}
            </div>
          ))}
        </div>
      )}
      <span className="text-gray-500">{end}</span>
    </span>
  );
}
