// A shared shell for the portfolio and archive. Each page keeps its own iframe permissions.
function createViewer(dialog,describe,icon){
 const tools=dialog.querySelector('.tools');
 const title=tools.querySelector('b'),open=tools.querySelector('a');
 const close=tools.querySelector('#close'),full=tools.querySelector('#full');
 const stage=document.createElement('div');
 stage.className='playStage';
 stage.innerHTML='<div class="launchCover" hidden><img alt=""><div role="status"></div><span></span><p></p></div>';
 dialog.append(stage);
 const cover=stage.firstChild,poster=cover.querySelector('img'),status=cover.querySelector('div'),hint=cover.querySelector('p');
 const step=document.createElement('div');
 step.className='playStep';
 step.innerHTML='<button title="上一款" aria-label="上一款试玩">'+icon('prev')+'</button><span></span><button title="下一款" aria-label="下一款试玩">'+icon('next')+'</button>';
 title.after(step);
 const counter=step.querySelector('span');
 for(const b of tools.querySelectorAll('[title]'))if(!b.hasAttribute('aria-label'))b.setAttribute('aria-label',b.title);
 let queue=[],index=0,frame,slow;
 function release(){
  window.portfolioMeter?.stop();
  clearTimeout(slow);
  if(frame){frame.onload=frame.onerror=null;frame.remove();frame=null}
 }
 function load(){
  release();
  const item=describe(queue[index]);
  title.title=title.textContent=item.title;
  open.href=item.url;
  counter.textContent=(index+1)+' / '+queue.length;
  step.hidden=queue.length<2;
  poster.hidden=false;
  poster.onerror=()=>poster.hidden=true;
  poster.src=item.image;
  status.textContent='正在加载试玩';
  hint.textContent=item.title;
  cover.hidden=false;
  const current=document.createElement('iframe');
  frame=current;
  current.title=item.title;
  if(item.sandbox)current.setAttribute('sandbox',item.sandbox);
  current.allow=item.allow;
  current.onload=()=>{
   if(frame!==current)return;
   clearTimeout(slow);
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(frame===current&&dialog.open&&!cover.hidden){
     cover.hidden=true;
     window.portfolioMeter?.start(item.metricId);
    }
   }));
  };
  function delay(message){
   if(frame!==current)return;
   status.textContent=message;
   hint.textContent='可点击顶部的重新开始，或在新窗口打开。';
  }
  current.onerror=()=>{clearTimeout(slow);delay('暂时无法加载')};
  slow=setTimeout(()=>delay('加载时间较长'),10000);
  current.src=item.url;
  if(!dialog.open)dialog.showModal();
  stage.prepend(current);
 }
 function move(delta){
  if(queue.length<2)return;
  index=(index+delta+queue.length)%queue.length;
  load();
 }
 step.firstChild.onclick=()=>move(-1);
 step.lastChild.onclick=()=>move(1);
 tools.querySelector('#reload').onclick=load;
 close.onclick=()=>dialog.close();
 full.hidden=!document.fullscreenEnabled;
 full.onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await document.documentElement.requestFullscreen();
  }catch{full.hidden=true}
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  release();queue=[];poster.removeAttribute('src');cover.hidden=true;
  if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
 };
 return (item,list)=>{
  queue=list.includes(item)?list.slice():[item];
  index=queue.indexOf(item);
  load();
 };
}

// Keep the first row ready and avoid downloading distant rows on slow links.
let coverObserver;
function queueCovers(grid){
 coverObserver?.disconnect();
 const load=img=>{
  if(!img.dataset.cover)return;
  img.src=img.dataset.cover;
  delete img.dataset.cover;
 };
 if('IntersectionObserver' in window){
  coverObserver??=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
    if(!isIntersecting||!target.isConnected)continue;
    coverObserver.unobserve(target);
    load(target);
   }
  },{rootMargin:'320px 0px'});
 }
 grid.querySelectorAll('img[data-cover]').forEach((img,index)=>{
  if(index<4)load(img);
  else if(coverObserver)coverObserver.observe(img);
  else {img.loading='lazy';load(img)}
 });
}
