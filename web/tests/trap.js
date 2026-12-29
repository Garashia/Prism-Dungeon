// 各段階の能力だけで「入ったら出られない場所」が無いかを調べる。
import { WORLD } from '../src/game/world.js';
import { explore, makeEnv, entry } from './solver.js';
import { solve, closePool } from './progress.js';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';

function traps({ to, s, abil, flags }) {
  const g = makeEnv(to, abil, flags),
    graph = new Map(),
    r = explore(g, [s], 4000, Infinity, graph),
    ok = new Set(['exit']),
    q = ['exit'];
  while (q.length)
    for (const a of graph.get(q.pop()) || [])
      if (!ok.has(a)) {
        ok.add(a);
        q.push(a);
      }
  return [...r.seen]
    .filter((k) => !ok.has(k))
    .map((k) =>
      k === 'start'
        ? k
        : `${k >= 4e6 ? '壁' : ''}(${(k % 4e6) % 1000},${Math.floor((k % 4e6) / 1000 / (k >= 4e6 ? 0.7 : 1))})`,
    );
}
if (!isMainThread && workerData === 'trap') parentPort.on('message', (j) => parentPort.postMessage({ j, t: traps(j) }));
if (isMainThread) {
  const r = await solve();
  closePool();
  const jobs = [];
  const only = process.argv[2]?.split(',').map(Number);
  for (const st of r.stages.slice(0, 5).filter((q) => !only || only.includes(q.i)))
    for (const [k, to] of st.res.entries) {
      const e = st.res.starts.get(k);
      jobs.push({ to, s: e, abil: st.abil, flags: st.flags, k, i: st.i });
    }
  const n = Math.max(2, Math.min(4, os.cpus().length));
  let bad = 0;
  console.log('調べる入口', jobs.length);
  await Promise.all(
    Array.from(
      { length: n },
      () =>
        new Promise((ok) => {
          const w = new Worker(new URL(import.meta.url), { workerData: 'trap' }),
            next = () => {
              const j = jobs.shift();
              if (!j) {
                w.terminate();
                ok();
                return;
              }
              w.postMessage(j);
            };
          w.on('message', ({ j, t }) => {
            if (t.length) {
              bad++;
              console.log(`段階${j.i} ${j.k}: ${t.slice(0, 8).join(' ')}${t.length > 8 ? ` 他${t.length - 8}` : ''}`);
            }
            next();
          });
          next();
        }),
    ),
  );
  console.log(bad ? `要確認 ${bad} 件` : '閉じこめられる場所: なし');
}
