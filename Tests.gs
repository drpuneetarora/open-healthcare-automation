/**
 * Lightweight Apps Script smoke tests.
 * Run runUnitTests() after setupWorkspace() in a disposable demo workspace.
 */
function runUnitTests() {
  const results = [];
  function check(name, fn) {
    try { fn(); results.push({name:name, passed:true}); }
    catch (e) { results.push({name:name, passed:false, error:String(e)}); }
  }
  check('ID generator returns prefixed ID', function() {
    const value = id_('TST');
    if (!/^TST-[A-F0-9]{8}$/.test(value)) throw new Error('Unexpected ID: '+value);
  });
  check('safe truncates input', function() {
    if (safe_('abcdef',3) !== 'abc') throw new Error('Truncation failed');
  });
  check('truthy accepts boolean and sheet TRUE', function() {
    if (!truthy_(true) || !truthy_('TRUE') || truthy_('FALSE')) throw new Error('Boolean parsing failed');
  });
  check('required fields rejects missing data', function() {
    let threw=false; try { requireFields_({},['name']); } catch(e) { threw=true; }
    if (!threw) throw new Error('Expected validation error');
  });
  const failed=results.filter(x=>!x.passed);
  Logger.log(JSON.stringify(results,null,2));
  if (failed.length) throw new Error(failed.length+' test(s) failed.');
  return results;
}
