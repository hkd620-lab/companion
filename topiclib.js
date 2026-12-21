// 주제 추가 기능의 순수 계산부: 책 이름·구절 표기 해석, 내 AI 답변 해석, 인용문 대조, 요청문 만들기.
// 브라우저에서는 전역 TopicLib, Node에서는 require('./topiclib.js')로 쓴다. (화면 코드는 addtopic.js)
(function(root,f){
 var L=f(typeof module==='object'&&module.exports?require('./books.js'):root.BOOKS);
 if(typeof module==='object'&&module.exports)module.exports=L;else root.TopicLib=L;
})(this,function(BOOKS){
'use strict';
var NT_START=39;
function nk(s){return String(s==null?'':s).normalize('NFC').toLowerCase().replace(/[\s.·,]/g,'')}

// ── 책 이름 ──────────────────────────────────────
var alias=new Map();
function add(k,i){k=nk(k);if(k&&!alias.has(k))alias.set(k,i)}
var ROMAN={'1':'i','2':'ii','3':'iii'};
BOOKS.forEach(function(b,i){
 add(b.k,i);add(b.a,i);add(b.e,i);
 var m=/^([123]) (.+)$/.exec(b.e);
 if(m){add(m[1]+m[2],i);add(ROMAN[m[1]]+m[2],i);add(['first','second','third'][m[1]-1]+m[2],i)}
});
[['시편',18],['psalm',18],['songofsongs',21],['songofsong',21],['songs',21],['canticles',21],['revelations',65],['revelationofjohn',65],
 ['예레미야애가',24],['애가',24],['요한1서',61],['요한2서',62],['요한3서',63],['유다서',64],['jude',64]
].forEach(function(p){add(p[0],p[1])});
function resolveBook(name){var k=nk(name);return alias.has(k)?alias.get(k):-1}
function testament(b){return b<NT_START?'ot':'nt'}

// ── 구절 표기 ────────────────────────────────────
function norm(s){return String(s==null?'':s).normalize('NFC').trim().replace(/[–—−~∼～]/g,'-').replace(/：/g,':').replace(/\s+/g,' ')}
function label(r,lang){
 var b=BOOKS[r.b];
 return (lang==='en'?b.e:b.k)+' '+r.c+':'+r.f+(r.l>r.f?'-'+r.l:'');
}
function parseRef(raw){
 var s=norm(raw);
 if(!s)return {error:'구절이 비어 있어요'};
 if(/-\s*\d+\s*(?::|장)/.test(s)&&/\d\s*(?::|장)\s*\d+\s*(?:절)?\s*-/.test(s))return {error:'여러 장에 걸친 범위는 쓸 수 없어요: '+s};
 if(/[,;]/.test(s))return {error:'구절을 하나씩 따로 적어 주세요: '+s};
 var m=/^(.+?)\s*(\d{1,3})\s*(?::|장)\s*(\d{1,3})\s*(?:절)?\s*(?:-\s*(\d{1,3})\s*(?:절)?)?$/.exec(s),b,c,f,l;
 if(m){b=resolveBook(m[1]);c=+m[2];f=+m[3];l=m[4]?+m[4]:f;if(b<0)return {error:'책 이름을 알 수 없어요: '+m[1].trim()}}
 else{
  var one=/^(.+?)\s*(\d{1,3})\s*(?:절)?\s*(?:-\s*(\d{1,3})\s*(?:절)?)?$/.exec(s);
  if(!one)return {error:'구절 표기를 읽을 수 없어요: '+s};
  b=resolveBook(one[1]);
  if(b<0)return {error:'책 이름을 알 수 없어요: '+one[1].trim()};
  if(BOOKS[b].v.length!==1)return {error:'장 번호가 없어요: '+s};
  c=1;f=+one[2];l=one[3]?+one[3]:f;
 }
 var bk=BOOKS[b];
 if(c<1||c>bk.v.length)return {error:bk.k+'에는 '+c+'장이 없어요 (모두 '+bk.v.length+'장)'};
 var max=bk.v[c-1];
 if(f<1||f>max)return {error:bk.k+' '+c+'장에는 '+f+'절이 없어요 (모두 '+max+'절)'};
 if(l<f)return {error:'끝 절이 시작 절보다 앞서 있어요: '+s};
 if(l>max)return {error:bk.k+' '+c+'장에는 '+l+'절이 없어요 (모두 '+max+'절)'};
 return {b:b,c:c,f:f,l:l};
}

// ── 인용문 대조 ──────────────────────────────────
function plain(s){return String(s==null?'':s).normalize('NFC').replace(/[^가-힣A-Za-z0-9]/g,'')}
function bigrams(s){var m=new Map(),n=0;for(var i=0;i+1<s.length;i++){var g=s.slice(i,i+2);m.set(g,(m.get(g)||0)+1);n++}return {m:m,n:n}}
function dice(a,b){
 var A=bigrams(a),B=bigrams(b);if(!A.n||!B.n)return 0;
 var common=0;A.m.forEach(function(c,g){common+=Math.min(c,B.m.get(g)||0)});
 return 2*common/(A.n+B.n);
}
// 'none' 인용문 없음 · 'exact' 본문과 같음(띄어쓰기·부호 무시) · 'close' 표현이 조금 다름 · 'diff' 본문과 다름
function quoteState(quote,text){
 var q=plain(quote),t=plain(text);
 if(!q)return 'none';
 if(t.indexOf(q)>=0||q.indexOf(t)>=0)return 'exact';
 var d=dice(q,t);
 return d>=0.55?'close':'diff';
}

// ── 내 AI 답변 해석 ──────────────────────────────
function clean(s,max){return String(s==null?'':s).replace(/\s+/g,' ').trim().slice(0,max)}
function itemOf(o){
 if(!o||typeof o!=='object')return null;
 var ref=o.ref||o.reference||o['구절'];
 if(typeof ref!=='string'||!ref.trim())return null;
 var words=[];
 if(Array.isArray(o.words))o.words.slice(0,8).forEach(function(w){
  if(w&&typeof w.w==='string'&&typeof w.ko==='string'){
   var ww=clean(w.w,30),ko=clean(w.ko,200);
   if(/^[A-Za-z’']+$/.test(ww)&&ko)words.push({w:ww,ko:ko});
  }
 });
 return {ref:clean(ref,80),quote:clean(o.quote||o['인용'],600),why:clean(o.why||o['이유'],200),words:words};
}
function tryJson(t){
 var out=[],a=t.indexOf('{'),b=t.lastIndexOf('}'),c=t.indexOf('['),d=t.lastIndexOf(']');
 if(a>=0&&b>a)out.push(t.slice(a,b+1));
 if(c>=0&&d>c)out.push(t.slice(c,d+1));
 for(var i=0;i<out.length;i++){try{return JSON.parse(out[i])}catch(e){}}
 return null;
}
var SCAN=/(\d?\s?[가-힣A-Za-z]{1,24}(?:\s[A-Za-z]{2,24})?)\s*(\d{1,3})\s*(?::|：|장)\s*(\d{1,3})\s*(?:절)?(?:\s*[-–~]\s*(\d{1,3}))?/g;
function scanRefs(raw){
 var items=[],m;SCAN.lastIndex=0;
 while((m=SCAN.exec(raw))){
  var toks=m[1].trim().split(/\s+/),name=null;
  for(var s=0;s<toks.length&&name===null;s++){var cand=toks.slice(s).join(' ');if(resolveBook(cand)>=0)name=cand}
  if(name===null)continue;
  items.push({ref:name+' '+m[2]+':'+m[3]+(m[4]?'-'+m[4]:''),quote:'',why:'',words:[]});
 }
 return items;
}
function extractAnswer(raw){
 raw=String(raw==null?'':raw);
 if(!raw.trim())return {error:'붙여넣은 답변이 비어 있어요.'};
 var cands=[],f=/```(?:json)?\s*([\s\S]*?)```/gi,m;
 while((m=f.exec(raw)))cands.push(m[1]);
 cands.push(raw);
 for(var i=0;i<cands.length;i++){
  var data=tryJson(cands[i]);if(data==null)continue;
  var arr=Array.isArray(data)?data:(Array.isArray(data.verses)?data.verses:(Array.isArray(data['구절'])?data['구절']:null));
  if(!arr)continue;
  var items=arr.map(itemOf).filter(Boolean);
  if(items.length)return {via:'json',topic:clean(data.topic||data['주제'],40),items:items};
 }
 var scanned=scanRefs(raw);
 if(scanned.length)return {via:'scan',topic:'',items:scanned};
 return {error:'답변에서 구절을 찾지 못했어요. 요청문에 적힌 JSON 형식으로 다시 부탁해 보세요.'};
}

// ── 요청문 ──────────────────────────────────────
function buildPrompt(o){
 var parts=[];
 if(o.ot)parts.push('구약 '+o.n+'개');
 if(o.nt)parts.push('신약 '+o.n+'개');
 var tm=o.ot&&o.nt?'구약과 신약에서 각각':(o.ot?'구약에서':'신약에서');
 return [
  '성경 구절 학습 카드를 만들려고 합니다. 주제는 「'+clean(o.topic,80)+'」입니다.',
  '',
  '개역한글 성경에서 이 주제를 가장 잘 보여 주는 구절을 '+tm+' 골라 주세요. ('+parts.join(', ')+')',
  '- 구절 하나는 같은 장 안의 짧은 범위(1~4절)로 합니다.',
  '- 책 이름은 개역한글 정식 이름(창세기, 시편, 요한복음, 고린도전서 등)으로 쓰고, 실제로 있는 장·절만 쓰세요. 확신이 없는 구절은 넣지 마세요.',
  '- quote에는 개역한글 본문을 아는 대로 적되, 정확히 기억나지 않으면 빈 문자열("")로 두세요. 지어내지 마세요.',
  '- why에는 이 구절이 주제와 어떻게 이어지는지 한 문장으로 적으세요.',
  '- words에는 영어 성경(World English Bible)에서 이 구절을 이해하는 데 중요한 영어 단어 3~5개와, 이 구절의 맥락에서의 뜻을 한 문장씩 적으세요.',
  '',
  '아래 JSON 형식으로 코드 블록 하나만 출력하고, 다른 설명은 쓰지 마세요.',
  '',
  '```json',
  '{"topic":"주제 이름","verses":[{"testament":"'+(o.ot?'구약':'신약')+'","ref":"'+(o.ot?'창세기 3:17-19':'요한복음 3:16')+'","quote":"","why":"","words":[{"w":"labor","ko":""}]}]}',
  '```'
 ].join('\n');
}

// ── 미리 만든 주제 찾기 ──────────────────────────
function findTopics(q,topics){
 var n=nk(q);if(!n)return [];
 var out=[];
 topics.forEach(function(t){
  var s=0;
  (t.terms.split(/\s+/).concat([t.name])).forEach(function(a){
   a=nk(a);
   if(a.length>=2&&n.indexOf(a)>=0)s+=a.length;
   else if(n.length>=2&&a.indexOf(n)>=0)s+=n.length/2;
  });
  if(s)out.push([s,t]);
 });
 out.sort(function(x,y){return y[0]-x[0]});
 return out.map(function(x){return x[1]});
}

return {BOOKS:BOOKS,NT_START:NT_START,resolveBook:resolveBook,testament:testament,parseRef:parseRef,label:label,
 quoteState:quoteState,extractAnswer:extractAnswer,buildPrompt:buildPrompt,findTopics:findTopics};
});
