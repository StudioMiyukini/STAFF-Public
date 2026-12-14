/*
 * @id     cmscore.lib_json_script.tests
 * @do     tester_json_script
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « json-script ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonForScript } from './json-script.ts';

test('jsonForScript empêche la sortie du <script>', () => {
  const out = jsonForScript({ name: '</script><script>alert(1)</script>' });
  assert.equal(out.includes('<'), false);
  assert.equal(out.includes('</script'), false);
  assert.deepEqual(JSON.parse(out), { name: '</script><script>alert(1)</script>' });
});

test('jsonForScript neutralise aussi > & et les séparateurs U+2028/U+2029', () => {
  const out = jsonForScript({ a: '<!-- & --> \u2028\u2029' });
  assert.equal(/[<>&\u2028\u2029]/.test(out), false);
  assert.deepEqual(JSON.parse(out), { a: '<!-- & --> \u2028\u2029' });
});
