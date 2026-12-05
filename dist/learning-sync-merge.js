const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value && typeof value === "object" && !Array.isArray(value);

// Three-way merging preserves unrelated edits. Conflicting answers/notes require a choice.
export function mergeLearning(base, local, remote, preference) {
  const conflicts = [];
  function merge(before, mine, theirs, path) {
    if (equal(mine, theirs) || equal(theirs, before)) return mine;
    if (equal(mine, before)) return theirs;
    if (object(mine) && object(theirs)) return Object.fromEntries(
      [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].map(key =>
        [key, merge(before?.[key], mine[key], theirs[key], [...path, key])]).filter(([, value]) => value !== undefined));
    if (path.at(-1) === "practice" && Array.isArray(mine) && Array.isArray(theirs) && mine.every(item => object(item))) {
      return [...new Map([...theirs, ...mine].map(item => [item.id, item])).values()].sort((a, b) => a.at.localeCompare(b.at)).slice(-80);
    }
    if (["practice", "reviews"].includes(path.at(-1)) && Array.isArray(mine) && Array.isArray(theirs) && mine.length === theirs.length)
      return mine.map((value, index) => merge(before?.[index], value, theirs[index], [...path, String(index)]));
    if (path.at(-1) === "placement" && Array.isArray(mine) && Array.isArray(theirs)) {
      const shorter = mine.length < theirs.length ? mine : theirs, longer = mine.length < theirs.length ? theirs : mine;
      if (shorter.every((value, index) => equal(value, longer[index]))) return longer;
    }
    if (path.at(-1) === "reviewDays" && Array.isArray(mine) && Array.isArray(theirs)) return [...new Set([...mine, ...theirs])].sort();
    conflicts.push({ path: path.join("."), local: mine, remote: theirs });
    return preference === "remote" ? theirs : mine;
  }
  return { state: merge(base, local, remote, []), conflicts };
}
