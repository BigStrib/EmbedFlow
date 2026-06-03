(function(){
'use strict';

const state={embeds:[],nextId:1,maxZ:100,theme:null,bgStyle:null};
const $=(s,p)=>(p||document).querySelector(s);
const $$=(s,p)=>(p||document).querySelectorAll(s);
const canvasArea=$('#canvasArea');
const welcomeOverlay=$('#welcomeOverlay');
const fabMain=$('#fabMain');
const fabMenu=$('#fabMenu');
const toastContainer=$('#toastContainer');
const guideH=$('#guideH');
const guideV=$('#guideV');
const addPanel=$('#addPanel');
const listPanel=$('#listPanel');
const dataPanel=$('#dataPanel');
const themePanel=$('#themePanel');
const embedInput=$('#embedInput');
const submitEmbedBtn=$('#submitEmbed');
const inputWidth=$('#inputWidth');
const inputHeight=$('#inputHeight');
const embedListEl=$('#embedList');
const embedCountEl=$('#embedCount');
const confirmModal=$('#confirmModal');
const confirmIconWrap=$('#confirmIconWrap');
const confirmTitle=$('#confirmTitle');
const confirmMessage=$('#confirmMessage');
const confirmOk=$('#confirmOk');
const confirmCancel=$('#confirmCancel');
let confirmResolve=null;
let fabOpen=false;

const SNAP_THRESHOLD=6;
const CANVAS_PADDING_BOTTOM=600;

function expandCanvas(){
    let maxBottom=canvasArea.clientHeight;
    state.embeds.forEach(e=>{
        const b=e.y+e.height+CANVAS_PADDING_BOTTOM;
        if(b>maxBottom)maxBottom=b;
    });
    canvasArea.style.minHeight=maxBottom+'px';
}

// ═══ FAB ═══
fabMain.addEventListener('click',()=>{
    fabOpen=!fabOpen;
    fabMain.classList.toggle('open',fabOpen);
    fabMenu.classList.toggle('open',fabOpen);
});
function closeFab(){fabOpen=false;fabMain.classList.remove('open');fabMenu.classList.remove('open')}
$$('.fab-item').forEach(b=>{
    b.addEventListener('click',()=>{
        const a=b.dataset.action;closeFab();
        if(a==='add')openPanel(addPanel);
        if(a==='theme')openPanel(themePanel);
        if(a==='list')openPanel(listPanel);
        if(a==='data')openPanel(dataPanel);
    });
});
document.addEventListener('click',e=>{if(fabOpen&&!fabMain.contains(e.target)&&!fabMenu.contains(e.target))closeFab()});

// ═══ PANELS ═══
const allPanels=[addPanel,listPanel,dataPanel,themePanel];
function openPanel(p){allPanels.forEach(x=>x.classList.remove('active'));p.classList.add('active')}
function closeAllPanels(){allPanels.forEach(x=>x.classList.remove('active'))}
$$('.panel-backdrop').forEach(b=>b.addEventListener('click',closeAllPanels));
$$('.panel-close').forEach(b=>b.addEventListener('click',closeAllPanels));

// ═══ TOAST ═══
function toast(msg,type='info'){
    const icons={info:'fa-info-circle',success:'fa-check-circle',error:'fa-exclamation-circle',warning:'fa-exclamation-triangle'};
    const t=document.createElement('div');t.className=`toast ${type}`;
    t.innerHTML=`<i class="fas ${icons[type]||icons.info}"></i><span>${msg}</span>`;
    toastContainer.appendChild(t);
    setTimeout(()=>{t.classList.add('removing');t.addEventListener('animationend',()=>t.remove())},2600);
}

// ═══ CONFIRM ═══
function confirm2(title,msg,type='warn'){
    confirmTitle.textContent=title;confirmMessage.textContent=msg;
    confirmIconWrap.className=`modal-icon-wrap ${type}`;
    confirmIconWrap.innerHTML=type==='danger'?'<i class="fas fa-trash-alt"></i>':'<i class="fas fa-exclamation-triangle"></i>';
    confirmOk.className=type==='danger'?'btn btn-danger':'btn btn-primary';
    confirmModal.classList.add('active');
    return new Promise(r=>{confirmResolve=r});
}
confirmOk.addEventListener('click',()=>{confirmModal.classList.remove('active');if(confirmResolve)confirmResolve(true);confirmResolve=null});
confirmCancel.addEventListener('click',()=>{confirmModal.classList.remove('active');if(confirmResolve)confirmResolve(false);confirmResolve=null});

// ═══ HELPERS ═══
function genId(){return state.nextId++}
function esc(t){const d=document.createElement('div');d.textContent=t;return d.innerHTML}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function isUrl(s){return/^https?:\/\//i.test(s.trim())}

function extractLabel(h){
    const srcM=h.match(/src=["']([^"']+)["']/i);
    if(srcM){try{return new URL(srcM[1]).hostname.replace('www.','')}catch{}}
    const idM=h.match(/id=["']([^"']+)["']/i);
    if(idM)return idM[1].substring(0,20);
    const tagM=h.match(/<(\w+)/);
    if(tagM)return tagM[1].toUpperCase()+' Widget';
    return'Embed';
}

function url2iframe(u){return`<iframe src="${u}" frameborder="0" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture;fullscreen" allowfullscreen></iframe>`}

function containsHtml(s){return/<[a-zA-Z][\s\S]*>/i.test(s)}

// ═══ EMBED RENDERING ═══
function renderEmbedContent(container,html){
    container.innerHTML='';
    const temp=document.createElement('div');
    temp.innerHTML=html;
    const scripts=[];
    const scriptNodes=temp.querySelectorAll('script');
    scriptNodes.forEach(sn=>{
        scripts.push({src:sn.src||'',text:sn.textContent||'',async:sn.async,defer:sn.defer});
        sn.remove();
    });
    container.innerHTML=temp.innerHTML;
    scripts.forEach(info=>{
        const s=document.createElement('script');
        if(info.src){s.src=info.src;if(info.async)s.async=true;if(info.defer)s.defer=true}
        else{s.textContent=info.text}
        container.appendChild(s);
    });
    container.querySelectorAll('iframe').forEach(f=>{
        f.style.width='100%';f.style.height='100%';f.style.border='none';f.style.display='block';
    });
}

// ═══ ALIGNMENT SNAP ═══
function getSnapTargets(excludeId){
    const targets=[];
    state.embeds.forEach(e=>{
        if(e.id===excludeId)return;
        targets.push({x:e.x,y:e.y,r:e.x+e.width,b:e.y+e.height,cx:e.x+e.width/2,cy:e.y+e.height/2});
    });
    return targets;
}

function snapPosition(x,y,w,h,excludeId){
    const targets=getSnapTargets(excludeId);
    const edges={left:x,right:x+w,cx:x+w/2,top:y,bottom:y+h,cy:y+h/2};
    let sx=x,sy=y;
    let showH=false,showV=false,hPos=0,vPos=0;
    const canvasRect=canvasArea.getBoundingClientRect();

    for(const t of targets){
        const hChecks=[[edges.left,t.x],[edges.left,t.r],[edges.right,t.x],[edges.right,t.r],[edges.cx,t.cx],[edges.left,t.cx],[edges.right,t.cx]];
        for(const[a,b]of hChecks){if(Math.abs(a-b)<SNAP_THRESHOLD){sx=x+(b-a);showV=true;vPos=b+canvasRect.left;break}}
        const vChecks=[[edges.top,t.y],[edges.top,t.b],[edges.bottom,t.y],[edges.bottom,t.b],[edges.cy,t.cy],[edges.top,t.cy],[edges.bottom,t.cy]];
        for(const[a,b]of vChecks){if(Math.abs(a-b)<SNAP_THRESHOLD){sy=y+(b-a);showH=true;hPos=b+canvasRect.top-canvasArea.scrollTop;break}}
    }

    if(showH){guideH.style.display='block';guideH.style.top=hPos+'px'}else{guideH.style.display='none'}
    if(showV){guideV.style.display='block';guideV.style.left=vPos+'px'}else{guideV.style.display='none'}
    return{x:sx,y:sy};
}

function hideGuides(){guideH.style.display='none';guideV.style.display='none'}

// ═══ ADD ═══
function addEmbed(raw,opts={}){
    let html=raw.trim();
    if(!html){toast('Enter a URL or embed code.','warning');return}
    const w=opts.width||parseInt(inputWidth.value)||600;
    const h=opts.height||parseInt(inputHeight.value)||400;

    if(isUrl(html)){
        opts.label=opts.label||(()=>{try{return new URL(html).hostname.replace('www.','')}catch{return'Website'}})();
        html=url2iframe(html);
    }else if(!containsHtml(html)){
        toast('Invalid input. Enter a URL or HTML code.','error');return;
    }

    const id=genId();
    state.maxZ+=1;
    const cw=canvasArea.clientWidth;
    const scrollY=canvasArea.scrollTop;
    const data={
        id,html,label:opts.label||extractLabel(html),
        x:opts.x??clamp(20+((state.embeds.length*20)%Math.max(80,cw-w-60)),0,Math.max(0,cw-w)),
        y:opts.y??(scrollY+20+((state.embeds.length*20)%300)),
        width:w,height:h,z:state.maxZ,locked:false
    };
    state.embeds.push(data);
    renderWidget(data);
    updateList();updateWelcome();checkFab();expandCanvas();
    embedInput.value='';
    toast(`"${data.label}" added.`,'success');
}

submitEmbedBtn.addEventListener('click',()=>{addEmbed(embedInput.value);closeAllPanels()});
embedInput.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();submitEmbedBtn.click()}});

