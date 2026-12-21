// '주제 추가' 창 — 미리 만든 주제 고르기, 내 AI에게 물어서 찾기(요청문 복사 → 답변 붙여넣기 → 본문과 대조), 구약/신약 따로 고르기
(()=>{
const TL=TopicLib,$=id=>document.getElementById(id);
const dlg=$('add');
const steps=['s1','s2','s3'];
const go=n=>{steps.forEach((s,i)=>$(s).hidden=i!==n)};
let cand=[],back=0;   // cand: 고를 수 있는 구절 목록, back: 구절 선택 화면에서 '뒤로' 갈 단계

function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}

// ── 1단계: 주제 입력과 미리 만든 주제 ────────────────
function drawChips(){
 const q=$('at-q').value,hits=TL.findTopics(q,TOPICS),box=$('at-chips');
 box.innerHTML='';
 const order=[...hits,...TOPICS.filter(t=>!hits.includes(t))];
 order.forEach(t=>{
  const b=el('button',hits.includes(t)?'hit':'',t.name);b.type='button';b.title=t.desc;
  b.addEventListener('click',()=>pickPreset(t));box.append(b);
 });
 $('at-hint').textContent=!q.trim()?'아래 주제를 고르거나, 보고 싶은 주제를 위 칸에 말로 적어 보세요.'
  :hits.length?`비슷한 주제: ${hits.map(t=>t.name).join(', ')} — 눌러서 구절을 확인하세요.`
  :'비슷한 미리 만든 주제가 없어요. 아래 ‘내 AI에게 물어서 찾기’를 눌러 보세요.';
}
$('at-q').addEventListener('input',drawChips);

async function pickPreset(t){
 const items=[];
 [['ot',t.ot],['nt',t.nt]].forEach(([g,refs])=>refs.forEach(s=>{const r=TL.parseRef(s);if(!r.error)items.push({r,why:'',words:[],quote:'',state:'preset'})}));
 cand=items;back=0;
 $('at-name').value=t.name;
 await showPick('미리 만든 주제 「'+t.name+'」의 구절이에요. '+t.desc+'. 필요한 것만 골라 카드로 추가하세요.',[]);
}

// ── 2단계: 내 AI에게 물어서 찾기 ─────────────────────
function drawPrompt(){
 const ot=$('at-ot').checked,nt=$('at-nt').checked;
 $('at-prompt').value=(ot||nt)?TL.buildPrompt({topic:$('at-q').value.trim(),ot,nt,n:+$('at-n').value}):'구약이나 신약 중 하나는 골라 주세요.';
 $('at-copy').disabled=!(ot||nt);
}
$('at-ai').addEventListener('click',()=>{
 if(!$('at-q').value.trim()){$('at-hint').textContent='먼저 위 칸에 주제를 적어 주세요. 예) 복음이 무엇인지 알려주는 성경구절';$('at-q').focus();return}
 $('at-msg').textContent='';drawPrompt();go(1);
});
['at-ot','at-nt','at-n'].forEach(id=>$(id).addEventListener('change',drawPrompt));
$('at-back2').addEventListener('click',()=>go(0));
$('at-copy').addEventListener('click',async()=>{
 const t=$('at-prompt');
 try{await navigator.clipboard.writeText(t.value);$('at-msg').textContent='요청문을 복사했어요. 쓰시는 AI에 붙여넣으세요.'}
 catch(e){t.focus();t.select();$('at-msg').textContent='자동 복사가 안 됐어요. 선택된 글을 직접 복사해 주세요.'}
});

// 답변 검사: 구절이 실제로 있는지(책·장·절), 적어 준 인용문이 본문과 맞는지를 확인한다.
// 카드에 보이는 본문은 언제나 이 앱의 개역한글·영어 본문이며, AI가 적은 글은 '내 AI의 설명'으로만 따로 표시한다.
$('at-check').addEventListener('click',async()=>{
 const ans=TL.extractAnswer($('at-answer').value);
 if(ans.error){$('at-msg').textContent=ans.error;return}
 const seen=new Set(),good=[],rej=[];
 for(const it of ans.items){
  const r=TL.parseRef(it.ref);
  if(r.error){rej.push({ref:it.ref,why:r.error});continue}
  const id=[r.b,r.c,r.f,r.l].join(':');
  if(seen.has(id)){rej.push({ref:it.ref,why:'같은 구절이 이미 있어요'});continue}
  seen.add(id);good.push({r,why:it.why,words:it.words,quote:it.quote});
 }
 if(!good.length){$('at-msg').textContent='실제로 있는 구절이 하나도 없어요. 다시 물어보거나 요청문을 확인해 보세요.';return}
 $('at-msg').textContent='본문과 대조하는 중이에요…';
 try{
  for(const g of good){const c=await CompanionApp.resolveItem({b:g.r.b,c:g.r.c,f:g.r.f,l:g.r.l});g.state=TL.quoteState(g.quote,c.ko)}
 }catch(e){$('at-msg').textContent='본문을 불러오지 못해 대조하지 못했어요. 인터넷에 연결한 뒤 다시 눌러 주세요.';return}
 cand=good;back=1;
 if(!$('at-name').value.trim())$('at-name').value=ans.topic||$('at-q').value.trim().slice(0,40);
 await showPick(ans.via==='scan'?'JSON 형식이 아니어서 답변 속 구절 표기만 찾았어요. 설명과 단어 해설은 가져오지 못했어요.':'',rej);
});

// ── 3단계: 구약·신약 따로 고르기 ─────────────────────
const stateText={
 exact:['✓ 적어 준 인용문이 본문과 같아요',''],
 close:['△ 인용문의 표현이 조금 달라요(번역본 차이일 수 있어요)',''],
 diff:['⚠ 적어 준 인용문이 이 구절 본문과 달라요. 구절 번호가 틀렸을 수 있어요','warn'],
 none:['인용문이 없어서 구절이 실제로 있는지만 확인했어요',''],
 preset:['','']
};
async function showPick(intro,rej){
 $('at-msg3').textContent=intro||'';
 const g=$('at-groups');g.innerHTML='';
 let texts;
 try{texts=await Promise.all(cand.map(c=>CompanionApp.resolveItem({b:c.r.b,c:c.r.c,f:c.r.f,l:c.r.l})))}
 catch(e){$('at-msg3').textContent='본문을 불러오지 못했어요. 인터넷에 연결한 뒤 다시 시도해 주세요.';go(back);return}
 [['ot','구약'],['nt','신약']].forEach(([t,name])=>{
  const rows=cand.map((c,i)=>[c,i]).filter(([c])=>TL.testament(c.r.b)===t);
  if(!rows.length)return;
  const sec=el('div','grp'),h=el('h3'),title=el('span','',`${name} ${rows.length}개`);
  const all=el('button','','전체 선택'),none=el('button','','전체 해제');all.type=none.type='button';
  h.append(title,all,none);sec.append(h);
  const boxes=[];
  rows.forEach(([c,i])=>{
   const lab=el('label','cand'),cb=el('input');cb.type='checkbox';cb.checked=c.state!=='diff';cb.addEventListener('change',count);boxes.push(cb);cb._i=i;
   const body=el('div');
   body.append(el('div','ct',TL.label(c.r)+' · '+TL.label(c.r,'en')),el('div','tx',texts[i].ko));
   const st=stateText[c.state]||stateText.preset;
   if(st[0])body.append(el('div','st '+st[1],st[0]));
   if(c.why)body.append(el('div','wy','내 AI의 설명: '+c.why));
   lab.append(cb,body);sec.append(lab);
  });
  all.addEventListener('click',()=>{boxes.forEach(b=>b.checked=true);count()});
  none.addEventListener('click',()=>{boxes.forEach(b=>b.checked=false);count()});
  g.append(sec);
 });
 const r=$('at-rej');r.innerHTML='';
 if(rej&&rej.length){
  const d=el('div','rej',`제외한 항목 ${rej.length}개 — 본문에 없는 구절이라 카드로 만들 수 없어요.`);
  const ul=el('ul');rej.forEach(x=>ul.append(el('li','',`${x.ref} — ${x.why}`)));d.append(ul);r.append(d);
 }
 go(2);count();
}
function picked(){return [...$('at-groups').querySelectorAll('input[type=checkbox]')].filter(b=>b.checked).map(b=>cand[b._i])}
function count(){
 const n=picked().length;
 $('at-save').disabled=!n;
 $('at-save').textContent=n?`선택한 ${n}개 구절을 카드로 추가`:'구절을 선택해 주세요';
}
$('at-back3').addEventListener('click',()=>go(back));
$('at-save').addEventListener('click',()=>{
 const items=picked().map(c=>({b:c.r.b,c:c.r.c,f:c.r.f,l:c.r.l,why:c.why||'',words:c.words||[]}));
 const name=$('at-name').value.trim();
 if(!name){$('at-msg3').textContent='주제 이름을 적어 주세요.';$('at-name').focus();return}
 if(!items.length)return;
 const id=CompanionApp.addTopic(name,items);
 if(!id){$('at-msg3').textContent='저장하지 못했어요. 이 브라우저에서 저장이 막혀 있을 수 있어요.';return}
 dlg.close();CompanionApp.showTopic(id);
});

// ── 열기·닫기 ────────────────────────────────────
$('addtopic').addEventListener('click',()=>{
 $('at-q').value='';$('at-answer').value='';$('at-name').value='';$('at-msg').textContent='';
 cand=[];go(0);drawChips();
 if(typeof dlg.showModal==='function')dlg.showModal();else dlg.setAttribute('open','');
});
})();
