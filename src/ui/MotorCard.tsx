import { isLeftColumn, patchChip, type CardContent } from '../print/card-content';

/** A feeder or way that is a single digit in its colour, as on the printed card. Anything else is plain, and a blank stays blank. */
function Cell({ column, text }: { column: string; text: string }) {
  const chip = text === '' ? null : patchChip(column, text);
  return chip ? (
    <span className="motor-chip" style={{ backgroundColor: chip.fill, color: chip.text, borderColor: chip.outline ?? chip.fill }} title={chip.name}>
      {text}
    </span>
  ) : (
    <>{text}</>
  );
}

/** The motor patch card on screen: what its printed card and image say. The boxes are typed in the rigging summary, not here. */
export function MotorCard({ content, onImage, onShare }: { content: CardContent; onImage: () => void; onShare?: (() => void) | undefined }) {
  return (
    <article className="card" aria-label={content.title} data-testid="motor-card">
      <header className="card-head">
        <div className="card-title-row">
          <h3>{content.title}</h3>
          <div className="card-tools">
            <button type="button" className="button" onClick={onImage} aria-label={`Save ${content.title} as an image`}>
              Save image
            </button>
            {onShare ? (
              <button type="button" className="button" onClick={onShare} aria-label={`Share ${content.title} as an image`}>
                Share
              </button>
            ) : null}
          </div>
        </div>
      </header>
      <div className="table-wrap">
        <table className="card-table">
          <thead>
            <tr>
              {content.columns.map((c) => (
                <th key={c} scope="col" className={isLeftColumn(c) ? 'left' : 'n'}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {content.rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j} className={isLeftColumn(content.columns[j] ?? '') ? 'left' : 'n'}>
                    <Cell column={content.columns[j] ?? ''} text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
