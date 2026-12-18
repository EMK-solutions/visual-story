import { SECOND_LINE, TEXT_STYLES, type UnderIcon } from '@visual-flow/story-core';

/**
 * What stands above a text under an icon. While the card changes from a row to this shape, the
 * room that the text no longer has above it. Above a caption: the label once more, unseen, so the
 * browser breaks it as it breaks the real one. The box of the caption stands under two lines, so
 * a label of one line pulls the caption up by a line.
 */
export function LabelGhost({ under: { share, label } }: { under: UnderIcon }) {
  return (
    <>
      {share < 1 ? <span style={{ flexGrow: 1 - share }} /> : null}
      {label ? (
        <span
          aria-hidden
          style={{
            visibility: 'hidden',
            flexShrink: 0,
            alignSelf: 'center',
            width: `${label.width * 100}%`,
            fontSize: `${label.type}em`,
            fontWeight: TEXT_STYLES.title.weight,
            lineHeight: SECOND_LINE * share,
            marginTop: `${-2 * SECOND_LINE * share}em`,
            textAlign: 'center',
            textWrap: 'balance',
          }}
        >
          {label.text}
        </span>
      ) : null}
    </>
  );
}
