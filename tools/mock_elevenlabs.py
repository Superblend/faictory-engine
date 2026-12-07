#!/usr/bin/env python3
"""Local stand-in for the ElevenLabs with-timestamps endpoint (same request/response shape), for testing the VO
pipeline without network or credits:  python3 tools/mock_elevenlabs.py 8799  then
ELEVENLABS_BASE_URL=http://127.0.0.1:8799 ELEVENLABS_API_KEY=test python3 render/render.py jobs/x.json"""
import base64, json, re, subprocess, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'render'))
from vo import fake_voice

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        m = re.match(r'^/v1/text-to-speech/([^/]+)/with-timestamps', self.path)
        if not m: self.send_error(404); return
        if not self.headers.get('xi-api-key'): self.send_error(401, 'missing xi-api-key'); return
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        wav, al = fake_voice(body['text'])
        mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 'mp3', '-b:a', '128k', 'pipe:1'], input=wav, capture_output=True, check=True).stdout
        out = json.dumps({'audio_base64': base64.b64encode(mp3).decode(), 'alignment': al, 'normalized_alignment': al}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)
    def log_message(self, *a): pass

if __name__ == '__main__':
    HTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8799), H).serve_forever()
