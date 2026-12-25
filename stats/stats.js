'use strict';
const el = id => document.getElementById(id);
let key='';
const cacheKey = 'portfolio-daily-totals-v1';
const dayMs = 86400000;
const beijing = ms => new Date(ms + 8 * 3600000).toISOString();
const short = date => date.slice(5).replace('-', '/');
const number = n => n == null ? '—' : n.toLocaleString('zh-CN');
let span = 7, report, rows = [], failed = false, expanded = false;
const node = (tag,text='') => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
function duration(seconds) {
  if (seconds == null) return '—';
  if (seconds>0&&seconds<1) return '<1秒';
  const t=Math.round(seconds);
  if(t<60)return t+'秒';
  if(t<3600)return Math.floor(t/60)+'分'+t%60+'秒';
  return Math.floor(t/3600)+'时'+Math.floor(t%3600/60)+'分';
}
function counts(key) {
  const out = new Map();
  for(const day of rows)for(const [label,n] of Object.entries(day[key]||{})){
    out.set(label,(out.get(label)||0)+n);
  }
  return out;
}
function bars(id,series) {
  const box=el(id);
  box.replaceChildren();
  const total=series.reduce((n,[,v])=>n+v,0);
  if(!series.length)box.append(node('p','暂无可显示的记录'));
  for(const [name,value] of series) {
    const row=node('div'),track=node('div'),bar=node('div');
    row.className='barrow';
    track.className='track';
    const pct=total?100*value/total:0;
    bar.style.width=pct+'%';
    track.append(bar);
    row.append(node('span',name),track,node('small',number(value)+' 次 · '+pct.toFixed(1)+'%'));
    box.append(row);
  }
}
function audience() {
  const samples=rows.reduce((n,d)=>n+(d.samples||0),0);
  const ms=rows.reduce((n,d)=>n+(d.samples||0)*(d.loadMs||0),0);
  el('speed').textContent=samples?(ms/samples/1000).toFixed(2)+' 秒':'—';
  const hour=counts('datetimeHour'), peak=Math.max(1,...hour.values());
  el('hours').replaceChildren();
  for(let i=0;i<24;i++){
    const h=String(i).padStart(2,'0'),n=hour.get(h)||0;
    const box=node('div'),label=node('b',n?number(n):'—');
    label.style.backgroundColor='rgba(55,120,250,'+(.055+.82*n/peak)+')';
    if(n/peak>.55)label.style.color='white';
    box.append(label,node('span',h+'时'));
    el('hours').append(box);
  }
  const device={desktop:'电脑',mobile:'手机',tablet:'平板'};
  const countries=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['zh-CN'],{type:'region'}):null;
  for(const key of ['countryName','deviceType','userAgentBrowser','userAgentOs','refererHost']){
    const entries=[...counts(key)].sort((a,b)=>b[1]-a[1]).map(([name,n])=>{
      if(key==='countryName'&&countries&&/^[A-Z]{2}$/.test(name))name=countries.of(name);
      if(key==='deviceType')name=device[name.toLowerCase()]||name;
      return [name,n];
    });
    if(entries.length>8)entries.push(['其他',entries.splice(7).reduce((n,x)=>n+x[1],0)]);
    bars(key,entries);
  }
}
function performanceReport(dates) {
  const available=!!report.playUpdated;
  const section={home:0,archive:0,studio:0},games=new Map();
  let starts=0,time=0,converted=0;
  for(const date of dates){
    const d=report.play?.[date];
    if(!d)continue;
    for(const key of Object.keys(section)){
      section[key]+=d[key]?.[0]||0;
      converted+=d[key]?.[1]||0;
    }
    for(const [name,count,seconds] of d.games){
      const row=games.get(name)||{name,count:0,time:0};
      row.count+=count;
      row.time+=seconds;
      games.set(name,row);
      starts+=count;
      time+=seconds;
    }
  }
  const loads=section.home+section.archive;
  el('playStatus').textContent=available?'自 2026-12-24 接入 · 更新于 '+beijing(Date.parse(report.playUpdated)).slice(5,16).replace('T',' '):'等待首次同步';
  el('starts').textContent=available?number(starts):'—';
  el('avg').textContent=duration(starts?time/starts:null);
  el('duration').textContent=duration(available?time:null);
  el('rate').textContent=loads&&converted<=loads?(100*converted/loads).toFixed(1)+'%':'—';
  el('ratio').textContent=loads?converted+' / '+loads+' 次列表访问产生试玩':'尚无列表访问记录';
  bars('sections',available?[['精选首页',section.home],['历年作品展',section.archive],['方块工坊',section.studio]]:[]);
  const list=[...games.values()].filter(g=>g.count).sort((a,b)=>b.count-a.count||b.time-a.time);
  el('ranking').replaceChildren();
  for(const [i,g] of list.slice(0,expanded?list.length:10).entries()){
    const tr=node('tr');
    for(const text of [(i+1)+'. '+g.name,number(g.count),duration(g.time/g.count),duration(g.time)])
      tr.append(node('td',text));
    el('ranking').append(tr);
  }
  el('expand').hidden=list.length<=10;
  el('expand').textContent=expanded?'收起':'展开全部 '+list.length+' 款';
  el('emptyGames').textContent=list.length?'':available?'所选时段暂无试玩记录。':'尚未收到试玩汇总。';
}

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
  el('status').textContent = (failed ? '暂时无法更新，显示上次结果' : stale ? '同步延迟' : '最近同步') + ' · ' + time + ' 北京时间';
  const days = new Map(report.days.map(d => [d.date,d]));
  const dates = Array.from({length:span}, (_,i) => beijing(now - dayMs*(span-1-i)).slice(0,10));
  rows = dates.map(date => days.get(date)).filter(Boolean);
  el('yesterday').textContent=number(days.get(dates.at(-2))?.visits);
  el('allVisits').textContent=number(report.cumulative);
  audience();
  performanceReport(dates);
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

