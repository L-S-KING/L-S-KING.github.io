const spotlight = [
 {
  id:1411, title:'猎人目标分配', short:'多名猎人怎样分头追击，又不反复换目标？',
  area:'AI 行为', role:'猎人的目标选择与追踪切换',
  problem:'只追最近的猎物，几名猎人容易挤向同一个目标。两只动物交错跑动时，距离排名又会不断变化，猎人可能来回转身。',
  solution:'选择目标时，同时考虑距离和已有追击人数，统计时排除猎人自己。当前目标仍然有效时，只有新目标的优势超过切换阈值，猎人才会改追。',
  hint:'观察多个猎人出发时的追击方向。',
 },
 {
  id:1302,title:'首领索敌与转向',short:'玩家绕到身后，首领何时可以出手？',
  area:'战斗 AI',role:'首领的目标优先级与攻击朝向判定',
  problem:'目标进入攻击范围，不代表首领已经面向目标。若距离一到就出手，巨熊会背对玩家挥击。',
  solution:'在攻击范围内优先选择玩家。没有玩家时，保留仍然有效的目标，失去目标才重新选最近的角色。转身时根据每帧经过的时间限制转角，剩余偏差不超过 5° 才通过朝向检查。',
  hint:'从巨熊侧面接近，观察它转身和挥击的先后顺序。',
 },
 {
  id:1357,title:'建造与战斗联动',short:'箭塔已显形，为什么还不能索敌？',
  area:'场景交互',role:'箭塔建造预览、攻击与寻路障碍的启用时序',
  problem:'塔身和弩机需要随交付进度逐渐显形。若显示模型的同时启动战斗组件，未建好的箭塔也会锁定敌人，甚至提前堵住道路。',
  solution:'预览前先停用弩机逻辑，塔身和弩机分别使用独立材质显示进度。交付完成后播放建造动画，动画结束再启用攻击、登记动态障碍并通知关卡。',
  hint:'在建造点停留，留意塔身显形和首次攻击之间的间隔。',
 },
 {
  id:1404,title:'抛物线与落地姿态',short:'鱼翻转落地时，怎样避免姿态突然跳变？',
  area:'运动表现',role:'钓获物的飞行轨迹、翻转与落地衔接',
  problem:'抛出鱼时，起点和落点的高度可能不同。直接叠加固定旋转角度，落地时就可能需要突然转回站立姿态。',
  solution:'先在起点和落点间插值，再叠加一段首尾高度都为零的抛物线。飞行中叠加 3 或 4 个整圈的翻转，最后回到目标姿态，衔接落地回弹。',
  hint:'观察鱼离开钓竿后翻转、落地和回弹的过程。',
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
