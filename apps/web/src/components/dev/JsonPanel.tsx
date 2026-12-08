'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy, Download } from 'lucide-react';
import { JsonTree } from './JsonTree';

const COPIED_MS = 2000;

/** The whole document as stored, with copy and download. */
export function JsonPanel({ value, fileName }: { value: unknown; fileName: string }) {
  const t = useTranslations('dataStructures.json');
  const [hasCopied, setHasCopied] = useState(false);
  const text = JSON.stringify(value, null, 2);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), COPIED_MS);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  const button =
    'inline-flex items-center gap-1.5 rounded-md border bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('intro', { file: fileName })}</p>
        <div className="flex gap-2">
          <button type="button" onClick={copy} className={button}>
            {hasCopied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {hasCopied ? t('copied') : t('copy')}
          </button>
          <button type="button" onClick={download} className={button}>
            <Download className="h-3 w-3" />
            {t('download')}
          </button>
        </div>
      </div>
      <div className="max-h-[70vh] overflow-auto rounded-lg border bg-[#0d1117] p-4 font-mono text-xs leading-relaxed">
        <JsonTree value={value} />
      </div>
    </div>
  );
}
