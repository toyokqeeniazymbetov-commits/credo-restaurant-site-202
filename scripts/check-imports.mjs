// Статическая проверка импортов (замена типизации, пока нет node_modules): файлы существуют, именованные импорты экспортируются, пакеты объявлены.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "src");
const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(srcDir).filter((f) => /\.(ts|tsx)$/.test(f));
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const deps = new Set([...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)]);
const builtin = new Set(builtinModules);
let errors = 0;
const fail = (m) => { errors++; console.error("✗", m); };

const resolve = (spec, from) => {
  const base = spec.startsWith("@/") ? path.join(srcDir, spec.slice(2)) : path.resolve(path.dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
};
const exportsOf = (file) => {
  const t = readFileSync(file, "utf8");
  const out = new Set();
  for (const m of t.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class|interface|type|enum)\s+([A-Za-z0-9_$]+)/g)) out.add(m[1]);
  for (const m of t.matchAll(/export\s*\{([^}]*)\}/g)) for (const x of m[1].split(",")) { const n = x.trim().split(/\s+as\s+/).pop(); if (n) out.add(n); }
  if (/export\s+default\b/.test(t)) out.add("default");
  return out;
};

let checked = 0;
for (const f of files) {
  const t = readFileSync(f, "utf8");
  for (const m of t.matchAll(/import\s+(type\s+)?([^;]*?)\s+from\s+["']([^"']+)["']/g)) {
    const [, , clause, spec] = m; checked++;
    if (spec.startsWith("@/") || spec.startsWith(".")) {
      const target = resolve(spec, f);
      if (!target) { fail(`${path.relative(root, f)}: не найден модуль ${spec}`); continue; }
      const ex = exportsOf(target);
      const named = clause.match(/\{([^}]*)\}/);
      if (named) for (const x of named[1].split(",")) {
        const name = x.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].trim();
        if (name && !ex.has(name)) fail(`${path.relative(root, f)}: «${name}» не экспортируется из ${spec}`);
      }
      const def = clause.replace(/\{[^}]*\}/, "").replace(/\*\s+as\s+\w+/, "").replace(/,/g, "").trim();
      if (def && !/^\*/.test(def) && !ex.has("default")) fail(`${path.relative(root, f)}: у ${spec} нет export default`);
    } else {
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      if (!(deps.has(name) || builtin.has(name.replace(/^node:/, "")) || name.startsWith("node:") || name === "next" || name === "react")) fail(`${path.relative(root, f)}: пакет ${name} не объявлен в package.json`);
    }
  }
}
// страницы Next: default export, server actions: только async-функции
for (const f of files) {
  const t = readFileSync(f, "utf8");
  if (/[\\/](page|layout)\.tsx$/.test(f) && !/export\s+default/.test(t)) fail(`${path.relative(root, f)}: нет export default`);
  if (/^\s*["']use server["']/.test(t)) for (const m of t.matchAll(/^export\s+(const|let|class|function)\s+(\w+)/gm)) fail(`${path.relative(root, f)}: в файле "use server" экспортируется не async-функция: ${m[2]}`);
}
// Граница клиент/сервер: клиентский компонент не должен (даже через цепочку импортов) тянуть код базы данных или Node.js
const SERVER_ONLY = /from\s+["'](@\/lib\/db|node:[a-z/]+|next\/headers|bcryptjs|@vercel\/blob|@neondatabase\/serverless|@\/lib\/telegram|@\/lib\/auth\/session)["']/;
const localImports = (t, f) => [...t.matchAll(/import\s+(type\s+)?[^;]*?\s+from\s+["']((?:@\/|\.)[^"']+)["']/g)].filter((m) => !m[1] && !/^import\s+\{[^}]*\}\s+from/.test(m[0]) || !m[1]).map((m) => resolve(m[2], f)).filter(Boolean);
for (const f of files) {
  const t0 = readFileSync(f, "utf8");
  if (!/^\s*["']use client["']/.test(t0)) continue;
  const seen = new Set(); const stack = [[f, [path.relative(root, f)]]];
  while (stack.length) {
    const [cur, trail] = stack.pop();
    if (seen.has(cur)) continue; seen.add(cur);
    const t = readFileSync(cur, "utf8");
    if (cur !== f && /^\s*["']use server["']/.test(t)) continue; // server actions безопасны для клиента
    const value = t.replace(/import\s+type\s+[^;]*;/g, "");
    if (SERVER_ONLY.test(value)) fail(`клиентский код тянет серверный модуль: ${trail.join(" → ")}`);
    for (const next of localImports(value, cur)) stack.push([next, [...trail, path.relative(root, next)]]);
  }
}
console.log(errors ? `\nОШИБОК: ${errors}` : `Импорты в порядке: проверено ${checked} в ${files.length} файлах`);
process.exit(errors ? 1 : 0);
