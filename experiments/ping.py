#!/usr/bin/env python3
"""Quick latency ping of Gemini models (text only, tiny question).
Run:  python3 experiments/ping.py
Shows how long each model needs to answer "Reply with the single word OK",
once with the default thinking and once with thinking level "low".
"""
import json, re, sys, time, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEY = next((l.split("=", 1)[1].strip() for l in (ROOT / ".env").read_text().splitlines()
            if l.startswith("GEMINI_API_KEY=")), None) or sys.exit("GEMINI_API_KEY missing in .env")
MODELS = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash",
          "gemini-3.5-flash-lite", "gemini-flash-latest"]


def ping(model, low):
    body = {"contents": [{"parts": [{"text": "Reply with the single word OK"}]}]}
    if low:
        body["generationConfig"] = {"thinkingConfig": {"thinkingLevel": "low"}}
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=json.dumps(body).encode(),
        headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            d = json.load(r)
        tokens = d.get("usageMetadata", {}).get("thoughtsTokenCount", 0)
        return f"{time.time() - t0:5.1f}s  ok   (thinking tokens: {tokens})"
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        quota = sorted(set(re.findall(r'"quotaId":\s*"([^"]+)"', raw)))
        delay = re.findall(r'"retryDelay":\s*"([^"]+)"', raw)
        try:
            msg = json.loads(raw)["error"]["message"].split(". ")[0][:90]
        except Exception:
            msg = raw[:90]
        extra = (" quota=" + ",".join(quota)) if quota else ""
        extra += (" retry-in=" + delay[0]) if delay else ""
        return f"{time.time() - t0:5.1f}s  HTTP {e.code}  {msg}{extra}"
    except Exception as e:
        return f"{time.time() - t0:5.1f}s  {type(e).__name__}"


print(f"{'model':24} {'mode':8} result")
for m in MODELS:
    for low in (False, True):
        print(f"{m:24} {'low' if low else 'default':8} {ping(m, low)}", flush=True)
