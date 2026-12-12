import { readFileSync } from "node:fs";
import { join } from "node:path";
const dir = "src";
const src = ["10-util.js","20-tokenizer.js","30-diff.js","40-reader.js","50-store.js"].map(n=>readFileSync(join(dir,n),"utf8")).join("\n");
const prelude = "var module={exports:{}};const React={createElement(){return null}};const h=React.createElement;const useState=v=>[v,()=>{}];const useEffect=()=>{};const useMemo=f=>f();const useRef=v=>({current:v});const useSyncExternalStore=(s,g)=>g();";
const api = new Function(prelude + src + "\nreturn { myersOps };")();
function make(count, edits) {
  const base = [];
  for (let i=0;i<count;i++) base.push("int value_" + i + " = compute(" + i + ", \"" + (i%7) + "\");");
  const after = base.slice();
  for (const [at, text] of edits) after.splice(at, 0, text);
  return [base, after];
}
for (const [count, spread] of [[7000, 3], [7000, 200], [20000, 500]]) {
  const edits = [];
  for (let i=0;i<spread;i++) edits.push([Math.floor((i+1)*count/(spread+1)), "int added_" + i + " = 1;"]);
  const [a,b] = make(count, edits);
  const t = Date.now();
  const ops = api.myersOps(a, b);
  const added = ops.filter(o=>o.kind==="add").length, removed = ops.filter(o=>o.kind==="del").length;
  console.log(count + " lines, " + spread + " scattered edits => +" + added + " -" + removed + " ops " + ops.length + " in " + (Date.now()-t) + "ms");
}
const [a,b] = make(7000, []);
const shuffled = b.map((l,i)=> i%2 ? l + " // changed" : l);
const t2 = Date.now();
const ops2 = api.myersOps(a, shuffled);
console.log("7000 lines, every other line changed => ops " + ops2.length + " in " + (Date.now()-t2) + "ms");
