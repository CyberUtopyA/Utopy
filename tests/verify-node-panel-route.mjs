import assert from 'node:assert/strict';
import {nodePanelPath,legacyNodePanelPath} from '../src/utopy/nodePanelRoute.mjs';
assert.equal(nodePanelPath('node:one'),'/mi-espacio/n/node%3Aone');
for(const path of ['/bassi/panel','/bassi/gestionar','/n/bassi/panel','/n/bassi/gestionar'])assert.equal(legacyNodePanelPath(path),'/mi-espacio/n/bassi');
assert.equal(legacyNodePanelPath('/lua/panel'),'/mi-espacio/n/lua');
assert.equal(legacyNodePanelPath('/mi-espacio/n/lua'),null);
assert.equal(legacyNodePanelPath('/%xx/panel'),null);
console.log('OK: previous management links resolve to one workspace route, stable IDs encoded, malformed links handled. No authority inferred from routes.');
