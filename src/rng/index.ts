import type { Dice } from '../engine/types';

export interface DiceRng {
  readonly kind: 'csprng' | 'seeded';
  /** Unbiased integer in [0, n) using rejection sampling. */
  uniformInt(n: number): number;
  /** One fair six-sided die, 1..6. */
  die(): number;
  dice(): Dice;
}

abstract class Base implements DiceRng {
  abstract readonly kind: 'csprng' | 'seeded';
  protected abstract u32(): number;
  uniformInt(n: number): number {
    // Reject the biased tail so every residue is exactly equally likely.
    const limit = 4294967296 - (4294967296 % n);
    let x = this.u32();
    while (x >= limit) x = this.u32();
    return x % n;
  }
  die(): number { return this.uniformInt(6) + 1; }
  dice(): Dice { return [this.die(), this.die(), this.die()]; }
}

/**
 * Interactive play: Web Crypto CSPRNG (crypto.getRandomValues), available in browsers and Node >= 19.
 * Outcomes are never adjusted by balance, history, bets or player identity.
 */
export class CryptoRng extends Base {
  readonly kind = 'csprng' as const;
  private buf = new Uint32Array(512);
  private pos = 512;
  protected u32(): number {
    if (this.pos >= this.buf.length) { crypto.getRandomValues(this.buf); this.pos = 0; }
    return this.buf[this.pos++]!;
  }
}

/** cyrb128 string hash → four 32-bit words (public-domain, by bryc). */
export function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

/**
 * Reproducible backtesting: xoshiro128** (Blackman & Vigna, 2018), 128-bit state, seeded from a string via cyrb128.
 * Statistical quality only — NOT cryptographically secure, so it is never used for interactive play.
 */
export class SeededRng extends Base {
  readonly kind = 'seeded' as const;
  private s0: number; private s1: number; private s2: number; private s3: number;
  constructor(seed: string) {
    super();
    [this.s0, this.s1, this.s2, this.s3] = cyrb128(seed);
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) this.s0 = 1;
    for (let i = 0; i < 8; i++) this.u32(); // warm-up
  }
  protected u32(): number {
    const s1 = this.s1;
    const r = Math.imul((Math.imul(s1, 5) << 7) | (Math.imul(s1, 5) >>> 25), 9) >>> 0;
    const t = s1 << 9;
    this.s2 ^= this.s0; this.s3 ^= s1; this.s1 ^= this.s2; this.s0 ^= this.s3; this.s2 ^= t;
    this.s3 = (this.s3 << 11) | (this.s3 >>> 21);
    return r;
  }
}

/** Independent per-trial stream: result depends only on (seed, trial), never on worker partitioning. */
export const trialRng = (seed: string, trial: number) => new SeededRng(`${seed}#${trial}`);

export function randomSeed(): string {
  const b = new Uint32Array(2);
  crypto.getRandomValues(b);
  return `${b[0]!.toString(36)}${b[1]!.toString(36)}`;
}
