// Companion(동행) — 성경 구절 영·한 학습 카드
// 음성은 브라우저 Web Speech API만 사용한다. (claude.use 의존 없음)
(()=>{
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $=id=>document.getElementById(id);
const list=$('list');
const words=t=>{let k=0;return t.split(/(\s+)/).map(p=>{const m=p.match(/^([^A-Za-z’']*)([A-Za-z’']+)(.*)$/);return m?`${esc(m[1])}<span class="w" data-k="${k++}">${esc(m[2])}</span>${esc(m[3])}`:esc(p)}).join('')};
const TL=TopicLib;

// ── 본문 불러오기 (data/ko, data/en 책별 파일. 처음 열 때 저장되어 오프라인에서도 열려요) ──
const bookCache=new Map();
function loadBook(lang,b){
 const k=lang+b;
 if(!bookCache.has(k))bookCache.set(k,fetch(`./data/${lang}/${b}.json`).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).catch(e=>{bookCache.delete(k);throw e}));
 return bookCache.get(k);
}
// 영어(WEB)와 개역한글의 절 번호가 어긋나 영어를 보여 주지 않는 장
const NOEN=new Set(['21:6','44:14','46:13','63:1']);
async function resolveItem(it){
 const [ko,en]=await Promise.all([loadBook('ko',it.b),loadBook('en',it.b).catch(()=>null)]);
 const cut=d=>d.chapters[it.c-1].slice(it.f-1,it.l);
 let enText='';
 if(en&&!NOEN.has(it.b+':'+it.c)){const p=cut(en);if(p.every(Boolean))enText=p.join(' ')}
 return {ref:TL.label(it)+' · '+TL.label(it,'en'),en:enText,ko:cut(ko).join(' '),why:it.why||'',words:it.words||[],t:TL.testament(it.b),custom:true};
}

// ── 주제 저장 ────────────────────────────────────
const KEY='companion-topics-v1',CUR='companion-topic-current';
const BUILTIN={id:'builtin',name:'수고하며 사는 이유'};
function cleanItem(it){
 if(!it||![it.b,it.c,it.f,it.l].every(Number.isInteger))return null;
 const bk=TL.BOOKS[it.b];
 if(!bk||it.c<1||it.c>bk.v.length||it.f<1||it.l<it.f||it.l>bk.v[it.c-1])return null;
 const words=(Array.isArray(it.words)?it.words:[]).slice(0,8).filter(w=>w&&typeof w.w==='string'&&typeof w.ko==='string').map(w=>({w:w.w.slice(0,30),ko:w.ko.slice(0,200)}));
 return {b:it.b,c:it.c,f:it.f,l:it.l,why:typeof it.why==='string'?it.why.slice(0,200):'',words};
}
function readTopics(){
 try{
  const a=JSON.parse(localStorage.getItem(KEY)||'[]');
  return (Array.isArray(a)?a:[]).filter(t=>t&&typeof t.id==='string'&&/^[a-z0-9-]{1,40}$/.test(t.id)&&typeof t.name==='string'&&t.name.trim()&&Array.isArray(t.items))
   .map(t=>({id:t.id,name:t.name.slice(0,40),items:t.items.slice(0,80).map(cleanItem).filter(Boolean)}));
 }catch(e){return []}
}
function writeTopics(a){try{localStorage.setItem(KEY,JSON.stringify(a));return true}catch(e){return false}}
const nameKey=s=>String(s).normalize('NFC').toLowerCase().replace(/\s+/g,'');
// 같은 이름의 주제가 있으면 구절을 보태고, 없으면 새로 만든다.
function addTopic(name,items){
 const all=readTopics(),k=nameKey(name);
 let t=all.find(x=>nameKey(x.name)===k);
 if(!t){t={id:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:name.trim().slice(0,40),items:[]};all.push(t)}
 const have=new Set(t.items.map(x=>[x.b,x.c,x.f,x.l].join(':')));
 items.map(cleanItem).filter(Boolean).forEach(x=>{const id=[x.b,x.c,x.f,x.l].join(':');if(!have.has(id)){have.add(id);t.items.push(x)}});
 t.items=t.items.slice(0,80);
 if(!writeTopics(all))return null;
 return t.id;
}
function deleteTopic(id){writeTopics(readTopics().filter(t=>t.id!==id))}


// ── 내 AI 답변 (드래그한 구간에 묶어 이 기기에 저장. 같은 구간에도 여러 개를 쌓고 덮어쓰지 않는다) ──
const NKEY='companion-notes-v1',NMAX=50,TMAX=6000;
function readNotes(){
 try{
  const o=JSON.parse(localStorage.getItem(NKEY)||'{}'),out={};
  if(!o||typeof o!=='object'||Array.isArray(o))return {};
  Object.keys(o).forEach(k=>{
   if(!Array.isArray(o[k]))return;
   const l=o[k].filter(n=>n&&typeof n.id==='string'&&typeof n.text==='string'&&n.text.trim()&&Number.isInteger(n.a)&&Number.isInteger(n.b)&&n.b>=n.a)
    .map(n=>({id:n.id,a:n.a,b:n.b,phrase:String(n.phrase||'').slice(0,200),text:n.text.slice(0,TMAX),t:+n.t||0}));
   if(l.length)out[k]=l;
  });
  return out;
 }catch(e){return {}}
}
function writeNotes(o){try{localStorage.setItem(NKEY,JSON.stringify(o));setTimeout(updVocabCount,0);return true}catch(e){return false}}
function notesFor(key){return readNotes()[key]||[]}
// 반환: 'ok' | 'dup'(같은 구간에 같은 글이 이미 있음) | 'full'(구절당 개수 초과) | 'fail'(저장 실패)
function addNote(key,n){
 const o=readNotes(),l=o[key]||[],text=n.text.trim().slice(0,TMAX);
 if(l.some(x=>x.a===n.a&&x.b===n.b&&x.text.trim()===text))return 'dup';
 if(l.length>=NMAX)return 'full';
 l.push({id:'n'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),a:n.a,b:n.b,phrase:n.phrase.slice(0,200),text,t:Date.now()});
 o[key]=l;
 return writeNotes(o)?'ok':'fail';
}
// 앱에 미리 들어 있는 해설(사전·구절별 해설·문법 설명)을 그대로 단어장에 저장한다.
function saveKnown(row,ref,lo,hi,phrase,text){
 const b=document.createElement('button');b.type='button';b.id='saveknown';b.textContent='단어장에 저장';
 const m=document.createElement('span');m.className='sk-msg';m.setAttribute('role','status');
 b.onclick=()=>{
  const r=addNote(ref,{a:lo,b:hi,phrase,text});
  m.textContent={ok:'단어장에 저장했어요.',dup:'이미 단어장에 있어요.',full:'이 구절에는 더 저장할 수 없어요(최대 50개).',fail:'저장하지 못했어요.'}[r];
  if(r==='ok'){const i=cards.findIndex(c=>c.ref===ref);if(i>=0)refreshMine(i);const mp=pc.querySelector('.mine2 .mh');}
 };
 row.append(b,m);
}
function delNote(key,id){
 const o=readNotes();if(!o[key])return;
 o[key]=o[key].filter(x=>x.id!==id);if(!o[key].length)delete o[key];
 writeNotes(o);
}
const clean=t=>String(t).replace(/\*\*/g,'').replace(/^#{1,6}\s*/gm,'');
const when=t=>t?new Date(t).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'}):'';
// 노트 한 개를 그린다. 삭제는 두 번 눌러야 지워진다.
function noteEl(key,n,after){
 const d=document.createElement('div');d.className='note';
 const q=document.createElement('div');q.className='nq';q.textContent=(n.phrase?n.phrase+' · ':'')+when(n.t);
 const t=document.createElement('div');t.className='nt';t.textContent=clean(n.text);
 const b=document.createElement('button');b.type='button';b.className='nd';b.textContent='삭제';
 let tm=0;
 b.onclick=()=>{
  if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='정말 삭제?';tm=setTimeout(()=>{b.dataset.armed='';b.textContent='삭제'},3000);return}
  clearTimeout(tm);delNote(key,n.id);after();
 };
 if(n.phrase){const h=document.createElement('button');h.type='button';h.className='nh';h.textContent='▶ 듣기';h.setAttribute('aria-label',n.phrase+' 영어 발음 듣기');h.onclick=()=>say(n.phrase);d.append(q,h,t,b)}else d.append(q,t,b);
 return d;
}
// 카드 아래 '내 AI 답변' 목록(답변이 있을 때만)
function refreshMine(i){
 const c=cards[i];const wrap=list.querySelector(`.mine[data-i="${i}"]`);
 if(!c||!wrap)return;
 const l=notesFor(c.ref);wrap.innerHTML='';
 const tb=list.querySelector(`.vtile[data-i="${i}"] .tb`);if(tb)tb.textContent=l.length?`내 AI 답변 ${l.length}`:'';
 if(!l.length)return;
 const b=document.createElement('button');b.type='button';b.className='minebtn';
 b.textContent=`내 AI 답변 ${l.length}개 보기`;
 b.onclick=()=>openMine(i);
 wrap.append(b);
}
// 카드의 저장한 답변을 팝업으로 보여 준다(스크롤 없이).
let curMine=-1;
function openMine(i){
 const c=cards[i];const dlg=$('minedlg');if(!c||!dlg)return;
 curMine=i;
 $('mine-h').textContent=c.ref+' · 내 AI 답변';
 const box=$('mine-l');box.innerHTML='';
 const l=notesFor(c.ref);
 if(!l.length){box.innerHTML='<p class="hint">저장한 답변이 없어요.</p>'}
 // 같은 구간은 카드 하나로 묶고, 카드를 누르면 그 해석이 열린다.
 const m=new Map();
 l.slice().sort((x,y)=>x.a-y.a||x.t-y.t).forEach(n=>{const id=n.a+'|'+n.b;const it=m.get(id)||{n,cnt:0};it.cnt++;m.set(id,it)});
 const hint=document.createElement('p');hint.className='hint';hint.textContent='카드를 누르면 해석이 열려요.';
 if(m.size)box.append(hint);
 const g=document.createElement('div');g.className='vgrid';
 [...m.values()].forEach(it=>{
  const cd=document.createElement('button');cd.type='button';cd.className='vcard '+(it.n.a===it.n.b?'w':'p');
  cd.setAttribute('aria-label',`${it.n.phrase} 해석 보기`);
  const t=document.createElement('b');t.textContent=it.n.phrase||'(표현)';
  const r=document.createElement('span');r.textContent=(it.n.a===it.n.b?'단어':'구절 표현')+(it.cnt>1?` · 답변 ${it.cnt}`:'');
  cd.append(t,r);cd.onclick=()=>openVocabPop(c.ref,it.n);g.append(cd);
 });
 box.append(g);
 if(!dlg.open)dlg.showModal();
}

