import type { NEvent } from "@oak/content-kit";
import { eventPitch, sameNote } from "./compare.ts";

export const time = (n: NEvent) => n.onset[0] / n.onset[1];
export const length = (n: NEvent) => {
  const d = n.clipDur ?? n.dur;
  return d[0] / d[1];
};
export const inBar = (notes: NEvent[], bar: number) => notes.filter((n) => Math.floor(time(n)) === bar);
export const sameBeat = (a: NEvent, b: NEvent) => Math.abs(time(a) - time(b)) <= 1 / 96;
export const starts = (a: NEvent[], b: NEvent[]) =>
  a.length === b.length && a.every((n, i) => b[i] && sameBeat(n, b[i]));
export const sameLine = (a: NEvent[], b: NEvent[]) =>
  starts(a, b) && a.every((n, i) => b[i] && sameNote(n, b[i]));
export const pitch = (n?: NEvent) => (n === undefined ? NaN : (eventPitch(n) ?? NaN));
export const pc = (n?: NEvent) => Math.round(pitch(n)) % 12;
export const classes = (notes: NEvent[]) => new Set(notes.map(pc));
export const places = (notes: NEvent[]) => notes.map((n) => time(n) % 1);
export const sameTimes = (a: number[], b: number[]) =>
  a.length === b.length && a.every((x, i) => Math.abs(x - Number(b[i])) <= 1 / 96);
