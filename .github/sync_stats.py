"""Publish daily Cloudflare Web Analytics counts, never raw visitor events."""
import base64
import json
import os
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from urllib.request import Request, urlopen

LOCAL = timezone(timedelta(hours=8))
START = date(2026, 12, 24)
DAY = timedelta(days=1)
DATA = "https://api.github.com/repos/L-S-KING/L-S-KING.github.io/contents/daily.json"


def api(url, token, payload=None, method=None):
    if not token:
        raise ValueError("Missing API credential")
    req = Request(url, data=json.dumps(payload).encode() if payload else None,
                  method=method, headers={"User-Agent": "Portfolio-Stats",
                  "Content-Type": "application/json", "Authorization": "Bearer " + token})
    with urlopen(req, timeout=25) as res:
        return json.load(res)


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
    for fields in (dims[:3],dims[3:]):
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
            row[key] = dict(counts)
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


if __name__ == "__main__":
    token = os.environ["GH_TOKEN"]
    prev = api(DATA + "?ref=stats-data", token)
    prior = json.loads(base64.b64decode(prev["content"]))
    doc = build(prior["days"], datetime.now(LOCAL))
    doc["cumulative"] += prior.get("beforeWindow", 0) + sum(
        r["visits"] for r in prior["days"] if r["date"] < doc["days"][0]["date"])
    doc["beforeWindow"] = doc["cumulative"] - sum(r["visits"] for r in doc["days"])
    try:
        req = Request('https://portfolio-counter.portfolio-cloudflare-cli.workers.dev/summary',
                      headers={"User-Agent":"Portfolio-Stats"})
        with urlopen(req, timeout=12) as res:
            summary = json.load(res)
        if not isinstance(summary, dict):
            raise ValueError("Invalid play data")
        doc["play"] = summary
        doc["playUpdated"] = doc["updated"]
    except (OSError, ValueError) as exc:
        print("::warning::Could not refresh game totals", type(exc).__name__, getattr(exc, "code", ""))
        for key in ("play","playUpdated"):
            if key in prior:
                doc[key] = prior[key]
    content = base64.b64encode((json.dumps(doc, indent=2) + "\n").encode()).decode()
    api(DATA, token, dict(branch="stats-data", message="Refresh daily totals",
                           content=content, sha=prev["sha"]), "PUT")
    print("Published", len(doc["days"]), "daily totals.")
