// Сборка: описание титров → titry/build/spec.json (для превью) и titry/ETV_titry.jsx (для After Effects)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { buildSpec } from './spec.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..');
const spec = buildSpec();
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.writeFileSync(path.join(root, 'build', 'spec.js'), 'window.SPEC = ' + JSON.stringify(spec) + ';\n');
// JSX: не-ASCII символы — экранированием \uXXXX (сценарий читается одинаково в любой кодировке системы)
const esc = s => s.replace(/[\u0080-￿]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
// в коде сборщика экранируются только строки в кавычках — комментарии остаются читаемыми
const builder = fs.readFileSync(path.join(here, 'builder.jsx'), 'utf8').replace(/"(?:[^"\\\n]|\\.)*"/g, m => esc(m));
const head = fs.readFileSync(path.join(here, 'builder_head.txt'), 'utf8');
fs.writeFileSync(path.join(root, 'ETV_titry.jsx'), '﻿' + head + 'var SPEC = ' + esc(JSON.stringify(spec)) + ';\n\n' + builder);
console.log('comps', spec.comps.length, 'layers', spec.comps.reduce((a, c) => a + c.layers.length, 0));
