#!/usr/bin/env node
// issue-plan の案のファイル（plan.md）を調べ、GitHub に Issue を作る。
// 案のファイルの形は、このスキルの templates.md に書いてある。
//
// 使い方:
//   node scripts/plan.mjs check <plan.md> [--no-render]
//     案のファイルの形を調べる。誤りがあれば終了コード 1
//     - 見出しと欄がそろっているか
//     - 依存が指す子 Issue があるか、依存が輪になっていないか、後ろの工程に依存していないか
//     - 前提に書いた子 Issue が、依存に入っているか
//     - 一覧の表・全体の図が、子 Issue の題・工程・依存と合っているか
//     - Mermaid の図が描けるか（report-html の mermaid.mjs で SVG にしてみる。--no-render で省く）
//   node scripts/plan.mjs links <plan.md>
//     つながりの点検の材料を出す。子 Issue の前提の文と、その文が指す子 Issue の完了の状態を、組にして並べる
//   node scripts/plan.mjs create <plan.md> [--repo owner/name] [--dry-run] [--no-blocked-by]
//     親 Issue、子 Issue の順に `gh issue create` で作り、仮の番号（Task 1 など）を実際の番号に置き換える
//     - 依存は、GitHub の「blocked by」の関係としても設定する（--no-blocked-by で省く）
//     - --dry-run: 作らずに、作る順と本文を <plan.md のフォルダ>/issue-plan-dry-run/ に書き出す
//     - 作った番号は <plan.md>.created.json に書く。途中で止まったら、同じコマンドで続きから作る
//
// 調べないもの: 前提と完了の状態が意味の上でつながっているか。これは SKILL.md の「5. 点検する」で、書き手が読んで確かめる。
// Node.js だけで動く（npm install は要らない）。Issue を作るときだけ gh が要る。

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKER = '<!-- issue-plan:children -->';
const GOAL_ITEMS = ['現在の状態', '目的', '完了の状態', '対象外', '制約'];
const APPROACH_ITEMS = ['工程', '先に調べること'];
const PARENT_SECTIONS = ['Goal', '進め方', '全体の図', '子 Issue の一覧'];
const CHILD_REQUIRED = ['前提', 'すること', '効果', '完了の状態'];
const TABLE_HEADER = ['番号', '題', '前提', '完了の状態', '依存'];

// ---- 読む ----

