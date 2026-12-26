import assert from "node:assert";import fs from "node:fs";
const patch=fs.readFileSync("patches/zudoku@0.95.1.patch","utf8");
const checks={
 "protocol enum in spec":JSON.parse(fs.readFileSync("apis/lancelot.json","utf8")).servers[0].variables.protocol.enum?.join()==="http,https",
 "manage servers CTA":/Manage servers/.test(patch),
 "dropdown is select":/<select aria-label="Select server"/.test(patch),
 "localStorage persist":/primebrick-servers/.test(patch),
 "delete saved server":/removeServer|deleteServer/.test(patch),
 "edit saved server":/editServer/.test(patch),
 "per-brick isolation":/primebrick-servers-/.test(patch),
 "empty port handled":/u\.port \|\|/.test(patch),
 "host validation":/valid.*host|URL\(/.test(patch)&&/catch/.test(patch),
 "no auto-save default":!/prev\.includes\(resolvedServer\)/.test(patch),
};
for(const [k,v] of Object.entries(checks))console.log(v?"PASS":"FAIL",k);
// validation UX
const extra={
 "port numeric input":/type=.number.|inputMode=.numeric/.test(patch),
 "port range 1-65535":/65535/.test(patch),
 "host rejects email/spaces/scheme":/isValidHost/.test(patch),
 "inline error message":/aria-invalid|Invalid host|Invalid port/.test(patch),
 "save blocked when invalid":/disabled=.*invalid/.test(patch),
 "duplicate prevented":/already exists|includes\(.*resolved/.test(patch),
 "keyboard accessible":/aria-label="Manage servers"/.test(patch),
 "selected persists reload":/localStorage\.getItem/.test(patch),
};
for(const [k,v] of Object.entries(extra))console.log(v?"PASS":"FAIL",k);

assert.ok([...Object.values(checks),...Object.values(extra)].every(Boolean),"red spec failures above");
