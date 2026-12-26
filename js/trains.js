// でんしゃの データと、JANコード → でんしゃ の きまり
// ──────────────────────────────────────────────
// 同じ JANコードからは、だれが よんでも 同じ でんしゃが できる。
// GEN_VER と TRAINS の表（ならび順・重み w）を かえると、
// 同じ コードでも 別の でんしゃに なってしまう。
// 公開した あとは かえないこと（かえるときは 前の表も のこす）。
// この表は 試作品（v4）と まったく 同じ。tools/fixtures の テストで たしかめている。

const SEED_VER = 'v4';   // でんしゃを きめる 乱数の たね（試作品と 同じ。かえないこと）
const CAR_VER = 'v5';    // パトカー・きゅうきゅうしゃ を きめる 乱数の たね（かえないこと）
// ゲームの データの バージョン。ちがう スマホどうしでは あそばない（へやに 書く gv）。
// v5：パトカー・きゅうきゅうしゃ・くるまの とくしゅこうか を くわえた
export const GEN_VER = 'v5';

// 愛称と 営業最高速度（2026年12月に 公式サイト等で 確認）。色は だいたいの イメージ。
// w: でやすさ（大きいほど でやすい）。地元の 路線を でやすく、しんかんせんを でにくく。
// s: しんかんせん（1チーム 1だいまで）、car: くるま（1チーム 1だいまで）
// ab: くるまの とくしゅこうか（battle.js）。guard=1かいだけ こうげき むこう、police=パトカー、heal=きゅうきゅうしゃ
export const TRAINS = [
  {n:'はやぶさ',k:'E5系 しんかんせん',v:320,sh:'bullet',c1:'#1f8a5b',c2:'#e85b9a',s:1,w:1},
  {n:'こまち',k:'E6系 しんかんせん',v:320,sh:'bullet',c1:'#d0103a',c2:'#b8b8c8',s:1,w:1},
  {n:'つばさ',k:'E8系 しんかんせん',v:300,sh:'bullet',c1:'#6a3aa0',c2:'#f0b400',s:1,w:1},
  {n:'のぞみ',k:'N700S しんかんせん',v:300,sh:'bullet',c1:'#1f4fc0',c2:'#1f4fc0',s:1,w:1},
  {n:'かがやき',k:'E7系 しんかんせん',v:260,sh:'bullet',c1:'#1a5fb4',c2:'#b87333',s:1,w:1},
  {n:'つばめ',k:'800系 しんかんせん',v:260,sh:'bullet',c1:'#c8102e',c2:'#c9a400',s:1,w:1},
  {n:'ドクターイエロー',k:'923形 しんかんせん',v:270,sh:'bullet',c1:'#f5d000',c2:'#1f4fc0',s:1,w:1},
  {n:'スカイライナー',k:'京成AE形',v:160,sh:'ltd',c1:'#1b2a6b',c2:'#2f8fe0',w:5},
  {n:'アクセスとっきゅう',k:'成田スカイアクセス線',v:120,sh:'box',c1:'#f08c1a',c2:'#f08c1a',w:5},
  {n:'けいせいせん',k:'京成本線',v:110,sh:'box',c1:'#c8102e',c2:'#1f4fc0',w:5},
  {n:'ほくそうせん',k:'北総線',v:105,sh:'box',c1:'#1f6fe0',c2:'#1f6fe0',w:5},
  {n:'なりたエクスプレス',k:'E259系',v:130,sh:'ltd',c1:'#c8102e',c2:'#14213a',w:5},
  {n:'そうぶせん かいそく',k:'E235系',v:120,sh:'box',c1:'#1f4fc0',c2:'#e0c060',w:5},
  {n:'けいようせん',k:'E233系',v:100,sh:'box',c1:'#c9d0da',c2:'#c8102e',w:5},
  {n:'うちぼうせん',k:'209系',v:110,sh:'box',c1:'#c9d0da',c2:'#1f6fe0',w:5},
  {n:'そとぼうせん',k:'209系',v:110,sh:'box',c1:'#c9d0da',c2:'#1f6fe0',w:5},
  {n:'わかしお',k:'E257系 とっきゅう',v:130,sh:'ltd',c1:'#1f6fe0',c2:'#f0c000',w:4},
  {n:'さざなみ',k:'E257系 とっきゅう',v:130,sh:'ltd',c1:'#1f6fe0',c2:'#f0c000',w:4},
  {n:'スーパーレールカーゴ',k:'M250系 かもつ でんしゃ',v:130,sh:'freight',c1:'#1b2a6b',c2:'#8a96a8',w:3},
  {n:'しおさい',k:'E259系 とっきゅう',v:130,sh:'ltd',c1:'#c8102e',c2:'#14213a',w:3},
  {n:'あずさ',k:'E353系 とっきゅう',v:130,sh:'ltd',c1:'#6a3aa0',c2:'#e8a0c0',w:3},
  {n:'ももたろう',k:'EF210形 かもつ きかんしゃ',v:110,sh:'freight',c1:'#1f4fc0',c2:'#8a96a8',w:3},
  {n:'デゴイチ',k:'D51形 じょうき きかんしゃ',v:85,sh:'sl',c1:'#2a2a2a',c2:'#c0392b',w:3},
  {n:'さくらトラム',k:'都電荒川線',v:40,sh:'tram',c1:'#d93d8f',c2:'#f4f6fa',w:3},
  // ひみつキャラ（くるま）。メーカーは 最高速度を 公表していないので、高速道路の 法定最高速度 100km/h にした
  {n:'シエンタ',k:'くるま（ひみつキャラ）',v:100,sh:'van',c1:'#1fa58a',c2:'#14213a',w:1.5,car:1,ab:'guard'},
  {n:'フィット',k:'くるま（ひみつキャラ）',v:100,sh:'hatch',c1:'#7fb0dc',c2:'#14213a',w:1.5,car:1,ab:'guard'},
];

