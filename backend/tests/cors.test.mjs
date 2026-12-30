import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../corsOrigins.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {configuredOrigins}=await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('production CORS authorizes exact configured origins without localhost or arbitrary previews',()=>{
 const origins=configuredOrigins({NODE_ENV:'production',FRONTEND_URL:'https://financeiro.example/path',ALLOWED_ORIGINS:'https://tablet.example/, https://financeiro.example, *, invalid, https://user:secret@private.example'});
 assert.ok(origins.includes('https://financeiro.example'));assert.ok(origins.includes('https://tablet.example'));assert.equal(origins.filter(x=>x==='https://financeiro.example').length,1);assert.ok(!origins.some(x=>/localhost|\*|secret|private/.test(x)));assert.ok(!origins.includes('https://other.vercel.app'));
 assert.ok(configuredOrigins({}).includes('http://localhost:5173'));
});
