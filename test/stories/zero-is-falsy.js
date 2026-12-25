// because --why "volume 50"
const saved = { volume: 0 };
const volume = saved.volume || 50;
console.log(`volume ${volume}`);
