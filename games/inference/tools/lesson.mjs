// Reproduce the original audit case without touching a player's save.
// node games/inference/tools/lesson.mjs /path/to/INFERENCE-M29.html
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { VERSION } from '../src/model/config.js';

import { lessons, lesson29, lesson31 } from '../src/model/practice.js';
export { lessons, lesson29, lesson31 };

export function teachingPage(page, lesson = lesson29) {
  const marker = '\ninit();';
  if (page.split(marker).length !== 2) throw new Error('Missing or ambiguous entry point');
  return page.replace(marker,'\ninit('+JSON.stringify(lesson)+');')
    .replace('<title>INFERENCE','<title>INFERENCE · M' + (lesson.moves.length + 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const page = await readFile(new URL('../dist/inference-ai-simulator-v'+VERSION+'.html',import.meta.url),'utf8');
  const month = Number(process.argv[3] || 29);
  const lesson = lessons.find(x => x.moves.length + 1 === month);
  if (!lesson) throw new Error('No exercise for M' + month);
  await writeFile(process.argv[2] || 'INFERENCE-M' + month + '.html', teachingPage(page, lesson));
}
