// 주제 기능 검정 — 실행: node tools/check-topics.js            (자동 점검, 문제 있으면 종료 코드 1)
//                       node tools/check-topics.js --review    (사람이 읽고 확인할 구절 검토표를 마크다운으로 출력)
// 확인하는 것: ① 구절 표기 해석·답변 해석·인용문 대조 로직이 기대대로 동작하는지(단위 점검)
//             ② 미리 만든 주제(topics.js)의 모든 구절이 실제로 있는지, 본문 파일에서 읽히는지
//             ③ 영어 본문(WEB)이 비어 있거나 절 번호가 어긋난 구절이 있는지
// 구절이 주제에 맞는지는 기계가 알 수 없으므로 --review 검토표로 사람이 확인한다.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const L=require(path.join(root,'topiclib.js'));
const TOPICS=new Function(fs.readFileSync(path.join(root,'topics.js'),'utf8')+';return TOPICS')();
const bookCache={};
const book=(lang,b)=>bookCache[lang+b]||(bookCache[lang+b]=JSON.parse(fs.readFileSync(path.join(root,'data',lang,b+'.json'),'utf8')));
const text=(lang,r)=>book(lang,r.b).chapters[r.c-1].slice(r.f-1,r.l).join(' ');

if(process.argv.includes('--review')){
 console.log('# 미리 만든 주제 검토표\n\n각 구절을 읽고 ① 주제와 맞는지 ② 본문이 자연스러운지 확인한 뒤 [x] 표시하세요. 본문은 번들된 개역한글 전자본문과 영어 WEB입니다.\n');
 TOPICS.forEach(t=>{
  console.log(`## ${t.name} — ${t.desc}\n`);
  [['구약',t.ot],['신약',t.nt]].forEach(([g,refs])=>{
   console.log(`### ${g}\n`);
   refs.forEach(s=>{const r=L.parseRef(s);if(r.error)return console.log(`- [ ] **${s}** — 오류: ${r.error}`);
    console.log(`- [ ] **${L.label(r)}** (${L.label(r,'en')})\n  - 개역한글: ${text('ko',r)}\n  - WEB: ${text('en',r)||'(영어 본문 없음)'}`)});
   console.log('');
  });
 });
 process.exit(0);
}

let err=0,warn=0,pass=0;
const E=m=>{err++;console.log('오류  '+m)},W=m=>{warn++;console.log('주의  '+m)};
const eq=(name,got,want)=>{if(JSON.stringify(got)===JSON.stringify(want))pass++;else E(`${name}: 기대 ${JSON.stringify(want)} · 실제 ${JSON.stringify(got)}`)};

