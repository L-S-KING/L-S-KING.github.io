"""Sync private Cloudflare Web Analytics counts, never raw visitor events."""
import json
import os
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from urllib.request import Request, urlopen

LOCAL = timezone(timedelta(hours=8))
START = date(2026, 12, 24)
DAY = timedelta(days=1)
DATA = "https://portfolio-counter.portfolio-cloudflare-cli.workers.dev"

def api(url, token, payload=None, method=None):
    if not token:
        raise ValueError("Missing API credential")
    req = Request(url, data=json.dumps(payload).encode() if payload else None,
                  method=method, headers={"User-Agent": "Portfolio-Stats",
                  "Content-Type": "application/json", "Authorization": "Bearer " + token})
    with urlopen(req, timeout=25) as res:
        return None if res.status == 204 else json.load(res)


def utc(time):
    return time.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def source(host):
    host = (host or "").lower().strip(".")
    if not host:
        return "直接打开或来源未知"
    if host == "l-s-king.github.io":
        return "站内跳转"
    for suffix, label in {"github.com":"GitHub", "baidu.com":"百度", "google.com":"Google",
                          "bing.com":"Bing", "zhipin.com":"BOSS 直聘", "liepin.com":"猎聘",
                          "linkedin.com":"LinkedIn", "weixin.qq.com":"微信"}.items():
        if host == suffix or host.endswith("." + suffix):
            return label
    return "其他外部网站"


def totals(day, now):
    account, site = os.environ["CF_ACCOUNT"], os.environ["CF_SITE"]
    if not all(re.fullmatch("[a-f0-9]{32}", value) for value in (account, site)):
        raise ValueError("Missing Cloudflare account or site")
    start = datetime.combine(day, datetime.min.time(), tzinfo=LOCAL)
    end = min(start + DAY, now)
    where = f'''{{
        siteTag: "{site}", bot: 0, requestHost: "l-s-king.github.io",
        datetime_geq: "{utc(start)}", datetime_lt: "{utc(end)}"
      }}'''

    def query(fields):
        body = 'query {viewer {accounts(filter:{accountTag:"'+account+'"}) {'+fields+'}}}'
        result = api("https://api.cloudflare.com/client/v4/graphql", os.environ["CF_TOKEN"],
                     {"query": body})
        if result.get("errors"):
            msg = result["errors"][0]["message"]
            raise RuntimeError(re.sub(r"[0-9a-f]{32}", "[id]", msg)[:250])
        return result["data"]["viewer"]["accounts"][0]

    page = "rumPageloadEventsAdaptiveGroups"
    rows = query(f't:{page}(limit:1,filter:{where}){{count sum{{visits}}}}')["t"]
    row = dict(date=day.isoformat(), visits=rows[0]["sum"]["visits"] if rows else 0,
               views=rows[0]["count"] if rows else 0)
    if not row["views"]:
        return row
    # Aggregate dimensions separately. Never publish combinations or raw referrers.
    dims = ["datetimeHour","countryName","deviceType","userAgentBrowser","userAgentOs","refererHost"]
    for fields in ((dims[:3],dims[3:]) if row["visits"] >= 5 else ()):
        result = query(" ".join(f'{key}:{page}(limit:500,filter:{where}){{count dimensions{{{key}}}}}'
                                for key in fields))
        for key in fields:
            counts = Counter()
            for group in result[key]:
                label = group["dimensions"][key] or "未知"
                if key == "datetimeHour":
                    label = datetime.fromisoformat(label.replace("Z","+00:00")).astimezone(LOCAL).strftime("%H")
                elif key == "refererHost":
                    label = source(group["dimensions"][key])
                counts[label[:48]] += group["count"]
            row[key] = {k: v for k, v in counts.items() if v >= 5}
    perf = query(f'p:rumPerformanceEventsAdaptiveGroups(limit:1,filter:{where}){{count avg{{pageLoadTime}}}}')["p"]
    if perf and perf[0]["avg"]["pageLoadTime"] is not None:
        # RUM returns microseconds. The dashboard uses milliseconds.
        row["loadMs"] = round(perf[0]["avg"]["pageLoadTime"] / 1000, 1)
        row["samples"] = perf[0]["count"]
    return row


def build(days, now):
    today = now.date()
    first = max(START, today - 29 * DAY)
    records = {row["date"]: row for row in days}
    output = []
    day = first
    while day <= today:
        key = day.isoformat()
        row = records.get(key)
        if day >= today - DAY or not row:
            row = totals(day, now)
        if not all(type(n) is int and n >= 0 for n in (row["visits"], row["views"])):
            raise ValueError("Invalid daily counts")
        output.append(row)
        day += DAY
    if not output:
        raise ValueError("Clock predates analytics installation")
    return dict(updated=utc(now), days=output[-30:], cumulative=sum(r["visits"] for r in output))


def public_report(doc):
    # Only allow listed aggregates. No raw game IDs, referral URLs, or private fields.
    out = {k: doc[k] for k in ('updated', 'cumulative', 'playUpdated')}
    out.update(days=[], play={})
    for day in doc['days']:
        row = {k: day[k] for k in ('date','visits','views')}
        if day['visits'] >= 5:
            for k in ('countryName','datetimeHour','userAgentBrowser','userAgentOs','refererHost','deviceType'):
                row[k] = {label: n for label,n in day.get(k,{}).items() if n >= 5}
            if day.get('samples',0) >= 5:
                row.update(samples=day['samples'], loadMs=day['loadMs'])
        out['days'].append(row)
        d = doc['play'].get(day['date'])
        if not d:
            continue
        entry = {k: d[k][:2] for k in ('home','archive','studio') if k in d}
        games = Counter()
        durations = Counter()
        for title,starts,seconds in d.get('games',[]):
            games[title] += starts
            durations[title] += seconds
        entry['starts'] = sum(games.values())
        entry['seconds'] = sum(durations.values())
        entry['games'] = [[t,n,durations[t]] for t,n in games.items() if n >= 5]
        out['play'][day['date']] = entry
    return out


def publish(doc):
    from urllib.error import HTTPError
    token = os.environ['GH_TOKEN']
    root = 'https://api.github.com/repos/L-S-KING/L-S-KING.github.io/git/'
    data = json.dumps(public_report(doc), ensure_ascii=False, separators=(',',':'))
    tree = api(root+'trees', token, {'tree':[
        {'path':'report.json','mode':'100644','type':'blob','content':data}]})
    # Independent snapshots keep main untouched and avoid a growing branch history.
    commit = api(root+'commits', token, {'message':'Refresh public totals','tree':tree['sha'],'parents':[]})
    ref = 'refs/heads/public-stats'
    try:
        api(root+'ref/heads/public-stats',token)
    except HTTPError as e:
        if e.code != 404:
            raise
        api(root+'refs',token,{'ref':ref,'sha':commit['sha']})
    else:
        api(root+ref,token,{'sha':commit['sha'],'force':True},'PATCH')


if __name__ == "__main__":
    token = os.environ["PORTFOLIO_SYNC_KEY"]
    prior = api(DATA + "/report", token)
    doc = build(prior["days"], datetime.now(LOCAL))
    doc["cumulative"] += prior.get("beforeWindow", 0) + sum(
        r["visits"] for r in prior["days"] if r["date"] < doc["days"][0]["date"])
    doc["beforeWindow"] = doc["cumulative"] - sum(r["visits"] for r in doc["days"])
    doc["play"] = api(DATA + "/summary", token)
    doc["playUpdated"] = doc["updated"]
    api(DATA + "/report", token, doc, "PUT")
    publish(doc)
    print("Refreshed private report and public totals.")
