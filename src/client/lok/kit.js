// Small helpers. Everything stays readable without them; menus and dialogs use the browser's own popover and <dialog>.
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
// Words the scripts write themselves. Picked by <html lang>; build.py writes the list from i18n/*.json; window.lokWords, set before this file, adds to it.
/*words*/const WORDS={
  ar:{"close":"إغلاق","wrap":"التفاف الأسطر","copy":"نسخ","copied":"تم النسخ","copyFailed":"تعذر النسخ","less":"عرض أقل","more":"عرض كل الأسطر ({n})","show":"إظهار","hide":"إخفاء","remove":"إزالة {t}","prevMonth":"الشهر السابق","nextMonth":"الشهر التالي","viewer":"عرض الصور","prevImage":"الصورة السابقة","nextImage":"الصورة التالية","play":"تشغيل","pause":"إيقاف مؤقت","comma":"، ","restore":"استعادة","maximise":"تكبير","minimise":"تصغير","restoreSize":"استعادة الحجم","shade":"طي","left":"النصف الأيسر","right":"النصف الأيمن","done":"تم","next":"متابعة"},
  de:{"close":"Schließen","wrap":"Zeilenumbruch","copy":"Kopieren","copied":"Kopiert","copyFailed":"Kopieren fehlgeschlagen","less":"Weniger anzeigen","more":"Alle {n} Zeilen anzeigen","show":"Anzeigen","hide":"Verbergen","remove":"{t} entfernen","prevMonth":"Vorheriger Monat","nextMonth":"Nächster Monat","viewer":"Bilder ansehen","prevImage":"Vorheriges Bild","nextImage":"Nächstes Bild","play":"Abspielen","pause":"Anhalten","comma":", ","restore":"Wiederherstellen","maximise":"Maximieren","minimise":"Minimieren","restoreSize":"Größe wiederherstellen","shade":"Einrollen","left":"Linke Hälfte","right":"Rechte Hälfte","done":"Fertig","next":"Weiter"},
  en:{"close":"Close","wrap":"Wrap lines","copy":"Copy","copied":"Copied","copyFailed":"Could not copy","less":"Show less","more":"Show all {n} lines","show":"Show","hide":"Hide","remove":"Remove {t}","prevMonth":"Previous month","nextMonth":"Next month","viewer":"View images","prevImage":"Previous image","nextImage":"Next image","play":"Play","pause":"Pause","comma":", ","restore":"Restore","maximise":"Maximise","minimise":"Minimise","restoreSize":"Restore size","shade":"Roll up","left":"Left half","right":"Right half","done":"Done","next":"Continue"},
  ja:{"close":"閉じる","wrap":"折り返し","copy":"コピー","copied":"コピーしました","copyFailed":"コピーできませんでした","less":"折りたたむ","more":"全{n}行を表示","show":"表示","hide":"非表示","remove":"{t}を外す","prevMonth":"前の月","nextMonth":"次の月","viewer":"画像を表示","prevImage":"前の画像","nextImage":"次の画像","play":"再生","pause":"一時停止","comma":"、","restore":"元に戻す","maximise":"最大化","minimise":"最小化","restoreSize":"元のサイズに戻す","shade":"巻き上げ","left":"左半分","right":"右半分","done":"完了","next":"続ける"},
  th:{"close":"ปิด","wrap":"ตัดบรรทัด","copy":"คัดลอก","copied":"คัดลอกแล้ว","copyFailed":"คัดลอกไม่สำเร็จ","less":"แสดงน้อยลง","more":"แสดงทั้งหมด {n} บรรทัด","show":"แสดง","hide":"ซ่อน","remove":"ลบ {t}","prevMonth":"เดือนก่อนหน้า","nextMonth":"เดือนถัดไป","viewer":"ดูรูปภาพ","prevImage":"ภาพก่อนหน้า","nextImage":"ภาพถัดไป","play":"เล่น","pause":"หยุดชั่วคราว","comma":", ","restore":"คืนค่า","maximise":"ขยายใหญ่สุด","minimise":"ย่อ","restoreSize":"คืนขนาดเดิม","shade":"ม้วนเก็บ","left":"ครึ่งซ้าย","right":"ครึ่งขวา","done":"เสร็จสิ้น","next":"ต่อไป"},
  zh:{"close":"关闭","wrap":"自动换行","copy":"复制","copied":"已复制","copyFailed":"复制失败","less":"收起","more":"展开全部{n}行","show":"显示","hide":"隐藏","remove":"移除 {t}","prevMonth":"上个月","nextMonth":"下个月","viewer":"查看图片","prevImage":"上一张","nextImage":"下一张","play":"播放","pause":"暂停","comma":"，","restore":"还原","maximise":"最大化","minimise":"最小化","restoreSize":"还原大小","shade":"卷起","left":"占左半边","right":"占右半边","done":"完成","next":"继续"},
  ...window.lokWords};/*/words*/
