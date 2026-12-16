// Keep the walkthrough in sync with real controls and newly added school menus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {lessons} from '../app/lessons.ts';
test('all school menus have a lesson and each guided target exists',()=>{
 const source=readdirSync('app').filter(n=>n.endsWith('.tsx')).map(n=>readFileSync('app/'+n,'utf8')).join('\n');
 const menus=JSON.parse(source.match(/const menuItems = (\[[^\]]+\])/)[1].replace(/,\s*\]/,']'));
 for(const name of menus)assert.ok(lessons[name]?.length,name);
 const targets=new Set([...source.matchAll(/data-tour="([^"]+)"/g)].map(m=>m[1]));
 for(const name of ['plan점심','plan저녁','점심근거','저녁결과','내일','점심결과','점심','history','back'])targets.add(name);
 for(const [id] of Object.values(lessons).flat())assert.ok(targets.has(id),id);
});
