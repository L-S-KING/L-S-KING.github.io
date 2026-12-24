import catalog from './catalog.json';

const origin = 'https://l-s-king.github.io';
const add = 'INSERT INTO daily(day,item,loads,plays,seconds) VALUES(?,?,?,?,?) ON CONFLICT(day,item) DO UPDATE SET loads=loads+excluded.loads, plays=plays+excluded.plays, seconds=seconds+excluded.seconds';
const date = offset => new Date(Date.now()+28800000-offset*86400000).toISOString().slice(0,10);
const reject = status => new Response(null,{status});

export default {
  async fetch(request, {DB}) {
    const path = new URL(request.url).pathname;
    if (request.method==='GET' && path==='/summary') {
      const {results} = await DB.prepare('SELECT * FROM daily WHERE day>=? ORDER BY day,item').bind(date(29)).all();
      const days = {};
      for (const {day,item,loads,plays,seconds} of results) {
        const row = days[day] ??= {games:[]};
        if (Object.hasOwn(catalog,item)) row.games.push([catalog[item],plays,seconds]);
        else if (['home','archive','studio'].includes(item)) row[item]=[loads,plays];
      }
      return Response.json(days,{headers:{'Cache-Control':'public,max-age=60'}});
    }
    if (request.method!=='POST' || path!=='/measure') return reject(404);
    if (request.headers.get('Origin')!==origin || !request.headers.get('Content-Type')?.startsWith('text/plain')) return reject(403);
    const size = Number(request.headers.get('Content-Length'));
    if (!size || size>200) return reject(413);
    const event = await request.json().catch(()=>null);
    if (!event || !['home','archive','studio'].includes(event.page)) return reject(400);
    const {page, action, id, seconds, first} = event;
    const day = date(0);
    const write = (item,loads,plays,time)=>DB.prepare(add).bind(day,item,loads,plays,time);
    if (action==='view') await write(page,1,0,0).run();
    else if (page==='studio'||typeof id!=='string'||!Object.hasOwn(catalog,id)) return reject(400);
    else if (action==='play' && typeof first==='boolean') {
      const batch = [write(id,0,1,0)];
      if (first) batch.push(write(page,0,1,0));
      await DB.batch(batch);
    } else if (action==='time' && Number.isInteger(seconds) && seconds>0 && seconds<=300) {
      await write(id,0,0,seconds).run();
    } else return reject(400);
    return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin}});
  }
};