const LANG=document.documentElement.lang||'en',W={...WORDS.en,...(WORDS[LANG]||WORDS[LANG.split('-')[0]])};
for(const k of['more','remove']){const s=W[k];if(s.replace)W[k]=x=>s.replace(/\{\w\}/,x)}
const RTL=document.documentElement.dir==='rtl',KEY=e=>RTL?({ArrowLeft:'ArrowRight',ArrowRight:'ArrowLeft'})[e.key]||e.key:e.key;   // "Right" means forward
// Put a box next to an anchor (or beside it, for submenus), flipped or shifted to stay on screen.
function place(p,r,side){const w=p.offsetWidth,h=p.offsetHeight,g=side?-1:4;
  const after=r.right+g,before=r.left-g-w;let x=side?(RTL?(before<8?after:before):after+w>innerWidth-8?before:after):RTL?r.right-w:r.left,y=side?r.top-1:(r.bottom+g+h>innerHeight-8&&r.top-g-h>8?r.top-g-h:r.bottom+g);
  p.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';p.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px'}
document.addEventListener('toggle',e=>{const p=e.target;if(!p.matches?.('.lok-menu[popover],.lok-pop[popover]'))return;
  const b=document.querySelector(`[popovertarget="${p.id}"]`);b?.setAttribute('aria-expanded',e.newState==='open');
  if(e.newState!=='open')return;if(b)place(p,b.getBoundingClientRect(),b.matches('.lok-menu-item'));
  if(p.matches('.lok-menu'))(p.querySelector('[aria-checked=true]')||p.querySelector('.lok-menu-item'))?.focus({preventScroll:true})},true);
document.addEventListener('keydown',e=>{
  const step={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[KEY(e)];if(!step)return;
  const set=e.target.closest('.lok-menu')&&/Up|Down/.test(e.key)?$$('.lok-menu-item:not(:disabled)',e.target.closest('.lok-menu')):e.target.closest('.lok-tabs')&&/Left|Right/.test(e.key)?$$('.lok-tab:not(:disabled)',e.target.closest('.lok-tabs')):null;
  if(!set)return;e.preventDefault();const n=set[(set.indexOf(e.target)+step+set.length)%set.length];n.focus();if(n.matches('.lok-tab'))n.click()});
// A toggle whose own code (or framework) has already changed aria-pressed during this click is left alone.
let pressed;document.addEventListener('click',e=>{const g=e.target.closest?.('[aria-pressed]');pressed=g&&[g,g.getAttribute('aria-pressed')]},true);
document.addEventListener('click',e=>{
  const t=e.target.closest('.lok-tab');if(t){const box=x=>document.getElementById(x.getAttribute('aria-controls')),mine=box(t);$$('.lok-tab',t.parentElement).forEach(x=>{const on=x===t,p=box(x);x.setAttribute('aria-selected',on);x.tabIndex=on?0:-1;if(p)p.hidden=p!==mine})}
  const m=e.target.closest('.lok-menu[popover] .lok-menu-item');if(m?.role==='menuitemcheckbox'){m.setAttribute('aria-checked',m.getAttribute('aria-checked')!=='true');m.dispatchEvent(new Event('change',{bubbles:true}))}
  else if(m&&!m.hasAttribute('popovertarget')){if(m.role==='menuitemradio')$$('[role=menuitemradio]',m.parentElement).forEach(x=>x.setAttribute('aria-checked',x===m));$$('.lok-menu:popover-open').forEach(x=>x.hidePopover())}
  const d=e.target.closest('[data-dialog]');if(d){const w=document.getElementById(d.dataset.dialog);w.showModal();w.querySelector('.lok-dialog-body')?.scrollTo(0,0)}
  const g=e.target.closest('[aria-pressed]:not(.lok-cal-day,.lok-task)');if(g&&pressed?.[0]===g&&pressed[1]===g.getAttribute('aria-pressed'))g.setAttribute('aria-pressed',pressed[1]!=='true')});
const fill=r=>r.style.setProperty('--fill',(r.value-(r.min||0))/((r.max||100)-(r.min||0))*100+'%');
$$('.lok-range').forEach(fill);document.addEventListener('input',e=>{if(e.target.matches('.lok-range')){fill(e.target);const o=e.target.parentElement.querySelector('output');if(o)o.value=e.target.value}});
// toast('Moved','Undo','',()=>putBack()). kind: ok, warn, danger. Returns a function that closes it.
function toast(text,action,kind,run){let box=document.querySelector('.lok-toasts');if(!box){box=document.createElement('div');box.className='lok-toasts';box.setAttribute('role','status');document.body.append(box)}
  const t=document.createElement('div');t.className='lok-toast'+(kind?' is-'+kind:'');t.append(Object.assign(document.createElement('span'),{textContent:text}));
  const b=Object.assign(document.createElement('button'),{className:'lok-btn',textContent:action||W.close}),bye=()=>{clearTimeout(id);t.classList.add('is-out');setTimeout(()=>t.remove(),130)};let id;
  // A failure stays until it is dealt with; the rest leave by themselves, but not while the pointer or focus is on them.
  const wait=()=>{clearTimeout(id);if(kind!=='danger')id=setTimeout(bye,action&&action!==W.close?8000:4000)};
  b.onclick=()=>{bye();run?.()};t.append(b);t.onpointerenter=()=>clearTimeout(id);t.onpointerleave=wait;t.addEventListener('focusin',()=>clearTimeout(id));t.addEventListener('focusout',wait);
  while(box.children.length>2)box.firstChild.remove();box.append(t);wait();return bye}

const on=(t,sel,fn,o)=>document.addEventListener(t,e=>{const x=e.target.closest?.(sel);if(x)fn(x,e)},o);
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),any=l=>l[Math.floor(Math.random()*l.length)];
const calm=matchMedia('(prefers-reduced-motion:reduce)');