// ① 단위 점검
const P=s=>{const r=L.parseRef(s);return r.error?'ERR':L.label(r)};
eq('표기1',P('요한복음 3:16'),'요한복음 3:16');
eq('표기2',P('요 3:16-18'),'요한복음 3:16-18');
eq('표기3',P('John 3:16'),'요한복음 3:16');
eq('표기4',P('1 John 4:8'),'요한일서 4:8');
eq('표기5',P('Psalm 23:1–6'),'시편 23:1-6');
eq('표기6',P('로마서 8장 28절'),'로마서 8:28');
eq('표기7',P('유다서 3'),'유다서 1:3');
eq('없는 장',P('창세기 51:1'),'ERR');
eq('없는 절',P('창세기 3:99'),'ERR');
eq('역순',P('창세기 3:5-2'),'ERR');
eq('여러 장',P('요한복음 3:16-4:2'),'ERR');
eq('모르는 책',P('없는책 1:1'),'ERR');
eq('쉼표',P('요한복음 3:16, 18'),'ERR');
eq('구약/신약',[L.testament(0),L.testament(38),L.testament(39),L.testament(65)],['ot','ot','nt','nt']);
const jn=text('ko',L.parseRef('요한복음 3:16'));
eq('인용 같음',L.quoteState(jn,jn),'exact');
eq('인용 띄어쓰기 무시',L.quoteState(jn.replace(/ /g,''),jn),'exact');
eq('인용 일부',L.quoteState('하나님이 세상을 이처럼 사랑하사',jn),'exact');
eq('인용 없음',L.quoteState('',jn),'none');
eq('인용 다른 구절',L.quoteState(text('ko',L.parseRef('시편 23:1-3')),jn),'diff');
eq('인용 표현 조금 다름',L.quoteState('하나님이 세상을 이처럼 사랑하셔서 독생자를 주셨으니 그를 믿는 자마다 멸망하지 않고 영생을 얻게 하려 하심이라',jn),'close');
const j1=L.extractAnswer('설명입니다\n```json\n{"topic":"사랑","verses":[{"testament":"신약","ref":"요한복음 3:16","quote":"","why":"사랑","words":[{"w":"loved","ko":"사랑했다"},{"w":"한글","ko":"x"}]}]}\n```\n끝');
eq('JSON 해석',[j1.via,j1.topic,j1.items.length,j1.items[0].ref,j1.items[0].words.length],['json','사랑',1,'요한복음 3:16',1]);
const j2=L.extractAnswer('[{"ref":"로마서 5:8"},{"ref":"요한일서 4:8"}]');
eq('배열 해석',[j2.via,j2.items.length],['json',2]);
const j3=L.extractAnswer('좋아요! 추천 구절:\n1. 요한복음 3:16 - 사랑\n2. 로마서 5:8\n3. John 15:13\n참고로 이 문장 중 시 3개 같은 말은 무시됩니다.');
eq('목록 해석',[j3.via,j3.items.map(i=>i.ref)],['scan',['요한복음 3:16','로마서 5:8','John 15:13']]);
eq('빈 답변',!!L.extractAnswer('  ').error,true);
eq('구절 없음',!!L.extractAnswer('죄송하지만 도와드릴 수 없어요').error,true);
const pr=L.buildPrompt({topic:'복음',ot:true,nt:true,n:4});
eq('요청문 내용',[/「복음」/.test(pr),/구약 4개, 신약 4개/.test(pr),/```json/.test(pr)],[true,true,true]);
eq('주제 찾기',L.findTopics('복음이 무엇인지 알려주는 성경구절',TOPICS)[0]?.id,'gospel');
eq('주제 찾기2',L.findTopics('힘들 때 위로가 되는 말씀',TOPICS)[0]?.id,'comfort');
eq('주제 못 찾음',L.findTopics('양자역학',TOPICS).length,0);

// ② ③ 미리 만든 주제
const seen=new Set();
TOPICS.forEach(t=>{
 if(seen.has(t.id))E(`주제 id 중복: ${t.id}`);seen.add(t.id);
 if(!t.ot.length||!t.nt.length)W(`${t.name}: 구약 또는 신약 구절이 없음`);
 [['ot',t.ot],['nt',t.nt]].forEach(([g,refs])=>{
  const dup=new Set();
  refs.forEach(s=>{
   const r=L.parseRef(s);
   if(r.error)return E(`${t.name} ${s}: ${r.error}`);
   if(L.testament(r.b)!==g)E(`${t.name} ${s}: ${g==='ot'?'구약':'신약'} 칸에 ${g==='ot'?'신약':'구약'} 구절이 들어 있음`);
   const k=L.label(r);if(dup.has(k))E(`${t.name} ${s}: 같은 칸에 중복`);dup.add(k);
   if(r.l-r.f>5)W(`${t.name} ${s}: 범위가 6절 이상`);
   let ko='',en='';
   try{ko=text('ko',r);en=text('en',r)}catch(e){return E(`${t.name} ${s}: 본문 파일을 읽을 수 없음`)}
   if(!ko.trim())E(`${t.name} ${s}: 개역한글 본문이 비어 있음`);
   if(!en.trim()||book('en',r.b).chapters[r.c-1].slice(r.f-1,r.l).some(x=>!x))W(`${t.name} ${s}: 영어(WEB) 본문이 비어 있는 절이 있음`);
  });
 });
});
// 장·절 수 표(books.js)와 본문 파일이 일치하는지
let mism=0;
L.BOOKS.forEach((b,i)=>{const k=book('ko',i).chapters.map(c=>c.length);if(JSON.stringify(k)!==JSON.stringify(b.v)){mism++;E(`${b.k}: 장·절 수 표가 본문과 다름`)}
 const e=book('en',i).chapters.map(c=>c.length);if(JSON.stringify(e)!==JSON.stringify(b.v))E(`${b.k}: 영어 본문 구조가 개역한글과 다름`)});
console.log(`\n단위 점검 통과 ${pass}개 · 주제 ${TOPICS.length}개(구절 ${TOPICS.reduce((n,t)=>n+t.ot.length+t.nt.length,0)}개) · 오류 ${err}, 주의 ${warn}`);
process.exit(err?1:0);