// ── 화면 ─────────────────────────────────────────
let topic=BUILTIN,cards=[],filter='all',curBuiltin=true,shownFor=0;
const testamentOf=r=>{const i=TL.BOOKS.findIndex(b=>r.startsWith(b.k+' '));return i<0?'nt':TL.testament(i)};
function builtinCards(){
 return groups.flatMap(g=>g.v.map(x=>({ref:x.r,en:x.en,ko:x.ko,why:x.w,t:testamentOf(x.r),group:g.t})));
}
function render(){
 const vis=cards.map((c,i)=>[c,i]).filter(([c])=>filter==='all'||c.t===filter);
 const card=([c,i])=>`<article data-ai="${i}"><div class="ref">${esc(c.ref)}</div>${c.en?`<button class="play" type="button" data-i="${i}">▶ 문장 듣기</button><p class="en" data-i="${i}">${words(c.en)}</p>`:'<p class="en none">영어 본문은 이 구절에서 표시하지 않아요. (영어 번역본과 절 번호가 달라요)</p>'}<p class="ko">${esc(c.ko)}</p>${c.why?`<p class="why">${c.custom?'<b>내 AI의 설명 </b>':''}${esc(c.why)}</p>`:''}<div class="mine" data-i="${i}"></div></article>`;
 const tile=([c,i])=>`<button type="button" class="vtile" data-i="${i}" aria-label="${esc(c.ref)} 자세히 보기"><span class="tr">${esc(c.ref)}</span><span class="te">${esc(c.en||c.ko)}</span><span class="tk">${c.en?esc(c.ko):''}</span><span class="tb"></span></button>`;
 const secs=curBuiltin
  ?(()=>{const seen=[];vis.forEach(v=>{if(!seen.includes(v[0].group))seen.push(v[0].group)});return seen.map(g=>[g,vis.filter(v=>v[0].group===g)])})()
  :[['ot','구약'],['nt','신약']].map(([t,n])=>[n,vis.filter(x=>x[0].t===t)]).filter(x=>x[1].length);
 let html=secs.map(([g,v])=>`<section><h2>${esc(g)}</h2><div class="tiles">${v.map(tile).join('')}</div></section>`).join('');
 if(html)html+=`<div id="cardstore" hidden>${vis.map(card).join('')}</div><div id="cardpop" hidden role="dialog" aria-modal="true" aria-label="구절 자세히 보기"><div class="cp-panel"><button type="button" class="cp-x" id="cpx" aria-label="닫기">×</button><div id="cpbody"></div></div></div>`;
 list.innerHTML=html||'<p class="empty">이 구분에는 구절이 없어요.</p>';
 vis.forEach(([,i])=>refreshMine(i));
 const n={ot:cards.filter(c=>c.t==='ot').length,nt:cards.filter(c=>c.t==='nt').length};
 $('flt').querySelectorAll('button').forEach(b=>{
  const f=b.dataset.f;b.setAttribute('aria-pressed',String(f===filter));
  b.textContent={all:`전체 ${n.ot+n.nt}`,ot:`구약 ${n.ot}`,nt:`신약 ${n.nt}`}[f];
 });
}
function fillSelect(){
 const sel=$('topic');
 sel.innerHTML='';
 [BUILTIN,...readTopics()].forEach(t=>{const o=document.createElement('option');o.value=t.id;o.textContent=t.name;sel.append(o)});
 sel.value=topic.id;
}
async function showTopic(id){
 const token=++shownFor;
 if(ss)ss.cancel();
 pop.classList.remove('show');lastSel='';
 const custom=id!==BUILTIN.id?readTopics().find(t=>t.id===id):null;
 topic=custom||BUILTIN;curBuiltin=!custom;filter='all';
 try{localStorage.setItem(CUR,topic.id)}catch(e){}
 $('title').textContent=topic.name;document.title=topic.name+' · Companion(동행)';
 $('deltopic').hidden=curBuiltin;$('deltopic').textContent='이 주제 삭제';
 fillSelect();
 if(curBuiltin){cards=builtinCards();render();return}
 cards=[];list.innerHTML='<p class="empty">본문을 불러오는 중이에요…</p>';
 try{
  const got=await Promise.all(custom.items.map(resolveItem));
  if(token!==shownFor)return;
  cards=got;render();
 }catch(e){
  if(token!==shownFor)return;
  list.innerHTML='<p class="empty">본문을 불러오지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요. (한 번 열어 본 책은 오프라인에서도 열려요)</p>';
 }
}

