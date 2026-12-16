import { ALL_LEVELS } from '../levels.ts';

/** 2026-12-16: 49 面を全部作り直したので v2。前の記録（v1）と移し替えの印は消す */
const KEY = 'mirrorglow:v2';
const OLD_KEYS = ['mirrorglow:v1', 'mirrorglow:mig'];
type Rec = { stars: 1 | 2 | 3; taps: number };

/** 保存できない環境（プライベートモードなど）でも落ちないように、メモリへ逃がす。 */
const mem = new Map<string, string>();
const kv = {
  get(k: string): string | null {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return mem.get(k) ?? null;
    }
  },
  set(k: string, v: string): void {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      mem.set(k, v);
    }
  },
  del(k: string): void {
    try {
      window.localStorage.removeItem(k);
    } catch {
      mem.delete(k);
    }
  },
};

export class Progress {
  private data: Record<string, Rec> = {};
  constructor() {
    this.load();
    this.migrate();
  }
  /** 前の版の記録は面が違うので使わない */
  private migrate(): void {
    for (const k of OLD_KEYS) if (kv.get(k) !== null) kv.del(k);
  }
  /** 保存先から読み直す（別のタブで進めた記録を上書きしないように、書く前にも呼ぶ） */
  private load(): void {
    try {
      const raw = kv.get(KEY);
      const p = raw ? (JSON.parse(raw) as Record<string, Rec>) : {};
      if (p && typeof p === 'object') this.data = p;
    } catch {
      /* 読めなければ今の記録のまま */
    }
  }
  private save(): void {
    kv.set(KEY, JSON.stringify(this.data));
  }
  stars(id: string): 0 | 1 | 2 | 3 {
    return this.data[id]?.stars ?? 0;
  }
  best(id: string): number | null {
    return this.data[id]?.taps ?? null;
  }
  isCleared(id: string): boolean {
    return this.stars(id) > 0;
  }
  isUnlocked(id: string): boolean {
    const i = ALL_LEVELS.findIndex((l) => l.id === id);
    if (i < 0) return false;
    // 一度クリアした面は、あとから前に面が増えても開いたまま
    return i === 0 || this.isCleared(id) || this.isCleared(ALL_LEVELS[i - 1]!.id);
  }
  record(id: string, stars: 1 | 2 | 3, taps: number): void {
    this.load();
    const p = this.data[id];
    this.data[id] = { stars: p && p.stars > stars ? p.stars : stars, taps: p && p.taps < taps ? p.taps : taps };
    this.save();
  }
  total(): number {
    return ALL_LEVELS.reduce((n, l) => n + this.stars(l.id), 0);
  }
  worldStars(ids: string[]): number {
    return ids.reduce((n, id) => n + this.stars(id), 0);
  }
  firstUncleared(): string {
    return (ALL_LEVELS.find((l) => !this.isCleared(l.id)) ?? ALL_LEVELS[ALL_LEVELS.length - 1]!).id;
  }
  unlockAll(): void {
    for (const l of ALL_LEVELS) if (!this.isCleared(l.id)) this.record(l.id, 1, l.par + 9);
  }
  clear(): void {
    this.data = {};
    kv.del(KEY);
  }
}

export const settings = {
  sfx(): boolean {
    return kv.get('mirrorglow:sfx') !== '0';
  },
  setSfx(v: boolean): void {
    kv.set('mirrorglow:sfx', v ? '1' : '0');
  },
};

/** 一度だけ見せる案内（初めて出る部品の説明など）を見たかどうか */
const SEEN_KEY = 'mirrorglow:seen';
export const seen = {
  has(k: string): boolean {
    return (kv.get(SEEN_KEY) ?? '').split(',').includes(k);
  },
  add(k: string): void {
    if (this.has(k)) return;
    const cur = kv.get(SEEN_KEY);
    kv.set(SEEN_KEY, cur ? `${cur},${k}` : k);
  },
};
