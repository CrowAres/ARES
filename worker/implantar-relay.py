#!/usr/bin/env python3
"""Publica o ares-relay preservando secrets (keep_bindings). Sem bindings
hoje; se um dia houver NASA_API_KEY como secret, ele sobrevive ao deploy."""
import base64, gzip, json, pathlib, subprocess
worker = (pathlib.Path(__file__).parent / "ares-relay.js").read_bytes()
b64 = base64.b64encode(gzip.compress(worker, 9)).decode()
metadata = {
 "main_module": "worker.js", "compatibility_date": "2025-01-01",
 "keep_bindings": ["secret_text"], "bindings": []}
codigo = (
 "async () => {"
 " const bin = Uint8Array.from(atob(" + json.dumps(b64) + "), c => c.charCodeAt(0));"
 " const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));"
 " const code = await new Response(stream).text();"
 " const form = new FormData();"
 " form.append('metadata', new Blob([" + json.dumps(json.dumps(metadata)) + "], {type:'application/json'}));"
 " form.append('worker.js', new Blob([code], {type:'application/javascript+module'}), 'worker.js');"
 " const r = await cloudflare.request({method:'PUT',"
 " path:`/accounts/${accountId}/workers/scripts/ares-relay`, body:form});"
 " return {success:r.success, id:r.result?.id, tamanho:code.length}; }")
r = subprocess.run(["/opt/hatch/bin/cloudflare", "execute", "--arguments-json",
                    json.dumps({"code": codigo})],
                   capture_output=True, text=True, timeout=300)
print(r.stdout[-1500:], r.stderr[-500:])
raise SystemExit(r.returncode)
