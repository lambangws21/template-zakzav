import {initialCup,headSize,loadModel,paths,renderCup,fitImage,getFemoralPose} from './projection.js';
const $=id=>document.getElementById(id), base='../models/zakzav-cup', fem='../models/zakzav-femoral';
const defaults=(side,w=800,h=600)=>({...initialCup,side,id:'cup-'+side,position:{x:w*(side==='right'?243:557)/800,y:h*350/600},size:50,coating:'ha',liner:20,inclination:40,anteversion:15,lipRotation:263,opacity:.85,mode:'Hybrid',profile:'NMHSS6',headSize:32,material:'metal',autoHead:true,stemAngle:0,stemVersion:0,neckMm:0,stemScale:1,offset:[0,0,0],seated:false,showCup:true,showStem:true,showHead:true,showLiner:true});
let states={right:defaults('right'),left:defaults('left')},active='right',view='both',dragtarget='cup',tab='acet',demo=true,token=0,queued=0,drag=null;
const profiles=await fetch(fem+'/stem-profiles.json').then(r=>r.json());
for(const n of [46,48,50,52,54,56,58,60])document.querySelector('[data-key=size]').add(new Option(n+' mm',n));
for(const p of profiles.profiles)document.querySelector('[data-key=profile]').add(new Option(p.id+' · '+p.bodyLengthMm+' mm',p.id));
function range(parent,key,label,min,max,unit){const wrap=document.createElement('div');wrap.innerHTML=`<label class="rangehead">${label}<b data-out="${key}"></b></label><input aria-label="${label}" type="range" data-key="${key}" data-num min="${min}" max="${max}" step="1">`;$(parent).append(wrap);wrap.querySelector('b').dataset.unit=unit}
range('cupRanges','inclination','Inclination',0,90,'°');range('cupRanges','anteversion','Anteversion',-45,60,'°');range('cupRanges','lipRotation','Liner rotation',0,360,'°');range('femRanges','stemAngle','Stem coronal rotation',-30,30,'°');range('femRanges','stemVersion','Stem version (visual)',-60,60,'°');range('displayRanges','opacity','Opacity',10,100,'%');range('displayRanges','explodedMm','Liner separation',0,35,' mm');
function groups(id,value,fn){$(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{fn(b.dataset.v);sync();schedule()})}groups('side',active,v=>{active=v;if(view!=='both')view=v});groups('view',view,v=>{view=v;if(v!=='both')active=v});groups('dragtarget',dragtarget,v=>dragtarget=v);groups('tabs',tab,v=>tab=v);groups('modes','Hybrid',v=>states[active].mode=v);
function femoralPosition(config) {
  return {
    angle: config.stemAngle,
    version: config.stemVersion,
    neckMm: config.neckMm,
    offset: config.offset,
    seated: config.seated,
  };
}

function detachHead(config) {
  if (!config.seated) return;
  config.offset = getFemoralPose(config, femoralPosition(config)).stemCenter;
  config.seated = false;
}

function syncHeadSeat(config) {
  const nominalMatch = config.headSize === headSize(config.size);
  const button = $('seat');
  button.disabled = !config.seated && !nominalMatch;
  button.textContent = config.seated ? 'Lepas Head dari Liner' : 'Pasang Head ke Liner';
  button.setAttribute('aria-pressed', String(config.seated));
  $('seat-status').textContent = config.seated
    ? 'Head mengikuti pusat Liner saat Stem diputar.'
    : nominalMatch ? '' : 'Samakan diameter Head dengan pasangan nominal pada simulasi.';
}

