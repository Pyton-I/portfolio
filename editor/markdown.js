// Текст блока из страницы обратно в Markdown, в котором он хранится. Выделенные слова с оформлением остаются тегом <span style>.
const KEEP = ['color', 'font-size', 'font-family', 'font-weight', 'font-style', 'line-height'];
const esc = (s) => s.replace(/[\\`*_[\]<>~]/g, '\\$&').replace(/&(?=#?\w+;)/g, '&amp;');

function inline(node) {
  let out = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { out += esc(n.data.replace(/\s+/g, ' ')); continue; }
    if (n.nodeType !== 1) continue;
    const tag = n.tagName, inner = inline(n);
    if (tag === 'BR') { out += '<br>'; continue; }
    if (!inner) continue;
    if (tag === 'B' || tag === 'STRONG') out += `<strong>${inner}</strong>`;
    else if (tag === 'I' || tag === 'EM') out += `<em>${inner}</em>`;
    else if (tag === 'A') out += `[${inner}](${/[\s()]/.test(n.getAttribute('href')) ? `<${n.getAttribute('href')}>` : n.getAttribute('href')})`;
    else {
      const style = KEEP.filter((k) => n.style.getPropertyValue(k)).map((k) => `${k}:${n.style.getPropertyValue(k).replaceAll('"', "'")}`).join(';');
      out += style ? `<span style="${style}">${inner}</span>` : inner;
    }
  }
  return out;
}
const line = (el) => inline(el).replace(/^(\s|<br>)+|(\s|<br>)+$/g, '').replace(/^(#{1,6}\s|[-+=]|&gt;)/, '\\$1').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');

export function toMarkdown(root) {
  const out = [];
  let loose; // текст, который браузер оставил без абзаца
  for (const n of root.childNodes) {
    const tag = n.nodeType === 1 ? n.tagName : '';
    if (/^(H[1-6]|P|DIV|UL|OL|BLOCKQUOTE|HR|PRE|TABLE)$/.test(tag)) {
      loose = undefined;
      if (tag === 'UL' || tag === 'OL') out.push([...n.children].map((li, i) => `${tag === 'UL' ? '-' : `${i + 1}.`} ${line(li)}`).join('\n'));
      else if (tag === 'DIV' && n.querySelector('p, div, h2, h3, ul, ol')) out.push(toMarkdown(n));
      else { const t = line(n), h = tag[0] === 'H' && tag !== 'HR' ? '#'.repeat(+tag[1]) + ' ' : ''; if (t) out.push(h + t); }
    } else if (n.nodeType === 1 || n.data?.trim()) {
      if (!loose) { loose = document.createElement('p'); out.push(loose); }
      loose.append(n.cloneNode(true));
    }
  }
  return out.map((x) => typeof x === 'string' ? x : line(x)).filter(Boolean).join('\n\n');
}
