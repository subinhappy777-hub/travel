const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context=vm.createContext({
  document:{addEventListener(){}},TextEncoder,TextDecoder,btoa,atob,Uint8Array,URLSearchParams
});
vm.runInContext(fs.readFileSync(require.resolve('./travel-tools.js'),'utf8'),context);
const run=code=>vm.runInContext(code,context);
test('공유 링크는 한글과 특수문자를 보존한다',()=>{
  assert.equal(run("decodeShare(encodeShare({title:'강릉 여행 & 카페'})).title"),'강릉 여행 & 카페');
});
test('대중교통 경로의 좌표와 시간을 변환한다',()=>{
  assert.equal(run("normalizeRoute({status:'OK',routes:[{properties:{totalTime:60},steps:[{path:{points:[[127,37],[128,38]]}}]}]},'traffic').path.length"),2);
  assert.equal(run("normalizeRoute({status:'NO_RESULTS'},'traffic')"),null);
});
test('자동차 경로의 도로 좌표와 시간을 변환한다',()=>{
  assert.equal(run("normalizeRoute({routes:[{result_code:0,summary:{duration:60,distance:100},sections:[{roads:[{vertexes:[127,37,128,38]}]}]}]},'car').path.length"),2);
});
