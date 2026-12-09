// database.rules.json（Firebase Realtime Database の セキュリティルール）を つくる スクリプト。
// ルールの JSON は 長い 式が ならんで 読みにくいので、ここで 部品を 組み合わせて 書き出す。
//   node tools/make-rules.mjs
// を 実行すると、リポジトリの いちばん上の database.rules.json が 書きかわる。
import fs from 'node:fs';

const IDLE_MS = 30 * 60 * 1000; // 30分 だれも つかって いない へやは、新しい へやとして つかってよい

const R = `root.child('rooms').child($code)`;                 // いまの へや
const HOST = `${R}.child('host').val()`;
const GUEST = `${R}.child('guest').val()`;
const AUTH = `auth != null`;
const MEMBER = `(${AUTH} && (${HOST} === auth.uid || ${GUEST} === auth.uid))`;
const SELF = `auth.uid === $uid`;
const CUR_GAME = `$g === ${R}.child('game').val() + ''`;       // いまの ゲーム番号か
const TEAM = who => `${R}.child('g').child($g).child('team').child(${who})`;
const BOTH_TEAMS = `(${GUEST} != null && ${TEAM(HOST)}.exists() && ${TEAM(GUEST)}.exists())`;
const ROUND_OK = `$r.matches(/^[1-9][0-9]{0,2}$/)`;
const ROUND = `${R}.child('g').child($g).child('r').child($r)`;

const rules = {
  rules: {
    rooms: {
      $code: {
        '.read': AUTH,
        '.write': [
          `${AUTH} && $code.matches(/^[1-9][0-9][0-9]$/) && (`,
          // ① へやを つくる：空いている か、30分 つかわれて いない へや。自分が host、まだ だれも いない
          `((!data.exists() || data.child('t').val() < now - ${IDLE_MS}) && newData.child('host').val() === auth.uid && !newData.child('guest').exists() && !newData.child('g').exists())`,
          // ② へやを けす：その へやの 2人だけ
          ` || (!newData.exists() && (data.child('host').val() === auth.uid || data.child('guest').val() === auth.uid)))`,
        ].join(''),
        '.validate': `newData.hasChildren(['v', 'gv', 'host', 't', 'game'])`,
        v: {'.validate': `newData.isNumber()`},
        gv: {'.validate': `newData.isString() && newData.val().length <= 10`},
        host: {'.validate': `newData.isString() && newData.val().length <= 128`},
        guest: {
          // へやに はいる：まだ guest が いない、30分以内に つかわれた へやに、自分を 入れる
          '.write': `${AUTH} && !data.exists() && newData.val() === auth.uid && ${HOST} != null && ${HOST} !== auth.uid && ${R}.child('t').val() >= now - ${IDLE_MS}`,
          '.validate': `newData.isString() && newData.val().length <= 128`,
        },
        t: {
          // さいごに つかった 時刻。サーバーの 時刻（now）しか 書けない
          '.write': `${AUTH} && (${HOST} === auth.uid || ${GUEST} === auth.uid || newData.parent().child('guest').val() === auth.uid)`,
          '.validate': `newData.isNumber() && newData.val() === now`,
        },
        game: {
          // ゲーム番号を 1 ふやす（もういちど）：2人とも「もういちど」を おした ときだけ
          '.write': `${MEMBER} && newData.val() === data.val() + 1 && data.parent().child('g').child(data.val() + '').child('end').child(${HOST}).exists() && data.parent().child('g').child(data.val() + '').child('end').child(${GUEST}).exists()`,
          '.validate': `newData.isNumber() && newData.val() >= 1 && newData.val() <= 999`,
        },
        p: {
          $uid: {
            // じぶんの なまえ・つうしん中か・でたか
            '.write': `${AUTH} && ${SELF} && (newData.parent().parent().child('host').val() === auth.uid || newData.parent().parent().child('guest').val() === auth.uid)`,
            '.validate': `newData.hasChildren(['n', 'on'])`,
            n: {'.validate': `newData.isString() && newData.val().length >= 1 && newData.val().length <= 10`},
            on: {'.validate': `newData.isBoolean()`},
            x: {'.validate': `newData.val() === true`},
            $other: {'.validate': false},
          },
        },
        g: {
          $g: {
            // おわった ゲームの データを けす
            '.write': `${MEMBER} && !newData.exists() && !(${CUR_GAME})`,
            team: {
              $uid: {
                // チーム（5だいの JAN）。2人とも そろうまでは えらびなおせる
                '.write': `${MEMBER} && ${SELF} && ${CUR_GAME} && ${GUEST} != null && !${BOTH_TEAMS}`,
                '.validate': `newData.hasChildren(['0', '1', '2', '3', '4'])`,
                $i: {'.validate': `$i.matches(/^[0-4]$/) && newData.isString() && newData.val().matches(/^([0-9]{8}|[0-9]{13})$/)`},
              },
            },
            r: {
              $r: {
                c: {
                  $uid: {
                    // えらんだ しるし（ハッシュ）。だれかが 番号を みせたら、もう かえられない
                    '.write': `${MEMBER} && ${SELF} && ${CUR_GAME} && ${ROUND_OK} && ${BOTH_TEAMS} && !${ROUND}.child('s').exists()`,
                    '.validate': `newData.isString() && newData.val().matches(/^[0-9a-f]{64}$/)`,
                  },
                },
                s: {
                  $uid: {
                    // 番号と あいことばを みせる：2人とも えらんだ あとで、1回だけ
                    '.write': `${MEMBER} && ${SELF} && ${CUR_GAME} && ${ROUND_OK} && !data.exists() && ${ROUND}.child('c').child(${HOST}).exists() && ${ROUND}.child('c').child(${GUEST}).exists()`,
                    '.validate': `newData.hasChildren(['i', 'k'])`,
                    i: {'.validate': `newData.isNumber() && newData.val() >= 0 && newData.val() <= 4 && newData.val() % 1 === 0`},
                    k: {'.validate': `newData.isString() && newData.val().matches(/^[0-9a-f]{32}$/)`},
                    $other: {'.validate': false},
                  },
                },
                $other: {'.validate': false},
              },
            },
            end: {
              $uid: {
                // 「もういちど」
                '.write': `${MEMBER} && ${SELF} && ${CUR_GAME}`,
                '.validate': `newData.val() === true`,
              },
            },
            $other: {'.validate': false},
          },
        },
        $other: {'.validate': false},
      },
    },
  },
};

const out = new URL('../database.rules.json', import.meta.url);
fs.writeFileSync(out, JSON.stringify(rules, null, 2) + '\n');
console.log('wrote', out.pathname);
