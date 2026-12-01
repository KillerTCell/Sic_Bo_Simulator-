import { createContext, useContext, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { formatAUD } from '../engine/money';
import type { PlayableProfile } from '../engine/types';

const G = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const W = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

export interface BoardProps {
  profile: PlayableProfile;
  /** Cents currently allocated to each position. */
  stakes: Map<string, number>;
  winners: Set<string>;
  /** After settlement: stakes are shown as resolved, and non-winning cells are dimmed. */
  settled: boolean;
  disabled: boolean;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}

const BoardCtx = createContext<BoardProps | null>(null);

/** Top-level component (not nested in Board) so cells keep DOM identity — and keyboard focus — across re-renders. */
function Cell({ id, label, glyph, name, pay, cls = '', big }: { id: string; label: string; glyph?: ReactNode; name?: string; pay: string; cls?: string; big?: ReactNode }) {
  const { stakes, winners, settled, disabled, onAdd, onRemove } = useContext(BoardCtx)!;
  const stake = stakes.get(id) ?? 0;
  const win = winners.has(id);
  const [payShow, payAria = payShow] = pay.split('|');
  const aria = `${label}, pays ${payAria}${stake ? `, ${formatAUD(stake)} virtual bet` : ''}${settled && stake ? (win ? ', won' : ', lost') : ''}${win && !stake ? ', winning position' : ''}`;
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); if (!disabled) onRemove(id); } };
  // Touch screens have no right-click: pressing and holding a position removes one chip (Undo also removes the last chip).
  const press = useRef<{ timer: number | undefined; fired: boolean; touch: boolean }>({ timer: undefined, fired: false, touch: false });
  const cancelPress = () => { window.clearTimeout(press.current.timer); press.current.timer = undefined; };
  useEffect(() => cancelPress, []);
  return (
    <button
      type="button" data-testid={`pos-${id}`} aria-label={aria} aria-disabled={disabled}
      className={`cell ${cls}${stake ? ' has-bet' : ''}${win ? ' win' : ''}${settled && !win && winners.size > 0 ? ' dim' : ''}`}
      onPointerDown={(e) => {
        press.current.touch = e.pointerType !== 'mouse'; press.current.fired = false; cancelPress();
        if (press.current.touch && !disabled && stake > 0) press.current.timer = window.setTimeout(() => { press.current.fired = true; navigator.vibrate?.(12); onRemove(id); }, 550);
      }}
      onPointerUp={cancelPress} onPointerCancel={cancelPress} onPointerLeave={cancelPress}
      onClick={() => { if (press.current.fired) { press.current.fired = false; return; } if (!disabled) onAdd(id); }}
      onContextMenu={(e) => { e.preventDefault(); if (!press.current.touch && !disabled) onRemove(id); }}
      onKeyDown={onKey}
    >
      {big !== undefined ? <span className="big">{big}</span> : glyph !== undefined ? <span className="glyph" aria-hidden="true">{glyph}</span> : null}
      {name && <span className="name">{name}</span>}
      <span className="pay">{payShow}</span>
      {stake > 0 && <span className={`stake${settled && !win ? ' lost' : ''}`} data-testid={`stake-${id}`}>{formatAUD(stake).replace('A$', '').replace(/\.00$/, '')}</span>}
    </button>
  );
}