// Title hover. <a data-prompt="cd ~">Name</a>; aria-current="page" (already home) stays plain.
// data-prompt-style="type|scramble|up|down" fixes one style, otherwise each hover draws a different one.
$$('[data-prompt]:not([aria-current=page])').forEach(a=>{
  const NAME=a.textContent.trim(),CMD='❯ '+a.dataset.prompt,fixed=a.dataset.promptStyle,G='!<>-_\\/[]{}=+*^?#01~$%',
    JOINED=/[\u0600-\u06ff]/.test(NAME),SEG=new Intl.Segmenter(LANG),cut=t=>[...SEG.segment(t)].map(x=>x.segment);   // joined letters cannot be scrambled; marks stay on their letter
  const mk=(c,t='')=>Object.assign(document.createElement('span'),{className:c,textContent:t,ariaHidden:'true'});
  const live=mk('lok-fx-live',NAME),name=mk('lok-fx-name',NAME),cmd=mk('lok-fx-cmd');
  cmd.append(Object.assign(document.createElement('b'),{textContent:'❯'}),' '+a.dataset.prompt,document.createElement('i'));
  a.setAttribute('aria-label',NAME);a.classList.add('lok-fx');a.replaceChildren(live,name,cmd);
  let run=0,over=false,mode='',style='';
  const done=()=>live.replaceChildren(...[...cmd.childNodes].map(n=>n.cloneNode(true))),reset=()=>live.textContent=NAME;
  async function type(target,id,del,add){let cur=live.textContent;
    while(cur&&!target.startsWith(cur)){cur=cut(cur).slice(0,-1).join('');live.textContent=cur+'▌';await sleep(del);if(id!==run)return}
    for(const ch of cut(target).slice(cut(cur).length)){cur+=ch;live.textContent=cur+'▌';await sleep(add);if(id!==run)return}
    return true}
  const scramble=(from,to,id)=>new Promise(res=>{const F=cut(from),T=cut(to),q=Array.from({length:Math.max(F.length,T.length)},(_,i)=>{const s=Math.floor(Math.random()*8);return{f:F[i]||'',t:T[i]||'',s,e:s+6+Math.floor(Math.random()*10),c:''}});
    let f=0;(function tick(){if(id!==run)return res();let out='',fin=0;
      for(const x of q)if(f>=x.e){fin++;out+=x.t}else if(f>=x.s){if(!x.c||Math.random()<.3)x.c=any(G);out+=x.c}else out+=x.f;
      live.textContent=out;if(fin===q.length)return res(true);f++;requestAnimationFrame(tick)})()});
  async function enter(){const id=++run;a.removeAttribute('data-on');reset();
    style=fixed?(/up|down/.test(fixed)?'roll':fixed):any(['type','scramble','roll'].filter(x=>x!==style&&!(x==='scramble'&&JOINED)));
    mode=style==='roll'?(fixed||any(['up','down'])):style;
    a.classList.add('is-reset');a.dataset.mode=mode;void a.offsetWidth;a.classList.remove('is-reset');
    if(style==='roll')return requestAnimationFrame(()=>{if(id===run)a.setAttribute('data-on','')});
    if(calm.matches)return done();
    if(await(style==='type'?type(CMD,id,18,45):scramble(NAME,CMD,id))&&id===run)done()}
  async function leave(){const id=++run;if(style==='roll')return a.removeAttribute('data-on');if(calm.matches)return reset();
    live.textContent=CMD;if(await(style==='type'?type(NAME,id,14,16):scramble(CMD,NAME,id))&&id===run)reset()}
  const go=()=>{if(!over){over=true;enter()}},back=()=>{if(over){over=false;leave()}};
  a.addEventListener('pointerenter',e=>e.pointerType==='mouse'&&go());
  a.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!a.matches(':focus-visible'))back()});
  a.addEventListener('focus',()=>a.matches(':focus-visible')&&go());a.addEventListener('blur',back);
  addEventListener('pageshow',e=>{if(e.persisted){run++;over=false;a.removeAttribute('data-on');reset()}})});

