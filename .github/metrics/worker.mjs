import catalog from './catalog.json';

const origin = 'https://l-s-king.github.io';
const add = 'INSERT INTO daily(day,item,loads,plays,seconds) VALUES(?,?,?,?,?) ON CONFLICT(day,item) DO UPDATE SET loads=loads+excluded.loads, plays=plays+excluded.plays, seconds=seconds+excluded.seconds';
const date = offset => new Date(Date.now()+28800000-offset*86400000).toISOString().slice(0,10);
const reject = status => new Response(null,{status});

export default {
  async scheduled(controller,{DB}){
    const cutoff=date(29);
    await DB.prepare('DELETE FROM daily WHERE day<?').bind(cutoff).run();
    const payload=await DB.prepare('SELECT payload FROM reports WHERE id=1').first('payload');
    if(!payload)return;
    const doc=JSON.parse(payload);
    for(const day of doc.days){
      if(day.date<cutoff)doc.beforeWindow=(doc.beforeWindow||0)+day.visits;
    }
    doc.days=doc.days.filter(d=>d.date>=cutoff);
    for(const day in doc.play)if(day<cutoff)delete doc.play[day];
    // Avoid overwriting an hourly refresh that finished during cleanup.
    await DB.prepare('UPDATE reports SET payload=? WHERE id=1 AND payload=?')
      .bind(JSON.stringify(doc),payload).run();
  },
  async fetch(request, {DB,READER,SYNC}) {
    const path = new URL(request.url).pathname;
    if (path==='/report' || path==='/summary') {
      const headers={'Cache-Control':'private, no-store','Access-Control-Allow-Origin':origin,
        'Access-Control-Allow-Methods':'GET','Access-Control-Allow-Headers':'Authorization'};
      if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
      const auth=request.headers.get('Authorization');
      const sync=SYNC && auth==='Bearer '+SYNC;
      const read=READER && auth==='Bearer '+READER;
      if(!sync && !(read && path==='/report' && request.method==='GET'))
        return new Response(null,{status:401,headers});
      if(path==='/report'){
        if(request.method==='GET'){
          const data=await DB.prepare('SELECT payload FROM reports WHERE id=1').first('payload');
          const doc=data?JSON.parse(data):{days:[]};
          if(!sync){
            doc.days=doc.days.filter(d=>d.date>=date(29));
            for(const day in doc.play)if(day<date(29))delete doc.play[day];
          }
          return Response.json(doc,{headers});
        }
        if(request.method!=='PUT' || !sync)return reject(405);
        const doc=await request.json();
        if(!Array.isArray(doc.days)||!doc.days.length||doc.days.length>30||doc.days.some(d=>d.date<date(29)))return reject(400);
        await DB.prepare('INSERT OR REPLACE INTO reports(id,payload) VALUES(1,?)').bind(JSON.stringify(doc)).run();
        return new Response(null,{status:204,headers});
      }
      if(request.method!=='GET')return reject(405);
      const {results} = await DB.prepare('SELECT * FROM daily WHERE day>=? ORDER BY day,item').bind(date(29)).all();
      const days = {};
      for (const {day,item,loads,plays,seconds} of results) {
        const row = days[day] ??= {games:[]};
        if (Object.hasOwn(catalog,item)) row.games.push([catalog[item],plays,seconds]);
        else if (['home','archive','studio'].includes(item)) row[item]=[loads,plays];
      }
      return Response.json(days,{headers});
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
