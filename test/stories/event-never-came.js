// because --why "started 0"
import { EventEmitter } from 'node:events';
const bus = new EventEmitter();
let started = 0;
bus.on('start', s => { started = s; });
bus.emit('Start', 5);
console.log(`started ${started}`);