// Markdown output: plain <pre> becomes a code block, tables get a scrolling box, blacked-out text can be focused.
$$('.lok-prose pre:not(.lok-code pre,.mermaid)').forEach(p=>{const f=document.createElement('figure');f.className='lok-code';p.replaceWith(f);f.append(p)});
$$('.lok-prose table:not(.lok-table,.lok-table-box *)').forEach(t=>{const b=document.createElement('div');b.className='lok-table-box';t.replaceWith(b);b.append(t)});
$$('.lok-prose[data-del=blackout] :is(del,s),.lok-blackout').forEach(d=>d.tabIndex=0);

// Code blocks: <figure class="lok-code">, with an optional .lok-code-head or .lok-tabs, then <pre><code>.
// data-lines numbers them (data-from="40" sets the first), data-mark / data-add / data-del take "2,5-7".
{const svg=d=>`<svg class="lok-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`,WRAP=svg('M2 4h12M2 8h9.5a2 2 0 0 1 0 4H8M10 10l-2 2 2 2M2 12h3'),COPY=svg('M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3'),OK=svg('M3 8.5l3.5 3.5L13 5');
const nums=s=>new Set((s||'').split(',').filter(Boolean).flatMap(p=>{const [a,b=a]=p.split('-').map(Number);return Array.from({length:b-a+1},(_,i)=>a+i)}));
const FOLD=24;
$$('.lok-code').forEach(box=>{const pres=$$('pre',box),d=box.dataset,cur=()=>pres.find(p=>p.offsetParent)||pres[0];if(!pres.length)return;
  if('lines'in d||d.mark||d.add||d.del){box.classList.add('has-lines');const from=+d.from||1,sets={mark:nums(d.mark),add:nums(d.add),del:nums(d.del)};box.style.setProperty('--from',from);
    for(const pre of pres){const c=pre.querySelector('code')||pre,open=[],lines=[''];   // reopen tokens that run over a line end
      for(const t of c.innerHTML.replace(/\n$/,'').split(/(<[^>]+>|\n)/)){const k=lines.length-1;if(t==='\n'){lines[k]+='</span>'.repeat(open.length);lines.push(open.join(''))}else{if(t.startsWith('</'))open.pop();else if(t.startsWith('<'))open.push(t);lines[k]+=t}}
      c.innerHTML=lines.map((l,i)=>`<span class="lok-code-line${Object.keys(sets).filter(k=>sets[k].has(i+from)).map(k=>' is-'+k).join('')}">${l}</span>`).join('');box.style.setProperty('--digits',String(lines.length+from-1).length)}}
  const text=p=>{const l=$$('.lok-code-line',p),t=l.length?l.map(x=>x.textContent).join('\n'):p.textContent.replace(/\n$/,'');   // a terminal copies its commands only
    return d.term===undefined?t:t.split('\n').filter(x=>/^[$❯%] /.test(x)).map(x=>x.slice(2)).join('\n')};
  const tools=document.createElement('span'),btn=(l,h)=>{const b=Object.assign(document.createElement('button'),{type:'button',className:'lok-btn',innerHTML:h,ariaLabel:l});b.dataset.tip=l;tools.append(b);return b};tools.className='lok-code-tools';
  const wrap=btn(W.wrap,WRAP),copy=btn(W.copy,COPY);wrap.setAttribute('aria-pressed','false');
  const head=box.querySelector(':scope>.lok-code-head,:scope>.lok-tabs');head?head.append(tools):box.prepend(tools);
  const more=Object.assign(document.createElement('button'),{type:'button',className:'lok-code-more',hidden:true});box.append(more);
  const edge=p=>{const m=p.scrollWidth-p.clientWidth;p.classList.toggle('has-left',p.scrollLeft>1);p.classList.toggle('has-right',m-p.scrollLeft>1);m>1?p.tabIndex=0:p.removeAttribute('tabindex')};
  const up=()=>{const p=cur(),n=text(p).split('\n').length,long=d.term===undefined&&n>FOLD+4,open=box.classList.contains('is-open');box.classList.toggle('is-folded',long&&!open);more.hidden=!long;more.textContent=open?W.less:W.more(n);more.setAttribute('aria-expanded',open);edge(p)};
  wrap.addEventListener('click',()=>{box.classList.toggle('is-wrapped');requestAnimationFrame(up)});
  copy.addEventListener('click',async()=>{let ok=true;try{await navigator.clipboard.writeText(text(cur()))}catch{ok=false}
    copy.innerHTML=ok?OK:COPY;copy.ariaLabel=ok?W.copied:W.copyFailed;setTimeout(()=>{copy.innerHTML=COPY;copy.ariaLabel=W.copy},1200)});
  more.addEventListener('click',()=>{const o=box.classList.toggle('is-open');up();if(!o&&box.getBoundingClientRect().top<0)box.scrollIntoView({block:'start'})});
  const ro=new ResizeObserver(up);pres.forEach(p=>{p.addEventListener('scroll',()=>edge(p),{passive:true});ro.observe(p)});up()})}

