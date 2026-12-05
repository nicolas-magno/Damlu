export function plainLinaText(text) {
  const lines = text
    .replace(/^[ \t]*(?:\*[ \t]*){3,}$/gm, '')
    .replace(/^([ \t]*)\*[ \t]+/gm, '$1• ');
  const emphasis = /(?<![\p{L}\p{N}\\*])(\*{1,3})(?![\s*])([^\r\n]*?\S)\1(?![\p{L}\p{N}*])/gu;
  return lines.replace(emphasis, '$2').replace(emphasis, '$2').trim();
}
