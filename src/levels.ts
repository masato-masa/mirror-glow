import data from './levels.json';
import placeData from './place-levels.json';
import { type Board, parseRows } from './engine.ts';

export interface LevelDef {
  id: string;
  rows: string[];
  par: number;
  /** 色（rows と同じ形。r 赤 / b 青 / p 紫）。ランプと星に付ける。無ければ色なし */
  paint?: string[];
  /** 「鏡を置く」型（試作）: 手持ちの鏡の枚数。あれば、盤の空きマスに鏡を置いてほしをともす */
  hand?: number;
}
export interface WorldDef {
  id: string;
  name: string;
  trick: string;
  levels: LevelDef[];
}

export const WORLDS: WorldDef[] = data.map((w, i) => ({ id: `W${i + 1}`, name: w.name, trick: w.trick, levels: w.levels as LevelDef[] }));
export const ALL_LEVELS: LevelDef[] = WORLDS.flatMap((w) => w.levels);
/** 試作: 鏡を置く型の面（ステージ選択には出さない。#/play/P-1 で開く） */
export const PLACE_LEVELS: LevelDef[] = placeData as LevelDef[];
export const getLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id) ?? PLACE_LEVELS.find((l) => l.id === id);
export const boardOf = (l: LevelDef): Board => parseRows(l.rows, l.paint);
export const nextLevelId = (id: string): string | null => {
  const pi = PLACE_LEVELS.findIndex((l) => l.id === id);
  if (pi >= 0) return pi + 1 < PLACE_LEVELS.length ? PLACE_LEVELS[pi + 1]!.id : null;
  const i = ALL_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < ALL_LEVELS.length ? ALL_LEVELS[i + 1]!.id : null;
};
/** ★: par 以内 = 3、+1 = 2、それ以上 = 1 */
export const starsFor = (taps: number, par: number): 1 | 2 | 3 => (taps <= par ? 3 : taps <= par + 1 ? 2 : 1);
