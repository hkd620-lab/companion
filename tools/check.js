// 해설 검정 장치 — 실행: node tools/check.js            (자동 점검, 문제 있으면 종료 코드 1)
//                      node tools/check.js --review    (사람이 읽고 체크할 검토표를 마크다운으로 출력)
// 하는 일: gram.js의 문법 설명(GRAM)과 단어 해설(WORDCTX)이 data.js의 본문과 어긋나지 않는지 기계적으로 확인한다.
// 뜻이 맞는지는 기계가 알 수 없으므로, --review 검토표를 보고 사람이(또는 다른 검토자가) 확인한다.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const load=(f,names)=>{const s=fs.readFileSync(path.join(root,f),'utf8');return new Function('window',s+';return {'+names+'}')({})};
const {groups,DICT}=load('data.js','groups,DICT');
const {GRAM,WORDCTX}=load('gram.js','GRAM,WORDCTX');
const V=groups.flatMap(g=>g.v);
const norm=w=>w.toLowerCase().replace(/'/g,'’');
const tok=s=>(s.match(/[A-Za-z’']+/g)||[]).map(norm).filter(w=>/[a-z]/.test(w));
const hangul=s=>new Set((s.match(/[가-힣]{2,}/g)||[]));

if(process.argv.includes('--review')){
 console.log('# 해설 검토표\n\n각 항목을 읽고 ① 영어 구절 범위가 맞는지 ② 설명이 문법적으로 맞는지 ③ 이 구절의 맥락에 맞는지 확인한 뒤 [x] 표시하세요.\n');
 V.forEach((x,i)=>{
  console.log(`## ${i}. ${x.r}\n\n- 영어: ${x.en}\n- 개역한글: ${x.ko}\n- 한줄 해설: ${x.w}\n`);
  console.log('### 문법 설명\n');
  GRAM.filter(g=>g[0]===i).forEach(g=>console.log(`- [ ] **${g[1]}** — ${g[2]}`));
  console.log('\n### 단어 해설\n');
  WORDCTX.filter(c=>c[0]===i).forEach(c=>console.log(`- [ ] **${c[1]}** — ${c[2]}`));
  console.log('');
 });
 process.exit(0);
}

let err=0,warn=0;
const E=m=>{err++;console.log('오류  '+m)},W=m=>{warn++;console.log('주의  '+m)};

// 1) 문법 설명: 구절 번호, 본문 속 위치, 중복, 길이
const seenG=new Set();
GRAM.forEach(([v,p,n])=>{
 if(!(v>=0&&v<V.length))return E(`GRAM 구절 번호 ${v} 범위 밖: ${p}`);
 const T=tok(V[v].en),P=tok(p);
 if(!P.length)return E(`GRAM ${v} 빈 구절`);
 let hit=0;for(let a=0;a+P.length<=T.length;a++)if(P.every((w,k)=>T[a+k]===w))hit++;
 if(!hit)E(`GRAM ${v} 본문에 없는 구절: "${p}"`);
 else if(hit>1)W(`GRAM ${v} 본문에 ${hit}번 나오는 구절(첫 번째에만 붙음): "${p}"`);
 const id=v+'|'+P.join(' ');if(seenG.has(id))E(`GRAM ${v} 같은 구절 중복: "${p}"`);seenG.add(id);
 if(!/[가-힣]/.test(n))E(`GRAM ${v} 설명에 한글이 없음: "${p}"`);
 if(n.length>320)W(`GRAM ${v} 설명이 너무 김(${n.length}자): "${p}"`);
 if(n.length<15)W(`GRAM ${v} 설명이 너무 짧음: "${p}"`);
});

// 2) 단어 해설: 본문 속 단어, 중복, 한국어 번역과의 연결
const seenW=new Set();
WORDCTX.forEach(([v,w,n])=>{
 if(!(v>=0&&v<V.length))return E(`WORDCTX 구절 번호 ${v} 범위 밖: ${w}`);
 if(!tok(V[v].en).includes(norm(w)))E(`WORDCTX ${v} 본문에 없는 단어: "${w}"`);
 const id=v+'|'+norm(w);if(seenW.has(id))E(`WORDCTX ${v} 같은 단어 중복: "${w}"`);seenW.add(id);
 if(!/[가-힣]/.test(n))E(`WORDCTX ${v} 해설에 한글이 없음: "${w}"`);
 // 해설이 이 구절의 한글 번역·한줄 해설과 말이 이어지는지(겹치는 낱말이 하나도 없으면 맥락에서 벗어났을 가능성)
 const ctx=new Set([...hangul(V[v].ko),...hangul(V[v].w)]);
 const stems=[...hangul(n)].map(s=>s.slice(0,2));
 const ok=[...ctx].some(c=>stems.includes(c.slice(0,2)));
 if(!ok)W(`WORDCTX ${v} "${w}" 해설이 구절 번역과 겹치는 낱말이 없음(맥락 확인 필요)`);
});

// 3) 구절마다 최소한의 설명이 있는지
V.forEach((x,i)=>{
 const g=GRAM.filter(a=>a[0]===i).length,c=WORDCTX.filter(a=>a[0]===i).length;
 if(g<3)W(`구절 ${i}(${x.r}) 문법 설명이 ${g}개뿐`);
 if(c<3)W(`구절 ${i}(${x.r}) 단어 해설이 ${c}개뿐`);
});

// 4) 본문의 단어 중 사전에도 해설에도 없는 것(눌렀을 때 '사전에 없는 단어')
const miss=new Set();
V.forEach(x=>tok(x.en).forEach(w=>{if(!DICT[w]&&!DICT[w.replace(/’s$/,'')])miss.add(w)}));
if(miss.size)W(`사전(DICT)에 없는 본문 단어 ${miss.size}개: ${[...miss].join(', ')}`);

console.log(`\n문법 설명 ${GRAM.length}개, 단어 해설 ${WORDCTX.length}개 · 오류 ${err}, 주의 ${warn}`);
process.exit(err?1:0);
