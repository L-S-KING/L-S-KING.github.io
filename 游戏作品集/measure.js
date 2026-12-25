// Send counters only. No cookies, persistent IDs, referrers or URL parameters.
(() => {
 const page = document.currentScript.dataset.page;
 if (location.origin !== 'https://l-s-king.github.io' || window.top !== window.self ||
     navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
 const token=document.currentScript.dataset.token;
 const pref='portfolio-stats-choice-v1';
 const box=document.createElement('aside');
 box.setAttribute('aria-label','访问统计设置');
 const shadow=box.attachShadow({mode:'open'});
 shadow.innerHTML=`<style>
 :host{position:fixed;bottom:10px;right:12px;z-index:9999;font:13px/1.6 system-ui,sans-serif;color:#203858;text-align:left}
 section{box-sizing:border-box;width:min(368px,calc(100vw - 24px));background:white;padding:16px;border-radius:16px;border:1px solid #dae3ef;box-shadow:0 6px 26px #12244021}
 p{margin:6px 0 12px}div{display:flex;gap:10px}
 button{cursor:pointer;border-radius:9px;background:#edf3fe;color:#174997;font:inherit;padding:7px 14px;border:0;flex:1}
 #settings{background:#edf3fe;color:#445877;padding:4px 10px;font-size:12px}
 </style><button id="settings" hidden>统计设置</button>
 <section><strong>是否允许访问统计？</strong>
 <p>作品集作者使用 Cloudflare 汇总浏览量、来源、国家或地区、设备、加载速度和试玩次数及时长，用于改进作品。近 30 天汇总和累计访问量公开展示，小样本访客分类会隐藏。拒绝不影响试玩。选择保存在此浏览器，可随时更改。</p>
 <div><button id="no">拒绝</button><button id="yes">允许</button></div></section>`;
 document.body.append(box);
 const panel=shadow.querySelector('section'),settings=shadow.querySelector('#settings');
 const toggle=open=>{panel.hidden=!open;settings.hidden=open};
 const choice=()=>{try{return localStorage.getItem(pref)}catch{return null}};
 let enabled=false;
 function choose(ok){
   try{localStorage.setItem(pref,ok?'yes':'no')}catch{}
   toggle(false);
   if(!ok && enabled)location.reload();
   if(ok && !enabled)enable();
 }
 settings.onclick=()=>toggle(true);
 shadow.querySelector('#no').onclick=()=>choose(false);
 shadow.querySelector('#yes').onclick=()=>choose(true);
 const saved=choice();
 toggle(!saved);
 window.addEventListener('storage',e=>{
   if(enabled && (e.key===pref||e.key===null) && choice()!=='yes')location.reload();
 });
 if(saved==='yes')enable();
 function enable(){
 enabled=true;
 if(page==='home' && token){
   const script=document.createElement('script');
   script.src='https://static.cloudflareinsights.com/beacon.min.js';
   script.dataset.cfBeacon=JSON.stringify({token});
   document.head.append(script);
 }
 const endpoint = 'https://portfolio-counter.portfolio-cloudflare-cli.workers.dev/measure';
 const send = data => {
   if(choice()==='no')return;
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
 }
})();