// ═══ RENDER ═══
function renderWidget(data){
    const w=document.createElement('div');
    w.className='embed-widget';
    w.dataset.id=data.id;
    w.style.cssText=`left:${data.x}px;top:${data.y}px;width:${data.width}px;height:${data.height}px;z-index:${data.z}`;
    if(data.locked)w.classList.add('locked-widget');

    w.innerHTML=`
        <div class="embed-drag-zone"><button class="drag-handle" title="Move"><i class="fas fa-grip-vertical"></i></button></div>
        <div class="embed-mini">
            <button class="mini-btn lock-btn ${data.locked?'is-locked':''}" title="${data.locked?'Unlock':'Lock'}"><i class="fas fa-${data.locked?'lock':'lock-open'}"></i></button>
            <button class="mini-btn del-btn" title="Delete"><i class="fas fa-times"></i></button>
        </div>
        <div class="embed-content"></div>
        <div class="rh rh-e"></div><div class="rh rh-s"></div><div class="rh rh-se"></div>
        <div class="rh rh-w"></div><div class="rh rh-n"></div><div class="rh rh-nw"></div>
        <div class="rh rh-ne"></div><div class="rh rh-sw"></div>
    `;

    const contentEl=$('.embed-content',w);
    renderEmbedContent(contentEl,data.html);
    canvasArea.appendChild(w);
    setupWidget(w,data);
}

