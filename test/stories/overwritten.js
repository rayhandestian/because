// because --why "light"
const defaults = { theme: 'light', size: 12 };
const user = { theme: 'dark' };
const settings = { ...user, ...defaults };
console.log(settings.theme);
