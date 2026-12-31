import json,subprocess,os
p=subprocess.Popen(['codex','app-server'],stdin=-1,stdout=-1,stderr=subprocess.DEVNULL,text=True)
def rpc(method,params):
 print(json.dumps({'method':method,'params':params,'id':1}),file=p.stdin,flush=True)
 for line in p.stdout:
  a=json.loads(line)
  if 'id' in a:return a['result']
rpc('initialize',dict(clientInfo=dict(name='codex_sidecar_check',version='1')))
print('{"method":"initialized"}',file=p.stdin,flush=True)
for d in rpc('hooks/list',dict(cwds=[os.getcwd()]))['data']:
 for x in d['hooks']:
  if x.get('pluginId')=='teamdesk-role@teamdesk-local':print(x['eventName'],x['enabled'],x['trustStatus'],x['command'])
p.stdin.close()