// ═══ WIDGET ═══
function setupWidget(widget,data){
    const dragH=$('.drag-handle',widget);
    const delB=$('.del-btn',widget);
    const lockB=$('.lock-btn',widget);
    const handles=$$('.rh',widget);

    function front(){state.maxZ++;widget.style.zIndex=state.maxZ;data.z=state.maxZ}

    let drag=null;
    dragH.addEventListener('mousedown',e=>{
        if(data.locked)return;
        e.preventDefault();e.stopPropagation();front();
        drag={sx:e.clientX,sy:e.clientY,ol:parseInt(widget.style.left),ot:parseInt(widget.style.top)};
        widget.classList.add('dragging');document.body.classList.add('no-select');
    });

    document.addEventListener('mousemove',e=>{
        if(!drag)return;
        const cw=canvasArea.clientWidth;
        let nx=drag.ol+(e.clientX-drag.sx),ny=drag.ot+(e.clientY-drag.sy);
        nx=clamp(nx,0,Math.max(0,cw-widget.offsetWidth));ny=Math.max(0,ny);
        const snapped=snapPosition(nx,ny,widget.offsetWidth,widget.offsetHeight,data.id);
        nx=snapped.x;ny=snapped.y;
        widget.style.left=nx+'px';widget.style.top=ny+'px';
        data.x=nx;data.y=ny;checkFab();expandCanvas();
    });

    document.addEventListener('mouseup',()=>{
        if(drag){drag=null;widget.classList.remove('dragging');document.body.classList.remove('no-select');hideGuides();updateList()}
    });

    handles.forEach(h=>{
        h.addEventListener('mousedown',e=>{
            if(data.locked)return;
            e.preventDefault();e.stopPropagation();front();
            const dir=[...h.classList].find(c=>c.startsWith('rh-')&&c!=='rh')?.replace('rh-','');
            const rs={dir,sx:e.clientX,sy:e.clientY,ow:widget.offsetWidth,oh:widget.offsetHeight,ol:parseInt(widget.style.left),ot:parseInt(widget.style.top)};
            document.body.classList.add('no-select');
            const onM=ev=>{
                const dx=ev.clientX-rs.sx,dy=ev.clientY-rs.sy;
                const cw=canvasArea.clientWidth;
                let nw=rs.ow,nh=rs.oh,nl=rs.ol,nt=rs.ot;
                if(rs.dir.includes('e'))nw=clamp(rs.ow+dx,100,cw-nl);
                if(rs.dir.includes('s'))nh=Math.max(80,rs.oh+dy);
                if(rs.dir.includes('w')){const cd=clamp(dx,-rs.ol,rs.ow-100);nw=rs.ow-cd;nl=rs.ol+cd}
                if(rs.dir.includes('n')){const cd=Math.min(dy,rs.oh-80);nh=rs.oh-cd;nt=rs.ot+cd;if(nt<0){nh+=nt;nt=0}}
                widget.style.width=nw+'px';widget.style.height=nh+'px';widget.style.left=nl+'px';widget.style.top=nt+'px';
                data.width=nw;data.height=nh;data.x=nl;data.y=nt;checkFab();expandCanvas();
            };
            const onU=()=>{document.body.classList.remove('no-select');document.removeEventListener('mousemove',onM);document.removeEventListener('mouseup',onU);updateList()};
            document.addEventListener('mousemove',onM);document.addEventListener('mouseup',onU);
        });
    });

    lockB.addEventListener('click',e=>{
        e.stopPropagation();data.locked=!data.locked;
        widget.classList.toggle('locked-widget',data.locked);
        const ico=lockB.querySelector('i');
        if(data.locked){ico.className='fas fa-lock';lockB.classList.add('is-locked');lockB.title='Unlock';toast('Locked.','info')}
        else{ico.className='fas fa-lock-open';lockB.classList.remove('is-locked');lockB.title='Lock';toast('Unlocked.','info')}
    });

    delB.addEventListener('click',async e=>{
        e.stopPropagation();
        const ok=await confirm2('Delete Embed',`Remove "${data.label}"?`,'danger');
        if(ok)removeEmbed(data.id);
    });
}

