// node src/cli.ts seed [--force] | status | tick | render <videoId> | rules:export
import { db, all, get } from './db.ts';
import { exportRules } from './rules.ts';
import { seed } from './seed.ts';
import { tick, stepVideo } from './worker.ts';
import { tools } from './config.ts';
import { renderMode } from './engine.ts';

const [cmd, ...rest] = process.argv.slice(2);
db();
if (cmd === 'seed') seed(rest.includes('--force'));
else if (cmd === 'status') {
  const t = tools();
  console.log('render:', renderMode(), '| python:', t.python || '–', '| ffmpeg:', t.ffmpeg || '–', '| chrome:', t.chrome || '–', '| director:', t.director, '| VO:', t.vo);
  console.table(all(`SELECT v.id, o.slug AS client, v.template, v.status, v.step, v.credits FROM videos v JOIN orgs o ON o.id = v.org_id ORDER BY v.created_at`));
  console.table(all(`SELECT p.id, o.slug AS client, p.title, p.status FROM projects p JOIN orgs o ON o.id = p.org_id`));
} else if (cmd === 'tick') { let n = +(rest[0] || 1); (async () => { while (n-- > 0) await tick(); })(); }
else if (cmd === 'render' && rest[0]) { (async () => { const v = get('SELECT status FROM videos WHERE id = ?', rest[0]); if (!v) return console.log('onbekend'); while (['queued', 'directing', 'rendering', 'qa'].includes(get('SELECT status FROM videos WHERE id = ?', rest[0])!.status)) await stepVideo(rest[0]); console.log(get('SELECT status, step FROM videos WHERE id = ?', rest[0])); })(); }
else if (cmd === 'rules:export') { const r = exportRules(); console.log(`${r.count} actieve platformregel(s) geschreven naar ${r.file}`); }
else console.log('gebruik: seed [--force] | status | tick [n] | render <videoId> | rules:export');