// Tooltip: data-tip="text", after 500ms at rest, at once when moving on to a neighbour, and on keyboard focus.
{const tip=Object.assign(document.createElement('div'),{className:'lok-tip',popover:'manual',role:'tooltip',id:'lok-tip'});document.body.append(tip);let t,left=0;
 const show=b=>{tip.textContent=b.dataset.tip;tip.showPopover();place(tip,b.getBoundingClientRect());b.setAttribute('aria-describedby','lok-tip')},hide=b=>{clearTimeout(t);b.removeAttribute('aria-describedby');if(tip.matches(':popover-open')){tip.hidePopover();left=Date.now()}};
 $$('[data-tip]').forEach(b=>{b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')t=setTimeout(show,Date.now()-left<400?0:500,b)});b.addEventListener('focus',()=>b.matches(':focus-visible')&&show(b));
  for(const n of['pointerleave','blur','click'])b.addEventListener(n,()=>hide(b));b.addEventListener('keydown',e=>e.key==='Escape'&&hide(b))})}

// Right-click menu: data-context="menu-id". Opens after the button is released, or the release would dismiss it.
on('contextmenu','[data-context]',(a,e)=>{e.preventDefault();const m=document.getElementById(a.dataset.context),r=a.getBoundingClientRect(),x=e.clientX||r.left+8,y=e.clientY||r.top+8;
  popAt(m,x,y,e.buttons)});
function popAt(m,x,y,down){const open=()=>setTimeout(()=>{if(!m.matches(':popover-open'))m.showPopover();place(m,{left:x,right:x,top:y,bottom:y-4})});down?addEventListener('pointerup',open,{once:true}):open()}
// Submenus open on hover and with the right arrow; in a menubar an open menu follows the pointer.
on('pointerover','.lok-menu-item',(b,e)=>{if(e.pointerType!=='mouse')return;const own=b.getAttribute('popovertarget'),menu=b.closest('.lok-menu');
  $$('.lok-menu-item[popovertarget][aria-expanded=true]',menu).forEach(o=>o!==b&&document.getElementById(o.getAttribute('popovertarget')).hidePopover());
  if(own){const s=document.getElementById(own);if(!s.matches(':popover-open'))s.showPopover({source:b})}});
on('pointerover','.lok-menubar>[popovertarget]',b=>{const o=b.parentElement.querySelector('[aria-expanded=true]');if(o&&o!==b)document.getElementById(b.getAttribute('popovertarget')).showPopover({source:b})});
on('keydown','.lok-menu-item',(b,e)=>{const id=b.getAttribute('popovertarget');if(KEY(e)==='ArrowRight'&&id){e.preventDefault();document.getElementById(id).showPopover({source:b})}
  const m=b.closest('.lok-menu'),p=document.querySelector(`.lok-menu-item[popovertarget="${m.id}"]`);if(KEY(e)==='ArrowLeft'&&p){e.preventDefault();m.hidePopover();p.focus()}});
// A click on the backdrop closes drawers, the palette and the lightbox; plain dialogs ask for a button.
on('click','.lok-drawer,.lok-palette',(d,e)=>{if(e.target===d)d.close()});
on('click','[data-close]',b=>b.closest('dialog').close());