function removeEmbed(id){
    const idx=state.embeds.findIndex(e=>e.id===id);if(idx===-1)return;
    const d=state.embeds[idx];
    const w=$(`.embed-widget[data-id="${id}"]`,canvasArea);
    if(w){w.style.transition='transform .2s,opacity .2s';w.style.transform='scale(.94)';w.style.opacity='0';setTimeout(()=>w.remove(),220)}
    state.embeds.splice(idx,1);
    updateList();updateWelcome();checkFab();expandCanvas();
    toast(`"${d.label}" removed.`,'info');
}

function updateList(){
    embedCountEl.textContent=state.embeds.length;
    if(!state.embeds.length){embedListEl.innerHTML='<div class="empty-state"><i class="fas fa-inbox"></i><p>No embeds yet</p></div>';return}
    embedListEl.innerHTML=state.embeds.map(e=>`
        <div class="embed-list-item" data-id="${e.id}">
            <div class="item-icon"><i class="fas fa-code"></i></div>
            <div class="item-info"><div class="item-name">${esc(e.label)}</div><div class="item-dims">${Math.round(e.width)}×${Math.round(e.height)}</div></div>
            <button class="item-delete" title="Delete"><i class="fas fa-times"></i></button>
        </div>`).join('');

    embedListEl.querySelectorAll('.embed-list-item').forEach(item=>{
        const id=parseInt(item.dataset.id);
        item.querySelector('.item-delete').addEventListener('click',async e=>{
            e.stopPropagation();const d=state.embeds.find(x=>x.id===id);
            const ok=await confirm2('Delete',`Remove "${(d&&d.label)||'embed'}"?`,'danger');
            if(ok)removeEmbed(id);
        });
        item.addEventListener('click',()=>{
            const w=$(`.embed-widget[data-id="${id}"]`,canvasArea);
            if(w){state.maxZ++;w.style.zIndex=state.maxZ;const wy=parseInt(w.style.top);canvasArea.scrollTo({top:Math.max(0,wy-50),behavior:'smooth'})}
        });
    });
}

function updateWelcome(){welcomeOverlay.classList.toggle('hidden',state.embeds.length>0)}

function checkFab(){
    const fr=fabMain.getBoundingClientRect();let over=false;
    const cr=canvasArea.getBoundingClientRect();
    state.embeds.forEach(e=>{
        const wy=e.y-canvasArea.scrollTop;
        const r={l:e.x+cr.left,t:wy+cr.top,r:e.x+e.width+cr.left,b:wy+e.height+cr.top};
        if(fr.left<r.r&&fr.right>r.l&&fr.top<r.b&&fr.bottom>r.t)over=true;
    });
    fabMain.classList.toggle('faded',over);
}
canvasArea.addEventListener('scroll',checkFab);
window.addEventListener('resize',()=>{checkFab();expandCanvas()});

// ═══ FILE HELPERS ═══
function downloadFile(name,content,type){
    const blob=new Blob([content],{type});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download=name;a.click();
    URL.revokeObjectURL(url);
}

function openFilePicker(accept){
    return new Promise(resolve=>{
        const input=document.createElement('input');
        input.type='file';
        input.accept=accept;
        input.addEventListener('change',()=>{
            const file=input.files[0];
            if(!file){resolve(null);return}
            const reader=new FileReader();
            reader.onload=()=>resolve({name:file.name,content:reader.result});
            reader.onerror=()=>resolve(null);
            reader.readAsText(file);
        });
        input.click();
    });
}

// ═══ FULL SAVE STATE ═══
function getFullState(){
    return{
        version:2,
        embeds:state.embeds,
        theme:state.theme,
        bg:state.bgStyle,
        maxZ:state.maxZ,
        nextId:state.nextId,
        timestamp:new Date().toISOString()
    };
}

function applyFullState(data){
    // Clear current
    canvasArea.querySelectorAll('.embed-widget').forEach(w=>w.remove());
    state.embeds=[];

    // Restore IDs
    if(data.maxZ)state.maxZ=data.maxZ;
    if(data.nextId)state.nextId=data.nextId;

    // Restore embeds
    if(data.embeds&&Array.isArray(data.embeds)){
        data.embeds.forEach(item=>{
            const id=genId();
            const d={...item,id};
            if(d.z>state.maxZ)state.maxZ=d.z;
            state.embeds.push(d);
            renderWidget(d);
        });
    }

    // Restore theme
    if(data.theme){
        state.theme=data.theme;
        applyTheme(data.theme);
        syncInputs();
    }

    // Restore background
    if(data.bg){
        state.bgStyle=data.bg;
        applyBgStyle(data.bg);
    }

    updateList();updateWelcome();checkFab();expandCanvas();
}

