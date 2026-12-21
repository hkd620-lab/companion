// "내 AI에게 물어서 저장하기" 한눈에 보기: 4장면 애니메이션 설명 창
(function(){
 'use strict';
 const dlg=document.getElementById('howdlg');if(!dlg)return;
 const stage=document.getElementById('how-stage'),dots=document.getElementById('how-dots'),cap=document.getElementById('how-cap');
 const STEPS=[
  {t:'① 단어를 누르거나 문장을 드래그하세요',d:'단어 하나는 누르고, 여러 단어는 드래그한 뒤 마우스를 떼면 해석 창이 떠요.',h:`<div class="sc s1"><p class="verse">I will put <span class="sel">hostility between you</span> and the woman</p><div class="hand">👆</div><div class="tip">해석 창이 떠요</div></div>`},
  {t:'② 물어볼 AI를 누르세요',d:'AI 버튼을 누르면 요청문이 자동으로 복사되고, 그 AI가 새 창으로 열려요.',h:`<div class="sc s2"><div class="ab"><span>ChatGPT</span><span>Gemini</span><span class="hit">Claude</span><span>Grok</span></div><div class="hand">👆</div><div class="clip">📋 요청문 복사됨</div><div class="win">AI 새 창 ↗</div></div>`},
  {t:'③ AI 창에 붙여넣고, 받은 답을 복사하세요',d:'입력창이 비어 있으면 붙여넣기(⌘/Ctrl+V). 답이 나오면 그 답을 복사해요.',h:`<div class="sc s3"><div class="bub q">발음: ?  뜻: ?</div><div class="bub a">발음: /ˈhɒstɪləti/<br>유사발음: 호스틸러티<br>뜻: 적개심</div><div class="cpy">복사</div></div>`},
  {t:'④ 이 앱으로 돌아와 붙여넣고 저장하세요',d:'‘복사한 답변 붙여넣기’ → ‘이 구간에 저장’. 단어장에 모이고, 누르면 해석이 팝업으로 떠요.',h:`<div class="sc s4"><div class="ta"><span class="ty">발음: /ˈhɒstɪləti/ · 유사발음: 호스틸러티 · 뜻: 적개심</span></div><div class="sv">이 구간에 저장</div><div class="ok">✓ 저장됨 · 단어장 +1</div></div>`}
 ];
 stage.innerHTML=STEPS.map(s=>`<div class="scene" aria-hidden="true">${s.h}</div>`).join('');
 dots.innerHTML=STEPS.map((_,i)=>`<button type="button" data-i="${i}" aria-label="${i+1}단계 보기"></button>`).join('');
 const scenes=[...stage.children],dbs=[...dots.children];
 let cur=0,timer=0,playing=true;
 const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function show(i){
  cur=(i+STEPS.length)%STEPS.length;
  scenes.forEach((s,k)=>{s.classList.remove('on');if(k===cur){void s.offsetWidth;s.classList.add('on')}s.setAttribute('aria-hidden',String(k!==cur))});
  dbs.forEach((b,k)=>b.setAttribute('aria-current',String(k===cur)));
  cap.innerHTML='';const b=document.createElement('b');b.textContent=STEPS[cur].t;const p=document.createElement('p');p.textContent=STEPS[cur].d;cap.append(b,p);
 }
 function tick(){clearTimeout(timer);if(playing&&!reduce)timer=setTimeout(()=>{show(cur+1);tick()},4200)}
 function setPlay(v){playing=v;document.getElementById('how-play').textContent=v?'⏸ 멈춤':'▶ 재생';tick()}
 dots.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;show(+b.dataset.i);tick()});
 document.getElementById('how-prev').onclick=()=>{show(cur-1);tick()};
 document.getElementById('how-next').onclick=()=>{show(cur+1);tick()};
 document.getElementById('how-play').onclick=()=>setPlay(!playing);
 dlg.addEventListener('close',()=>clearTimeout(timer));
 window.openHow=function(){show(0);playing=!reduce;setPlay(playing);if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')};
 document.addEventListener('click',e=>{if(e.target.closest('[data-how]'))window.openHow()});
})();