// Two-click confirm: the first click arms, blur or Esc disarms. Fires "confirm" on the second.
on('click','[data-confirm]',b=>{if(b.classList.contains('is-armed')){disarm(b);b.dispatchEvent(new Event('confirm',{bubbles:true}))}else{b.dataset.label=b.textContent;b.textContent=b.dataset.confirm;b.classList.add('is-armed')}});
const disarm=b=>{if(b.classList.contains('is-armed')){b.classList.remove('is-armed');b.textContent=b.dataset.label}};
on('focusout','[data-confirm]',b=>setTimeout(disarm,150,b));on('keydown','[data-confirm]',(b,e)=>e.key==='Escape'&&disarm(b));
on('click','.lok-vote',b=>{const c=b.querySelector('.lok-count');c.textContent=+c.textContent+(b.getAttribute('aria-pressed')==='true'?1:-1)});

// Field helpers
const say=(i,t='input')=>i.dispatchEvent(new Event(t,{bubbles:true}));
on('click','[data-step]',b=>{const i=b.parentElement.querySelector('input');b.dataset.step>0?i.stepUp():i.stepDown();say(i);say(i,'change')});
on('click','[data-clear]',b=>{const i=b.parentElement.querySelector('input');i.value='';say(i);i.focus()});
on('click','[data-reveal]',b=>{const i=b.parentElement.querySelector('input'),h=i.type==='password';i.type=h?'text':'password';b.textContent=h?W.hide:W.show});
on('input','[data-count]',i=>document.getElementById(i.dataset.count).textContent=`${i.value.length} / ${i.maxLength}`);
on('input','.lok-range2 input',i=>{const [a,b]=$$('input',i.parentElement);if(+a.value>+b.value)i===a?a.value=b.value:b.value=a.value;i.parentElement.style.setProperty('--a',a.value+'%');i.parentElement.style.setProperty('--b',b.value+'%')});
const chip=t=>{const s=Object.assign(document.createElement('span'),{className:'lok-tag',textContent:t});s.append(Object.assign(document.createElement('button'),{type:'button',ariaLabel:W.remove(t)}));return s};
on('keydown','.lok-tags input',(i,e)=>{if(e.isComposing)return;const v=i.value.trim();if((e.key==='Enter'||e.key===',')&&v){e.preventDefault();i.before(chip(v));i.value=''}else if(e.key==='Backspace'&&!i.value)i.previousElementSibling?.remove()});
on('click','.lok-tags button',b=>{const i=b.closest('.lok-tags').querySelector('input');b.parentElement.remove();i.focus()});
for(const [t,v] of[['dragover',1],['dragleave',0],['drop',0]])on(t,'.lok-drop',d=>d.classList.toggle('is-over',!!v));
on('change','.lok-drop input',i=>{i.parentElement.querySelector('small').textContent=[...i.files].map(f=>f.name).join(W.comma)});

// Filterable list, shared by the combobox and the command palette.
function filterList(input,list,pick){const all=$$('.lok-option',list);all.forEach((o,i)=>o.id||=list.id+'-'+i);
  const vis=()=>all.filter(o=>!o.hidden),mark=o=>{all.forEach(x=>x.setAttribute('aria-selected',x===o));o?input.setAttribute('aria-activedescendant',o.id):input.removeAttribute('aria-activedescendant');o?.scrollIntoView({block:'nearest'})};
  const run=q=>{all.forEach(o=>o.hidden=!o.textContent.toLowerCase().includes(q.trim().toLowerCase()));const n=list.querySelector('.lok-none');if(n)n.hidden=vis().length>0;$$('.lok-menu-head',list).forEach(h=>{let x=h.nextElementSibling,s=false;while(x&&!x.matches('.lok-menu-head')){s||=x.matches('.lok-option')&&!x.hidden;x=x.nextElementSibling}h.hidden=!s});mark(vis()[0])};
  input.addEventListener('input',()=>run(input.value));
  input.addEventListener('keydown',e=>{if(e.isComposing)return;const v=vis(),i=v.findIndex(o=>o.getAttribute('aria-selected')==='true'),d={ArrowDown:1,ArrowUp:-1}[e.key];
    if(d&&v.length){e.preventDefault();mark(v[(i+d+v.length)%v.length])}else if(e.key==='Enter'&&v[i]&&input.getAttribute('aria-expanded')!=='false'){e.preventDefault();pick(v[i])}});
  list.addEventListener('pointerdown',e=>e.preventDefault());list.addEventListener('click',e=>{const o=e.target.closest('.lok-option');if(o)pick(o)});
  return run}