export function Board(props: BoardProps) {
  const { profile } = props;
  const p = profile.payouts;
  /** Terminal wording (Diagram 8(a), E090): "1 wins 62"; the accessible label keeps "62 to 1". */
  const ratio = (n: number) => `1 wins ${n}|${n} to 1`;

  const doubles = (faces: number[]) => faces.map((f) => <Cell key={f} id={`double-${f}`} label={`Double ${W[f]}`} glyph={G[f]! + G[f]} name={`Double ${f}`} pay={ratio(p.double)} />);
  const triples = (faces: number[]) => faces.map((f) => <Cell key={f} id={`triple-${f}`} label={`Triple ${W[f]}`} glyph={G[f]! + G[f]! + G[f]} name={`Triple ${f}`} pay={ratio(p.triple)} />);

  return (
    <BoardCtx.Provider value={props}>
    <div className="board" role="group" aria-label="Sic Bo betting board">
      <div className="board-top">
        <div className="grp s2 sb-left">
          <Cell id="small" label="Small, totals 4 to 10, loses on any triple" big="SMALL" name="4–10 · loses on triple" pay={ratio(p.small)} cls="sb tall" />
          {profile.offered.oddEven && <Cell id="odd" label="Odd, loses on any triple" big="ODD" name="loses on triple" pay={ratio(p.odd!)} cls="sb tall" />}
        </div>
        <div className="grp g3 dbl-l">{doubles([1, 2, 3])}</div>
        <div className="grp stack trp-l">{triples([1, 2, 3])}</div>
        <Cell id="anyTriple" label="Any Triple" glyph="◆◆◆" name="Any Triple" pay={ratio(p.anyTriple)} cls="tall any" />
        <div className="grp stack trp-r">{triples([4, 5, 6])}</div>
        <div className="grp g3 dbl-r">{doubles([4, 5, 6])}</div>
        <div className="grp s2 sb-right">
          <Cell id="big" label="Big, totals 11 to 17, loses on any triple" big="BIG" name="11–17 · loses on triple" pay={ratio(p.big)} cls="sb tall" />
          {profile.offered.oddEven && <Cell id="even" label="Even, loses on any triple" big="EVEN" name="loses on triple" pay={ratio(p.even!)} cls="sb tall" />}
        </div>
      </div>

      <div className="totals">
        {Array.from({ length: 14 }, (_, i) => i + 4).map((t) => <Cell key={t} id={`total-${t}`} label={`Total ${t}`} big={t} pay={ratio(p.total[String(t)]!)} />)}
      </div>

      <div className="pairs" aria-label="Two-dice combinations">
        {[1, 2, 3, 4, 5].flatMap((a) => Array.from({ length: 6 - a }, (_, k) => a + 1 + k).map((b) => (
          <Cell key={`${a}-${b}`} id={`pair-${a}-${b}`} label={`Combination ${a} and ${b}`} glyph={G[a]! + G[b]} name={`${a} & ${b}`} pay={ratio(p.pair)} />
        )))}
      </div>

      <div className="singles" aria-label="Single number">
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <Cell key={f} id={`single-${f}`} label={`Single number ${W[f]}`} glyph={G[f]} name={`${W[f]}`} pay={`1 wins ${p.single['1']}·${p.single['2']}·${p.single['3']}|${p.single['1']} to 1 on one die, ${p.single['2']} to 1 on two dice, ${p.single['3']} to 1 on three dice`} />
        ))}
      </div>
      {profile.offered.fourNumber && (
        <div className="fours" aria-label="Four-number combinations">
          {[[1, 2, 3, 4], [2, 3, 4, 5], [2, 3, 5, 6], [3, 4, 5, 6]].map((s) => (
            <Cell key={s.join('')} id={`four-${s.join('')}`} label={`Four-number combination ${s.join(', ')}`} glyph={s.join(' ')} name="any 3 of 4" pay={ratio(p.fourNumber!)} />
          ))}
        </div>
      )}
    </div>
    </BoardCtx.Provider>
  );
}

/** How to read and use the board. Kept out of the board itself so the board, chips and actions stay together on short screens. */
export function BoardHint({ profile }: { profile: PlayableProfile }) {
  const p = profile.payouts;
  return <p className="small muted p-hint" style={{ margin: 0 }}>Single number: 1 wins {p.single['1']} / {p.single['2']} / {p.single['3']} when it shows on one / two / three dice. Click or tap adds the selected chip · to remove one: right-click, press Delete, or press and hold on a touch screen · Undo removes the last chip · “1 wins N” = N times the stake in profit (stake also returned).</p>;
}
