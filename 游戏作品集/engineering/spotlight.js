// Public walkthroughs use illustrative inputs. No project data or runtime connection is required.
const spotlight = [
 {
  id:1411, title:'猎人目标分配', short:'多名猎人怎样分头追击，又不反复换目标？',
  area:'AI 行为', role:'猎人的目标选择与追踪切换',
  problem:'只追最近的猎物，几名猎人容易挤向同一个目标。两只动物交错跑动时，距离排名又会不断变化，猎人可能来回转身。',
  solution:'选择目标时，同时考虑距离和已有追击人数，统计时排除猎人自己。当前目标仍然有效时，只有新目标的优势超过切换阈值，猎人才会改追。',
  hint:'观察多个猎人出发时的追击方向。',
  control:'与猎物 B 的距离', min:1,max:9,step:0.5,value:3,
  toggle:['无人追击 B','已有队友追击 B'],
  draw(x,t){
   const change=!t && x+1.5<6;
   return [x+' 单位',change?'改追 B':'继续追 A',t?'B 已有人追，优先分散。':change?'距离优势超过 1.5，满足切换条件。':'当前追击 A。距离优势不足时保持原目标。',
    [ ['A · 当前',6,9,!change],['B · 候选',x,9,change] ]];
  }
 },
 {
  id:1302,title:'首领索敌与转向',short:'玩家绕到身后，首领何时可以出手？',
  area:'战斗 AI',role:'首领的目标优先级与攻击朝向判定',
  problem:'目标进入攻击范围，不代表首领已经面向目标。若距离一到就出手，巨熊会背对玩家挥击。',
  solution:'在攻击范围内优先选择玩家。没有玩家时，保留仍然有效的目标，失去目标才重新选最近的角色。转身时根据每帧经过的时间限制转角，剩余偏差不超过 5° 才通过朝向检查。',
  hint:'从巨熊侧面接近，观察它转身和挥击的先后顺序。',
  control:'初始朝向偏差',min:0,max:180,step:1,value:90,
  draw(x){
   const frames=Math.max(0,Math.ceil((x-5)/6));
   return [x+'°',frames?'需转向 '+frames+' 帧':'朝向已满足', '按 60 帧/秒、目标静止估算。每帧最多转 6°，此处只判断朝向。',
    [['初始偏差',x,180,false,'°'],['通过阈值',5,180,true,'°']]];
  }
 },
 {
  id:1357,title:'建造与战斗联动',short:'箭塔已显形，为什么还不能索敌？',
  area:'场景交互',role:'箭塔建造预览、攻击与寻路障碍的启用时序',
  problem:'塔身和弩机需要随交付进度逐渐显形。若显示模型的同时启动战斗组件，未建好的箭塔也会锁定敌人，甚至提前堵住道路。',
  solution:'预览前先停用弩机逻辑，塔身和弩机分别使用独立材质显示进度。交付完成后播放建造动画，动画结束再启用攻击、登记动态障碍并通知关卡。',
  hint:'在建造点停留，留意塔身显形和首次攻击之间的间隔。',
  control:'交付进度',min:0,max:100,step:5,value:75,
  toggle:['动画未结束','动画已结束'],
  draw(x,t){
   const on=x===100&&t;
   return [x+'%',on?'箭塔已启用':x===100?'等待动画结束':'仅显示建造进度',x<100?'交付尚未完成。拖到 100% 后可切换动画状态。':on?'弩机开始索敌，寻路系统登记障碍。':'交付已完成，弩机和动态障碍仍未启用。',
    [['外观进度',x,100,true,'%'],['弩机 / 障碍',on?1:0,1,on,'',on?'开启':'关闭']]];
  }
 },
 {
  id:1404,title:'抛物线与落地姿态',short:'鱼翻转落地时，怎样避免姿态突然跳变？',
  area:'运动表现',role:'钓获物的飞行轨迹、翻转与落地衔接',
  problem:'抛出鱼时，起点和落点的高度可能不同。直接叠加固定旋转角度，落地时就可能需要突然转回站立姿态。',
  solution:'先在起点和落点间插值，再叠加一段首尾高度都为零的抛物线。飞行中叠加 3 或 4 个整圈的翻转，最后回到目标姿态，衔接落地回弹。',
  hint:'观察鱼离开钓竿后翻转、落地和回弹的过程。',
  control:'飞行时间',min:0,max:650,step:5,value:325,
  toggle:['翻转 3 圈','翻转 4 圈'],
  draw(x,t){
   const f=x/650,h=6*f*(1-f);
   return [x+' ms','附加高度 '+h.toFixed(2), '场景飞行时长为 0.65 秒。高度以起终点连线为基准，翻转角只计额外旋转。',null,
    '<svg viewBox="0 0 300 80" role="img" aria-label="鱼沿抛物线移动"><path d="M20 65H280" stroke="#cedaf0"/><path d="M20 65Q150 -47 280 65" stroke="#86aaf3" stroke-width="2" stroke-dasharray="4 4"/><g transform="translate('+(20+260*f)+' '+(65-224*f*(1-f))+') rotate('+(360*(3+t)*f)+')" fill="#2361da" stroke="none"><ellipse rx="10" ry="6"/><path d="M-6 0L-15 -6V6Z"/><circle cx="5" cy="-1" r="1.6" fill="white"/></g></svg>'];
  }
 }
];
function setupSpotlight(games,select){
 const rail=document.getElementById('spotlight');
 for(const [i,item] of spotlight.entries()){
  const g=games.find(a=>a.id===item.id),b=document.createElement('button');
  b.innerHTML='<img alt="" src="covers/'+g.id+'.jpg" style="object-position:50% '+g.focus+'%"><span><em>0'+(i+1)+'　'+item.area+'</em><b>'+item.title+'</b></span>';
  b.setAttribute('aria-label',g.title+' · '+item.title);
  b.onclick=()=>select(i);rail.append(b);
 }
}
function showExperiment(item){
 const root=document.getElementById('experiment');
 root.replaceChildren();root.hidden=!item;
 if(!item)return;
 const {control,min,max,step,value,toggle}=item;
 root.innerHTML='<div class="simTop"><b>交互示意</b><span>示例输入 · 非实时游戏数据</span></div><div class="simGraph"></div><div class="simLine"><span>'+control+'</span><output></output></div><input aria-label="'+control+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><div class="simButtons"></div><div class="simResult" aria-live="polite"></div>';
 const range=root.querySelector('input'),buttons=root.querySelector('.simButtons');
 let mode=0;
 function update(){
  const x=Number(range.value),locked=item.id===1357&&x<100;
  if(locked)mode=0;
  [...buttons.children].forEach((b,i)=>{b.setAttribute('aria-pressed',String(mode===i));b.disabled=locked});
  const [label,state,hint,rows,graph]=item.draw(x,mode);
  root.querySelector('output').textContent=label;
  root.querySelector('.simGraph').innerHTML=graph||rows.map(([key,v,total,on,suffix='',alt])=>'<div class="simRow"><span>'+key+'</span><i><u style="width:'+100*v/total+'%;background:'+(on?'#2762e6':'#93a9ce')+'"></u></i><b>'+(alt||v+suffix)+'</b></div>').join('');
  root.querySelector('.simResult').innerHTML='<b>'+state+'</b>　'+hint;
 }
 toggle?.forEach((name,i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>{mode=i;update()};buttons.append(b)});
 range.oninput=update;update();
}