$$('[role=combobox][data-list]').forEach(i=>{const l=document.getElementById(i.dataset.list),show=()=>{if(!l.matches(':popover-open')){l.showPopover();l.style.minWidth=i.offsetWidth+'px';i.setAttribute('aria-expanded',true)}place(l,i.getBoundingClientRect())},hide=()=>{if(l.matches(':popover-open'))l.hidePopover();i.setAttribute('aria-expanded',false)};
  const run=filterList(i,l,o=>{i.value=o.firstChild.textContent.trim();hide()});i.addEventListener('input',show);i.addEventListener('click',()=>{run('');show()});i.addEventListener('blur',hide);
  i.addEventListener('keydown',e=>{if(e.key==='Escape'){if(l.matches(':popover-open'))e.preventDefault();hide()}else if(e.key==='ArrowDown')show()})});
$$('.lok-palette').forEach(d=>{const i=d.querySelector('input'),run=filterList(i,d.querySelector('.lok-palette-list'),o=>{d.close();d.dispatchEvent(new CustomEvent('pick',{detail:o}))});
  const open=()=>{i.value='';run('');d.showModal();i.focus()};$$(`[data-palette="${d.id}"]`).forEach(b=>b.addEventListener('click',open));
  addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();d.open?d.close():open()}})});

// Calendar: <div class="lok-cal" data-for="input-id">. Arrow keys move by day and week.
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,0)}-${String(d.getDate()).padStart(2,0)}`;
$$('.lok-cal').forEach(c=>{const field=document.getElementById(c.dataset.for),now=new Date;let sel=field?.value||'',at=sel?new Date(sel+'T00:00'):new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const btn=(t,l,n)=>{const b=Object.assign(document.createElement('button'),{type:'button',className:'lok-btn lok-btn-icon',textContent:t,ariaLabel:l});b.onclick=()=>{at=new Date(at.getFullYear(),at.getMonth()+n,1);draw()};return b};
  function draw(focus){const y=at.getFullYear(),m=at.getMonth(),h=document.createElement('div');h.className='lok-cal-head';h.append(btn('‹',W.prevMonth,-1),new Intl.DateTimeFormat(LANG+'-u-ca-gregory-nu-latn',{year:'numeric',month:'long'}).format(at),btn('›',W.nextMonth,1));
    const out=[h,...Array.from({length:7},(_,k)=>new Intl.DateTimeFormat(LANG+'-u-ca-gregory-nu-latn',{weekday:LANG.startsWith('en')?'short':'narrow'}).format(new Date(2024,0,k+1)))].map(x=>x===h?h:Object.assign(document.createElement('span'),{textContent:x})),first=new Date(y,m,1-(new Date(y,m,1).getDay()+6)%7);
    for(let k=0;k<42;k++){const d=new Date(first.getFullYear(),first.getMonth(),first.getDate()+k),b=Object.assign(document.createElement('button'),{type:'button',className:'lok-cal-day'+(d.getMonth()!==m?' is-out':''),textContent:d.getDate(),ariaLabel:iso(d),tabIndex:iso(d)===iso(at)?0:-1});
      b.setAttribute('aria-pressed',iso(d)===sel);if(iso(d)===iso(now))b.setAttribute('aria-current','date');
      b.onclick=()=>{sel=iso(d);at=d;if(field){field.value=sel;say(field,'change');c.closest('[popover]')?.hidePopover()}draw(!c.closest('[popover]'))};out.push(b)}
    c.replaceChildren(...out);if(focus)c.querySelector('[tabindex="0"]').focus()}
  c.addEventListener('keydown',e=>{const n={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[KEY(e)];if(!n||!e.target.matches('.lok-cal-day'))return;e.preventDefault();at=new Date(at.getFullYear(),at.getMonth(),at.getDate()+n);draw(true)});draw()});

// Lightbox for every .lok-gallery: arrows, Esc, click the backdrop.
{const d=document.createElement('dialog');d.className='lok-lightbox';d.setAttribute('aria-label',W.viewer);
 d.innerHTML='<button class="lok-btn" data-close>'+W.close+'</button><div><img alt=""></div><p></p><nav><button class="lok-btn lok-btn-icon" aria-label="'+W.prevImage+'">‹</button><output></output><button class="lok-btn lok-btn-icon" aria-label="'+W.nextImage+'">›</button></nav>';document.body.append(d);
 let set=[],i=0;const img=d.querySelector('img'),go=n=>{i=(n+set.length)%set.length;img.src=set[i].src;img.alt=set[i].alt;d.querySelector('p').textContent=set[i].alt;d.querySelector('output').value=`${i+1} / ${set.length}`},[p,n]=$$('nav button',d);
 p.onclick=()=>go(i-1);n.onclick=()=>go(i+1);d.addEventListener('keydown',e=>{if(KEY(e)==='ArrowLeft')go(i-1);if(KEY(e)==='ArrowRight')go(i+1)});d.addEventListener('click',e=>{if(e.target===d||e.target.matches('.lok-lightbox>div,.lok-lightbox img'))d.close()});
 on('click','.lok-gallery .lok-thumb',b=>{set=$$('img',b.closest('.lok-gallery'));go(set.indexOf(b.querySelector('img')));d.showModal()})}
on('click','[data-slide]',b=>{const s=document.getElementById(b.dataset.for);s.scrollBy({left:b.dataset.slide*(s.firstElementChild.offsetWidth+12),behavior:calm.matches?'auto':'smooth'})});

// Audio player around a plain <audio>.
$$('.lok-player').forEach(p=>{const a=p.querySelector('audio'),b=p.querySelector('button'),r=p.querySelector('.lok-range'),o=p.querySelector('.lok-time'),t=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,0)}`;
  const up=()=>{const d=a.duration||0;r.max=d||1;r.value=a.currentTime;fill(r);o.textContent=`${t(a.currentTime)} / ${t(d)}`};
  b.onclick=()=>a.paused?a.play():a.pause();r.addEventListener('input',()=>{a.currentTime=r.value});for(const n of['loadedmetadata','timeupdate'])a.addEventListener(n,up);
  for(const n of['play','pause','ended'])a.addEventListener(n,()=>{b.toggleAttribute('data-playing',!a.paused);b.ariaLabel=a.paused?W.play:W.pause});if(a.readyState)up()});

