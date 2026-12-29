/** Hands a piece of text to the browser as a file to save */
export function downloadText(content: string, filename: string, mime = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari cancels the save if the address is released in the same tick
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