function sync(){let c=states[active];for(const [id,v] of [['side',active],['view',view],['tabs',tab],['dragtarget',dragtarget],['modes',c.mode]])$(id).querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.v===v));for(const t of ['acet','fem','display'])$(t).hidden=t!==tab;document.querySelectorAll('[data-key]').forEach(e=>{let k=e.dataset.key;if(e.type==='checkbox')e.checked=!!c[k];else e.value=k==='opacity'?Math.round(c[k]*100):c[k];if(k==='headSize')e.disabled=c.autoHead});document.querySelectorAll('[data-out]').forEach(e=>{let k=e.dataset.out;e.textContent=(k==='opacity'?Math.round(c[k]*100):c[k])+e.dataset.unit});$('sumcup').textContent=c.size+' mm';$('sumhead').textContent=c.headSize+' mm';$('sumstem').textContent=c.profile;const p=profiles.profiles.find(x=>x.id===c.profile);$('stemlen').textContent=p.bodyLengthMm+' mm';$('stemoffset').textContent=p.headOffsetsMm[String(c.neckMm)]+' mm';$('activeSide').textContent=active==='right'?'R · Right hip':'L · Left hip';const match=c.headSize===headSize(c.size);$('headmatch').textContent=match?'Head sesuai pasangan nominal sizer cup (bukan validasi kompatibilitas).':'Perhatian: diameter head berbeda dari pasangan nominal sizer cup.';$('headmatch').classList.toggle('warn',!match);syncHeadSeat(c);}
document.querySelectorAll('[data-key]').forEach(e=>e.addEventListener('input',()=>{let c=states[active],k=e.dataset.key;c[k]=e.type==='checkbox'?e.checked:k==='opacity'?+e.value/100:e.hasAttribute('data-num')?+e.value:e.value;if(c.autoHead)c.headSize=headSize(c.size);if(c.headSize!==headSize(c.size))detachHead(c);sync();schedule()}));
const ppm=()=>Math.min(30,Math.max(.1,+$('ppm').value||1.5));function geometry(){const el=$('stage'),img=$('bg');return {w:el.clientWidth,h:el.clientHeight,rect:fitImage(el.clientWidth,el.clientHeight,img.naturalWidth||800,img.naturalHeight||600)}}
async function draw(){let seq=++token, {w,h,rect}=geometry();try{await Promise.all(['right','left'].map(async side=>{let cv=$(side);if(view!=='both'&&view!==side){cv.width=1;cv.height=1;cv.style.display='none';return}cv.style.display='block';let c=structuredClone(states[side]),[s,l]=paths(c,base),models=await Promise.all([loadModel(s),loadModel(l),loadModel(fem+'/stem-'+c.profile+'.glb'),loadModel(fem+'/head-'+c.headSize+'-'+c.material+'.glb')]);if(seq!==token)return;renderCup(cv,[models[0],models[1]],c,{x:rect.x+c.position.x*rect.ratio,y:rect.y+c.position.y*rect.ratio},ppm()*rect.ratio,w,h,{stem:models[2],head:models[3],...femoralPosition(c),scale:1,showCup:c.showCup,showHead:c.showHead,showStem:c.showStem});}));if(seq===token)$('status').textContent='Mesh GLB · '+(demo?'demo':'X-ray lokal')}catch(e){if(seq===token)$('status').textContent='Error: '+e.message}}
function schedule(){cancelAnimationFrame(queued);queued=requestAnimationFrame(draw)}
$('ppm').oninput=()=>{$('confirmScale').checked=false;schedule()};$('align').onclick = () => {
  const config = states[active];
  detachHead(config);
  const { headCenter } = getFemoralPose(config, femoralPosition(config));
  config.offset = [config.offset[0] - headCenter[0], config.offset[1] - headCenter[1], config.offset[2]];
  sync();
  schedule();
};
$('seat').onclick = () => {
  const config = states[active];
  if (config.seated) {
    detachHead(config);
  } else if (config.headSize === headSize(config.size)) {
    config.seated = true;
  }
  sync();
  schedule();
};
$('reset').onclick=()=>{states[active]=defaults(active,$('bg').naturalWidth,$('bg').naturalHeight);sync();schedule()};$('copy').onclick=()=>{let other=active==='right'?'left':'right',pos=states[other].position;states[other]={...structuredClone(states[active]),side:other,id:'cup-'+other,position:pos,offset:[-states[active].offset[0],states[active].offset[1],states[active].offset[2]]};view='both';sync();schedule()};
$('stage').onpointerdown = (event) => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  const { rect } = geometry();
  const bounds = $('stage').getBoundingClientRect();
  const imageX = (event.clientX - bounds.left - rect.x) / rect.ratio;
  if (view === 'both') active = imageX < ($('bg').naturalWidth || 800) / 2 ? 'right' : 'left';
  const config = states[active];
  drag = {
    side: active, id: event.pointerId, target: dragtarget, x: event.clientX, y: event.clientY,
    position: { ...config.position }, offset: [...config.offset],
  };
  $('stage').setPointerCapture(event.pointerId);
  sync();
};
$('stage').onpointermove = (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const { rect } = geometry();
  const config = states[drag.side];
  const dx = (event.clientX - drag.x) / rect.ratio;
  const dy = (event.clientY - drag.y) / rect.ratio;
  if (!dx && !dy) return;
  if (config.seated && drag.target !== 'all') {
    detachHead(config);
    drag.offset = [...config.offset];
    sync();
  }
  if (drag.target === 'cup' || drag.target === 'all') {
    config.position = { x: drag.position.x + dx, y: drag.position.y + dy };
  }
  const [x, y, z] = drag.offset;
  if (drag.target === 'cup') config.offset = [x - dx / ppm(), y + dy / ppm(), z];
  if (drag.target === 'femur') config.offset = [x + dx / ppm(), y - dy / ppm(), z];
  schedule();
};
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  $('stage').addEventListener(event, () => { drag = null; });
}