const sel=document.getElementById('voice'),rate=document.getElementById('rate'),note=document.getElementById('note');
const ss=window.speechSynthesis;
let voices=[];

// ── 음성 목록·우선순위 ──────────────────────────────
// 1) Google US English  2) Ava(프리미엄)  3) Evan(고품질)  4) 나머지 영어 음성
const JUNK=/^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Grandma|Grandpa|Rocko|Shelley|Flo|Eddy|Reed|Sandy)/;
const HQ=/premium|enhanced|프리미엄|고급|향상|고품질/i;
const score=v=>{
 if(v.name==='Google US English')return 0;
 if(/^Ava\b/.test(v.name)&&HQ.test(v.name))return 1;
 if(/^Evan\b/.test(v.name)&&HQ.test(v.name))return 2;
 const q=/premium|프리미엄|고급/i.test(v.name)?0:HQ.test(v.name)?10:50;
 const us=/en[-_]US/i.test(v.lang)?0:20;
 const k=['Ava','Zoe','Evan','Nathan','Allison','Tom','Susan','Samantha'].findIndex(p=>v.name.startsWith(p));
 return 100+q+us+(k<0?9:k);
};
function optKey(v){return v.startsWith('m:')?'m:'+(voices[+v.slice(2)]||{}).name:''}
function load(){
 const seen=new Set();
 voices=ss?ss.getVoices().filter(v=>/^en/i.test(v.lang)&&!JUNK.test(v.name)&&!seen.has(v.name+v.lang)&&seen.add(v.name+v.lang)):[];
 voices.sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name));
 let saved='';try{saved=localStorage.getItem('companion-voice')||''}catch(e){}
 sel.innerHTML=voices.map((v,k)=>`<option value="m:${k}">${esc(v.name)} (${esc(v.lang)})</option>`).join('')||'<option value="">음성 없음</option>';
 const pick=[...sel.options].map(o=>o.value).find(v=>saved&&optKey(v)===saved);
 if(pick)sel.value=pick; // 저장된 선택이 없으면 우선순위 1순위가 선택됨
 note.textContent=voices.length?'':'이 브라우저에서는 음성 읽기를 쓸 수 없어요.';
}
if(ss){load();ss.onvoiceschanged=load}else load();
sel.addEventListener('change',()=>{try{localStorage.setItem('companion-voice',optKey(sel.value))}catch(e){}});
try{const r=localStorage.getItem('companion-rate');if(r)rate.value=r}catch(e){}
rate.addEventListener('change',()=>{try{localStorage.setItem('companion-rate',rate.value)}catch(e){}});

// ── 읽기 ────────────────────────────────────────
let cur=null;
const pop=document.getElementById('pop'),pc=document.getElementById('pc');
function clear(){document.querySelectorAll('.en.on').forEach(b=>b.classList.remove('on'))}
function say(text,el){
 clear();
 if(!ss){note.textContent='이 브라우저에서는 음성 읽기를 쓸 수 없어요.';return}
 const val=sel.value||'';
 ss.cancel();
 const u=new SpeechSynthesisUtterance(text);
 const v=val.startsWith('m:')?voices[+val.slice(2)]:null;
 if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';
 u.rate=+rate.value;
 let started=false;const t0=Date.now();
 u.onstart=()=>{started=true};
 u.onend=u.onerror=()=>{
  if(cur!==u)return;
  // 고른 음성이 소리를 안 내면 기본 음성으로 다시 읽는다
  if(v&&!started&&Date.now()-t0<1500&&!u._retry){
   note.textContent=v.name+' 음성이 이 브라우저에서 소리를 내지 않아 기본 음성으로 읽어요.';
   const u2=new SpeechSynthesisUtterance(text);u2.lang='en-US';u2.rate=u.rate;u2._retry=true;
   u2.onend=u2.onerror=()=>{if(cur===u2)clear()};
   cur=u2;ss.speak(u2);return;
  }
  clear()};
 cur=u;if(el)el.classList.add('on');note.textContent='';
 try{ss.speak(u)}catch(err){note.textContent='음성을 재생하지 못했어요.'}
}