// Sortable table heads; numbers sort as numbers.
on('click','.lok-table th button',b=>{const th=b.parentElement,n=[...th.parentElement.children].indexOf(th),up=th.getAttribute('aria-sort')!=='ascending',body=th.closest('table').tBodies[0];
  $$('th',th.parentElement).forEach(x=>x.removeAttribute('aria-sort'));th.setAttribute('aria-sort',up?'ascending':'descending');
  body.append(...[...body.rows].sort((a,c)=>a.cells[n].textContent.localeCompare(c.cells[n].textContent,'zh',{numeric:true})*(up?1:-1)))});
// Reorder: drag the grip, or focus it and use the arrow keys.
on('pointerdown','.lok-grip',(g,e)=>{const li=g.closest('li'),move=v=>{const o=$$('li',li.parentElement).find(x=>{const r=x.getBoundingClientRect();return x!==li&&v.clientY>r.top&&v.clientY<r.bottom});if(o){const r=o.getBoundingClientRect(),below=li.compareDocumentPosition(o)&4;if(below?v.clientY>r.top+r.height/2:v.clientY<r.top+r.height/2)below?o.after(li):o.before(li)}};
  e.preventDefault();g.focus({focusVisible:false});li.classList.add('is-held');const end=()=>{li.classList.remove('is-held');removeEventListener('pointermove',move);removeEventListener('pointerup',end);removeEventListener('pointercancel',end)};addEventListener('pointermove',move);addEventListener('pointerup',end);addEventListener('pointercancel',end)});
on('keydown','.lok-grip',(g,e)=>{const li=g.closest('li'),o=e.key==='ArrowUp'?li.previousElementSibling:e.key==='ArrowDown'?li.nextElementSibling:null;if(o){e.preventDefault();e.key==='ArrowUp'?o.before(li):o.after(li);g.focus()}});
// Split panes: drag the divider, or focus it and use the arrow keys.
const split=(h,x)=>{const s=h.parentElement,w=Math.max(80,Math.min(x,s.clientWidth-120));s.style.gridTemplateColumns=`${w}px 3px minmax(0,1fr)`};
on('pointerdown','.lok-split>hr',(h,e)=>{e.preventDefault();const m=v=>{const q=h.parentElement.getBoundingClientRect();split(h,RTL?q.right-v.clientX:v.clientX-q.left)},end=()=>{removeEventListener('pointermove',m);removeEventListener('pointerup',end)};addEventListener('pointermove',m);addEventListener('pointerup',end)});
on('keydown','.lok-split>hr',(h,e)=>{const d={ArrowLeft:-16,ArrowRight:16}[KEY(e)];if(d){e.preventDefault();split(h,h.previousElementSibling.offsetWidth+d)}});
