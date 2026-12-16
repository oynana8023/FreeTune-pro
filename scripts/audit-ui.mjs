import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["src/ft"];
const hex = /#[0-9a-fA-F]{6}\b/g;
const files = [];
const walk = dir => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name)) files.push(p);
  }
};
roots.forEach(walk);

let hexCount = 0, pressable = 0, withHitSlop = 0, anyCount = 0;
const hexByFile = [];
for (const f of files) {
  const src = readFileSync(f, "utf8");
  const m = src.match(hex) ?? [];
  // token/主题定义文件本身就是色值仓库，不算违规
  const isToken = f.includes("tokens/") || f.includes("theme/");
  if (m.length && !isToken) hexByFile.push([f, m.length]);
  if (!(f.includes("tokens/") || f.includes("theme/"))) hexCount += m.length;
  pressable += (src.match(/<Pressable/g) ?? []).length;
  withHitSlop += (src.match(/hitSlop=/g) ?? []).length;
  anyCount += (src.match(/: any/g) ?? []).length;
}
hexByFile.sort((a, b) => b[1] - a[1]);
console.log(`硬编码 6 位色值: ${hexCount}`);
hexByFile.slice(0, 8).forEach(([f, n]) => console.log(`  ${n}\t${f}`));
console.log(`Pressable: ${pressable}，显式 hitSlop: ${withHitSlop}`);
console.log(`: any: ${anyCount}`);
process.exit(hexCount > 0 ? 0 : 1);