// ═══ DATA ACTIONS ═══

// Save Layout — downloads .json file to PC
$('#saveLayout').addEventListener('click',()=>{
    if(!state.embeds.length){toast('Nothing to save.','warning');return}
    const data=getFullState();
    const timestamp=new Date().toISOString().replace(/[:.]/g,'-').substring(0,19);
    downloadFile(`embedflow-layout-${timestamp}.json`,JSON.stringify(data,null,2),'application/json');
    toast('Layout saved to file.','success');
});

// Load Layout — opens file picker to load .json from PC
$('#loadLayout').addEventListener('click',async()=>{
    const file=await openFilePicker('.json');
    if(!file){return}
    try{
        const data=JSON.parse(file.content);
        if(!data.embeds||!Array.isArray(data.embeds)){
            toast('Invalid layout file.','error');return;
        }
        applyFullState(data);
        toast(`Layout loaded — ${state.embeds.length} embed(s).`,'success');
    }catch(e){
        toast('Failed to parse file.','error');
    }
});

// Export JSON — same as save but labeled differently for clarity
$('#exportData').addEventListener('click',()=>{
    if(!state.embeds.length){toast('Nothing.','warning');return}
    const data=getFullState();
    downloadFile('embedflow-export.json',JSON.stringify(data,null,2),'application/json');
    toast('Exported.','success');
});

// Import JSON — same as load but labeled differently
$('#importData').addEventListener('click',()=>$('#importFile').click());
$('#importFile').addEventListener('change',e=>{
    const f=e.target.files[0];if(!f)return;
    const rd=new FileReader();
    rd.onload=ev=>{
        try{
            const data=JSON.parse(ev.target.result);
            if(data.embeds&&Array.isArray(data.embeds)){
                applyFullState(data);
                toast(`Imported ${state.embeds.length} embed(s).`,'success');
            }else{toast('Invalid file.','error')}
        }catch{toast('Error parsing file.','error')}
    };
    rd.readAsText(f);e.target.value='';
});

// Export Website
$('#exportWebsite').addEventListener('click',()=>{
    if(!state.embeds.length){toast('Nothing.','warning');return}
    downloadFile('embedflow-site.html',genWebsite(),'text/html');
    toast('Website exported.','success');
});

// Clear All
$('#clearAll').addEventListener('click',async()=>{
    if(!state.embeds.length){toast('Nothing.','warning');return}
    const ok=await confirm2('Clear All',`Remove all ${state.embeds.length} embed(s)?`,'danger');
    if(!ok)return;
    canvasArea.querySelectorAll('.embed-widget').forEach(w=>w.remove());
    state.embeds=[];updateList();updateWelcome();checkFab();expandCanvas();toast('Cleared.','info');
});

function genWebsite(){
    const vars=state.theme?Object.entries(state.theme).map(([k,v])=>`  ${k}:${v};`).join('\n'):'';
    let bg='var(--canvas-bg)';
    if(state.bgStyle){bg=state.bgStyle.type==='gradient'?`linear-gradient(${state.bgStyle.angle}deg,${state.bgStyle.c1},${state.bgStyle.c2})`:state.bgStyle.color}
    let maxB=0;
    state.embeds.forEach(e=>{const b2=e.y+e.height;if(b2>maxB)maxB=b2});
    let eh='';
    state.embeds.forEach(e=>{
        eh+=`<div style="position:absolute;left:${e.x}px;top:${e.y}px;width:${e.width}px;height:${e.height}px;z-index:${e.z};overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.1)">${e.html}</div>\n`;
    });
    return`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>EmbedFlow Export</title>
<style>
:root{${vars}}
*{margin:0;padding:0;box-sizing:border-box}
html{overflow-x:hidden;overflow-y:auto}
body{background:${bg};position:relative;min-height:${maxB+40}px;width:100%;overflow-x:hidden}
iframe{width:100%;height:100%;border:none;display:block}
</style>
</head><body>\n${eh}</body></html>`;
}

// ═══ THEME ═══
const defaultTheme={
    '--primary':'#6366f1','--primary-hover':'#5558e6','--primary-light':'rgba(99,102,241,0.12)',
    '--accent':'#8b5cf6','--danger':'#ef4444','--success':'#22c55e','--warning':'#f59e0b',
    '--canvas-bg':'#f0f2f5','--panel-bg':'#0f1117','--panel-surface':'#1a1d27','--panel-border':'#2a2d3a',
    '--widget-bg':'#ffffff','--widget-border-hover':'#6366f1',
    '--text-primary':'#f1f5f9','--text-secondary':'#94a3b8','--text-dark':'#1e293b',
    '--fab-bg':'#6366f1','--fab-color':'#ffffff','--toast-bg':'#0f1117','--toast-color':'#f1f5f9','--guide-color':'rgba(99,102,241,0.5)',
};

