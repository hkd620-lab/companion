// Companion(동행) — 수고하며 사는 이유
// 음성은 브라우저 Web Speech API만 사용한다. (claude.use 의존 없음)
(()=>{
const esc=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let i=0;
const words=t=>t.split(/(\s+)/).map(p=>{const m=p.match(/^([^A-Za-z’']*)([A-Za-z’']+)(.*)$/);return m?`${esc(m[1])}<span class="w">${esc(m[2])}</span>${esc(m[3])}`:esc(p)}).join('');
document.getElementById('list').innerHTML=groups.map(g=>`<section><h2>${esc(g.t)}</h2>${g.v.map(x=>`<article><div class="ref">${esc(x.r)}</div><button class="play" type="button" data-i="${i}">▶ 문장 듣기</button><p class="en" data-i="${i++}">${words(x.en)}</p><p class="ko">${esc(x.ko)}</p><p class="why">${esc(x.w)}</p></article>`).join('')}</section>`).join('');
const texts=groups.flatMap(g=>g.v.map(x=>x.en));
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
function showWord(w){
 const k=key(w),e=DICT[k]||DICT[k.replace(/’s$/,'')];
 pc.innerHTML=`<div class="hw"></div><div class="pr"></div><div class="mn"></div><div class="row"><button type="button" id="again">다시 듣기</button><button type="button" id="slow">천천히</button></div>`;
 pc.querySelector('.hw').textContent=w;
 pc.querySelector('.pr').textContent=e?'['+e[0]+']':'';
 pc.querySelector('.mn').textContent=e?e[1]:'사전에 없는 단어예요.';
 document.getElementById('again').onclick=()=>say(w);
 document.getElementById('slow').onclick=()=>{const r=rate.value;rate.value=0.6;say(w);rate.value=r};
 pop.classList.add('show');say(w);
}

// ── 여러 단어 드래그: 문법 설명은 준비 중 ──────────────
let lastSel='';
function showPhrase(phrase){
 lastSel=phrase;
 pc.innerHTML=`<div class="hw"></div><div class="row"><button type="button" id="hear">듣기</button></div><div class="gram">문법 설명은 준비 중이에요.</div>`;
 const h=pc.querySelector('.hw');h.textContent=phrase;h.style.fontSize='20px';
 document.getElementById('hear').onclick=()=>say(phrase);
 pop.classList.add('show');
}

const list=document.getElementById('list');
list.addEventListener('click',e=>{
 const b=e.target.closest('.play');
 if(b){say(texts[b.dataset.i],list.querySelector(`.en[data-i="${b.dataset.i}"]`));return}
 const w=e.target.closest('.w');
 if(!w)return;
 const s=getSelection();
 if(s&&!s.isCollapsed&&s.toString().trim().split(/\s+/).length>1)return;
 showWord(w.textContent);
});
function checkSel(){
 const s=getSelection();if(!s||s.isCollapsed)return;
 const t=s.toString().replace(/\s+/g,' ').trim();
 if(t.split(' ').length<2)return;
 const p=s.anchorNode&&(s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement)?.closest('.en');
 if(!p)return;
 if(t===lastSel&&pop.classList.contains('show'))return;
 showPhrase(t);
}
document.addEventListener('mouseup',()=>setTimeout(checkSel,10));
document.addEventListener('touchend',()=>setTimeout(checkSel,400));
document.addEventListener('selectionchange',()=>{clearTimeout(window.__st);window.__st=setTimeout(checkSel,700)});
document.getElementById('px').onclick=()=>{pop.classList.remove('show');lastSel='';if(ss)ss.cancel()};
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.getElementById('px').click()});
document.getElementById('stop').addEventListener('click',()=>{if(ss)ss.cancel();clear()});

// ── PWA: 서비스 워커 ────────────────────────────
if('serviceWorker' in navigator){
 window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
}
})();
