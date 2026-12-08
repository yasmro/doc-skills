#!/usr/bin/env python3
"""スキルの本文を、読み込んだあとの会話でどれだけ持ち続けたかの集計。

SKILL.md は、一度読み込むと、そのセッションのあとの API の呼び出しのたびに読み直される。
~/.claude/projects の下のセッションの記録（*.jsonl。サブエージェントの記録も含む）を読み、
スキルを読み込むたびに、次のものを数える。

- 大きさ: 読み込む前と後の呼び出しで、入力のトークンがどれだけ増えたか（中央値）
- 読み込んだあとの呼び出し: 同じ記録の中で、読み込んだあとに続いた API の呼び出しの数（中央値）
- 持ち続けた量: 大きさ × 読み込んだあとの呼び出しの数（読み込んだ回ごとに足す）。ほとんどはキャッシュからの読み込み

数え方の注意:
- 読み込みは、Skill ツールの呼び出しと、利用者が打ったスラッシュコマンド（/writing など）で数える
- スラッシュコマンドで読み込んだときの大きさには、同じメッセージに貼った文も入る
- 期間は、セッションの記録のファイルの更新日時で絞る
- サブエージェントの中で読み込んだスキルは、サブエージェントの記録の中だけで数える（元の会話には残らないため）

使い方（リポジトリの直下で）:
  python3 scripts/skill-tokens.py
  python3 scripts/skill-tokens.py --days 14
  python3 scripts/skill-tokens.py --skills writing,yomiyasu,nihongo
"""
import argparse, glob, json, os, re, statistics, time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUR_SKILLS = sorted(p.name for p in (ROOT / 'skills').iterdir() if (p / 'SKILL.md').exists())
# writing の手順が呼ぶ、別に入れるスキル
CALLED_BY_WRITING = ['natural-japanese', 'yomiyasu']
COMMAND = re.compile(r'<command-name>/?([\w:-]+)</command-name>')


def context_size(u):
    return u.get('input_tokens', 0) + u.get('cache_creation_input_tokens', 0) + u.get('cache_read_input_tokens', 0)


def read_events(path, targets):
    """記録を、API の呼び出し（usage）とスキルの読み込みの並びにする。"""
    events, seen = [], set()
    with open(path, encoding='utf-8', errors='ignore') as f:
        for line in f:
            try:
                d = json.loads(line)
            except ValueError:
                continue
            kind = d.get('type')
            msg = d.get('message') or {}
            if kind == 'assistant':
                mid, usage = msg.get('id'), msg.get('usage')
                # 1つの呼び出しが、内容ごとに何行かに分かれて記録される。usage は最初の行だけ使う
                if mid and usage and mid not in seen:
                    seen.add(mid)
                    events.append(('call', usage))
                for c in msg.get('content') or []:
                    if isinstance(c, dict) and c.get('type') == 'tool_use' and c.get('name') == 'Skill':
                        name = ((c.get('input') or {}).get('skill') or '').split(':')[-1]
                        if name in targets:
                            events.append(('load', name))
            elif kind == 'user':
                content = msg.get('content')
                if isinstance(content, str):
                    text = content
                else:
                    text = ' '.join(x.get('text', '') for x in content or [] if isinstance(x, dict) and x.get('type') == 'text')
                for name in COMMAND.findall(text):
                    name = name.split(':')[-1]
                    if name in targets:
                        events.append(('load', name))
    return events


def main():
    ap = argparse.ArgumentParser(description='スキルの本文を持ち続けた量を数える')
    ap.add_argument('--days', type=int, default=7, help='さかのぼる日数（既定: 7）')
    ap.add_argument('--skills', help='数えるスキル（カンマ区切り）。既定はこのリポジトリのスキルと、writing が呼ぶ natural-japanese・yomiyasu')
    ap.add_argument('--projects', default='~/.claude/projects', help='セッションの記録のフォルダ')
    args = ap.parse_args()

    targets = args.skills.split(',') if args.skills else OUR_SKILLS + CALLED_BY_WRITING
    since = time.time() - args.days * 86400
    files = [f for f in glob.glob(os.path.join(os.path.expanduser(args.projects), '**', '*.jsonl'), recursive=True)
             if os.path.getmtime(f) >= since]

    loads = defaultdict(int)
    sizes = defaultdict(list)       # 読み込んだ回ごとの大きさ
    calls_after = defaultdict(list)  # 読み込んだ回ごとの、そのあとの呼び出しの数
    total_cache_read = 0

    for path in files:
        events = read_events(path, set(targets))
        calls = [e[1] for e in events if e[0] == 'call']
        total_cache_read += sum(u.get('cache_read_input_tokens', 0) for u in calls)
        for i, (kind, value) in enumerate(events):
            if kind != 'load':
                continue
            loads[value] += 1
            before = next((events[j][1] for j in range(i - 1, -1, -1) if events[j][0] == 'call'), None)
            after = [events[j][1] for j in range(i + 1, len(events)) if events[j][0] == 'call']
            calls_after[value].append(len(after))
            if before and after:
                grew = context_size(after[0]) - context_size(before)
                if grew > 0:
                    sizes[value].append(grew)

    print(f'期間: 直近 {args.days} 日（セッションの記録 {len(files)} ファイル）')
    print(f'キャッシュから読んだ量の合計: {total_cache_read:,}')
    print()
    header = ('スキル', '読み込み', '大きさ（中央値）', '読み込んだあとの呼び出し（中央値）', '持ち続けた量', '全体に占める割合')
    print(' | '.join(header))
    print(' | '.join('---' for _ in header))
    carried_sum = 0
    rows = []
    for name in targets:
        if not loads[name]:
            continue
        size = int(statistics.median(sizes[name])) if sizes[name] else 0
        carried = size * sum(calls_after[name])
        carried_sum += carried
        rows.append((carried, name, size))
    for carried, name, size in sorted(rows, reverse=True):
        share = carried / total_cache_read * 100 if total_cache_read else 0
        print(f'{name} | {loads[name]}回 | {size:,} | {int(statistics.median(calls_after[name]))}回 | {carried:,} | {share:.1f}%')
    if rows:
        share = carried_sum / total_cache_read * 100 if total_cache_read else 0
        print(f'合計 | | | | {carried_sum:,} | {share:.1f}%')
    else:
        print('（期間の中に、数えるスキルの読み込みはなかった）')


if __name__ == '__main__':
    main()
