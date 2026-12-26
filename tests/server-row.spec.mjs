import assert from "node:assert";import fs from "node:fs";
const api=JSON.parse(fs.readFileSync("apis/lancelot.json","utf8"));
assert.deepEqual(api.servers[0].variables.protocol.enum,["http","https"]);
const patch=fs.readFileSync("patches/zudoku@0.95.1.patch","utf8");
assert.match(patch,/primebrick-servers/);assert.match(patch,/localStorage/);assert.match(patch,/Manage servers/);
console.log("server-row spec green");
