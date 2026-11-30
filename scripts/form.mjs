#!/usr/bin/env node
// project-kit form: показывает человеку форму в браузере и возвращает ответы.
//   node form.mjs <spec.json> [--out answers.json] [--no-open] [--timeout <минуты>]
// Ответы — JSON в stdout (и в --out). Код выхода: 0 — отправлено, 2 — время вышло.
// Сервер слушает только 127.0.0.1, адрес содержит одноразовый токен.
// Без зависимостей: только встроенные модули Node.

import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Открывает форму, ждёт отправки, возвращает ответы { id: value }.
// spec: { title, intro?, submit?, done?, sections: [{ title, note?, fields: [...] }] }
export function runForm(spec, { open = true, timeoutMin = 30, log = console.error } = {}) {
  const token = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.searchParams.get('t') !== token) { res.writeHead(403).end('forbidden'); return; }
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(page(spec, token));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/submit') {
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy(); });
        req.on('end', () => {
          let answers;
          try { answers = JSON.parse(body); } catch { res.writeHead(400).end('bad json'); return; }
          res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
          clearTimeout(timer);
          server.close();
          resolve(answers);
        });
        return;
      }
      res.writeHead(404).end();
    });
    const timer = setTimeout(() => { server.close(); reject(new Error('timeout')); }, timeoutMin * 60_000);
    server.listen(0, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}/?t=${token}`;
      log(`Форма открыта: ${url}`);
      if (open) openBrowser(url);
    });
  });
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: process.platform === 'win32' }).unref(); } catch { /* адрес уже напечатан */ }
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page(spec, token) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(spec.title || 'Форма')}</title>
<style>
:root{--void:#08090a;--carbon:#0f1011;--obsidian:#161718;--graphite:#23252a;--smoke:#383b3f;--ash:#62666d;--fog:#8a8f98;--mist:#d0d6e0;--paper:#fff;--lime:#e4f222;--green:#27a644;--violet:#6366f1;
--sans:'Inter Variable',Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--mono:'Berkeley Mono','JetBrains Mono',ui-monospace,Consolas,monospace}
*{box-sizing:border-box}html,body{margin:0;background:var(--void);color:var(--mist);font:400 15px/1.6 var(--sans);letter-spacing:-.011em;font-feature-settings:"cv01","ss03","zero"}
main{max-width:760px;margin:0 auto;padding:48px 16px 120px}
h1{color:var(--paper);font-weight:510;font-size:32px;line-height:1.13;letter-spacing:-.022em;margin:0 0 12px}
.intro{color:var(--fog);margin:0 0 40px;white-space:pre-line}
section{background:var(--carbon);border-radius:12px;box-shadow:inset 0 0 0 1px var(--graphite);padding:24px;margin:0 0 24px}
h2{color:var(--paper);font-weight:510;font-size:20px;line-height:1.33;letter-spacing:-.012em;margin:0 0 4px}
.snote{color:var(--fog);font-size:13px;margin:0 0 16px}
.field{padding:16px 0;border-top:1px solid var(--graphite)}.field:first-of-type{border-top:0;padding-top:4px}
.label{display:flex;align-items:baseline;gap:8px;color:var(--paper);font-weight:510;font-size:15px}
.key{font:400 12px var(--mono);color:var(--ash)}
.help{color:var(--fog);font-size:13px;line-height:1.5;margin:4px 0 10px;white-space:pre-line}
.opts{display:flex;flex-wrap:wrap;gap:8px}
.opt{position:relative;display:flex;flex-direction:column;gap:2px;min-width:140px;flex:1 1 140px;padding:10px 12px;border-radius:6px;background:rgba(255,255,255,.02);box-shadow:inset 0 0 0 1px var(--graphite);cursor:pointer;transition:box-shadow .12s,background .12s}
.opt:hover{box-shadow:inset 0 0 0 1px var(--smoke)}
.opt input{position:absolute;opacity:0;pointer-events:none}
.opt .v{font:400 13px var(--mono);color:var(--mist)}.opt .h{font-size:13px;color:var(--fog);line-height:1.4}
.opt.on{background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--mist)}.opt.on .v{color:var(--paper)}
.opt .rec{position:absolute;top:8px;right:10px;font-size:11px;color:var(--green)}
.locked .opts{opacity:.55}.locked .opt{cursor:default}.lock{font-size:12px;color:var(--ash);margin-top:8px}
.off{opacity:.4;pointer-events:none}.why{font-size:12px;color:var(--ash);margin-top:6px}
input[type=text],textarea{width:100%;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.08);border-radius:6px;color:var(--mist);font:400 14px var(--sans);padding:12px 14px;outline:none}
input[type=text]:focus,textarea:focus{border-color:var(--mist)}textarea{min-height:96px;resize:vertical}
.row{display:flex;gap:8px;margin-bottom:8px}.row input{flex:1}.row select{background:var(--obsidian);color:var(--mist);border:1px solid var(--graphite);border-radius:6px;padding:0 10px;font:13px var(--sans)}
.ghost{background:transparent;border:1px solid var(--graphite);color:var(--mist);border-radius:6px;padding:8px 12px;font:400 13px var(--sans);cursor:pointer}.ghost:hover{border-color:var(--smoke)}
.x{padding:8px 10px}
.info{color:var(--mist);font-size:14px;white-space:pre-line}
.info table{border-collapse:collapse;width:100%;font-size:13px}.info td,.info th{border-top:1px solid var(--graphite);padding:6px 8px;text-align:left;vertical-align:top}
bar{position:fixed;left:0;right:0;bottom:0;background:rgba(8,9,10,.9);backdrop-filter:blur(8px);border-top:1px solid var(--graphite)}
bar div{max-width:760px;margin:0 auto;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.status{color:var(--fog);font-size:13px}
.primary{background:var(--lime);color:var(--void);border:0;border-radius:6px;padding:10px 16px;font:510 14px var(--sans);letter-spacing:-.011em;cursor:pointer}
.primary:disabled{opacity:.5;cursor:default}
.done{text-align:center;padding:96px 16px}.done h1{margin-bottom:8px}
</style></head><body>
<main id="app"></main>
<bar><div><span class="status" id="status"></span><button class="primary" id="submit">${esc(spec.submit || 'Готово')}</button></div></bar>
<script>
const SPEC=${JSON.stringify(spec).replace(/</g, '\\u003c')};const TOKEN=${JSON.stringify(token)};
const values={};const all=[];
for(const s of SPEC.sections||[])for(const f of s.fields||[]){if(f.id){all.push(f);values[f.id]=f.value!==undefined?structuredClone(f.value):(f.type==='multi'||f.type==='skills'?[]:'')}}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const match=c=>!c||Object.entries(c).every(([k,v])=>Array.isArray(v)?v.includes(values[k]):values[k]===v);
function render(){
  const app=document.getElementById('app');
  let h='<h1>'+esc(SPEC.title)+'</h1>'+(SPEC.intro?'<p class="intro">'+esc(SPEC.intro)+'</p>':'');
  for(const s of SPEC.sections||[]){
    h+='<section><h2>'+esc(s.title)+'</h2>'+(s.note?'<p class="snote">'+esc(s.note)+'</p>':'');
    for(const f of s.fields||[]){
      if(!match(f.when))continue;
      const off=f.activeWhen&&!match(f.activeWhen);
      h+='<div class="field'+(f.locked?' locked':'')+'"><div class="label">'+esc(f.label)+(f.id?'<span class="key">'+esc(f.id)+'</span>':'')+'</div>'+(f.help?'<div class="help">'+esc(f.help)+'</div>':'');
      h+='<div class="'+(off?'off':'')+'">'+control(f)+'</div>';
      if(off&&f.inactiveReason)h+='<div class="why">'+esc(f.inactiveReason)+'</div>';
      if(f.locked)h+='<div class="lock">🔒 '+esc(f.lockReason||'Меняется только при создании проекта.')+'</div>';
      h+='</div>';
    }
    h+='</section>';
  }
  app.innerHTML=h;
}
function control(f){
  const v=values[f.id];
  if(f.type==='info')return '<div class="info">'+(f.html||esc(f.text))+'</div>';
  if(f.type==='text')return '<input type="text" data-id="'+f.id+'" value="'+esc(v)+'" placeholder="'+esc(f.placeholder)+'">';
  if(f.type==='textarea')return '<textarea data-id="'+f.id+'" placeholder="'+esc(f.placeholder)+'">'+esc(v)+'</textarea>';
  if(f.type==='skills'){
    let h='';v.forEach((it,i)=>{h+='<div class="row"><input type="text" data-skill="'+i+'" value="'+esc(it.skill)+'" placeholder="'+esc(f.placeholder||'compound-engineering')+'"><select data-mode="'+i+'">'+(f.modes||[]).map(m=>'<option value="'+esc(m.value)+'"'+(it.mode===m.value?' selected':'')+'>'+esc(m.value)+' — '+esc(m.hint)+'</option>').join('')+'</select><button class="ghost x" data-del="'+i+'">✕</button></div>'});
    return h+'<button class="ghost" data-add="'+f.id+'">+ Добавить скилл</button>';
  }
  const multi=f.type==='multi';
  return '<div class="opts">'+(f.options||[]).map(o=>{const on=multi?v.includes(o.value):v===o.value;
    return '<label class="opt'+(on?' on':'')+'"><input type="'+(multi?'checkbox':'radio')+'" name="'+f.id+'" data-opt="'+f.id+'" value="'+esc(o.value)+'"'+(on?' checked':'')+(f.locked?' disabled':'')+'>'+(o.recommended?'<span class="rec">рекомендую</span>':'')+'<span class="v">'+esc(o.label||o.value)+'</span>'+(o.hint?'<span class="h">'+esc(o.hint)+'</span>':'')+'</label>'}).join('')+'</div>';
}
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.opt){const f=all.find(x=>x.id===t.dataset.opt);if(f.locked)return;
    if(f.type==='multi'){const s=new Set(values[f.id]);t.checked?s.add(t.value):s.delete(t.value);values[f.id]=(f.options||[]).map(o=>o.value).filter(x=>s.has(x))}else values[f.id]=t.value;render()}
  if(t.dataset.mode!==undefined){const f=all.find(x=>x.type==='skills');values[f.id][+t.dataset.mode].mode=t.value}
});
document.addEventListener('input',e=>{const t=e.target;
  if(t.dataset.id)values[t.dataset.id]=t.value;
  if(t.dataset.skill!==undefined){const f=all.find(x=>x.type==='skills');values[f.id][+t.dataset.skill].skill=t.value}
});
document.addEventListener('click',e=>{const t=e.target;
  if(t.dataset.add){const f=all.find(x=>x.id===t.dataset.add);values[f.id].push({skill:'',mode:(f.modes||[{}])[0].value});render()}
  if(t.dataset.del!==undefined){const f=all.find(x=>x.type==='skills');values[f.id].splice(+t.dataset.del,1);render()}
});
document.getElementById('submit').onclick=async()=>{
  const b=document.getElementById('submit');b.disabled=true;
  const out={};for(const f of all){if(f.type==='info'||!match(f.when))continue;let v=values[f.id];
    if(f.type==='skills')v=v.filter(x=>x.skill.trim()).map(x=>({skill:x.skill.trim(),mode:x.mode}));
    if(typeof v==='string')v=v.trim();out[f.id]=v}
  try{const r=await fetch('/submit?t='+TOKEN,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(out)});if(!r.ok)throw 0;
    document.querySelector('bar').remove();
    document.getElementById('app').innerHTML='<div class="done"><h1>'+esc(SPEC.doneTitle||'Готово')+'</h1><p class="intro">'+esc(SPEC.done||'Ответы отправлены агенту. Вкладку можно закрыть.')+'</p></div>';
  }catch{b.disabled=false;document.getElementById('status').textContent='Не отправилось. Сервер уже закрыт? Запусти форму снова.'}
};
document.getElementById('status').textContent=SPEC.status||'';
render();
</script></body></html>`;
}

// ---------- запуск из командной строки ----------

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const args = process.argv.slice(2);
  const specPath = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out' && args[args.indexOf(a) - 1] !== '--timeout');
  const outPath = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
  const timeoutMin = args.includes('--timeout') ? Number(args[args.indexOf('--timeout') + 1]) : 30;
  if (!specPath) { console.error('Использование: node form.mjs <spec.json> [--out answers.json] [--no-open] [--timeout <минуты>]'); process.exit(1); }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  runForm(spec, { open: !args.includes('--no-open'), timeoutMin })
    .then((answers) => {
      const json = JSON.stringify(answers, null, 2);
      if (outPath) fs.writeFileSync(outPath, json + '\n');
      console.log(json);
      process.exit(0);
    })
    .catch(() => { console.error(`Время вышло (${timeoutMin} мин): форму не отправили.`); process.exit(2); });
}
