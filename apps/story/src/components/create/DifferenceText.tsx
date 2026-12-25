import type { ShownPiece } from './shown-pieces';

function Piece({ kind, text }: ShownPiece) {
  if (kind === 'script') return <del className="text-slate-500">{text}</del>;
  return kind === 'recording' ? <ins className="font-semibold text-amber-800 underline-offset-[3px]">{text}</ins> : text;
}

/** The script of a scene with what a recording says instead: struck through and underlined. */
export function DifferenceText({ pieces }: { pieces: readonly ShownPiece[] }) {
  return (
    <p data-testid="word-differences" className="max-h-72 overflow-y-auto rounded-md border border-slate-300 bg-slate-50 px-3 py-2 leading-relaxed break-words whitespace-pre-line">
      {pieces.map((piece, index) => (
        <span key={index}>
          {piece.before}
          <Piece {...piece} />
        </span>
      ))}
    </p>
  );
}
