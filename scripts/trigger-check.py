#!/usr/bin/env python3
"""description の発火の検査。

evals/trigger/queries.json の依頼文を 1 件ずつ `claude -p` に流し、最初に呼ばれたスキルを記録する。
期待したスキル（expect）が呼ばれた回数を、スキルごとに数える。expect が "none" の依頼文は、
このリポジトリのスキルがどれも呼ばれなければ当たりとする（nihongo・pptx などほかのスキルは呼ばれてよい）。

- 実行する場所は、evals/trigger/fixtures/ を写した一時フォルダ。依頼文が指すファイル（README など）はここに置く
- 書き込みとシェルの道具（Bash・Edit・Write など）は使えなくして流す
- 読むだけの道具（Glob・Grep・Read・ToolSearch）は続けさせ、ほかの道具かスキルを呼んだ時点で止める
- このマシンに入っているスキル（~/.claude/skills と claude.ai から同期したもの）と CLAUDE.md で流すので、
  入っているスキルが違うと結果も変わる

使い方（リポジトリの直下で）:
  python3 scripts/trigger-check.py --model claude-opus-5-5
  python3 scripts/trigger-check.py --only w3,s5 --runs 5
"""
import argparse, json, os, re, select, shutil, subprocess, tempfile, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUERIES = ROOT / 'evals' / 'trigger' / 'queries.json'
FIXTURES = ROOT / 'evals' / 'trigger' / 'fixtures'
OUR_SKILLS = {p.name for p in (ROOT / 'skills').iterdir() if (p / 'SKILL.md').exists()}
READONLY = {'Glob', 'Grep', 'Read', 'ToolSearch', 'LS'}
DISALLOWED = ['Bash', 'Edit', 'Write', 'NotebookEdit', 'Agent', 'Workflow', 'WebFetch', 'WebSearch']
MAX_READONLY = 8


def decide(tool, acc):
    if tool == 'Skill':
        m = re.search(r'"skill"\s*:\s*"([^"]+)"', acc)
        return m.group(1) if m else 'Skill(?)'
    if tool == 'Read':
        m = re.search(r'skills/([^/"]+)/SKILL\.md', acc)
        return m.group(1) if m else 'none(Read)'
    return f'none({tool})'


def first_skill(query, cwd, model, timeout):
    """最初に呼ばれたスキルの名前を返す。スキルを呼ばなければ none(...) を返す。"""
    cmd = ['claude', '-p', query, '--output-format', 'stream-json', '--verbose',
           '--include-partial-messages', '--disallowedTools', *DISALLOWED]
    if model:
        cmd += ['--model', model]
    env = {k: v for k, v in os.environ.items() if k != 'CLAUDECODE'}
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         stdin=subprocess.DEVNULL, cwd=cwd, env=env)
    buf, tool, acc, seen, start = '', None, '', [], time.time()
    after = lambda: f'(after {"+".join(seen)})' if seen else ''
    try:
        while time.time() - start < timeout:
            if p.poll() is not None:
                rest = p.stdout.read()
                buf += rest.decode('utf-8', 'replace') if rest else ''
            else:
                ready, _, _ = select.select([p.stdout], [], [], 1.0)
                if not ready:
                    continue
                chunk = os.read(p.stdout.fileno(), 8192)
                if not chunk:
                    break
                buf += chunk.decode('utf-8', 'replace')
            while '\n' in buf:
                line, buf = buf.split('\n', 1)
                try:
                    ev = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if ev.get('type') == 'stream_event':
                    se = ev.get('event', {})
                    t = se.get('type')
                    if t == 'content_block_start' and se.get('content_block', {}).get('type') == 'tool_use':
                        tool, acc = se['content_block'].get('name'), ''
                    elif t == 'content_block_delta' and tool:
                        acc += se.get('delta', {}).get('partial_json', '')
                    elif t == 'content_block_stop' and tool:
                        d = decide(tool, acc)
                        if tool in READONLY and d.startswith('none('):
                            seen.append(tool)
                            tool, acc = None, ''
                            if len(seen) >= MAX_READONLY:
                                return 'none' + after()
                            continue
                        return d + after()
                elif ev.get('type') == 'result':
                    return (decide(tool, acc) if tool else 'none(text)') + after()
            if p.poll() is not None and not buf:
                break
        return 'timeout'
    finally:
        if p.poll() is None:
            p.kill()
            p.wait()


def hit(expect, got):
    name = re.sub(r'\(after .*\)$', '', got)
    return name not in OUR_SKILLS if expect == 'none' else name == expect


def main():
    ap = argparse.ArgumentParser(description='description の発火の検査')
    ap.add_argument('--model', help='流すモデル（例: claude-opus-5-5）。省くと claude の既定')
    ap.add_argument('--runs', type=int, default=3, help='1件あたりの回数（既定 3）')
    ap.add_argument('--workers', type=int, default=6, help='同時に流す数（既定 6）')
    ap.add_argument('--timeout', type=int, default=240, help='1回あたりの上限の秒数（既定 240）')
    ap.add_argument('--only', help='流す依頼文の id をコンマで区切って指定する（例: w3,s5）')
    ap.add_argument('--out', help='結果の JSON の出力先（既定は一時フォルダ）')
    a = ap.parse_args()

    queries = json.loads(QUERIES.read_text(encoding='utf-8'))
    if a.only:
        ids = set(a.only.split(','))
        queries = [q for q in queries if q['id'] in ids]
    cwd = tempfile.mkdtemp(prefix='trigger-check-')
    shutil.copytree(FIXTURES, cwd, dirs_exist_ok=True)
    out = Path(a.out) if a.out else Path(cwd) / 'results.json'
    results = {q['id']: {**q, 'runs': []} for q in queries}
    total = len(queries) * a.runs
    print(f'{len(queries)}件 × {a.runs}回 = {total}回を流す（実行する場所: {cwd}）', flush=True)

    with ThreadPoolExecutor(a.workers) as ex:
        futures = {ex.submit(first_skill, q['query'], cwd, a.model, a.timeout): q['id']
                   for q in queries for _ in range(a.runs)}
        for i, f in enumerate(as_completed(futures), 1):
            qid = futures[f]
            try:
                got = f.result()
            except Exception as e:  # 1回の失敗で全体を止めない
                got = f'error({e})'
            results[qid]['runs'].append(got)
            print(f'[{i}/{total}] {qid}: {got}', flush=True)
            out.write_text(json.dumps(list(results.values()), ensure_ascii=False, indent=1), encoding='utf-8')

    print('\n外れた依頼文:')
    tally = defaultdict(lambda: [0, 0])
    for r in results.values():
        n = sum(hit(r['expect'], g) for g in r['runs'])
        tally[r['expect']][0] += n
        tally[r['expect']][1] += len(r['runs'])
        if n < len(r['runs']):
            print(f"  {r['id']}（期待: {r['expect']}）: {r['runs']}")
    print('\n期待したスキルが呼ばれた回数:')
    for e in sorted(tally, key=lambda k: (k == 'none', k)):
        ok, n = tally[e]
        print(f'  {e:12} {ok}/{n}')
    print(f'\n結果: {out}')


if __name__ == '__main__':
    main()
