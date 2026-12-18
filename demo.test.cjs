const assert = require('node:assert/strict');
const {test} = require('node:test');
const html = require('node:fs').readFileSync('public/demo.html','utf8');
test('offline campaign examples and follow gate',()=>{
  const nodes = {};
  const elements = [];
  const document = {
    getElementById: id => nodes[id] ??= {selectedIndex:0,append:el=>elements.push(el),replaceChildren:()=>elements.length=0},
    createElement: tag => ({tag,remove(){elements.splice(elements.indexOf(this),1)}})
  };
  require('node:vm').runInNewContext(html.split('<script>')[1].split('</script>')[0],{document});
  const has = text => elements.some(el=>el.textContent.includes(text));
  const run = () => nodes.studio.onsubmit({preventDefault(){}});
  assert.ok(has('booking'));
  nodes.comment.value='Hello';
  run();
  assert.ok(has('No match') && !has('booking'));
  nodes.keys.value='';
  run();
  assert.ok(has('booking'));
  nodes.example.selectedIndex=1;
  nodes.example.onchange();
  assert.ok(has('example.com/collection'));
  nodes.example.selectedIndex=2;
  nodes.example.onchange();
  elements.find(el=>el.textContent.includes('still not')).onclick();
  assert.ok(has('withheld') && !has('example.com'));
  elements.find(el=>el.textContent.includes('verified')).onclick();
  assert.ok(has('example.com/guide'));
  elements.at(-1).onclick();
  assert.ok(has('Simulated click'));
});
