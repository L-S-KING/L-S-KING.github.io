// Send counters only. No cookies, persistent IDs, referrers or URL parameters.
(() => {
 const page = document.currentScript.dataset.page;
 if (location.origin !== 'https://l-s-king.github.io' || window.top !== window.self ||
     navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
 const endpoint = 'https://portfolio-counter.portfolio-cloudflare-cli.workers.dev/measure';
 const send = data => {
   try {
     fetch(endpoint, {method:'POST', body:JSON.stringify({page,...data}), keepalive:true,
       referrerPolicy:'no-referrer', credentials:'omit', redirect:'error'}).catch(()=>{});
   } catch {}
 };
 let counted=false, converted=false, game=null, from=null, elapsed=0, tick;
 function view(){
   if(!counted && !document.hidden){
     counted=true;
     send({action:'view'});
   }
 }
 function flush(){
   if(from===null)return;
   elapsed+=performance.now()-from;
   from=null;
   const seconds=Math.min(300,Math.floor(elapsed/1000));
   if(seconds>0)send({action:'time',id:game,seconds});
   elapsed%=1000;
 }
 function resume(){
   view();
   if(!document.hidden && game && from===null){
     if(!tick){
       send({action:'play',id:game,first:!converted});
       converted=true;
       tick=setInterval(()=>{flush();resume()},30000);
     }
     from=performance.now();
   }
 }
 document.addEventListener('visibilitychange',()=>document.hidden?flush():resume());
 window.addEventListener('pagehide',flush);
 window.addEventListener('pageshow',resume);
 view();
 if(page==='studio')return;
 function stop(){
   clearInterval(tick);
   tick=null;
   flush();
   game=null;
   elapsed=0;
 }
 window.portfolioMeter={
   stop,
   start(id){
     stop();
     if (!id)return;
     game=String(id);
     resume();
   }
 };
})();
