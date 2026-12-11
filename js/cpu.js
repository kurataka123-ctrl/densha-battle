// ひとりで れんしゅう（コンピューターと たたかう）。
// つうしんの かわりに この 中で うごくが、画面に わたす じょうたいの かたちは online.js の Room と 同じ。
import {randomTeamJANs} from './trains.js';
import {replay, cpuPick} from './battle.js';

export class CpuRoom {
  constructor(name) {
    this.kind = 'cpu';
    this.name = name;
    this.game = 1;
    this.listener = null;
    this.reset();
  }
  reset() {
    this.myTeam = null; this.oppTeam = null;
    clearTimeout(this.cpuTimer);
    this.rounds = []; this.myPick = null; this.cpuChoice = null; this.cpuTimer = null; this.settling = false;
    this.againMe = false;
  }
  start(cb) { this.listener = cb; this.emit(); }
  emit() {
    if (!this.listener) return;
    const base = {
      kind: 'cpu', game: this.game, color: 'red',
      names: {me: this.name, opp: 'コンピューター'},
      hasOpp: true, oppOnline: true, oppLeft: false,
      teams: {me: this.myTeam, opp: this.oppTeam},
      again: {me: this.againMe, opp: this.againMe},
    };
    if (!this.myTeam) return this.listener({...base, status: 'team'});
    const sim = replay(this.myTeam, this.oppTeam, this.rounds);
    const cur = {round: this.rounds.length + 1, myPick: this.myPick, myCommitted: this.myPick !== null, oppCommitted: this.cpuChoice !== null, lost: false};
    this.listener({...base, status: 'battle', rounds: this.rounds.slice(), cur, over: sim.over, winner: sim.winner, error: null});
  }
  async setTeam(jans) {
    this.myTeam = jans.slice();
    this.oppTeam = randomTeamJANs(5);
    this.emit();
  }
  async unsetTeam() { this.myTeam = null; this.emit(); }
  // 画面が「えらんでね」に なったら、コンピューターも かんがえはじめる
  ready(round) {
    if (round !== this.rounds.length + 1 || this.cpuChoice !== null || this.cpuTimer) return;
    this.cpuTimer = setTimeout(() => {
      this.cpuTimer = null;
      const sim = replay(this.myTeam, this.oppTeam, this.rounds);
      if (sim.over) return;
      this.cpuChoice = cpuPick(sim.teams[1], Math.random, sim.block[1]);
      this.emit();
      this.settle();
    }, 700 + Math.random() * 1300);
  }
  async pick(round, i) {
    if (round !== this.rounds.length + 1 || this.settling) return;
    this.myPick = i;
    this.emit();
    this.settle();
  }
  settle() {
    if (this.myPick === null || this.cpuChoice === null || this.settling) return;
    this.settling = true;
    setTimeout(() => {
      this.settling = false;
      this.rounds.push([this.myPick, this.cpuChoice]);
      this.myPick = null; this.cpuChoice = null;
      this.emit();
    }, 450);
  }
  async again() {
    this.game++;
    this.reset();
    this.emit();
  }
  async leave() { clearTimeout(this.cpuTimer); this.listener = null; }
}