// 各行がコードブロックの中かどうかと、コードブロックの一覧を返す
function scanFences(lines) {
  const inFence = new Array(lines.length).fill(false);
  const fences = [];
  let open = null;
  lines.forEach((line, i) => {
    const m = line.match(/^\s*(`{3,}|~{3,})\s*([\w-]*)/);
    if (open === null) {
      if (m) {
        open = { mark: m[1][0], len: m[1].length, lang: m[2] || '', start: i };
        inFence[i] = true;
      }
    } else {
      inFence[i] = true;
      if (m && m[1][0] === open.mark && m[1].length >= open.len && !m[2]) {
        fences.push({ lang: open.lang, start: open.start, end: i, body: lines.slice(open.start + 1, i).join('\n') });
        open = null;
      }
    }
  });
  return { inFence, fences };
}

// start 以上 end 未満の範囲で、# が level 個の見出しを節として返す
function sections(lines, inFence, start, end, level) {
  const re = new RegExp(`^#{${level}} +(.+?)\\s*$`);
  const found = [];
  for (let i = start; i < end; i++) {
    if (inFence[i]) continue;
    const m = lines[i].match(re);
    if (m) found.push({ title: m[1], start: i });
  }
  found.forEach((s, k) => { s.end = k + 1 < found.length ? found[k + 1].start : end; });
  return found;
}

const bodyText = (lines, s) => lines.slice(s.start + 1, s.end).join('\n').trim();
const TOKEN = /Task\s?(\d+)/g;
const nums = (text) => [...text.matchAll(TOKEN)].map((m) => Number(m[1]));

function parse(text) {
  const lines = text.split(/\r?\n/);
  const { inFence, fences } = scanFences(lines);
  const errors = [];
  const warnings = [];

  const titleIdx = lines.findIndex((l, i) => !inFence[i] && /^# +\S/.test(l));
  const markerIdx = lines.findIndex((l, i) => !inFence[i] && l.trim() === MARKER);
  if (titleIdx < 0) errors.push('1行目に「# 親 Issue の題」がない');
  if (markerIdx < 0) errors.push(`親 Issue と子 Issue の境目の行「${MARKER}」がない`);
  if (errors.length) return { errors, warnings };

  const plan = { title: lines[titleIdx].replace(/^# +/, '').trim(), lines, inFence, fences, titleIdx, markerIdx };

  // 親 Issue
  const parentSecs = sections(lines, inFence, titleIdx + 1, markerIdx, 2);
  const sec = (name) => parentSecs.find((s) => s.title === name);
  for (const name of PARENT_SECTIONS) if (!sec(name)) errors.push(`親 Issue に「## ${name}」がない`);

  const requireItems = (parent, items) => {
    const s = sec(parent);
    if (!s) return [];
    const subs = sections(lines, inFence, s.start + 1, s.end, 3);
    for (const item of items) {
      const sub = subs.find((x) => x.title === item);
      if (!sub) errors.push(`「## ${parent}」に「### ${item}」がない`);
      else if (!bodyText(lines, sub)) errors.push(`「## ${parent}」の「### ${item}」が空。書くことがなければ「なし」と理由を書く`);
    }
    return subs;
  };
  requireItems('Goal', GOAL_ITEMS);
  const approachSubs = requireItems('進め方', APPROACH_ITEMS);

  // 工程
  plan.stages = [];
  const stageSec = approachSubs.find((x) => x.title === '工程');
  if (stageSec) {
    let cur = null;
    for (let i = stageSec.start + 1; i < stageSec.end; i++) {
      const m = lines[i].match(/^\d+\.\s+\*{0,2}工程\s*(\d+)/);
      if (m) { cur = { n: Number(m[1]), text: lines[i] }; plan.stages.push(cur); }
      else if (cur) cur.text += '\n' + lines[i];
    }
    if (!plan.stages.length) errors.push('「### 工程」に「1. **工程1 名前**: …」の形の項目がない');
    plan.stages.forEach((s, k) => {
      if (s.n !== k + 1) errors.push(`工程の番号が 1 から順に並んでいない（${k + 1}番目が「工程${s.n}」）`);
      if (!s.text.includes('確かめること')) errors.push(`工程${s.n} に「確かめること」がない`);
    });
    if (plan.stages.length === 1 || plan.stages.length > 4) {
      warnings.push(`工程が ${plan.stages.length}つ。2〜4つを目安にする`);
    }
  }

  // 子 Issue
  plan.children = [];
  for (const s of sections(lines, inFence, markerIdx + 1, lines.length, 2)) {
    const m = s.title.match(/^Task\s?(\d+)\s*[:：]\s*(.+)$/);
    if (!m) { errors.push(`子 Issue の見出しは「## Task 1: 題」の形にする（「## ${s.title}」）`); continue; }
    const child = { n: Number(m[1]), title: m[2].trim(), start: s.start, end: s.end, fields: {}, deps: [], figures: 0 };
    const subs = sections(lines, inFence, s.start + 1, s.end, 3);
    child.bodyStart = subs.length ? subs[0].start : s.end;
    for (let i = s.start + 1; i < child.bodyStart; i++) {
      const stage = lines[i].match(/^工程\s*[:：]\s*(\d+)/);
      const existing = lines[i].match(/^既存\s*[:：]\s*#(\d+)/);
      if (stage) child.stage = Number(stage[1]);
      if (existing) child.existing = Number(existing[1]);
    }
    for (const sub of subs) child.fields[sub.title] = { ...sub, text: bodyText(lines, sub) };
    const label = `Task ${child.n}`;
    if (child.stage === undefined) errors.push(`${label} に「工程: 番号」の行がない`);
    for (const f of CHILD_REQUIRED) {
      if (!child.fields[f]) errors.push(`${label} に「### ${f}」がない`);
      else if (!child.fields[f].text) errors.push(`${label} の「### ${f}」が空`);
    }
    const order = [...CHILD_REQUIRED, '依存'].map((f) => child.fields[f]?.start).filter((x) => x !== undefined);
    if (order.some((x, k) => k > 0 && x < order[k - 1])) {
      errors.push(`${label} の欄の順が違う。前提・すること・効果・完了の状態・依存の順にする`);
    }
    if (child.fields['依存']) child.deps = [...new Set(nums(child.fields['依存'].text))];
    const todo = child.fields['すること'];
    child.figures = todo ? fences.filter((f) => f.start > todo.start && f.end < todo.end).length : 0;
    if (child.figures > 1) warnings.push(`${label} の「すること」に図（コードブロック）が ${child.figures}つある。子 Issue の図は1つまでにする`);
    plan.children.push(child);
  }
  if (!plan.children.length) errors.push('子 Issue が1件もない');
  plan.children.forEach((c, k) => {
    if (c.n !== k + 1) errors.push(`子 Issue の番号が 1 から順に並んでいない（${k + 1}番目が「Task ${c.n}」）`);
  });
  const byN = new Map(plan.children.map((c) => [c.n, c]));

  // 依存
  for (const c of plan.children) {
    for (const d of c.deps) {
      const dep = byN.get(d);
      if (d === c.n) errors.push(`Task ${c.n} が自分に依存している`);
      else if (!dep) errors.push(`Task ${c.n} の依存「Task ${d}」がない`);
      else if (dep.stage > c.stage) errors.push(`Task ${c.n}（工程${c.stage}）が、後ろの工程の Task ${d}（工程${dep.stage}）に依存している`);
    }
    if (plan.stages.length && c.stage !== undefined && !plan.stages.some((s) => s.n === c.stage)) {
      errors.push(`Task ${c.n} の工程${c.stage} が「### 工程」にない`);
    }
  }
  // 前提に書いた子 Issue は、依存（依存の依存も含む）に入っている必要がある
  const reach = (n, seen = new Set()) => {
    for (const d of byN.get(n)?.deps ?? []) if (!seen.has(d) && d !== n) { seen.add(d); reach(d, seen); }
    return seen;
  };
  for (const c of plan.children) {
    const mentioned = [...new Set(nums(c.fields['前提']?.text ?? ''))].filter((d) => d !== c.n && byN.has(d));
    const ok = reach(c.n);
    for (const d of mentioned) {
      if (!ok.has(d)) errors.push(`Task ${c.n} の「前提」に Task ${d} があるが、「依存」に入っていない`);
    }
  }
  const state = new Map();
  const visit = (n, path) => {
    if (state.get(n) === 'done') return;
    if (state.get(n) === 'open') { errors.push(`依存が輪になっている（${[...path, n].map((x) => `Task ${x}`).join(' → ')}）`); return; }
    state.set(n, 'open');
    for (const d of byN.get(n)?.deps ?? []) if (byN.has(d) && d !== n) visit(d, [...path, n]);
    state.set(n, 'done');
  };
  plan.children.forEach((c) => visit(c.n, []));
  for (const s of plan.stages) {
    if (!plan.children.some((c) => c.stage === s.n)) warnings.push(`工程${s.n} に子 Issue が1件もない`);
  }

  // 一覧の表
  const tableSec = sec('子 Issue の一覧');
  if (tableSec) {
    const rows = lines.slice(tableSec.start + 1, tableSec.end).filter((l) => /^\s*\|/.test(l))
      .map((l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim()));
    if (rows.length < 2) errors.push('「## 子 Issue の一覧」に表がない');
    else {
      if (rows[0].join('|') !== TABLE_HEADER.join('|')) errors.push(`一覧の表のカラムは「${TABLE_HEADER.join('・')}」の順にする`);
      const data = rows.slice(2);
      if (data.length !== plan.children.length) errors.push(`一覧の表は ${data.length}件、子 Issue は ${plan.children.length}件で、数が合わない`);
      for (const row of data) {
        const n = nums(row[0] ?? '')[0];
        const c = byN.get(n);
        if (!c) { errors.push(`一覧の表の「${row[0]}」に当たる子 Issue がない`); continue; }
        if ((row[1] ?? '') !== c.title) errors.push(`Task ${n} の題が、一覧の表（${row[1]}）と本文（${c.title}）で違う`);
        const tableDeps = [...new Set(nums(row[4] ?? ''))].sort((a, b) => a - b).join(',');
        const bodyDeps = [...c.deps].sort((a, b) => a - b).join(',');
        if (tableDeps !== bodyDeps) errors.push(`Task ${n} の依存が、一覧の表と本文で違う`);
        for (const k of [2, 3]) if (!row[k]) errors.push(`一覧の表の Task ${n} の「${TABLE_HEADER[k]}」が空`);
      }
    }
  }

  // 全体の図
  const figSec = sec('全体の図');
  if (figSec) {
    const figs = fences.filter((f) => f.lang === 'mermaid' && f.start > figSec.start && f.end < figSec.end);
    if (figs.length !== 1) errors.push(`「## 全体の図」には Mermaid の図を1つ置く（${figs.length}つあった）`);
    else checkOverview(figs[0].body, plan, byN, errors, warnings);
  }

  return { plan, errors, warnings };
}

// 全体の図のノード・枠・線が、子 Issue の工程と依存に合っているかを調べる
function checkOverview(body, plan, byN, errors, warnings) {
  const idToN = new Map();
  const stageOf = new Map();
  const edges = new Set();
  const stack = [];
  for (const raw of body.split('\n')) {
    const line = raw.replace(/%%.*$/, '').trim();
    if (!line) continue;
    const sub = line.match(/^subgraph\s+(.*)$/);
    if (sub) { const m = sub[1].match(/工程\s*(\d+)/); stack.push(m ? Number(m[1]) : null); continue; }
    if (line === 'end') { stack.pop(); continue; }
    const edge = line.match(/^([A-Za-z_]\w*)\s*(?:-->|-\.->|==>)\s*(?:\|[^|]*\|\s*)?([A-Za-z_]\w*)\s*;?$/);
    if (edge) { edges.add(`${edge[1]}>${edge[2]}`); continue; }
    if (/-->|-\.->|==>|---/.test(line)) {
      warnings.push(`全体の図の線「${line}」を読めなかった。線は「c1 --> c2」のように、1行に1本、id だけで書く`);
      continue;
    }
    const node = line.match(/^([A-Za-z_]\w*)\s*[[({]+\s*"?([^"\])}]*)/);
    if (node) {
      const n = nums(node[2])[0];
      if (n !== undefined) { idToN.set(node[1], n); stageOf.set(n, stack.length ? stack[stack.length - 1] : null); }
    }
  }
  for (const c of plan.children) {
    if (!stageOf.has(c.n)) { errors.push(`全体の図に Task ${c.n} がない`); continue; }
    if (stageOf.get(c.n) !== c.stage) {
      errors.push(`全体の図で、Task ${c.n} が工程${c.stage} の枠（subgraph の見出しが「工程${c.stage}」で始まる枠）に入っていない`);
    }
  }
  for (const n of stageOf.keys()) if (!byN.has(n)) errors.push(`全体の図の Task ${n} に当たる子 Issue がない`);
  const want = new Set(plan.children.flatMap((c) => c.deps.map((d) => `${d}>${c.n}`)));
  const have = new Set();
  for (const e of edges) {
    const [a, b] = e.split('>');
    if (!idToN.has(a) || !idToN.has(b)) { warnings.push(`全体の図の線「${a} --> ${b}」の端が、子 Issue のノードではない`); continue; }
    have.add(`${idToN.get(a)}>${idToN.get(b)}`);
  }
  for (const e of want) {
    if (!have.has(e)) { const [a, b] = e.split('>'); errors.push(`全体の図に、Task ${a} から Task ${b} への線がない（Task ${b} は Task ${a} に依存している）`); }
  }
  for (const e of have) {
    if (!want.has(e)) { const [a, b] = e.split('>'); errors.push(`全体の図に Task ${a} から Task ${b} への線があるが、Task ${b} の「依存」に Task ${a} がない`); }
  }
}

// ---- 図が描けるかを確かめる ----

function findMermaid() {
  const here = dirname(realpathSync(fileURLToPath(import.meta.url)));
  const roots = [
    process.env.ISSUE_PLAN_REPORT_HTML,
    join(here, '..', '..', 'report-html'),
    join(homedir(), '.claude', 'skills', 'report-html'),
  ].filter(Boolean);
  for (const root of roots) {
    if (existsSync(join(root, 'scripts', 'mermaid.mjs')) && existsSync(join(root, 'node_modules', 'beautiful-mermaid'))) {
      return join(root, 'scripts', 'mermaid.mjs');
    }
  }
  return null;
}

function renderCheck(plan, errors, notes) {
  const figs = plan.fences.filter((f) => f.lang === 'mermaid');
  if (!figs.length) return;
  const script = findMermaid();
  if (!script) {
    notes.push('Mermaid の図が描けるかは確かめていない（report-html の mermaid.mjs か、その node_modules が見つからない）');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'issue-plan-'));
  figs.forEach((f, k) => {
    const file = join(dir, `fig-${k + 1}.mmd`);
    writeFileSync(file, f.body + '\n');
    const r = spawnSync('node', [script, file, '点検用'], { encoding: 'utf8' });
    if (r.status !== 0) {
      const reason = (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' / ');
      errors.push(`${f.start + 1}行目からの Mermaid の図が描けない: ${reason}`);
    }
  });
  notes.push(`Mermaid の図 ${figs.length}つを SVG にして確かめた（GitHub での描画は確かめていない）。使ったスクリプト: ${script}`);
}

// ---- 本文を作る ----

// 仮の番号を実際の番号に置き換える。Mermaid の中では # を #35; と書く（Mermaid は # を文字コードの始まりとして読むため）
function resolveTokens(text, map) {
  let lang = null;
  return text.split('\n').map((line) => {
    const m = line.match(/^\s*(`{3,}|~{3,})\s*([\w-]*)/);
    if (m) { lang = lang === null ? (m[2] || 'text') : null; return line; }
    return line.replace(TOKEN, (all, n) => {
      const real = map.get(Number(n));
      if (real === undefined) return all;
      return lang === 'mermaid' ? `#35;${real}` : `#${real}`;
    });
  }).join('\n');
}

const unresolved = (text) => /Task\s?\d+/.test(text);

function parentBody(plan, map) {
  const lines = plan.lines.slice(plan.titleIdx + 1, plan.markerIdx);
  const body = resolveTokens(lines.join('\n'), map);
  // 仮の番号の説明は、番号がすべて置き換わったら要らない
  return (unresolved(body) ? body : body.replace(/^> 仮の番号.*\n?/m, '')).trim() + '\n';
}

function childBody(plan, child, map, parentNumber) {
  const out = parentNumber !== undefined ? [`親 Issue: #${parentNumber}`, ''] : [];
  for (let i = child.bodyStart; i < child.end; i++) {
    const line = plan.lines[i];
    out.push(!plan.inFence[i] && /^### /.test(line) ? line.slice(1) : line);
  }
  return resolveTokens(out.join('\n'), map).trim() + '\n';
}

// ---- コマンド ----

function report({ errors, warnings }, notes = []) {
  for (const e of errors) console.log(`誤り: ${e}`);
  for (const w of warnings) console.log(`注意: ${w}`);
  for (const n of notes) console.log(`補足: ${n}`);
}

function check(file, opts) {
  const result = parse(readFileSync(file, 'utf8'));
  const notes = [];
  if (result.plan && !opts.noRender) renderCheck(result.plan, result.errors, notes);
  report(result, notes);
  if (result.errors.length) {
    console.log(`\n誤りが ${result.errors.length}件ある。直してから、もう一度調べる`);
    process.exit(1);
  }
  const p = result.plan;
  console.log(`\n形の誤りはない（親 Issue 1件、子 Issue ${p.children.length}件、工程 ${p.stages.length}つ）`);
  console.log('前提と完了の状態のつながりは、調べていない。`links` で材料を出し、1組ずつ読んで判定する');
}

// 前提と完了の状態を、照らす組ごとに並べて出す。つながっているかは、書き手が1組ずつ読んで判定する
function links(file) {
  const result = parse(readFileSync(file, 'utf8'));
  if (!result.plan) { report(result); process.exit(1); }
  const { plan } = result;
  const byN = new Map(plan.children.map((c) => [c.n, c]));
  // コードブロック（図）を除いて、空でない行を返す
  const items = (text) => text.replace(/^\s*(`{3,}|~{3,})[\s\S]*?^\s*\1\s*$/gm, '').split('\n').map((l) => l.trim()).filter(Boolean);
  console.log('# つながりの点検の材料\n');
  console.log('組ごとに、左の文が、右の文で満たされるかを読んで判定する。満たされない組は、案を直すか、足りない子 Issue の候補にする。\n');
  for (const c of plan.children) {
    console.log(`## Task ${c.n}: ${c.title}\n`);
    const lines = items(c.fields['前提']?.text ?? '');
    const local = [];
    for (const line of lines) {
      const refs = [...new Set(nums(line))].filter((d) => d !== c.n && byN.has(d));
      if (!refs.length) { local.push(line); continue; }
      console.log(`前提: ${line}`);
      for (const d of refs) {
        console.log(`  → Task ${d} の完了の状態が、この文を約束しているか:`);
        for (const l of items(byN.get(d).fields['完了の状態']?.text ?? '')) console.log(`      ${l}`);
      }
      console.log('');
    }
    if (local.length) {
      console.log('今のコードで成り立っているはずの前提（成り立っていないなら、作る子 Issue が要る）:');
      for (const l of local) console.log(`  ${l}`);
      console.log('');
    }
    console.log('完了の状態を、「すること」だけで満たせるか:');
    for (const l of items(c.fields['すること']?.text ?? '')) console.log(`  すること: ${l}`);
    for (const l of items(c.fields['完了の状態']?.text ?? '')) console.log(`  完了の状態: ${l}`);
    console.log('');
  }
  const goal = plan.lines.slice(plan.titleIdx, plan.markerIdx).join('\n').match(/### 完了の状態\n([\s\S]*?)\n### /);
  if (goal) {
    console.log('## 親 Issue の完了の状態\n');
    console.log('文ごとに、どの子 Issue の完了の状態で満たされるかを挙げる。挙げられない文があれば、子 Issue が足りない。\n');
    for (const l of items(goal[1])) console.log(`  ${l}`);
  }
}

function gh(args, repo) {
  const r = spawnSync('gh', repo ? [...args, '--repo', repo] : args, { encoding: 'utf8' });
  if (r.error) throw new Error(`gh を実行できない: ${r.error.message}`);
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || '').trim());
  return r.stdout.trim();
}

function create(file, opts) {
  const result = parse(readFileSync(file, 'utf8'));
  if (result.errors.length) {
    report(result);
    console.log('\n形の誤りがあるので、Issue は作らない');
    process.exit(1);
  }
  const plan = result.plan;
  // 仮の答えのまま Issue を作らない。Issue を開く人は、問いを読めない
  const tentative = plan.lines.map((l, i) => (/（仮。/.test(l) ? i + 1 : 0)).filter(Boolean);
  if (tentative.length && !opts.dryRun) {
    console.log(`仮の答えの印「（仮。…）」が ${tentative.length}か所に残っている（${tentative.slice(0, 5).join('・')}行目${tentative.length > 5 ? ' など' : ''}）。`);
    console.log('利用者の答えで直して印を消してから、もう一度実行する。Issue は作っていない');
    process.exit(1);
  }
  const map = new Map(plan.children.filter((c) => c.existing).map((c) => [c.n, c.existing]));
  const todo = plan.children.filter((c) => !c.existing);

  // 依存する子 Issue を先に作る順に並べる
  const order = [];
  const done = new Set(map.keys());
  while (order.length < todo.length) {
    const next = todo.find((c) => !order.includes(c) && c.deps.every((d) => done.has(d)));
    order.push(next);
    done.add(next.n);
  }

  if (opts.dryRun) {
    const dir = join(dirname(resolve(file)), 'issue-plan-dry-run');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'parent.md'), parentBody(plan, map));
    console.log(`作る順（--dry-run なので、作っていない）。本文は ${dir} に書き出した\n`);
    console.log(`1. 親 Issue「${plan.title}」 → parent.md`);
    order.forEach((c, k) => {
      // 1行目のコメントは、どの子 Issue の本文かを示すためのもの。Issue の本文には入らない
      writeFileSync(join(dir, `child-${c.n}.md`), `<!-- 題: ${c.title}（この行は Issue の本文に入らない） -->\n\n` + childBody(plan, c, map, undefined));
      console.log(`${k + 2}. Task ${c.n}「${c.title}」（工程${c.stage}${c.deps.length ? `、依存: ${c.deps.map((d) => `Task ${d}`).join('・')}` : ''}） → child-${c.n}.md`);
    });
    for (const c of plan.children.filter((x) => x.existing)) console.log(`作らない: Task ${c.n}「${c.title}」は既存の #${c.existing}`);
    console.log(`${order.length + 2}. 仮の番号が残った本文を、実際の番号に書き換える`);
    if (!opts.noBlockedBy) console.log(`${order.length + 3}. 依存を、GitHub の「blocked by」の関係としても設定する`);
    return;
  }

  const stateFile = `${file}.created.json`;
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { repo: opts.repo ?? null, parent: null, children: {} };
  const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 2) + '\n');
  const tmp = mkdtempSync(join(tmpdir(), 'issue-plan-'));
  const post = (title, body, extra = []) => {
    const f = join(tmp, 'body.md');
    writeFileSync(f, body);
    const url = gh(['issue', 'create', '--title', title, '--body-file', f, ...extra], opts.repo);
    const m = url.match(/\/issues\/(\d+)\s*$/);
    if (!m) throw new Error(`作った Issue の番号を読めなかった: ${url}`);
    return { number: Number(m[1]), url: url.split('\n').pop() };
  };
  const edit = (number, body) => {
    const f = join(tmp, 'body.md');
    writeFileSync(f, body);
    gh(['issue', 'edit', String(number), '--body-file', f], opts.repo);
  };

  const blockedFailures = [];
  try {
    if (!state.parent) {
      state.parent = post(plan.title, parentBody(plan, map));
      save();
      console.log(`親 Issue を作った: #${state.parent.number} ${state.parent.url}`);
    }
    for (const [n, c] of Object.entries(state.children)) map.set(Number(n), c.number);
    for (const c of order) {
      if (state.children[c.n]) continue;
      const body = childBody(plan, c, map, state.parent.number);
      const made = post(c.title, body, ['--parent', String(state.parent.number)]);
      state.children[c.n] = { ...made, title: c.title, pending: unresolved(body) };
      map.set(c.n, made.number);
      save();
      console.log(`Task ${c.n} を作った: #${made.number} ${made.url}`);
    }
    // 仮の番号が残った本文を書き換える
    if (!state.parentFinal) {
      edit(state.parent.number, parentBody(plan, map));
      state.parentFinal = true;
      save();
    }
    for (const c of order) {
      const s = state.children[c.n];
      if (!s.pending) continue;
      edit(s.number, childBody(plan, c, map, state.parent.number));
      s.pending = false;
      save();
    }
    // 依存を、GitHub の「blocked by」の関係としても設定する。設定できなくても、本文の「依存」の欄は残るので、止めずに知らせる
    if (!opts.noBlockedBy) {
      for (const c of order) {
        const s = state.children[c.n];
        if (!c.deps.length || s.blockedBy === true) continue;
        try {
          gh(['issue', 'edit', String(s.number), '--add-blocked-by', c.deps.map((d) => map.get(d)).join(',')], opts.repo);
          s.blockedBy = true;
        } catch (e) {
          s.blockedBy = e.message.split('\n')[0];
          blockedFailures.push(`Task ${c.n}（#${s.number}）: ${s.blockedBy}`);
        }
        save();
      }
    }
  } catch (e) {
    console.log(`\n途中で止まった: ${e.message}`);
    printCreated(plan, state);
    console.log(`\n作った番号は ${stateFile} に書いた。原因を直して同じコマンドを実行すると、続きから作る`);
    process.exit(1);
  }
  console.log('\nすべて作った。');
  printCreated(plan, state);
  if (blockedFailures.length) {
    console.log('\n注意: 次の子 Issue は、GitHub の「blocked by」を設定できなかった。依存は、本文の「依存」の欄にだけ書いてある');
    for (const f of blockedFailures) console.log(`- ${f}`);
  }
}

function printCreated(plan, state) {
  if (!state.parent) { console.log('作った Issue はない'); return; }
  console.log(`\n| 仮の番号 | Issue | 題 | URL |\n|---|---|---|---|`);
  console.log(`| 親 | #${state.parent.number} | ${plan.title} | ${state.parent.url} |`);
  for (const c of plan.children) {
    const s = state.children[c.n];
    if (s) console.log(`| Task ${c.n} | #${s.number} | ${c.title} | ${s.url} |`);
    else if (c.existing) console.log(`| Task ${c.n} | #${c.existing}（既存。変えていない） | ${c.title} | |`);
    else console.log(`| Task ${c.n} | 作っていない | ${c.title} | |`);
  }
}

// ---- 入口 ----

const [cmd, ...rest] = process.argv.slice(2);
const repoAt = rest.indexOf('--repo');
const opts = {
  noRender: rest.includes('--no-render'),
  dryRun: rest.includes('--dry-run'),
  noBlockedBy: rest.includes('--no-blocked-by'),
  repo: repoAt >= 0 ? rest[repoAt + 1] : undefined,
};
const file = rest.find((a, i) => !a.startsWith('--') && !(repoAt >= 0 && i === repoAt + 1));
if (!['check', 'links', 'create'].includes(cmd) || !file) {
  console.error(`使い方:\n  node ${basename(process.argv[1])} check <plan.md> [--no-render]\n  node ${basename(process.argv[1])} links <plan.md>\n  node ${basename(process.argv[1])} create <plan.md> [--repo owner/name] [--dry-run] [--no-blocked-by]`);
  process.exit(2);
}
if (!existsSync(file)) { console.error(`ファイルがない: ${file}`); process.exit(2); }
if (cmd === 'check') check(file, opts);
else if (cmd === 'links') links(file);
else create(file, opts);
