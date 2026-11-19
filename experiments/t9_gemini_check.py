#!/usr/bin/env python3
"""T9 Gemini check (tools report). Run on your own computer:  python3 experiments/t9_gemini_check.py

Reads GEMINI_API_KEY from ../.env, lists the models your key can use, then runs:
  1. head count from the classroom video samples/video/m21.mp4
  2. head count on each different photo in samples/class-photos/
Results are printed and saved in experiments/out/ (not committed).
Optional: GEMINI_MODEL=<name> to force a model.  Uses only the Python standard library.
"""
import base64, hashlib, json, os, re, sys, threading, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "experiments" / "out"
BASE = "https://generativelanguage.googleapis.com/v1beta"


def load_key():
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith("GEMINI_API_KEY="):
            return line.split("=", 1)[1].strip()
    sys.exit("GEMINI_API_KEY not found in .env")


KEY = load_key()
MODELS = []


class ApiError(Exception):
    def __init__(self, code, msg):
        super().__init__(f"HTTP {code}: {msg}")
        self.code = code


def call(path, body=None, retries=5):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"x-goog-api-key": KEY, "Content-Type": "application/json"},
    )
    for attempt in range(retries):
        try:
            stop = threading.Event()

            def beat(t0=time.time()):
                while not stop.wait(15):
                    print(f"    ...still waiting for the answer ({int(time.time() - t0)} s)", flush=True)

            threading.Thread(target=beat, daemon=True).start()
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    return json.load(r)
            finally:
                stop.set()
        except urllib.error.HTTPError as e:
            raw = e.read().decode(errors="replace")
            msg = raw[:300]
            daily = e.code == 429 and ("PerDay" in raw or "per day" in raw.lower())
            if e.code in (429, 500, 503) and not daily and attempt < retries - 1:
                m = re.search(r'"retryDelay":\s*"(\d+)', raw)
                wait = min(int(m.group(1)) + 1, 60) if m else 10 * 2 ** attempt
                print(f"  HTTP {e.code} (temporary), retrying in {wait} s...")
                time.sleep(wait)
                continue
            raise ApiError(e.code, ("daily quota used up: " if daily else "") + msg)
        except (TimeoutError, urllib.error.URLError, ConnectionError, OSError) as e:
            if attempt < retries - 1:
                wait = 10 * 2 ** attempt
                print(f"  network problem ({type(e).__name__}), retrying in {wait} s...")
                time.sleep(wait)
                continue
            raise ApiError(0, f"network error: {e}")


def quick_ping(model):
    """Seconds a tiny text question takes, or None if the model is unavailable or too slow (15 s)."""
    body = {"contents": [{"parts": [{"text": "Reply with the single word OK"}]}],
            "generationConfig": {"thinkingConfig": {"thinkingLevel": "low"}}}
    req = urllib.request.Request(
        f"{BASE}/models/{model}:generateContent", data=json.dumps(body).encode(),
        headers={"x-goog-api-key": KEY, "Content-Type": "application/json"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            r.read()
        return time.time() - t0
    except Exception:
        return None


def pick_model():
    models = call("/models?pageSize=200").get("models", [])
    names = [m["name"].split("/")[-1] for m in models
             if "generateContent" in m.get("supportedGenerationMethods", [])]
    print(f"{len(names)} models support generateContent\n")
    global MODELS
    forced = os.environ.get("GEMINI_MODEL")
    if forced:
        MODELS = [forced]
        return forced
    main = [m for m in ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash",
                        "gemini-flash-latest"] if m in names]
    lite = [m for m in ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] if m in names]
    candidates = main + lite
    if not candidates:
        sys.exit("No known flash model in your list; set GEMINI_MODEL")
    print("Checking which models answer fastest right now (15 s limit each)...")
    with ThreadPoolExecutor(max_workers=len(candidates)) as pool:
        times = dict(zip(candidates, pool.map(quick_ping, candidates)))
    for m in candidates:
        print(f"  {m:24} " + (f"{times[m]:.1f}s" if times[m] is not None else "no answer"))
    alive_main = sorted([m for m in main if times[m] is not None], key=lambda m: times[m])
    alive_lite = sorted([m for m in lite if times[m] is not None], key=lambda m: times[m])
    MODELS = alive_main + alive_lite
    if not MODELS:
        print("No model answered in time; trying the default order anyway")
        MODELS = main + lite
    return MODELS[0]


