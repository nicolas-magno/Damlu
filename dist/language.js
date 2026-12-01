export function preferredLanguage() {
  return localStorage.getItem("damlu-lang") === "en" ? "en" : "pt";
}

export function translate(pt, en) {
  return preferredLanguage() === "en" ? en : pt;
}
