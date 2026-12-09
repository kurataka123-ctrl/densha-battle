// えらんだ でんしゃを、2人とも えらぶまで かくす しくみ（コミット・リビール方式）
// ──────────────────────────────────────────────
// 1. えらんだら、「番号＋ひみつの あいことば」を ハッシュ（SHA-256）に した ものだけを おくる
//    → ハッシュから 番号は わからないので、あいてに のぞかれても だいじょうぶ
// 2. 2人とも おくったら、番号と あいことばを みせあう
// 3. あいては ハッシュを 計算しなおして、あとから 番号を かえて いないか たしかめる

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

// ひみつの あいことば（でたらめな 32文字）
export function randomSalt() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return hex(a);
}

// ハッシュ。部屋・ゲーム・何回戦目も まぜるので、ほかの 回の ものは つかいまわせない
export async function commitHash({code, host, game, round, i, salt}) {
  const text = [code, host, game, round, i, salt].join('|');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return hex(new Uint8Array(buf));
}
