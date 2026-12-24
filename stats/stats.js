'use strict';
const el = id => document.getElementById(id);
const repo = 'L-S-KING/L-S-KING.github.io';
const cacheKey = 'portfolio-daily-totals-v1';
const dayMs = 86400000;
const beijing = ms => new Date(ms + 8 * 3600000).toISOString();
const short = date => date.slice(5).replace('-', '/');
const number = n => n == null ? '—' : n.toLocaleString('zh-CN');
let span = 7, report, rows = [], failed = false;

function validate(data) {
  if (!Number.isFinite(Date.parse(data?.updated)) || !Array.isArray(data.days) ||
      !data.days.length || data.days.length > 30 ||
      !data.days.every(d => /^\d{4}-\d\d-\d\d$/.test(d.date) &&
        [d.views,d.visits].every(n => Number.isSafeInteger(n) && n >= 0))) {
    throw Error('Invalid summary');
  }
  return data;
}

function render() {
  if (!report) return;
  const now = Date.now();
  const today = beijing(now).slice(0,10);
  const stamp = Date.parse(report.updated);
  const time = beijing(stamp).slice(0,16).replace('T',' ');
  const stale = now - stamp > 3 * 3600000;
  el('status').className = failed || stale ? 'warn' : '';
  el('status').textContent = (failed ? '暂时无法更新，显示缓存' : stale ? '同步延迟' : '最近同步') + ' · ' + time + ' 北京时间';
  const days = new Map(report.days.map(d => [d.date,d]));
  const dates = Array.from({length:span}, (_,i) => beijing(now - dayMs*(span-1-i)).slice(0,10));
  rows = dates.map(date => days.get(date)).filter(Boolean);
  const sum = key => rows.length ? rows.reduce((n,d) => n+d[key],0) : null;
  el('visits').textContent = number(days.get(today)?.visits);
  el('views').textContent = number(days.get(today)?.views);
  el('totalVisits').textContent = number(sum('visits'));
  el('totalViews').textContent = number(sum('views'));
  el('visitLabel').textContent = '近 '+span+' 天访问次数';
  el('viewLabel').textContent = '近 '+span+' 天浏览量';
  el('coverage').textContent = '已有 '+rows.length+' 天记录';
  el('period').textContent = short(dates[0])+' – '+short(today);
  const chart = el('chart');
  chart.classList.toggle('month',span===30);
  chart.replaceChildren();
  el('rows').replaceChildren();
  const peak = Math.max(1,...rows.flatMap(d=>[d.visits,d.views]));
  const note = rows.length<span ? '横线表示尚无统计记录，不计入合计。' : '选择日期查看当天数据。';
  el('note').textContent = note;
  for (const date of dates) {
    const d = days.get(date);
    const cell = document.createElement('div');
    cell.className = d ? 'day' : 'day blank';
    const tick = document.createElement('time');
    tick.dateTime = date;
    tick.textContent = date===today ? '今天' : span===30 ? date.slice(-2) : short(date);
    cell.append(tick);
    if (d) {
      cell.tabIndex = 0;
      const info = date+'　访问 '+number(d.visits)+' 次　浏览 '+number(d.views)+' 次';
      cell.setAttribute('aria-label',info);
      cell.onfocus = cell.onmouseenter = cell.onclick = () => el('note').textContent = info;
      cell.onmouseleave = cell.onblur = () => el('note').textContent = note;
      for (const n of [d.visits,d.views]) {
        const bar = document.createElement('i');
        bar.style.height = n/peak*82+'%';
        const label = document.createElement('label');
        label.textContent = number(n);
        bar.append(label);
        cell.append(bar);
      }
      const tr = document.createElement('tr');
      for (const text of [date, number(d.visits), number(d.views)]) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.append(td);
      }
      el('rows').prepend(tr);
    }
    chart.append(cell);
  }
  el('scroll').scrollLeft = chart.scrollWidth;
  el('csv').disabled = !rows.length;
}

async function download(url) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),8000);
  try {
    const res = await fetch(url,{signal:controller.signal,cache:'no-store',credentials:'omit'});
    if (!res.ok) throw Error('Unavailable');
    const data = await res.json();
    return validate(data.encoding==='base64' ? JSON.parse(atob(data.content)) : data);
  } finally {
    clearTimeout(timer);
  }
}

async function refresh() {
  if (el('refresh').disabled) return;
  el('refresh').disabled = true;
  el('status').textContent = '正在读取最新汇总…';
  try {
    const next = await download('https://raw.githubusercontent.com/'+repo+'/stats-data/daily.json')
      .catch(()=>download('https://api.github.com/repos/'+repo+'/contents/daily.json?ref=stats-data'));
    if (!report || next.updated >= report.updated) report = next;
    failed = false;
    try { localStorage.setItem(cacheKey, JSON.stringify(report)); } catch {}
  } catch {
    failed = true;
    el('status').textContent = '暂时无法读取汇总，请稍后刷新。';
    el('status').className = 'warn';
  } finally {
    el('refresh').disabled = false;
    render();
  }
}
const ranges = document.querySelectorAll('[data-days]');
for (const btn of ranges) btn.onclick = () => {
  span = Number(btn.dataset.days);
  for (const other of ranges) other.setAttribute('aria-pressed', String(other===btn));
  render();
};
el('csv').onclick = () => {
  const lines = ['日期（北京时间）,访问次数,浏览量',...rows.map(d=>[d.date,d.visits,d.views].join(','))];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));
  link.download = '作品集访问统计-'+rows[0].date+'-'+rows.at(-1).date+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),3000);
};
el('refresh').onclick = refresh;
try { report = validate(JSON.parse(localStorage.getItem(cacheKey))); render(); } catch {}
refresh();
setInterval(()=>{ if (!document.hidden) refresh(); }, 15*60000);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) render();});
