// because --why "undefined"
const t = { idle: { start: 'run' } };
class M { constructor() { this.state = 'idle'; } go(e) { this.state = t[this.state]?.[e]; return this.state; } }
const m = new M(); m.go('stop'); m.go('start');
console.log(m.state);
