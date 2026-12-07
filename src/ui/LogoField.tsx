import { useState } from 'react';
import { prepareLogo } from '../files/logo';
import { forgetLogo, isInstalled, readLogoHistory, rememberLogo } from '../files/logo-history';

interface Props {
  logo: string;
  locked: boolean;
  onLogo: (logo: string) => void;
}

/** The logo printed on the cards and the rigging plot. The installed app also offers the logos chosen before. */
export function LogoField({ logo, locked, onLogo }: Props) {
  const [installed] = useState(isInstalled);
  const [history, setHistory] = useState(() => (installed ? readLogoHistory() : []));
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File) {
    setError(null);
    try {
      const next = await prepareLogo(file);
      if (installed) setHistory(rememberLogo(next));
      onLogo(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This picture could not be read.');
    }
  }

  return (
    <div className="field">
      <span id="logo-label" className="visually-hidden">Logo picture</span>
      {logo ? <img className="logo-preview" src={logo} alt="The logo of this show" /> : null}
      <input
        type="file"
        accept="image/png,image/jpeg"
        aria-labelledby="logo-label"
        data-testid="logo-file"
        disabled={locked}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, so choosing the same picture again is noticed.
          e.target.value = '';
          if (file) void choose(file);
        }}
      />
      {logo ? (
        <button type="button" className="button" disabled={locked} onClick={() => onLogo('')}>
          Remove logo
        </button>
      ) : null}
      {history.length > 0 ? (
        <ul className="logo-history" aria-label="Logos used before">
          {history.map((l, i) => (
            <li key={l}>
              <button type="button" className="logo-pick" aria-pressed={l === logo} aria-label={`Use logo ${i + 1}`} disabled={locked} onClick={() => onLogo(l)}>
                <img src={l} alt="" />
              </button>
              <button type="button" className="logo-forget" aria-label={`Forget logo ${i + 1}`} onClick={() => setHistory(forgetLogo(l))}>
                Forget
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <span className="field-hint">A PNG or JPEG, printed on the cards and the rigging plot, and saved in the file.</span>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