// ── 단어 팝업 ───────────────────────────────────
const key=w=>w.toLowerCase().replace(/'/g,'’');
function showWord(w,i,wk){
 const k=key(w),kk=k.replace(/’s$/,''),e=DICT[k]||DICT[kk];
 let ctx=null,ai=false;
 if(curBuiltin){
  const c=(typeof WORDCTX!=='undefined'?WORDCTX:[]).find(x=>x[0]===i&&(key(x[1])===k||key(x[1])===kk));
  if(c)ctx=c[2];
 }else{
  const c=((cards[i]||{}).words||[]).find(x=>key(x.w)===k||key(x.w)===kk);
  if(c){ctx=c.ko;ai=true}
 }
 pc.innerHTML=`<div class="hw"></div><div class="pr"></div><div class="mn"></div><div class="ctx"></div><div class="row"><button type="button" id="again">다시 듣기</button><button type="button" id="slow">천천히</button></div><div class="mine2"></div>`;
 pc.querySelector('.hw').textContent=w;
 pc.querySelector('.pr').textContent=e?'['+e[0]+']':'';
 const mn=pc.querySelector('.mn');
 if(e)mn.textContent=e[1];
 else{
  mn.textContent='이 앱의 사전에 없는 단어예요. ';
  const a=document.createElement('button');a.type='button';a.className='askai';a.textContent='내 AI에게 묻기';
  a.onclick=()=>{const d=pc.querySelector('.ask');if(d){d.open=true;d.scrollIntoView({block:'center',behavior:'smooth'})}};mn.append(a);
 }
 const cx=pc.querySelector('.ctx');
 if(ctx){const b=document.createElement('b');b.textContent=ai?'이 구절에서 (내 AI의 해설) ':'이 구절에서 ';cx.append(b,ctx)}else cx.remove();
 if(e||ctx){
  const parts=['[앱 해설]'];
  if(e)parts.push(`발음 [${e[0]}] · 뜻: ${e[1]}`);
  if(ctx)parts.push(`${ai?'이 구절에서(내 AI의 해설)':'이 구절에서'}: ${ctx}`);
  if(Number.isInteger(wk)&&cards[i])saveKnown(pc.querySelector('.row'),cards[i].ref,wk,wk,w,parts.join('\n'));
 }
 $('again').onclick=()=>say(w);
 $('slow').onclick=()=>{const r=rate.value;rate.value=0.6;say(w);rate.value=r};
 if(Number.isInteger(wk)&&cards[i])mineBox(pc.querySelector('.mine2'),w,i,wk,wk);
 pop.classList.add('show');say(w);
}

// ── 여러 단어 드래그: 문법 설명 ───────────────────────
// 기본 12구절은 GRAM(gram.js)의 설명 중 드래그한 단어와 겹치는 것을 모두 보여 준다.
// 내가 만든 주제의 구절에는 준비된 설명이 없어서, 내 AI에게 물어볼 요청문을 복사할 수 있게 한다.
let lastSel='';
const norm=w=>w.toLowerCase().replace(/'/g,'’');
const gramByVerse={};
function gramFor(vi){
 if(!curBuiltin)return [];
 if(gramByVerse[vi])return gramByVerse[vi];
 const spans=[...document.querySelectorAll(`.en[data-i="${vi}"] .w`)].map(s=>norm(s.textContent));
 const out=[];
 (typeof GRAM!=='undefined'?GRAM:[]).forEach(([v,p,n])=>{
  if(v!==vi)return;
  const P=(p.match(/[A-Za-z’']+/g)||[]).map(norm);
  for(let s=0;s+P.length<=spans.length;s++){
   if(P.every((w,k)=>spans[s+k]===w)){out.push({a:s,b:s+P.length-1,p,n});break}
  }
 });
 return gramByVerse[vi]=out.sort((x,y)=>x.a-y.a||y.b-x.b);
}
async function copyText(text,fallback){
 try{await navigator.clipboard.writeText(text);return true}
 catch(e){if(fallback){fallback.value=text;fallback.hidden=false;fallback.focus();fallback.select()}return false}
}
function showPhrase(phrase,verse,ks){
 lastSel=phrase;
 const lo=Math.min(...ks),hi=Math.max(...ks);
 const hits=gramFor(verse).filter(g=>g.a<=hi&&g.b>=lo);
 pc.innerHTML=`<div class="hw"></div><div class="row"><button type="button" id="hear">듣기</button></div><div class="gram"></div><div class="mine2"></div>`;
 const h=pc.querySelector('.hw');h.textContent=phrase;h.style.fontSize='20px';
 const box=pc.querySelector('.gram');
 if(hits.length){
  hits.forEach(g=>{
   const d=document.createElement('div');d.className='gi';
   const q=document.createElement('div');q.className='gq';q.textContent=g.p;
   const t=document.createElement('div');t.textContent=g.n;
   d.append(q,t);box.append(d);
  });
 }else if(curBuiltin){
  box.textContent='이 부분의 문법 설명은 아직 없어요. 문장의 한 덩어리(절이나 구)를 드래그해 보세요.';
 }else{
  box.textContent='이 구절에는 아직 준비된 문법 설명이 없어요. 아래에서 내 AI에게 물어볼 수 있어요.';
 }
 const ws=[...document.querySelectorAll(`.en[data-i="${verse}"] .w`)].filter(s=>{const k=+s.dataset.k;return k>=lo&&k<=hi}).map(s=>s.textContent);
 if(ws.length<=10){
  const gl=ws.map(w=>{const k=key(w),e=DICT[k]||DICT[k.replace(/’s$/,'')];return e?`${w} ${e[1]}`:''}).filter(Boolean);
  if(gl.length){const d=document.createElement('div');d.className='gw';d.textContent='단어: '+gl.join(' · ');box.append(d)}
 }
 mineBox(pc.querySelector('.mine2'),phrase,verse,lo,hi);
 if(hits.length&&cards[verse])saveKnown(pc.querySelector('.row'),cards[verse].ref,lo,hi,phrase,['[앱 해설]',...hits.map(g=>`${g.p}: ${g.n}`)].join('\n'));
 $('hear').onclick=()=>say(phrase);
 pop.classList.add('show');
}
const AIKEY='companion-ai-pick';
const AIS=[
 {n:'ChatGPT',u:'https://chatgpt.com/',q:'?q='},
 {n:'Gemini',u:'https://gemini.google.com/app'},
 {n:'Grok',u:'https://grok.com/',q:'?q='},
 {n:'Claude',u:'https://claude.ai/new',q:'?q='},
 {n:'카카오 모두의 AI 톡톡박사',u:'https://ai4all.kakao.com/'}
];
// 드래그한 구간과 겹치는 내 AI 답변 보기 + 새 답변 물어보기·붙여넣기·저장
function mineBox(host,phrase,verse,lo,hi){
 const c=cards[verse]||{},key=c.ref;
 const head=document.createElement('div');head.className='mh';
 const listEl=document.createElement('div');
 function drawList(){
  const l=notesFor(key).filter(n=>n.a<=hi&&n.b>=lo).sort((x,y)=>x.t-y.t);
  head.textContent=l.length?`내 AI 답변 ${l.length}개 (이 구간과 겹치는 것)`:'';
  listEl.innerHTML='';
  l.forEach(n=>listEl.append(noteEl(key,n,()=>{drawList();refreshMine(verse)})));
 }
 const det=document.createElement('details');det.className='ask';
 const sum=document.createElement('summary');sum.textContent='내 AI에게 물어서 저장하기';det.append(sum);
 const hb=document.createElement('button');hb.type='button';hb.className='howbtn';hb.textContent='▶ 한눈에 보기 (애니메이션)';hb.setAttribute('data-how','1');det.append(hb);
 const p=document.createElement('p');p.className='hint';p.textContent='질문 종류를 고르고 물어볼 AI를 누르면 요청문이 복사되고 그 AI가 열려요. 받은 답을 복사해 돌아와 붙여넣고 저장하세요. 같은 구간에 여러 개를 저장해도 서로 덮어쓰지 않아요.';
 const cp=document.createElement('button');cp.type='button';cp.textContent='요청문 복사';
 const fb=document.createElement('textarea');fb.rows=3;fb.readOnly=true;fb.hidden=true;fb.setAttribute('aria-label','복사할 요청문');
 const ta=document.createElement('textarea');ta.rows=5;ta.maxLength=TMAX;ta.placeholder='AI의 답변을 여기에 붙여넣으세요.';ta.setAttribute('aria-label','내 AI 답변');
 const pb=document.createElement('button');pb.type='button';pb.textContent='복사한 답변 붙여넣기';
 pb.onclick=async()=>{try{const t=await navigator.clipboard.readText();if(t.trim()){ta.value=t;m4.textContent='클립보드의 내용을 붙여넣었어요. 확인하고 저장하세요.'}else m4.textContent='클립보드가 비어 있어요.'}catch(e){m4.textContent='자동으로 붙여넣지 못했어요. 아래 칸에 직접 붙여넣어 주세요.';ta.focus()}};
 const sv=document.createElement('button');sv.type='button';sv.className='pri';sv.textContent='이 구간에 저장';
 const mk=()=>{const m=document.createElement('p');m.className='hint';m.setAttribute('role','status');return m};
 const m1=mk(),m2=mk(),m3=mk(),m4=mk();
const one=lo===hi;
 // 열린 질문: 자유롭게 쓴 말을 그대로 요청으로 쓰고, 구절 정보와 짧게 답하라는 규칙만 덧붙인다.
 const QS=one?[
  ['발음과 뜻',`‘${phrase}’의 발음(IPA), 한국어 유사발음, 이 구절에서의 뜻을 알려줘`],
  ['예문 3개',`‘${phrase}’를 쓴 쉬운 영어 예문 3개와 한국어 번역`],
  ['어원·쓰임',`‘${phrase}’의 쓰임과 자주 같이 쓰는 표현`]
 ]:[
  ['뜻과 문법',`‘${phrase}’의 뜻과 문법을 알려줘`],
  ['예문 5개',`‘${phrase}’와 같은 표현·문법을 쓴 쉬운 영어 예문 5개와 한국어 번역`],
  ['쉽게 풀기',`이 구절에서 ‘${phrase}’가 무슨 뜻인지 쉬운 말로 풀어줘`]
 ];
 const qin=document.createElement('textarea');qin.rows=3;qin.maxLength=600;qin.setAttribute('aria-label','묻고 싶은 것 자유롭게 쓰기');
 qin.placeholder=`궁금한 것을 편하게 쓰세요. 예) ${phrase}의 용법을 쓴 다른 예문 5개 / 이 표현은 왜 이렇게 써? / 비슷한 표현과 차이는?`;
 const chips=document.createElement('div');chips.className='aibtns qchips';
 QS.forEach(([n,t])=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.onclick=()=>{qin.value=t;upPv();qin.focus()};chips.append(b)});
 const ctxChk=document.createElement('input');ctxChk.type='checkbox';ctxChk.checked=true;ctxChk.id='ctxchk';
 const ctxLab=document.createElement('label');ctxLab.className='ctxlab';ctxLab.htmlFor='ctxchk';ctxLab.append(ctxChk,' 구절과 선택한 표현도 함께 보내기');
 const pv=document.createElement('textarea');pv.rows=5;pv.readOnly=true;pv.setAttribute('aria-label','만들어진 요청문 미리보기');pv.className='pv';
 const reqNow=()=>{
  const u=qin.value.trim();if(!u)return '';
  const head=ctxChk.checked?`영어 성경(World English Bible)을 공부하고 있어요.\n기준 구절: ${c.ref}\n${c.en}\n선택한 표현: ‘${phrase}’\n\n`:'';
  return `${head}질문: ${u}\n\n답변 규칙: 한국어로, 질문에 필요한 내용만 짧게 답해 주세요. 인사말, 서론, 결론, 반복 설명은 쓰지 마세요. 길게 설명해 달라고 한 경우에는 그에 맞게 답해 주세요.`;
 };
 const upPv=()=>{pv.value=reqNow()||'(위 칸에 질문을 쓰면 여기에 AI에게 보낼 요청문이 만들어져요)'};
 qin.addEventListener('input',upPv);ctxChk.addEventListener('change',upPv);
 setTimeout(upPv,0);
 cp.onclick=async()=>{
  if(!reqNow()){m2.textContent='먼저 묻고 싶은 것을 위 칸에 써 주세요.';qin.focus();return}
  const ok=await copyText(reqNow(),fb);
  m2.textContent=ok?'요청문을 복사했어요. 쓰시는 AI에 붙여넣으세요.':'자동 복사가 안 돼서 위에 띄웠어요. 직접 복사해 주세요.';
 };
 // 물어볼 AI를 골라 바로 열기: 요청문을 복사하고 그 AI의 새 창을 연다.
 // 물어볼 AI를 하나 누르면: 요청문 복사 + 그 AI 새 창 열기
 const goAI=a=>{
  if(!reqNow()){m3.textContent='먼저 묻고 싶은 것을 위 칸에 쓰거나 아래 예시를 눌러 주세요.';qin.focus();return}
  const u=a.q&&encodeURIComponent(reqNow()).length<1800?a.u+a.q+encodeURIComponent(reqNow()):a.u;
  window.open(u,'_blank','noopener,noreferrer');
  copyText(reqNow(),fb).then(ok=>{m3.textContent=ok?`요청문을 복사하고 ${a.n}을(를) 열었어요. 입력창이 비어 있으면 붙여넣기(Ctrl/⌘+V) 하세요. 답을 받으면 복사해서 이 창으로 돌아오세요.`:`${a.n}을(를) 열었어요. 위에 띄운 요청문을 복사해 붙여넣으세요.`});
 };
 const aibtns=document.createElement('div');aibtns.className='aibtns';
 AIS.forEach(a=>{const b=document.createElement('button');b.type='button';b.textContent=a.n;b.onclick=()=>goAI(a);aibtns.append(b)});
 const arow=document.createElement('div');arow.className='airow';arow.append(ctxLab);
 sv.onclick=()=>{
  if(!ta.value.trim()){m4.textContent='저장할 답변을 붙여넣어 주세요.';ta.focus();return}
  const r=addNote(key,{a:lo,b:hi,phrase,text:ta.value});
  m4.textContent={ok:'저장했어요. 카드 아래 ‘내 AI 답변’에서도 다시 볼 수 있어요.',dup:'같은 구간에 같은 답변이 이미 저장되어 있어요.',full:'이 구절에는 더 저장할 수 없어요(최대 50개). 안 쓰는 답변을 지워 주세요.',fail:'저장하지 못했어요. 이 브라우저에서 저장이 막혀 있을 수 있어요.'}[r];
  if(r==='ok'){ta.value='';drawList();refreshMine(verse);done.hidden=false;m4.textContent=''}
 };
 const box=(n,t,...kids)=>{const d=document.createElement('div');d.className='box';const hh=document.createElement('p');hh.className='bh';const i=document.createElement('i');i.textContent=n;hh.append(i,' '+t);d.append(hh,...kids);return d};
 const done=document.createElement('div');done.className='sv-done';done.hidden=true;
 const dmsg=document.createElement('p');dmsg.className='sv-ok';dmsg.textContent='✓ 저장했어요';
 const dchk=document.createElement('button');dchk.type='button';dchk.className='pri';dchk.textContent='저장한 답 확인하기';
 dchk.onclick=()=>openVocabPop(key,{a:lo,b:hi,phrase});
 const dnew=document.createElement('button');dnew.type='button';dnew.textContent='새 질문 하기';
 const drow=document.createElement('div');drow.className='arow';drow.append(dchk,dnew);done.append(dmsg,drow);
 const ins=t=>{const q=document.createElement('p');q.className='hint';q.textContent=t;return q};
 const STEPS=[
  ['질문 쓰기',box('①','내 질문 쓰기 (자유롭게)',qin,chips,arow,m1)],
  ['요청문 확인',box('②','요청문이 만들어졌어요. 확인하고 복사',pv,cp,fb,m2)],
  ['AI에서 묻기',box('③','AI에서 물어보기',ins('아래 AI를 누르면 요청문이 자동으로 복사되고 그 AI가 새 창으로 열려요. 그 창의 입력창에 붙여넣고(⌘/Ctrl+V) 엔터(보내기)를 누르세요. 답이 나오면 그 답을 복사하세요.'),aibtns,m3)],
  ['답 저장·확인',box('④','AI의 답을 앱에 저장하고 확인',ins('답을 복사해서 이 창으로 돌아오세요. ‘복사한 답변 붙여넣기’를 누르면 아래 칸에 들어가요. 내용을 확인하고 저장하세요.'),pb,ta,sv,m4,done)]
 ];
 const stepper=document.createElement('ol');stepper.className='stepper';
 STEPS.forEach(([t],k)=>{const li=document.createElement('li');const n=document.createElement('i');n.textContent=k+1;li.append(n,' '+t);stepper.append(li)});
 const panels=STEPS.map(([,bx],k)=>{
  const pn=document.createElement('div');pn.className='stp-panel';pn.hidden=true;
  const nav=document.createElement('div');nav.className='stp-nav';
  if(k>0){const pr=document.createElement('button');pr.type='button';pr.textContent='◀ 이전';pr.onclick=()=>showStep(k-1);nav.append(pr)}
  if(k<STEPS.length-1){const nx=document.createElement('button');nx.type='button';nx.className='pri';nx.textContent=k===2?'답을 복사했어요 ▶':'다음 ▶';
   nx.onclick=()=>{if(k===0&&!reqNow()){m1.textContent='묻고 싶은 것을 먼저 써 주세요. 아래 예시 버튼을 눌러도 돼요.';qin.focus();return}showStep(k+1)};nav.append(nx)}
  pn.append(bx,nav);return pn;
 });
 function showStep(k){
  panels.forEach((pn,i)=>{pn.hidden=i!==k});
  [...stepper.children].forEach((li,i)=>{li.className=i<k?'done':i===k?'cur':''});
  if(k===1)upPv();
 }
 dnew.onclick=()=>{qin.value='';ta.value='';m1.textContent='';m2.textContent='';m3.textContent='';m4.textContent='';done.hidden=true;upPv();showStep(0);qin.focus()};
 det.append(stepper,...panels);
 showStep(0);
 host.append(head,listEl,det);
 drawList();
}

function openCard(i){
 const cp=$('cardpop'),store=$('cardstore');if(!cp||!store)return;
 closeCard(true);
 const art=store.querySelector(`article[data-ai="${i}"]`);if(!art)return;
 $('cpbody').append(art);cp.hidden=false;cp.scrollTop=0;
 const panel=cp.querySelector('.cp-panel');if(panel)panel.scrollTop=0;
}
function closeCard(keepPop){
 const cp=$('cardpop'),store=$('cardstore');if(!cp||!store)return;
 const body=$('cpbody');[...body.children].forEach(a=>store.append(a));
 cp.hidden=true;
 if(!keepPop){pop.classList.remove('show');lastSel='';if(ss)ss.cancel()}
}
list.addEventListener('click',e=>{
 const tl=e.target.closest('.vtile');if(tl){openCard(+tl.dataset.i);return}
 if(e.target.id==='cardpop'||e.target.closest('#cpx')){closeCard();return}
 const b=e.target.closest('.play');
 if(b){say(cards[b.dataset.i].en,list.querySelector(`.en[data-i="${b.dataset.i}"]`));return}
 const w=e.target.closest('.w');
 if(!w)return;
 const s=getSelection();
 if(s&&!s.isCollapsed&&s.toString().trim().split(/\s+/).length>1)return;
 showWord(w.textContent,+w.closest('.en').dataset.i,+w.dataset.k);
});
function checkSel(){
 const s=getSelection();if(!s||s.isCollapsed)return;
 const t=s.toString().replace(/\s+/g,' ').trim();
 if(t.split(' ').length<2)return;
 const p=s.anchorNode&&(s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement)?.closest('.en');
 if(!p||p.classList.contains('none'))return;
 if(t===lastSel&&pop.classList.contains('show'))return;
 const r=s.getRangeAt(0);
 const ks=[...p.querySelectorAll('.w')].filter(w=>r.intersectsNode(w)).map(w=>+w.dataset.k);
 if(!ks.length)return;
 showPhrase(t,+p.dataset.i,ks);
}
document.addEventListener('mouseup',()=>{clearTimeout(window.__st);setTimeout(checkSel,10)});
document.addEventListener('touchend',()=>setTimeout(checkSel,400));
// 마우스를 누르고 있는 동안(드래그 중)에는 해석을 띄우지 않고, 떼면 띄운다.
let mdown=false;
document.addEventListener('mousedown',e=>{if(e.button===0)mdown=true},true);
document.addEventListener('mouseup',()=>{mdown=false},true);
window.addEventListener('blur',()=>{mdown=false});
document.addEventListener('selectionchange',()=>{clearTimeout(window.__st);if(mdown)return;window.__st=setTimeout(checkSel,700)});
$('px').onclick=()=>{pop.classList.remove('show');lastSel='';if(ss)ss.cancel()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('cardpop')&&!$('cardpop').hidden&&!pop.classList.contains('show')&&!$('add').open&&!$('vocab').open&&!$('minedlg').open&&!$('howdlg').open&&!$('vpop').open){closeCard();return}if(e.key==='Escape'&&!$('add').open&&!$('vocab').open&&!$('minedlg').open&&!$('howdlg').open&&!$('vpop').open)$('px').click()});
$('stop').addEventListener('click',()=>{if(ss)ss.cancel();clear()});

// ── 주제 전환·삭제·구약/신약 구분 ────────────────────
$('topic').addEventListener('change',e=>showTopic(e.target.value));
$('flt').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;filter=b.dataset.f;render()});
let delTimer=0;
$('deltopic').addEventListener('click',()=>{
 const b=$('deltopic');
 if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='정말 삭제할까요?';delTimer=setTimeout(()=>{b.dataset.armed='';b.textContent='이 주제 삭제'},4000);return}
 clearTimeout(delTimer);b.dataset.armed='';
 deleteTopic(topic.id);showTopic(BUILTIN.id);
});