def ask(model, prompt, file_path, mime, json_out=False):
    data = base64.b64encode(Path(file_path).read_bytes()).decode()
    body = {"contents": [{"parts": [{"text": prompt}, {"inline_data": {"mime_type": mime, "data": data}}]}]}
    gen = {}
    if json_out:
        gen["response_mime_type"] = "application/json"
    level = os.environ.get("THINKING", "low")  # low = fastest level that newer models accept; "off" = do not send
    if level != "off":
        gen["thinkingConfig"] = {"thinkingLevel": level}
    if gen:
        body["generationConfig"] = gen
    candidates = [model] + [m for m in MODELS if m != model]
    last = None
    for m in candidates:
        t0 = time.time()
        while True:
            try:
                res = call(f"/models/{m}:generateContent", body)
                break
            except ApiError as e:
                if e.code == 400 and "thinking" in str(e).lower() and "thinkingConfig" in body.get("generationConfig", {}):
                    print(f"  {m} does not accept the thinking setting; retrying without it")
                    del body["generationConfig"]["thinkingConfig"]
                    continue
                last = e
                res = None
                break
        if res is None:
            print(f"  {m} failed ({last})" + ("; trying next model" if m != candidates[-1] else ""))
            continue
        secs = time.time() - t0
        text = res["candidates"][0]["content"]["parts"][0].get("text", "")
        meta = res.get("usageMetadata", {})
        meta["model"] = m
        return text, secs, meta
    sys.exit(f"All models failed. Last error: {last}")


def show(done, total, label):
    pct = int(done * 100 / total)
    bar = "#" * (pct // 5) + "-" * (20 - pct // 5)
    print(f"  [{bar}] {pct}% ({done}/{total}) {label}", flush=True)


def unique_photos():
    seen, photos = set(), []
    for photo in sorted((ROOT / "samples/class-photos").glob("*.jpeg")):
        h = hashlib.md5(photo.read_bytes()).hexdigest()
        if h not in seen:
            seen.add(h)
            photos.append(photo)
    return photos


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    model = pick_model()
    print("Using model:", model, "\n")

    photos = unique_photos()
    total = 1 + len(photos)  # the video + every different photo
    done = 0
    show(done, total, "starting")

    print("\n== 1. Head count from the classroom video m21.mp4 ==")
    video_out = OUT / "headcount_video_m21.json"
    if video_out.exists() and not os.environ.get("FORCE"):
        print("already done:", video_out.read_text().strip(), "(set FORCE=1 to run again)")
    else:
        text, secs, usage = ask(model,
            "This is a short video of a lecture hall. Count the people visible, including people far in the back "
            "and partly hidden ones. Return JSON only: {\"count\": <number>, \"confidence\": \"low|medium|high\"}",
            ROOT / "samples/video/m21.mp4", "video/mp4", json_out=True)
        video_out.write_text(text, encoding="utf-8")
        print(text.strip() or "(empty)")
        print(f"[{usage.get('model')}, {secs:.1f}s, tokens: {usage.get('totalTokenCount')}]")
    done += 1
    show(done, total, "video finished")

    workers = int(os.environ.get("WORKERS", "4"))
    print(f"\n== 2. Head count on class photos ({workers} at a time) ==")
    saved = OUT / "headcount.json"
    rows = json.loads(saved.read_text()) if saved.exists() else []
    finished = {r[0] for r in rows}
    lock = threading.Lock()
    todo = []
    for photo in photos:
        if photo.name in finished:
            print(f"{photo.name}: already done, skipped")
            done += 1
            show(done, total, f"{photo.name} (skipped)")
        else:
            todo.append(photo)

    def work(photo):
        text, secs, usage = ask(model,
            "Count all the people visible in this lecture-hall photo, including people far in the back and "
            "partly hidden ones. Return JSON only: {\"count\": <number>, \"confidence\": \"low|medium|high\"}",
            photo, "image/jpeg", json_out=True)
        try:
            d = json.loads(text)
        except json.JSONDecodeError:
            d = {"count": None, "confidence": "unparsed", "raw": text[:100]}
        return photo, d, secs, usage

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(work, ph): ph for ph in todo}
        for fut in as_completed(futures):
            ph = futures[fut]
            try:
                photo, d, secs, usage = fut.result()
            except SystemExit as e:
                with lock:
                    done += 1
                    print(f"{ph.name}: failed ({e})")
                    show(done, total, f"{ph.name} (failed)")
                continue
            with lock:
                rows.append([photo.name, d.get("count"), d.get("confidence"), round(secs, 1), usage.get("totalTokenCount"), usage.get("model")])
                saved.write_text(json.dumps(rows, ensure_ascii=False, indent=1))
                done += 1
                print(f"{photo.name}: count={d.get('count')} ({d.get('confidence')}) [{usage.get('model')}, {secs:.1f}s]")
                show(done, total, f"{photo.name} finished")

    print("\nDone. Now count a few photos by hand and compare (test AT-06). Results are in experiments/out/")


if __name__ == "__main__":
    main()
