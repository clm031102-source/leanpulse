const ASKS_ZH = /怎么|为什么|为啥|能不能|可不可以|要不要|该不该|是不是|哪个|哪种|如何|多少(?:合适|才|算)|什么(?:时候|比较|好)|吃什么|吗[？?。\s]*$|呢[？?]\s*$/;
const ASKS_EN = /^(?:can|should|could|is|are|do|does|what|why|how|when|which|where)\b/i;

/** Whether a sentence asks something, so it belongs to the assistant and not in the log */
export function asksSomething(text: string): boolean {
  const t = text.trim();
  if (t.length < 3) return false;
  return /[?？]\s*$/.test(t) || ASKS_ZH.test(t) || ASKS_EN.test(t);
}
