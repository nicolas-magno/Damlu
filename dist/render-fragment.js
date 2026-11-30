function key(node) {
  if (node.nodeType !== 1) return null;
  if (node.id) return "#" + node.id;
  const data = node.dataset;
  if (!data) return null;
  return data.key ?? (data.event ? "event:" + data.event : null) ??
    (data.page ? "page:" + data.page : null) ?? (data.action ? "action:" + data.action : null);
}

function compatible(current, next) {
  return current.nodeType === next.nodeType && current.nodeName === next.nodeName && key(current) === key(next);
}

function patchNode(current, next) {
  if (current.nodeType !== 1) {
    if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
    return;
  }
  if (current.hasAttribute("data-preserve-dom")) return;
  const input = current.tagName === "INPUT";
  const textarea = current.tagName === "TEXTAREA";
  const select = current.tagName === "SELECT";
  const selected = select ? Array.from(current.options).find(option => option.defaultSelected)?.value : null;
  const expected = select ? Array.from(next.options).find(option => option.defaultSelected)?.value : null;
  const needsValue = input && current.getAttribute("value") !== next.getAttribute("value") ||
    textarea && current.defaultValue !== next.defaultValue;
  const needsCheck = input && current.defaultChecked !== next.defaultChecked;
  for (const {name} of Array.from(current.attributes)) {
    if (name === "open" && ["DIALOG", "DETAILS"].includes(current.tagName)) continue;
    if (!next.hasAttribute(name)) current.removeAttribute(name);
  }
  for (const {name, value} of next.attributes) {
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  if (needsValue && current.value !== next.value) current.value = next.value;
  if (needsCheck) current.checked = next.checked;
  if (!input) patchChildren(current, next);
  if (select && selected !== expected && expected !== undefined) current.value = expected;
}

function patchChildren(target, source) {
  let cursor = target.firstChild;
  const upcoming = Array.from(source.childNodes);
  const remainingKeys = new Set(upcoming.map(key).filter(Boolean));
  for (const next of upcoming) {
    const nextKey = key(next);
    if (nextKey) remainingKeys.delete(nextKey);
    if (cursor && compatible(cursor, next)) {
      patchNode(cursor, next);
      cursor = cursor.nextSibling;
      continue;
    }
    let match = cursor?.nextSibling;
    if (nextKey) {
      while (match && !compatible(match, next)) match = match.nextSibling;
    } else {
      while (match && !key(match) && !compatible(match, next)) match = match.nextSibling;
      if (match && key(match)) match = null;
    }
    if (match) {
      while (cursor && cursor !== match && !remainingKeys.has(key(cursor))) {
        const retained = cursor.nextSibling;
        cursor.remove();
        cursor = retained;
      }
      if (cursor !== match) target.insertBefore(match, cursor);
      patchNode(match, next);
      cursor = match.nextSibling;
    } else {
      target.insertBefore(next.cloneNode(true), cursor);
    }
  }
  while (cursor) {
    const remaining = cursor.nextSibling;
    cursor.remove();
    cursor = remaining;
  }
}

export function updateFragment(target, html, replace = false) {
  const template = document.createElement("template");
  template.innerHTML = html;
  if (replace) target.replaceChildren(template.content);
  else patchChildren(target, template.content);
}