const presets=[
    {name:'Default',c:{...defaultTheme}},
    {name:'Midnight',c:{'--primary':'#818cf8','--primary-hover':'#6366f1','--primary-light':'rgba(129,140,248,0.12)','--accent':'#a78bfa','--danger':'#f87171','--success':'#34d399','--warning':'#fbbf24','--canvas-bg':'#0f172a','--panel-bg':'#020617','--panel-surface':'#0f172a','--panel-border':'#1e293b','--widget-bg':'#1e293b','--widget-border-hover':'#818cf8','--text-primary':'#e2e8f0','--text-secondary':'#94a3b8','--text-dark':'#e2e8f0','--fab-bg':'#818cf8','--fab-color':'#ffffff','--toast-bg':'#020617','--toast-color':'#e2e8f0','--guide-color':'rgba(129,140,248,0.5)'}},
    {name:'Emerald',c:{'--primary':'#10b981','--primary-hover':'#059669','--primary-light':'rgba(16,185,129,0.12)','--accent':'#34d399','--danger':'#ef4444','--success':'#22c55e','--warning':'#f59e0b','--canvas-bg':'#ecfdf5','--panel-bg':'#022c22','--panel-surface':'#064e3b','--panel-border':'#065f46','--widget-bg':'#ffffff','--widget-border-hover':'#10b981','--text-primary':'#d1fae5','--text-secondary':'#6ee7b7','--text-dark':'#064e3b','--fab-bg':'#10b981','--fab-color':'#ffffff','--toast-bg':'#022c22','--toast-color':'#d1fae5','--guide-color':'rgba(16,185,129,0.5)'}},
    {name:'Rose',c:{'--primary':'#f43f5e','--primary-hover':'#e11d48','--primary-light':'rgba(244,63,94,0.12)','--accent':'#fb7185','--danger':'#ef4444','--success':'#22c55e','--warning':'#f59e0b','--canvas-bg':'#fff1f2','--panel-bg':'#1c0a0e','--panel-surface':'#2d1219','--panel-border':'#4c1d2b','--widget-bg':'#ffffff','--widget-border-hover':'#f43f5e','--text-primary':'#fecdd3','--text-secondary':'#fda4af','--text-dark':'#881337','--fab-bg':'#f43f5e','--fab-color':'#ffffff','--toast-bg':'#1c0a0e','--toast-color':'#fecdd3','--guide-color':'rgba(244,63,94,0.5)'}},
    {name:'Amber',c:{'--primary':'#f59e0b','--primary-hover':'#d97706','--primary-light':'rgba(245,158,11,0.12)','--accent':'#fbbf24','--danger':'#ef4444','--success':'#22c55e','--warning':'#f59e0b','--canvas-bg':'#fffbeb','--panel-bg':'#1c1207','--panel-surface':'#2d1f0e','--panel-border':'#4a3418','--widget-bg':'#ffffff','--widget-border-hover':'#f59e0b','--text-primary':'#fef3c7','--text-secondary':'#fcd34d','--text-dark':'#78350f','--fab-bg':'#f59e0b','--fab-color':'#1e293b','--toast-bg':'#1c1207','--toast-color':'#fef3c7','--guide-color':'rgba(245,158,11,0.5)'}},
    {name:'Ocean',c:{'--primary':'#0ea5e9','--primary-hover':'#0284c7','--primary-light':'rgba(14,165,233,0.12)','--accent':'#38bdf8','--danger':'#f87171','--success':'#34d399','--warning':'#fbbf24','--canvas-bg':'#0c4a6e','--panel-bg':'#082f49','--panel-surface':'#0c4a6e','--panel-border':'#155e75','--widget-bg':'#0e4f7a','--widget-border-hover':'#38bdf8','--text-primary':'#e0f2fe','--text-secondary':'#7dd3fc','--text-dark':'#e0f2fe','--fab-bg':'#0ea5e9','--fab-color':'#ffffff','--toast-bg':'#082f49','--toast-color':'#e0f2fe','--guide-color':'rgba(14,165,233,0.5)'}},
    {name:'Sunset',c:{'--primary':'#f97316','--primary-hover':'#ea580c','--primary-light':'rgba(249,115,22,0.12)','--accent':'#fb923c','--danger':'#ef4444','--success':'#22c55e','--warning':'#f59e0b','--canvas-bg':'#fff7ed','--panel-bg':'#1c1008','--panel-surface':'#2d1a0f','--panel-border':'#4a2c17','--widget-bg':'#ffffff','--widget-border-hover':'#f97316','--text-primary':'#fed7aa','--text-secondary':'#fdba74','--text-dark':'#7c2d12','--fab-bg':'#f97316','--fab-color':'#ffffff','--toast-bg':'#1c1008','--toast-color':'#fed7aa','--guide-color':'rgba(249,115,22,0.5)'}},
    {name:'Violet',c:{'--primary':'#8b5cf6','--primary-hover':'#7c3aed','--primary-light':'rgba(139,92,246,0.12)','--accent':'#a78bfa','--danger':'#ef4444','--success':'#22c55e','--warning':'#f59e0b','--canvas-bg':'#f5f3ff','--panel-bg':'#1e0a3e','--panel-surface':'#2e1065','--panel-border':'#3b0f7a','--widget-bg':'#ffffff','--widget-border-hover':'#8b5cf6','--text-primary':'#ede9fe','--text-secondary':'#c4b5fd','--text-dark':'#4c1d95','--fab-bg':'#8b5cf6','--fab-color':'#ffffff','--toast-bg':'#1e0a3e','--toast-color':'#ede9fe','--guide-color':'rgba(139,92,246,0.5)'}},
];

