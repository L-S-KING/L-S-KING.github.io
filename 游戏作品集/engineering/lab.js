(() => {
 const {assets,roots,audit,reports}=portfolioSamples;
 const lab=document.querySelector('.lab');
 const el=s=>lab.querySelector(s);
 const controls=el('.labControls'),plot=el('.labPlot');
 const sum=list=>list.reduce((a,b)=>a+b,0);
 const pct=(a,b)=>(100*(1-b/a)).toFixed(1)+'%';
 const mb=n=>(n/1e6).toFixed(2)+' MB';
 const bytes=n=>n>=1e6?mb(n):(n/1000).toFixed(1)+' KB';
 const stats=rows=>el('.readout').innerHTML=rows.map(([name,value])=>`<div>${name}<b>${value}</b></div>`).join('');
 const rail=(name,value,ratio,good=false)=>`<div class="kv"><span>${name}</span><strong style="font:600 14px Arial">${value}</strong></div><div class="rail"><i class="${good?'good':''}" style="width:${ratio*100}%"></i></div>`;
 function explain(label,title,summary,sub,detail,note){
  el('.labText').innerHTML=`<div class="eyebrow">${label}</div><h3>${title}</h3><p>${summary}</p><h4>${sub}</h4><p>${detail}</p><details><summary>数据来源与计算方式</summary><p>${note}</p></details>`;
 }
 function choose(options,fn){
  const select=document.createElement('select');
  select.setAttribute('aria-label','切换样本');
  options.forEach((s,i)=>select.add(new Option(s,i)));
  select.onchange=()=>fn(select.selectedIndex);
  controls.append(select);
  return select;
 }
 function toggles(labels,fn){
  const items=labels.map((label,i)=>{
   const b=document.createElement('button');b.textContent=label;
   b.onclick=()=>fn(i);controls.append(b);return b;
  });
  return i=>items.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 }
 // Follow all manifest links once per root. A nested prefab can refer back to a visited asset.
 function collect(id){
  const seen=new Set(),todo=[id];
  while(todo.length){
   const k=todo.pop();
   if(seen.has(k))continue;
   seen.add(k);todo.push(...assets[k][2]);
  }
  return [...seen];
 }
 function dependencies(){
  explain('01   /   DEPENDENCY GRAPH','预制体如何共享依赖？',
   '特效预制体通过材质间接引用贴图和着色器。逐个导出时，同一份依赖会被反复打包。组合导出需要找到所有间接引用，同时保留每个预制体自己的绑定。',
   '如何处理嵌套和循环引用','从每个预制体出发，沿 UUID 引用逐层遍历，用已访问集合阻止循环。合并时以资源身份取并集，同名文件不会被误合并。',
   '从方块工坊资源库的 82 个预制体中选出 9 个样本，使用脱敏后的引用关系在浏览器里重新计算。包含预制体自身，只统计清单内的源文件，不含 .meta、引擎内置资源和压缩开销。连线表示可达关系，右侧按类型去重。');
  el('.labTitle').innerHTML='<span>预制体依赖分析</span><span>COCOS CREATOR</span>';
  const names=[['猎人升级','玩家升级','展示光环'],['大型弹丸','小型弹丸','冰镐'],['猎人','动物','售卖台']];
  const kinds=['预制体','模型','材质','着色器','贴图','其他'];
  let set=0,on=[true,true,true];
  const colors=['#78baff','#6ae5c7','#bf9bfc'];
  const buttons=names[0].map((_,i)=>{
   const b=document.createElement('button');controls.append(b);
   b.onclick=()=>{on[i]=!on[i];draw()};return b;
  });
  choose(['升级特效','战斗特效','场景对象'],i=>{set=i;on.fill(true);draw()});
  function draw(){
   const groups=names[set].map((title,i)=>{
    const b=buttons[i];b.textContent=(on[i]?'✓ ':'+ ')+title;b.setAttribute('aria-pressed',on[i]);
    b.disabled=on[i]&&on.filter(Boolean).length===1;
    return on[i]?collect(roots[set*3+i]):[];
   });
   const all=groups.flat(),unique=[...new Set(all)];
   const cost=arr=>sum(arr.map(id=>assets[id][0]));
   const left=cost(all),right=cost(unique);
   const rows=kinds.map((name,k)=>({name,k,n:unique.filter(id=>assets[id][1]===k).length})).filter(row=>row.n);
   let lines='',nodes='';
   groups.forEach((g,i)=>{
    const y=43+i*78;
    nodes+=`<g opacity="${on[i]?1:.45}"><rect x="2" y="${y-28}" width="149" height="56" rx="10" fill="#193657" stroke="${colors[i]}"/><text x="17" y="${y-5}" class="strong">${names[set][i]}</text><text x="17" y="${y+16}" class="sub">${g.length} 个文件</text></g>`;
    rows.forEach(({k},j)=>{
     const n=g.filter(id=>assets[id][1]===k).length;
     if(!n)return;
     const end=(j+.5)*242/rows.length;
     lines+=`<path d="M151 ${y} C265 ${y} 295 ${end} 422 ${end}" stroke="${colors[i]}" stroke-opacity=".75" stroke-width="${1+Math.sqrt(n)*1.4}" fill="none"><title>${names[set][i]} · ${kinds[k]} ${n} 个</title></path>`;
    });
   });
   rows.forEach(({name,n},j)=>{
    const y=(j+.5)*242/rows.length;
    nodes+=`<rect x="422" y="${y-16}" width="146" height="32" rx="7" fill="#244464"/><text x="437" y="${y+6}">${name}</text><text class="strong" x="552" y="${y+6}" text-anchor="end">${n}</text>`;
   });
   plot.innerHTML=`<svg viewBox="0 0 570 242" role="img" aria-label="分别导出 ${all.length} 份，合并后 ${unique.length} 个文件">${lines}${nodes}</svg><div class="hint">点击上方名称增减预制体 · ${all.length} 份文件合并为 ${unique.length} 份</div>`;
   stats([['分别导出',bytes(left)],['组合导出',bytes(right)],['体积减少',pct(left,right)]]);
  }
  draw();
 }
 function dedup(){
  explain('02   /   ASSET INTEGRITY','像素一样，为什么还要留两份？',
   '一张图可能是精灵帧，也可能被当作普通纹理采样。先对尺寸和 RGBA 像素做指纹比对，再核对导入设置、切片几何、颜色信息和动态加载路径。',
   '引用迁移如何防止误改','只替换序列化数据里明确的资源引用，保留 @ 后的子资源标识。若仍检测到未处理的旧 UUID，就中止写入。相似图只进入人工复核。',
   '用工坊扫描器重跑合并前后的历史快照。合并前扫描 372 张，发现 8 对可合并、3 对配置不同、3 对受保护、38 对相似或待复核。合并后扫描 364 张，可自动合并的重复项为 0。引用数来自两版清单。');
  el('.labTitle').innerHTML='<span>贴图合并审计</span><span>372 IMAGES</span>';
  const labels=['光球','光点','河流遮罩','纯白贴图','液体粒子','辉光','噪声','烟雾'];
  const mark=toggles(['允许合并','配置冲突','保护路径','相似图'],draw);
  const select=choose(labels,i=>draw(0));
  select.selectedIndex=5;
  function draw(i){
   mark(i);select.hidden=i!==0;
   const [old,keep,after]=audit[select.selectedIndex];
   if(i===0){
    plot.innerHTML=rail('原贴图引用',keep+' 处',keep/after)+rail('重复贴图引用',old+' 处',old/after)+rail('迁移后保留的引用',after+' 处',1,true)+
     `<div class="hint">${labels[select.selectedIndex]} · ${keep} + ${old} = ${after}，旧贴图剩余引用 0 处。切换右上角样本可核对每次迁移。</div>`;
   }else{
    const [count,a,b]=[
     [],[3,'像素一致，导入配置不一致','同一张白色贴图命中了两套导入配置。保留各自的 UUID，避免合并后改变渲染或切片行为。'],
     [3,'像素和配置一致，加载路径受保护','动态加载可能按路径查找文件。即使序列化引用都已迁移，删除原路径依然可能让运行时加载失败。'],
     [38,'外观接近，原始像素有差异','扫描器用去除透明边缘的 32 × 32 缩略图筛选候选。例如原环境纹理和低饱和度版本，仍需人工核对色彩与用途。']
    ][i];
    plot.innerHTML=`<div class="rule"><b>${count} 对 · 不自动合并</b><div style="margin:12px 0 6px">${a}</div><div class="hint">${b}</div></div>`+rail('进入自动合并流程','0 / '+count,0);
   }
   stats([['已合并','8 对'],['迁移引用',sum(audit.map(r=>r[0]))+' 处'],['旧图剩余引用','0 处']]);
  }
  draw(0);
 }
 function compression(){
  explain('03   /   BUILD PIPELINE','如何让单包控制在 5 MB 内？',
   '针对 Cocos Creator 2.x 的资源表和 3.x 的打包格式，用批处理脚本衔接工坊的媒体压缩、单文件构建与 Brotli 压缩。测试时还要检查解码后的结构和实际启动画面。',
   '为什么要看每一个包','总大小降下来，仍可能有个别包超出限制。拖动预算滑杆，可以回看不同大小限制下的超限数量。最高的柱子对应原始体积最大的包。',
   '取自作品集首次压缩报告，含 95 个源码构建包和 9 个工程内成品，102 个使用了 Brotli。单位按 1 MB = 1,000,000 字节计算。图表固定使用该批次记录，后续引擎兼容修复不计入。滑杆只改变超限判断。');
  el('.labTitle').innerHTML='<span>单文件体积预算</span><span>104 BUILDS</span>';
  controls.innerHTML='<span>单包上限</span><b class="mint"></b><span class="hint">拖动滑杆调整预算</span>';
  plot.innerHTML='<div class="bars"></div><input type="range" min="1" max="10" step=".1" value="5" aria-label="单包大小上限，单位 MB"><div class="kv"></div>';
  const slider=plot.querySelector('input');
  const total=k=>sum(reports.map(r=>r[k])),before=total(0),after=total(1);
  stats([['压缩前',mb(before)],['压缩后',mb(after)],['体积减少',pct(before,after)]]);
  function draw(){
   const limit=Number(slider.value)*1e6;
   controls.querySelector('b').textContent=mb(limit);
   const over=k=>reports.filter(r=>r[k]>limit).length;
   const height=x=>160*x/reports[0][0];
   const bars=reports.map(([a,b],i)=>`<g><title>第 ${i+1} 包 · ${mb(a)} → ${mb(b)}</title><rect x="${i*5.5}" y="${165-height(a)}" width="4" height="${height(a)}" fill="#628cc7"/><rect x="${i*5.5}" y="${165-height(b)}" width="4" height="${height(b)}" fill="${b>limit?'#ffa579':'#76ead3'}"/></g>`).join('');
   plot.querySelector('.bars').innerHTML=`<svg viewBox="0 0 572 173" aria-label="各包压缩前后体积，按原始大小排序" role="img">${bars}<path stroke="white" stroke-width="1.4" stroke-dasharray="5 4" d="M0 ${165-height(limit)}H572"/></svg>`;
   plot.querySelector('.kv').innerHTML=`<span>压缩前超限 ${over(0)} 个</span><b class="mint">压缩后超限 ${over(1)} 个</b>`;
  }
  slider.oninput=draw;draw();
 }
 const nav=[...lab.querySelectorAll('.labNav button')];
 function open(i){
  nav.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  controls.replaceChildren();plot.replaceChildren();
  [dependencies,dedup,compression][i]();
 }
 nav.forEach((b,i)=>b.onclick=()=>open(i));
 open(0);
})();
