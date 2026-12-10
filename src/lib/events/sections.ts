// Состав банкета/садақа в виде понятного текста для редактирования в админ-панели.
//   ## Название раздела | пояснение (необязательно)
//   - пункт
export interface PkgSection { key: string; title: string; note?: string; items: string[] }

export function sectionsToText(sections: PkgSection[]): string {
  return sections.map((s) => [`## ${s.title}${s.note ? ` | ${s.note}` : ""}`, ...s.items.map((i) => `- ${i}`)].join("\n")).join("\n\n");
}

export function parseSections(text: string): { ok: true; sections: PkgSection[] } | { ok: false; error: string } {
  const sections: PkgSection[] = [];
  let cur: PkgSection | null = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("##")) {
      const [title, ...rest] = line.replace(/^##\s*/, "").split("|");
      if (!title.trim()) return { ok: false, error: "У раздела состава нет названия (строка «## Название»)." };
      cur = { key: `s${sections.length + 1}`, title: title.trim().slice(0, 100), items: [] };
      const note = rest.join("|").trim();
      if (note) cur.note = note.slice(0, 150);
      sections.push(cur);
    } else if (line.startsWith("-")) {
      if (!cur) return { ok: false, error: "Пункт «- …» должен идти после заголовка раздела «## …»." };
      const item = line.replace(/^-+\s*/, "").trim();
      if (item) cur.items.push(item.slice(0, 200));
    } else return { ok: false, error: `Не понятна строка «${line.slice(0, 40)}». Используйте «## Раздел» и «- Пункт».` };
  }
  if (sections.length > 20 || sections.some((s) => s.items.length > 40)) return { ok: false, error: "Слишком много разделов или пунктов." };
  return { ok: true, sections };
}
