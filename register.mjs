// node --import because/register app.js
import { install } from './src/node/hook.mjs';

install({ deps: !!process.env.BECAUSE_DEPS, color: process.env.BECAUSE_COLOR ? true : undefined });
