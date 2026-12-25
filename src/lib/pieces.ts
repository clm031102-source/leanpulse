/** Splits so that figures and words stay whole and a full stop never starts a line */
export function pieces(text: string): string[] {
  return text.match(/[A-Za-z0-9][A-Za-z0-9,.'’%-]*[，。、；：？！,.;:?!]*|\s+|[^\sA-Za-z0-9][，。、；：？！]*/g) ?? [text];
}
