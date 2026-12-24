// Teste local para os fluxos deste repositório. Revise qualquer código externo antes de testá-lo.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const file = p => new URL(p, import.meta.url);
const read = p => JSON.parse(readFileSync(file(p), 'utf8'));
const openFlow = name => {
  const f = read('workflows/' + name + '.json');
  const nodes = Object.fromEntries(f.nodes.map(n => [n.name,n]));
  assert.equal(f.active, false);
  assert.equal(Object.keys(nodes).length, f.nodes.length);
  for (const [key, ports] of Object.entries(f.connections)) {
    assert.ok(nodes[key]);
    ports.main.flat().forEach(e => assert.ok(nodes[e.node]));
  }
  for (const n of f.nodes) {
    assert.ok(!n.credentials);
    if (n.parameters.jsCode) new vm.Script('(function(){'+n.parameters.jsCode+'\n})');
  }
  const cfg = Object.fromEntries((nodes.Parametros?.parameters.assignments.assignments ?? []).map(a=>[a.name,a.value]));
  const memory = {};
  function run(label, items, refs={}, extra={}) {
    const all = rows => ({first:()=>rows[0], all:()=>rows});
    const data = {Parametros:[{json:cfg}], ...refs};
    const ctx = {$input:all(items), $:n=>all(data[n]), $getWorkflowStaticData:()=>memory, ...extra};
    const source = '(function(){'+nodes[label].parameters.jsCode+'\n})()';
    return vm.runInNewContext(source,ctx,{timeout:1500,contextCodeGeneration:{strings:false,wasm:false}});
  }
  function preview(output) {
    let html = output.html ?? nodes.HTML.parameters.html.replace(/\{\{\s*\$json\.(\w+)\s*\}\}/g,
      (_,key)=>{assert.ok(key in output,key); return output[key]});
    if (!/<html/i.test(html)) html='<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relatório de laboratório</title></head><body>'+html+'</body></html>';
    html=html.replace(/<a\b[^>]*>/gi,'<span>').replace(/<\/a>/gi,'</span>')
      .replace(/<body[^>]*>/i,'$&<div style="text-align:center;color:#365369;padding:12px;font:12px Arial,sans-serif">Demonstração com dados fictícios · Links inativos</div>');
    assert.ok(!/\{\{|<script|<img|https?:\/\/|undefined|detalhe-interno-demo|SEGREDO-DEMO/i.test(html));
    if(process.argv.includes('--html')) writeFileSync(file('exemplos/'+name+'.html'),html);
    return html;
  }
  return {run, preview, cfg};
};

const outside = {
  'critico': {rule:{id:'1',level:10}},
  'malware-edr': {rule:{id:'1',groups:['other']}},
  'microsoft-365': {data:{office365:{DeliveryAction:'Blocked'}}},
  'grupos-ad': {data:{win:{system:{eventID:'4728'},eventdata:{subjectUserName:'pc$'}}}},
  'web': {rule:{id:'2',groups:['other']}},
  'infra': {rule:{id:'2'}}
};
for (const [key, other] of Object.entries(outside)) {
  const {run,preview}=openFlow(key);
  const body=read('exemplos/'+key+'.json');
  const wrap = b => [{json:{body:b}}];
  assert.equal(run('Triagem',wrap(other)).length,0);
  if(key==='critico') assert.equal(run('Triagem',wrap({rule:{id:'1'}})).length,0);
  const ok=run('Triagem',wrap(body));
  assert.equal(ok.length,1);
  assert.equal(run('Triagem',wrap(body)).length,0);
  const render=b=>run('Montar',wrap(b))[0].json;
  const t=render({...body, full_log:'SEGREDO-DEMO', rule:{...body.rule,description:'<teste>'}});
  assert.equal(t.blocoLog,'');
  assert.ok(!t.descricao.includes('<teste>'));
  if(key==='web')assert.ok(!t.linhas.includes('busca='));
  const html=preview(run('Montar',ok)[0].json);
  assert.ok(html.includes('SOC') && html.includes('Abrir este alerta'));
  console.log('OK ·',key);
}
const {run,preview}=openFlow('falha-workflow');
const error=read('exemplos/falha-workflow.json');
const data=[{json:error}];
const msg=run('Montar',data);
assert.equal(msg.length,1);
const html=preview(msg[0].json);
assert.ok(!html.includes('Falha simulada') && html.includes('Etapa de teste'));
assert.equal(run('Montar',data).length,0);
console.log('OK · falha-workflow');