const colorLabels={
    '--primary':'Primary','--accent':'Accent','--danger':'Danger','--success':'Success','--warning':'Warning',
    '--canvas-bg':'Canvas BG','--panel-bg':'Panel BG','--panel-surface':'Panel Surface','--panel-border':'Panel Border',
    '--widget-bg':'Widget BG','--widget-border-hover':'Widget Hover',
    '--text-primary':'Text Light','--text-secondary':'Text Mid','--text-dark':'Text Dark',
    '--fab-bg':'Button BG','--fab-color':'Button Icon','--toast-bg':'Toast BG','--toast-color':'Toast Text','--guide-color':'Guide Color',
};

const presetGrid=$('#presetGrid');
presets.forEach((p)=>{
    const btn=document.createElement('button');btn.className='preset-btn';
    btn.style.background=`linear-gradient(135deg,${p.c['--primary']},${p.c['--accent']},${p.c['--canvas-bg']})`;
    btn.innerHTML=`<span>${p.name}</span>`;
    btn.addEventListener('click',()=>{
        state.theme={...p.c};applyTheme(state.theme);
        document.querySelector('.canvas').style.background=p.c['--canvas-bg'];
        state.bgStyle={type:'solid',color:p.c['--canvas-bg']};
        presetGrid.querySelectorAll('.preset-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');syncInputs();
        $('#solidBgColor').value=toHex(p.c['--canvas-bg']);$('#solidBgHex').value=toHex(p.c['--canvas-bg']);updPrev();
        toast(`"${p.name}" applied.`,'success');
    });
    presetGrid.appendChild(btn);
});