$('upload').onclick=()=>$('file').click();let objectURL;$('file').onchange=e=>{let f=e.target.files[0];if(!f)return;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(f);demo=false;$('confirmRL').disabled=false;$('confirmScale').disabled=false;$('confirmRL').checked=false;$('confirmScale').checked=false;$('bg').src=objectURL};$('confirmRL').onchange=()=>{let valid=demo||$('confirmRL').checked;$('markR').textContent=valid?'R':'R?';$('markL').textContent=valid?'L':'L?'};$('bg').onload=()=>{let w=$('bg').naturalWidth,h=$('bg').naturalHeight;for(const s of ['right','left']){states[s].position=defaults(s,w,h).position;states[s].offset=[0,0,0];states[s].seated=false}$('confirmRL').onchange();schedule()};
function save(name,blob){let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}$('json').onclick=()=>save('zakzav-tha.json',new Blob([JSON.stringify({states,active,view,pixelsPerMm:ppm(),calibrationConfirmed:$('confirmScale').checked,sideConfirmed:$('confirmRL').checked,stemDimensionsVerified:false,stemSource:"NMHSS sizer PDFs 0–10; nominal body dimensions; reconstructed cross-sections",visualOnly:true},null,2)],{type:'application/json'}));$('png').onclick=async()=>{await draw();let {w,h,rect}=geometry(),cv=document.createElement('canvas');cv.width=w;cv.height=h;let ctx=cv.getContext('2d');ctx.fillStyle='#080e15';ctx.fillRect(0,0,w,h);ctx.drawImage($('bg'),rect.x,rect.y,rect.width,rect.height);for(let s of ['right','left'])if(view==='both'||view===s)ctx.drawImage($(s),0,0,w,h);ctx.fillStyle='white';ctx.font='12px sans-serif';ctx.fillText('VISUAL SIMULATION · NOT CLINICALLY VALIDATED',8,17);if(demo||$('confirmRL').checked){ctx.fillText('R',12,38);ctx.fillText('L',w-22,38)}else ctx.fillText('R/L UNCONFIRMED',12,38);cv.toBlob(b=>b&&save('zakzav-tha.png',b))};new ResizeObserver(schedule).observe($('stage'));sync();schedule();