// v5 で ふえた くるま。上の TRAINS の 表には いれない（いれると 今までの でんしゃが ほとんど かわってしまう）。
// かわりに、べつの 乱数で p の わりあいだけ、v4 の でんしゃを この くるまに おきかえる。
// 速度は 高速道路での 緊急自動車の 最高速度 100km/h にした
export const NEW_CARS = [
  {n:'パトカー',k:'くるま（けいさつ）',v:100,sh:'police',c1:'#14213a',c2:'#f4f6fa',p:0.03,car:1,ab:'police'},
  {n:'きゅうきゅうしゃ',k:'くるま（しょうぼう）',v:100,sh:'ambulance',c1:'#f4f6fa',c2:'#d0103a',p:0.03,car:1,ab:'heal'},
];

// とくしゅこうかの せつめい（カードに だす みじかい ことば と、くわしい ことば）
export const ABILITY = {
  guard: {tag:'🛡 1かい ガード', long:'1かいだけ こうげきを はねかえす'},
  police: {tag:'🚓 つかまえる', long:'のこって いると、こうげきして きた あいての でんしゃは つぎ だせない'},
  heal: {tag:'🚑 なおす', long:'のこって いると、まいかい いちばん へった なかまを 100 なおす'},
};

// じゃんけんの て。0=グー 1=チョキ 2=パー
export const HANDS = [{n:'グー',e:'✊'},{n:'チョキ',e:'✌️'},{n:'パー',e:'✋'}];

export const MAX_COLLECTION = 10; // もてる でんしゃの かず
export const TEAM_SIZE = 5;       // たたかう でんしゃの かず

// 文字列 → 32bit の かず（FNV-1a）
export function fnv(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
// たね（seed）から いつも 同じ ならびの 乱数を つくる（mulberry32）
export function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

// JANコード（8けた か 13けた）の チェックディジットが 正しいか
export function checkJAN(s){
  if(!/^(\d{8}|\d{13})$/.test(s))return false;
  const d=[...s].map(Number),c=d.pop();let sum=0;
  d.reverse().forEach((v,i)=>sum+=v*(i%2?1:3));
  return(10-sum%10)%10===c;
}

const TOTAL_W = TRAINS.reduce((a,t)=>a+t.w,0);
const cache = new Map();

// JANコード → でんしゃ（同じ コードなら 必ず 同じ 結果）
export function makeTrain(jan){
  const hit = cache.get(jan);
  if(hit) return hit;
  const r=rng(fnv(SEED_VER+':'+jan));
  let x=r()*TOTAL_W,ty=TRAINS[0];
  for(const t of TRAINS){if((x-=t.w)<0){ty=t;break}}
  const hand=Math.floor(r()*3);
  // v5：べつの 乱数で、すこしだけ パトカー・きゅうきゅうしゃ に おきかえる（じゃんけんの 手は そのまま）
  let y=rng(fnv(CAR_VER+':'+jan))();
  for(const t of NEW_CARS){if((y-=t.p)<0){ty=t;break}}
  const out=Object.freeze({jan,name:ty.n,kind:ty.k,sh:ty.sh,speed:ty.v,hand,c1:ty.c1,c2:ty.c2,shin:!!ty.s,car:!!ty.car,ab:ty.ab||null});
  cache.set(jan,out);
  return out;
}

// でたらめな（でも 正しい）JANコードを つくる。おためし でんしゃ用
export function randomJAN(){
  let s='49';
  for(let k=0;k<10;k++)s+=Math.floor(Math.random()*10);
  let sum=0;[...s].reverse().forEach((v,i)=>sum+=v*(i%2?1:3));
  return s+(10-sum%10)%10;
}

// おためし でんしゃを n だい つくる。しんかんせん・くるまは チームで 1だいずつまで、同じ コードは つかわない
export function randomTeamJANs(n, {avoid=[], shinAlready=false, carAlready=false}={}){
  const out=[];const used=new Set(avoid);let shin=shinAlready,car=carAlready;
  while(out.length<n){
    const j=randomJAN();
    if(used.has(j))continue;
    const t=makeTrain(j);
    if((t.shin&&shin)||(t.car&&car))continue;
    shin=shin||t.shin;car=car||t.car;used.add(j);out.push(j);
  }
  return out;
}

// 文章の 中から JANコードらしい ばんごうを ぬきだす（バックアップから もどす とき用）
export function findJANs(text){
  const out=[];
  for(const s of String(text).match(/\d+/g)||[]){
    if((s.length===8||s.length===13)&&checkJAN(s)&&!out.includes(s))out.push(s);
  }
  return out;
}
