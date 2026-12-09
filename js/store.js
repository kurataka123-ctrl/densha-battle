// あつめた でんしゃの ほぞん（この スマホの 中だけ。localStorage）
import {checkJAN, makeTrain, MAX_COLLECTION} from './trains.js';

const KEY = 'densha-collect-v1'; // 試作品と 同じ 名前
let list = load();

function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter(x => x && typeof x.jan === 'string' && checkJAN(x.jan)).slice(-MAX_COLLECTION) : [];
  } catch (e) { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

// ふるい じゅん（さいごが いちばん 新しい）
export const all = () => list.slice();
export const count = () => list.length;
export const has = jan => list.some(x => x.jan === jan);

// でんしゃを ふやす。もどりち: {ok, reason, train, gone(きえた でんしゃ)}
export function add(jan) {
  if (!checkJAN(jan)) return {ok: false, reason: 'bad'};
  if (has(jan)) return {ok: false, reason: 'dup', train: makeTrain(jan)};
  list.push({jan, at: Date.now()});
  let gone = null;
  if (list.length > MAX_COLLECTION) gone = makeTrain(list.shift().jan);
  const saved = save();
  return {ok: true, train: makeTrain(jan), gone, saved};
}

export function remove(jan) {
  list = list.filter(x => x.jan !== jan);
  save();
}

// バックアップ用の 文章（1行に 1つ）
export const exportText = () => list.map(x => x.jan).join('\n');

// バックアップから もどす（いまの でんしゃに たす。10だいを こえたら ふるい ほうから きえる）
export function importJANs(jans) {
  let added = 0;
  for (const j of jans) {
    if (!checkJAN(j) || has(j)) continue;
    list.push({jan: j, at: Date.now()});
    added++;
  }
  while (list.length > MAX_COLLECTION) list.shift();
  save();
  return added;
}

// 「すぐに きえない ように して」と ブラウザに たのむ（できる ときだけ）
export async function askPersist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
  return false;
}

// さいごに たたかった チーム（「もういちど」や つぎの ときに、おなじ チームを えらんで おく ため）
// fill は その とき つかった おためし でんしゃ
const TEAM_KEY = 'densha-last-team';
const janList = a => Array.isArray(a) && a.every(j => typeof j === 'string' && checkJAN(j));
export function lastTeam() {
  try {
    const o = JSON.parse(localStorage.getItem(TEAM_KEY) || 'null');
    return o && janList(o.team) && janList(o.fill) ? o : null;
  } catch (e) { return null; }
}
export function saveLastTeam(team, fill) {
  try { localStorage.setItem(TEAM_KEY, JSON.stringify({team, fill})); } catch (e) {}
}