const colorCtrl=$('#colorControls');
function buildInputs(){
    colorCtrl.innerHTML='';
    Object.entries(colorLabels).forEach(([vn,label])=>{
        const hex=toHex(getCS(vn));
        const row=document.createElement('div');row.className='color-control-row';
        row.innerHTML=`<label>${label}</label><div class="color-pick-row"><input type="color" value="${hex}" data-var="${vn}"><input type="text" class="hex-input" value="${hex}" data-var="${vn}"></div>`;
        const ci=row.querySelector('input[type="color"]');const hi=row.querySelector('.hex-input');
        ci.addEventListener('input',()=>{hi.value=ci.value;setVar(vn,ci.value);liveBg()});
        hi.addEventListener('change',()=>{let v=hi.value.trim();if(!v.startsWith('#'))v='#'+v;if(/^#[0-9a-fA-F]{3,8}$/.test(v)){ci.value=v.length===4?xHex(v):v;setVar(vn,ci.value);liveBg()}});
        colorCtrl.appendChild(row);
    });
}
function syncInputs(){
    colorCtrl.querySelectorAll('input[type="color"]').forEach(inp=>{
        const v=toHex(getCS(inp.dataset.var));inp.value=v;
        const hi=inp.closest('.color-pick-row').querySelector('.hex-input');if(hi)hi.value=v;
    });
}
function getCS(vn){return getComputedStyle(document.documentElement).getPropertyValue(vn).trim()}
function toHex(val){
    if(!val)return'#000000';val=val.trim();
    if(val.startsWith('#')&&val.length>=7)return val.substring(0,7);
    if(val.startsWith('#')&&val.length===4)return xHex(val);
    if(val.startsWith('rgb')){const m=val.match(/(\d+)/g);if(m&&m.length>=3)return'#'+[m[0],m[1],m[2]].map(x=>parseInt(x).toString(16).padStart(2,'0')).join('')}
    return'#000000';
}
function xHex(h){return'#'+h[1]+h[1]+h[2]+h[2]+h[3]+h[3]}
function setVar(name,val){
    document.documentElement.style.setProperty(name,val);
    if(!state.theme)state.theme={...defaultTheme};state.theme[name]=val;
    if(name==='--primary'){
        const r=parseInt(val.slice(1,3),16),g=parseInt(val.slice(3,5),16),b=parseInt(val.slice(5,7),16);
        document.documentElement.style.setProperty('--primary-light',`rgba(${r},${g},${b},0.12)`);
        const hv='#'+[r,g,b].map(c=>clamp(c-20,0,255).toString(16).padStart(2,'0')).join('');
        document.documentElement.style.setProperty('--primary-hover',hv);
        state.theme['--primary-light']=`rgba(${r},${g},${b},0.12)`;state.theme['--primary-hover']=hv;
    }
}
function liveBg(){
    const v=getCS('--canvas-bg');
    if(v&&(!state.bgStyle||state.bgStyle.type==='solid')){
        document.querySelector('.canvas').style.background=v;
        if(state.bgStyle)state.bgStyle.color=v;
        const sc=$('#solidBgColor'),sh=$('#solidBgHex');
        const hex=toHex(v);if(sc)sc.value=hex;if(sh)sh.value=hex;updPrev();
    }
}
function applyTheme(t){if(!t)return;Object.entries(t).forEach(([k,v])=>document.documentElement.style.setProperty(k,v))}
buildInputs();

// Background
const bgRadios=$$('input[name="bgType"]');
const solidCtrlEl=$('#solidBgCtrl');const gradCtrlEl=$('#gradBgCtrl');
const solidC=$('#solidBgColor');const solidH2=$('#solidBgHex');
const gc1=$('#gc1');const gc2=$('#gc2');const gh1=$('#gh1');const gh2=$('#gh2');
const gAngle=$('#gradAngle');const aVal=$('#angleVal');const bgPrev=$('#bgPreview');

bgRadios.forEach(r=>r.addEventListener('change',()=>{
    const s=$('input[name="bgType"]:checked').value==='solid';
    solidCtrlEl.style.display=s?'':'none';gradCtrlEl.style.display=s?'none':'';updPrev();
}));
solidC.addEventListener('input',()=>{solidH2.value=solidC.value;updPrev()});
solidH2.addEventListener('change',()=>{if(/^#[0-9a-fA-F]{6}$/.test(solidH2.value)){solidC.value=solidH2.value;updPrev()}});
gc1.addEventListener('input',()=>{gh1.value=gc1.value;updPrev()});
gc2.addEventListener('input',()=>{gh2.value=gc2.value;updPrev()});
gh1.addEventListener('change',()=>{gc1.value=gh1.value;updPrev()});
gh2.addEventListener('change',()=>{gc2.value=gh2.value;updPrev()});
gAngle.addEventListener('input',()=>{aVal.textContent=gAngle.value;updPrev()});

function updPrev(){
    const s=$('input[name="bgType"]:checked').value==='solid';
    bgPrev.style.background=s?solidC.value:`linear-gradient(${gAngle.value}deg,${gc1.value},${gc2.value})`;
}
updPrev();

$('#applyBg').addEventListener('click',()=>{
    const s=$('input[name="bgType"]:checked').value==='solid';
    const canvas=document.querySelector('.canvas');
    if(s){canvas.style.background=solidC.value;state.bgStyle={type:'solid',color:solidC.value};setVar('--canvas-bg',solidC.value);syncInputs()}
    else{canvas.style.background=`linear-gradient(${gAngle.value}deg,${gc1.value},${gc2.value})`;state.bgStyle={type:'gradient',c1:gc1.value,c2:gc2.value,angle:parseInt(gAngle.value)}}
    toast('Background applied.','success');
});

function applyBgStyle(bg){
    if(!bg)return;const c=document.querySelector('.canvas');
    if(bg.type==='solid'){c.style.background=bg.color;solidC.value=bg.color;solidH2.value=bg.color}
    else{c.style.background=`linear-gradient(${bg.angle}deg,${bg.c1},${bg.c2})`;gc1.value=bg.c1;gh1.value=bg.c1;gc2.value=bg.c2;gh2.value=bg.c2;gAngle.value=bg.angle;aVal.textContent=bg.angle;
        $('input[name="bgType"][value="gradient"]').checked=true;solidCtrlEl.style.display='none';gradCtrlEl.style.display=''}
    updPrev();
}

$('#resetTheme').addEventListener('click',()=>{
    state.theme=null;state.bgStyle=null;
    Object.entries(defaultTheme).forEach(([k,v])=>document.documentElement.style.setProperty(k,v));
    document.querySelector('.canvas').style.background='';syncInputs();
    presetGrid.querySelectorAll('.preset-btn').forEach(b=>b.classList.remove('active'));
    $('input[name="bgType"][value="solid"]').checked=true;solidCtrlEl.style.display='';gradCtrlEl.style.display='none';
    solidC.value='#f0f2f5';solidH2.value='#f0f2f5';updPrev();toast('Reset.','info');
});

// ═══ KEYBOARD ═══
document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){closeAllPanels();closeFab();
        if(confirmModal.classList.contains('active')){confirmModal.classList.remove('active');if(confirmResolve)confirmResolve(false);confirmResolve=null}}
});

// ═══ INIT — no auto-load, everything is file-based now ═══
updateList();updateWelcome();checkFab();expandCanvas();

})();