function lock(){
  key='';
  report=null;
  el('dashboard').hidden=true;
  el('key').value='';
  location.reload();
}
async function refresh(){
  if(!key || el('refresh').disabled)return;
  el('submit').disabled=el('refresh').disabled=true;
  el('feedback').textContent='正在验证…';
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),18000);
  let error='浏览器未能连接统计服务。可切换网络或使用下方 GitHub 备用报表。';
  try{
    const res=await fetch('https://portfolio-counter.portfolio-cloudflare-cli.workers.dev/report',{
      headers:{Authorization:'Bearer '+key},signal:controller.signal,
      cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(res.status===401){
      if(report)return lock();
      key='';
      el('feedback').textContent='密钥无效，请重新复制。';
      return;
    }
    if(!res.ok){
      error='统计服务返回 HTTP '+res.status+'，请使用下方备用报表。';
      throw Error();
    }
    error='服务返回的报表格式异常，请尝试备用报表。';
    const doc=validate(await res.json());
    if(!key)return;
    const previous=report;
    report=doc;
    failed=false;
    error='浏览器未能显示报表，请更新浏览器或使用备用报表。';
    try{render()}catch(e){report=previous;throw e}
    el('unlock').hidden=true;
    el('dashboard').hidden=false;
  }catch{
    failed=true;
    if(report){
      el('status').className='warn';
      el('status').textContent='刷新失败，仍显示上次结果 · '+beijing(Date.parse(report.updated)).slice(0,16).replace('T',' ');
    }else{
      key='';
      el('feedback').textContent=controller.signal.aborted?'连接统计服务超时，请使用下方备用报表。':error;
      el('backup').open=true;
    }
  }finally{
    clearTimeout(timer);
    el('submit').disabled=el('refresh').disabled=false;
  }
}
el('lock').onclick=lock;
el('login').onsubmit=e=>{
  e.preventDefault();
  key=el('key').value.replace(/[\s\u200B-\u200D\uFEFF]/g,'');
  if(!/^[A-Za-z0-9_-]{43}$/.test(key)){
    key='';
    el('key').value='';
    el('feedback').textContent='密钥格式不对。请打开 dashboard-key.txt，复制文件内整行 43 个字符，不要复制网址或文件名。';
    return;
  }
  el('key').value='';
  refresh();
};
window.addEventListener('pagehide',()=>{
  key='';
  el('key').value='';
  el('dashboard').hidden=true;
});
window.addEventListener('pageshow',e=>{if(e.persisted)lock()});
const ranges = document.querySelectorAll('[data-days]');
el('expand').onclick=()=>{expanded=!expanded;render()};
for (const btn of ranges) btn.onclick = () => {
  expanded=false;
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
try{localStorage.removeItem(cacheKey)}catch{}
setInterval(()=>{if(key && !document.hidden)refresh()},15*60000);
