import{build}from'esbuild';import fs from'fs';
const o={bundle:true,minify:true,write:false,format:'iife',target:'es2020',legalComments:'none',charset:'utf8'};
const w=(await build({...o,entryPoints:['worker.js']})).outputFiles[0].text;
const m=(await build({...o,entryPoints:['main.js'],plugins:[{name:'w',setup(b){b.onResolve({filter:/^worker:/},a=>({path:a.path,namespace:'w'}));b.onLoad({filter:/.*/,namespace:'w'},()=>({contents:w,loader:'text'}))}}]})).outputFiles[0].text;
const lic='/* three.js (c) three.js authors, MIT License. Letter shapes: Fredoka, SIL Open Font License 1.1 */\n';
fs.writeFileSync('../index.html',fs.readFileSync('shell.html','utf8').replace('/*APP*/',()=>lic+m.replace(/<\/script/gi,'<\\/script')));console.log(fs.statSync('alphabet-walk.html').size/1024|0,'KB');
