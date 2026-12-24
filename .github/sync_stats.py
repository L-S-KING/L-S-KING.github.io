"""Publish daily Cloudflare Web Analytics counts, never raw visitor events."""
import base64
import json
import os
import re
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


def totals(day, now):
    account, site = os.environ["CF_ACCOUNT"], os.environ["CF_SITE"]
    if not all(re.fullmatch("[a-f0-9]{32}", value) for value in (account, site)):
        raise ValueError("Missing Cloudflare account or site")
    start = datetime.combine(day, datetime.min.time(), tzinfo=LOCAL)
    end = min(start + DAY, now)
    query = f'''
    query {{ viewer {{ accounts(filter: {{accountTag: "{account}"}}) {{
      rumPageloadEventsAdaptiveGroups(limit: 1, filter: {{
        siteTag: "{site}", bot: 0, requestHost: "l-s-king.github.io",
        datetime_geq: "{utc(start)}", datetime_lt: "{utc(end)}"
      }}) {{ count sum {{ visits }} }}
    }} }} }}'''
    result = api("https://api.cloudflare.com/client/v4/graphql", os.environ["CF_TOKEN"],
                 {"query": query})
    if result.get("errors"):
        msg = result["errors"][0]["message"]
        raise RuntimeError(re.sub(r"[0-9a-f]{32}", "[id]", msg)[:250])
    rows = result["data"]["viewer"]["accounts"][0]["rumPageloadEventsAdaptiveGroups"]
    if rows == []:
        return 0, 0
    return rows[0]["sum"]["visits"], rows[0]["count"]


def build(days, now):
    today = now.date()
    first = max(START, today - 29 * DAY)
    records = {row["date"]: row for row in days}
    output = []
    day = first
    while day <= today:
        key = day.isoformat()
        if key not in records or day >= today - DAY:
            visits, views = totals(day, now)
        else:
            visits, views = records[key]["visits"], records[key]["views"]
        if not all(type(n) is int and n >= 0 for n in (visits, views)):
            raise ValueError("Invalid daily counts")
        output.append(dict(date=key, visits=visits, views=views))
        day += DAY
    if not output:
        raise ValueError("Clock predates analytics installation")
    return dict(updated=utc(now), days=output)


if __name__ == "__main__":
    token = os.environ["GH_TOKEN"]
    prev = api(DATA + "?ref=stats-data", token)
    days = json.loads(base64.b64decode(prev["content"]))["days"]
    doc = build(days, datetime.now(LOCAL))
    content = base64.b64encode((json.dumps(doc, indent=2) + "\n").encode()).decode()
    api(DATA, token, dict(branch="stats-data", message="Refresh daily totals",
                           content=content, sha=prev["sha"]), "PUT")
    print("Published", len(doc["days"]), "daily totals.")
