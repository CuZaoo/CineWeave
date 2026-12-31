import io,wave,subprocess,torch,functools
from http.server import HTTPServer,BaseHTTPRequestHandler
from demucs.pretrained import get_model
from demucs.apply import apply_model
torch.set_num_threads(4)
model=get_model("htdemucs").eval()
@functools.lru_cache(4)
@torch.inference_mode()
def vocals(data):
    raw=subprocess.run(["ffmpeg","-nostdin","-v","error","-protocol_whitelist","pipe","-i","pipe:0","-t","17","-ar","44100","-ac","2","-f","f32le","pipe:1"],input=data,capture_output=True,timeout=20,check=True).stdout
    x=torch.frombuffer(bytearray(raw),dtype=torch.float32).reshape(-1,2).T
    if x.shape[1]>44100*16: raise ValueError()
    ref=x.mean(0)
    std=ref.std().clamp_min(1e-6)
    y=apply_model(model,((x-ref.mean())/std)[None],shifts=0,overlap=.25,device="cpu")[0,model.sources.index("vocals")]*std
    if not y.isfinite().all() or y.abs().max()<.0001: raise ValueError()
    buf=io.BytesIO()
    with wave.open(buf,'wb') as w:
        w.setparams((2,2,44100,0,'NONE','NONE'))
        w.writeframes((y.T.clamp(-1,1)*32767).short().numpy().tobytes())
    return buf.getvalue()
class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.client_address[0]!='@@CLIENT@@' or self.path!='/vocals':return self.send_error(403)
        try:
            self.connection.settimeout(20)
            n=int(self.headers['Content-Length'])
            if not 0<n<=10*1024**2: return self.send_error(413)
            out=vocals(self.rfile.read(n))
        except Exception as ex:
            print(type(ex).__name__,flush=True)
            return self.send_error(422)
        self.send_response(200)
        self.send_header("Content-Type","audio/wav")
        self.send_header("Content-Length",str(len(out)))
        self.end_headers()
        self.wfile.write(out)
HTTPServer(("@@BIND@@",19449),Handler).serve_forever()