// ── 단어장: 저장한 내 AI 답변(단어·구절 표현)을 한곳에 모아 보기 ──────────
const vdlg=$('vocab');let vfilter='all';
function updVocabCount(){
 const n=Object.values(readNotes()).reduce((s,l)=>s+l.length,0);
 $('vocabbtn').textContent=n?`단어장 ${n}`:'단어장';
}
// 이 카드(구절 라벨)가 어느 주제에 있는지: 기본 주제이거나 내가 만든 주제
function ownerOf(key){
 if(builtinCards().some(c=>c.ref===key))return BUILTIN.id;
 const t=readTopics().find(t=>t.items.some(it=>TL.label(it)+' · '+TL.label(it,'en')===key));
 return t?t.id:null;
}
async function gotoCard(key){
 const id=ownerOf(key);if(!id)return;
 vdlg.close();
 if(id!==topic.id)await showTopic(id);
 else if(filter!=='all'){filter='all';render()}
 const idx=cards.findIndex(c=>c.ref===key);
 if(idx>=0)openCard(idx);
}
// 단어장 항목을 누르면 해석을 팝업으로 보여 준다.
function openVocabPop(ref,n){
 const dlg=$('vpop');if(!dlg)return;
 const same=(readNotes()[ref]||[]).filter(x=>x.a===n.a&&x.b===n.b).sort((x,y)=>x.t-y.t);
 if(!same.length){if(dlg.open)dlg.close();return}
 $('vpop-h').textContent=n.phrase||'(표현)';
 const b=$('vpop-b');b.innerHTML='';
 const row=document.createElement('div');row.className='vp-row';
 const hear=document.createElement('button');hear.type='button';hear.textContent='▶ 영어로 듣기';hear.onclick=()=>say(n.phrase);
 const tag=document.createElement('span');tag.className='vt';tag.textContent=(n.a===n.b?'단어':'구절 표현')+' · '+ref;
 row.append(hear,tag);
 if(ownerOf(ref)){const g=document.createElement('button');g.type='button';g.textContent='카드에서 보기';g.onclick=()=>{dlg.close();gotoCard(ref)};row.append(g)}
 b.append(row);
 if(n.a===n.b){
  const k=key(n.phrase),e=DICT[k]||DICT[k.replace(/’s$/,'')];
  if(e){const d=document.createElement('div');d.className='box';const h=document.createElement('p');h.className='bh';h.textContent='사전';const t=document.createElement('p');t.textContent=`[${e[0]}] ${e[1]}`;d.append(h,t);b.append(d)}
 }
 same.forEach((x,i)=>{
  const d=document.createElement('div');d.className='box';
  const h=document.createElement('p');h.className='bh';h.textContent=same.length>1?`내 AI 답변 ${i+1}/${same.length}`:'내 AI 답변';
  const t=document.createElement('div');t.className='nt';t.textContent=clean(x.text);
  const del=document.createElement('button');del.type='button';del.className='nd2';del.textContent='삭제';
  let tm=0;del.onclick=()=>{
   if(del.dataset.armed!=='1'){del.dataset.armed='1';del.textContent='정말 삭제?';tm=setTimeout(()=>{del.dataset.armed='';del.textContent='삭제'},3000);return}
   clearTimeout(tm);delNote(ref,x.id);
   const i2=cards.findIndex(c=>c.ref===ref);if(i2>=0)refreshMine(i2);
   drawVocab();if($('minedlg').open&&curMine>=0)openMine(curMine);openVocabPop(ref,n);
  };
  d.append(h,t,del);b.append(d);
 });
 if(!dlg.open){if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')}
}
// 단어장: 단어 카드와 구절 표현 카드로 나누어 보여 주고, 카드를 누르면 해석이 팝업으로 뜬다.
function drawVocab(){
 const all=readNotes(),q=$('vq').value.trim().toLowerCase(),box=$('vl');
 box.innerHTML='';
 // 같은 구절·같은 구간은 카드 하나로 묶는다.
 const items=new Map();
 Object.keys(all).forEach(k=>all[k].forEach(n=>{
  if(vfilter==='w'&&n.a!==n.b)return;if(vfilter==='p'&&n.a===n.b)return;
  if(q&&!(n.phrase+' '+n.text+' '+k).toLowerCase().includes(q))return;
  const id=k+'|'+n.a+'|'+n.b;
  const it=items.get(id)||{k,n,cnt:0,last:0};it.cnt++;it.last=Math.max(it.last,n.t);items.set(id,it);
 }));
 const list=[...items.values()].sort((x,y)=>y.last-x.last);
 const total=Object.keys(all).reduce((s,k)=>s+all[k].length,0);
 $('vmsg').textContent=total?`카드 ${list.length}개 · 답변 ${total}개`:'아직 저장한 답변이 없어요. 구절의 영어 단어를 누르거나 여러 단어를 드래그한 뒤, 팝업의 ‘내 AI에게 물어서 저장하기’를 써 보세요.';
 const sec=(title,arr)=>{
  if(!arr.length)return;
  const s=document.createElement('section');s.className='vsec';
  const h=document.createElement('h3');h.textContent=`${title} ${arr.length}`;
  const g=document.createElement('div');g.className='vgrid';
  arr.forEach(it=>{
   const c=document.createElement('button');c.type='button';c.className='vcard'+(it.n.a===it.n.b?' w':' p');
   c.setAttribute('aria-label',`${it.n.phrase} 해석 보기`);
   const t=document.createElement('b');t.textContent=it.n.phrase||'(표현)';
   const r=document.createElement('span');r.textContent=it.k.split(' · ')[0]+(it.cnt>1?` · 답변 ${it.cnt}`:'');
   c.append(t,r);c.onclick=()=>openVocabPop(it.k,it.n);g.append(c);
  });
  s.append(h,g);box.append(s);
 };
 sec('단어 카드',list.filter(x=>x.n.a===x.n.b));
 sec('구절 표현 카드',list.filter(x=>x.n.a!==x.n.b));
}
$('vocabbtn').addEventListener('click',()=>{$('vq').value='';vfilter='all';$('vf').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.f==='all')));drawVocab();$('vcopymsg').textContent='';if(vdlg.showModal)vdlg.showModal();else vdlg.setAttribute('open','')});
$('vq').addEventListener('input',drawVocab);
$('vf').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;vfilter=b.dataset.f;$('vf').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));drawVocab()});
$('vcopy').addEventListener('click',async()=>{
 const all=readNotes();
 const txt=Object.keys(all).map(k=>`■ ${k}\n`+all[k].slice().sort((x,y)=>x.a-y.a||x.t-y.t).map(n=>`- [${n.a===n.b?'단어':'구절 표현'}] ${n.phrase}\n${n.text}`).join('\n\n')).join('\n\n');
 if(!txt){$('vcopymsg').textContent='복사할 내용이 없어요.';return}
 const ok=await copyText(txt,null);
 $('vcopymsg').textContent=ok?'단어장 전체를 복사했어요. 메모 앱 등에 붙여넣어 보관할 수 있어요.':'자동 복사가 안 됐어요. 이 브라우저에서는 복사가 막혀 있을 수 있어요.';
});
updVocabCount();
window.CompanionApp={addTopic,showTopic,loadBook,resolveItem,readTopics};
let first=BUILTIN.id;
try{first=localStorage.getItem(CUR)||first}catch(e){}
showTopic(first);

// ── PWA: 서비스 워커 ────────────────────────────
if('serviceWorker' in navigator){
 window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
 // 새 버전이 활성화되면 안내 띠를 보여 준다(자동으로 새로고침하지 않아 입력 중인 내용이 사라지지 않는다).
 if(navigator.serviceWorker.controller){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(document.getElementById('newver'))return;
   const b=document.createElement('div');b.id='newver';b.setAttribute('role','status');
   const t=document.createElement('span');t.textContent='새 버전이 있어요. ';
   const r=document.createElement('button');r.type='button';r.textContent='새로고침';r.onclick=()=>location.reload();
   const x=document.createElement('button');x.type='button';x.textContent='나중에';x.onclick=()=>b.remove();
   b.append(t,r,x);document.body.append(b);
  });
 }
}
})();
