"""Life Flow Smart Activity bridge for your own Windows PC.
Install: py -m pip install psutil
Run: py Life_Flow_PC_Bridge_v2.py --host YOUR_PRIVATE_IPV4
Only authenticated read-only LAN requests. Never forward port 8765.
No window titles, keystrokes, browsing history, paths or activity log are sent.
"""
import argparse
import ctypes
from ctypes import wintypes
import ipaddress
import json
import os
import secrets
import shutil
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import psutil
except ImportError:
    raise SystemExit('Install psutil first: py -m pip install psutil')

NETWORKS = tuple(ipaddress.ip_network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'))
GAMES = {'rustclient':'Rust','cs2':'Counter-Strike 2','csgo':'Counter-Strike','minecraft.windows':'Minecraft','minecraft':'Minecraft','gta5':'GTA V','gta5_enhanced':'GTA V Enhanced','robloxplayerbeta':'Roblox','fortniteclient-win64-shipping':'Fortnite','valorant-win64-shipping':'VALORANT','eurotrucks2':'Euro Truck Simulator 2','dota2':'Dota 2','r5apex':'Apex Legends','overwatch':'Overwatch','eldenring':'Elden Ring','rocketleague':'Rocket League','terraria':'Terraria','hl2':'Half-Life 2'}
APPS = {'chrome':'Chrome','msedge':'Edge','firefox':'Firefox','brave':'Brave','opera':'Opera','discord':'Discord','spotify':'Spotify','photoshop':'Photoshop','illustrator':'Illustrator','code':'VS Code','devenv':'Visual Studio','steam':'Steam','steamwebhelper':'Steam','explorer':'Проводник','windowsterminal':'Терминал','cmd':'CMD','powershell':'PowerShell','winword':'Word','excel':'Excel','powerpnt':'PowerPoint','telegram':'Telegram','obs64':'OBS Studio','vlc':'VLC','javaw':'Java','java':'Java','notepad':'Блокнот','taskmgr':'Диспетчер задач','epicgameslauncher':'Epic Games'}
# A Windows PowerShell 5.1 helper reads only playing media properties, not browser/window titles.
MEDIA_PS = r'''
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await-Result($operation, $resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.GetAwaiter().GetResult()
}
$manager = Await-Result ($managerType::RequestAsync()) $managerType
foreach ($session in $manager.GetSessions()) {
  if ($session.GetPlaybackInfo().PlaybackStatus.ToString() -ne 'Playing') { continue }
  $p = Await-Result ($session.TryGetMediaPropertiesAsync()) $propsType
  if (-not $p.Title) { continue }
  $source = [string]$session.SourceAppUserModelId
  $music = ([string]$p.PlaybackType -eq 'Music') -or ($source -match 'Spotify|Music|Deezer|Tidal|AIMP|foobar')
  @{title=[string]$p.Title; artist=[string]$p.Artist; music=[bool]$music} | ConvertTo-Json -Compress
  exit
}
'{}'
'''

def label(value, n=100):
    return ' '.join(str(value or '').split())[:n]

def classify(exe, path=''):
    key = exe.lower().removesuffix('.exe')
    p = path.replace('\\','/').lower()
    if key in GAMES:
        return 'game', GAMES[key]
    if key in ('java','javaw') and any(x in p for x in ('/.minecraft/','/minecraft/','/prismlauncher/','/multimc/')):
        return 'game', 'Minecraft'
    # Detect unlisted Steam games by install directory, not arbitrary running processes.
    if '/steamapps/common/' in p and key not in APPS and key not in ('launcher','unins000') and 'launcher' not in key:
        folder = path.replace('\\','/').split('/')
        i = next((i for i,x in enumerate(folder) if x.lower()=='steamapps'), -1)
        if i >= 0 and i+2 < len(folder):
            return 'game', label(folder[i+2], 45)
    return 'app', APPS.get(key, label(exe.removesuffix('.exe'),45) or 'Приложение')

def foreground():
    if os.name != 'nt':
        return None
    try:
        u=ctypes.windll.user32
        u.GetForegroundWindow.restype=wintypes.HWND
        u.GetWindowThreadProcessId.argtypes=(wintypes.HWND,ctypes.POINTER(wintypes.DWORD))
        u.GetWindowThreadProcessId.restype=wintypes.DWORD
        hwnd=u.GetForegroundWindow(); pid=wintypes.DWORD()
        if not hwnd or not u.GetWindowThreadProcessId(hwnd,ctypes.byref(pid)):
            return None
        p=psutil.Process(pid.value); exe=p.name()
        try: path=p.exe()
        except (psutil.Error,OSError): path=''
        kind,name=classify(exe,path)
        return (pid.value,kind,name)
    except (psutil.Error,OSError,AttributeError):
        return None

def idle_seconds():
    if os.name != 'nt': return None
    class LastInput(ctypes.Structure):
        _fields_=[('cbSize',wintypes.UINT),('dwTime',wintypes.DWORD)]
    try:
        info=LastInput(ctypes.sizeof(LastInput),0)
        if not ctypes.windll.user32.GetLastInputInfo(ctypes.byref(info)): return None
        ctypes.windll.kernel32.GetTickCount.restype=wintypes.DWORD
        return ((ctypes.windll.kernel32.GetTickCount()-info.dwTime)&0xffffffff)/1000
    except (OSError,AttributeError): return None

def gpu_metrics():
    exe=shutil.which('nvidia-smi')
    if not exe: return None,None
    try:
        result=subprocess.run([exe,'--query-gpu=utilization.gpu,temperature.gpu','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=2,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        a,b=result.stdout.splitlines()[0].split(',');return float(a),float(b)
    except (OSError,ValueError,IndexError,subprocess.SubprocessError): return None,None

def media_metrics():
    if os.name!='nt': return None
    # Use built-in PowerShell, not a package requiring a particular Python version.
    exe=os.path.join(os.environ.get('SystemRoot',r'C:\Windows'),'System32','WindowsPowerShell','v1.0','powershell.exe')
    if not os.path.isfile(exe): return None
    try:
        r=subprocess.run([exe,'-NoProfile','-NonInteractive','-Command',MEDIA_PS],capture_output=True,encoding='utf-8-sig',errors='replace',timeout=6,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        d=json.loads(r.stdout)
        if isinstance(d,dict) and label(d.get('title')):
            return {'title':label(d['title']), 'artist':label(d.get('artist')), 'music':d.get('music') is True}
    except (OSError,ValueError,subprocess.SubprocessError): pass
    return None

def choose_activity(app, elapsed, idle, media, rx, tx, downloading):
    if app and app[1]=='game' and (idle is None or idle<180):
        return {'kind':'game','name':app[2],'seconds':int(elapsed)}
    if media:
        return {'kind':'music' if media['music'] else 'media','name':media['title'],'artist':media['artist']}
    if downloading:
        return {'kind':'network','rx_mbps':round(rx,2),'tx_mbps':round(tx,2)}
    if idle is not None and idle>=180:
        return {'kind':'idle','seconds':int(idle),'rx_mbps':round(rx,2),'tx_mbps':round(tx,2)}
    if app:
        return {'kind':'app','name':app[2],'seconds':int(elapsed)}
    return {'kind':'system','rx_mbps':round(rx,2),'tx_mbps':round(tx,2)}

class Sampler:
    def __init__(self, no_media=False):
        self.lock=threading.Lock();self.stop=threading.Event();self.data={};self.media=None;self.media_at=0;self.gpu=(None,None);self.no_media=no_media
    def start(self):
        for f in (self.sample,self.sample_gpu): threading.Thread(target=f,daemon=True).start()
        if not self.no_media: threading.Thread(target=self.sample_media,daemon=True).start()
    def sample_gpu(self):
        while not self.stop.is_set():
            value=gpu_metrics()
            with self.lock: self.gpu=value
            self.stop.wait(5)
    def sample_media(self):
        while not self.stop.is_set():
            value=media_metrics()
            with self.lock: self.media=value;self.media_at=time.monotonic()
            self.stop.wait(5)
    def sample(self):
        prev=None;prev_t=None;active=None;since=time.monotonic();fast=0
        psutil.cpu_percent(None)
        while not self.stop.is_set():
            now=time.monotonic();net=psutil.net_io_counters();rx=tx=0.0
            if net is not None and prev is not None and now>prev_t:
                delta=now-prev_t;rx=max(0,(net.bytes_recv-prev.bytes_recv)*8/delta/1e6);tx=max(0,(net.bytes_sent-prev.bytes_sent)*8/delta/1e6)
            prev,prev_t=net,now;fast=min(3,fast+1) if rx>=16 else max(0,fast-1)
            app=foreground();idle=idle_seconds()
            if app!=active or (idle is not None and idle>=180): active,since=app,now
            cpu=psutil.cpu_percent(None);ram=psutil.virtual_memory().percent
            with self.lock:
                media=self.media if now-self.media_at<20 else None
                gpu,temp=self.gpu
                self.data={'version':2,'cpu':cpu,'ram':ram,'gpu':gpu,'gpu_temp':temp,'rx_mbps':round(rx,2),'tx_mbps':round(tx,2),'activity':choose_activity(app,now-since,idle,media,rx,tx,fast>=3),'sampled_at':time.time()}
            self.stop.wait(1)
    def snapshot(self):
        with self.lock: return dict(self.data)

def main():
    parser=argparse.ArgumentParser(description='Life Flow v2: private read-only PC metrics and Smart Activity')
    parser.add_argument('--host',required=True,help='Your actual private LAN IPv4 address (ipconfig)')
    parser.add_argument('--port',type=int,default=8765)
    parser.add_argument('--no-media',action='store_true',help='Do not read song/video metadata')
    opts=parser.parse_args()
    try: addr=ipaddress.IPv4Address(opts.host)
    except ValueError: parser.error('Invalid IPv4 address.')
    if not any(addr in n for n in NETWORKS) or not 1<=opts.port<=65535: parser.error('Use a private LAN IPv4 and valid port.')
    token=secrets.token_urlsafe(24);sampler=Sampler(opts.no_media)
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,fmt,*args): pass
        def do_GET(self):
            supplied=self.headers.get('X-Life-Token','')
            if self.path!='/status' or not secrets.compare_digest(supplied.encode(),token.encode()) or not any(ipaddress.ip_address(self.client_address[0]) in n for n in NETWORKS):
                self.send_error(403);return
            payload=sampler.snapshot()
            if not payload: self.send_error(503);return
            raw=json.dumps(payload,ensure_ascii=True,allow_nan=False).encode('utf-8')
            self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(raw)));self.end_headers()
            try: self.wfile.write(raw)
            except (BrokenPipeError,ConnectionResetError): pass
    try: server=ThreadingHTTPServer((str(addr),opts.port),Handler)
    except OSError as e: raise SystemExit(f'Cannot bind {addr}:{opts.port}: {e}. Check ipconfig and stop old bridge.')
    sampler.start()
    print(f'Life Flow Smart Activity v2\nPC address: {addr}:{opts.port}\nToken: {token}\nEnter this new token in Life Flow. Keep this window open. Ctrl+C stops the bridge.',flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: sampler.stop.set();server.server_close()

if __name__=='__main__': main()
