import { useId } from 'react';

/**
 * Original SVG dice. Pip layouts follow a real die (opposite faces sum to 7). Sized by the CSS variable --d so the same component
 * serves the board (small ivory dice), the history list (mini red dice) and the dice tray (large translucent red dice).
 */
const C = [24, 50, 76];
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
};

export type DieTone = 'ivory' | 'red';

/** A single die face. `value` null draws an empty recess (a die that has not been rolled). */
export function DieSvg({ value, tone = 'ivory', className = '' }: { value: number | null; tone?: DieTone; className?: string }) {
  const id = useId().replace(/:/g, '');
  const red = tone === 'red';
  return (
    <svg className={`dsvg ${tone} ${className}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {red && (
        <defs>
          <radialGradient id={`g${id}`} cx="32%" cy="26%" r="85%">
            <stop offset="0" stopColor="#E0463F" /><stop offset=".55" stopColor="#B3241F" /><stop offset="1" stopColor="#6E1210" />
          </radialGradient>
        </defs>
      )}
      {value === null ? (
        <rect x="6" y="6" width="88" height="88" rx="17" className="die-empty" />
      ) : (
        <>
          <rect x="4" y="4" width="92" height="92" rx="17" fill={red ? `url(#g${id})` : '#F5F0DC'} stroke={red ? '#4D0B0A' : '#B9AE8A'} strokeWidth="2.5" />
          {red && <rect x="11" y="11" width="78" height="78" rx="12" fill="none" stroke="#FFB4AE" strokeOpacity=".28" strokeWidth="2" />}
          {red && <ellipse cx="34" cy="22" rx="24" ry="9" fill="#fff" fillOpacity=".22" />}
          {PIPS[value]!.map(([r, c]) => <circle key={`${r}${c}`} cx={C[c]} cy={C[r]} r={value === 1 ? 12 : 9.5} fill={red ? '#FBF4E4' : '#171A15'} className="pip" />)}
        </>
      )}
    </svg>
  );
}

/** Faces of a double/triple/pair shown as a row or column of small dice. */
export function DiceGroup({ faces, vertical = false }: { faces: number[]; vertical?: boolean }) {
  return <span className={`dgroup${vertical ? ' v' : ''}`} aria-hidden="true">{faces.map((f, i) => <DieSvg key={i} value={f} />)}</span>;
}
