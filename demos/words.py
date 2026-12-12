# Prints, for each wav, the words and when each starts: [[{"w": "negative", "t": 2.1}, ...], ...]. Cached beside the wav.
import json, os, re, sys
def words(wav):
    cache = wav[:-4] + ".words.json"
    if os.path.exists(cache): return json.load(open(cache))
    try:
        import mlx_whisper
        r = mlx_whisper.transcribe(wav, path_or_hf_repo="mlx-community/whisper-large-v3-turbo", word_timestamps=True, language="en")
        found = [w for s in r["segments"] for w in s["words"]]
        out = [{"w": re.sub(r"[^a-z']", "", w["word"].lower()), "t": round(float(w["start"]), 2)} for w in found]
    except ImportError:
        from faster_whisper import WhisperModel
        segs, _ = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8").transcribe(wav, language="en", word_timestamps=True)
        out = [{"w": re.sub(r"[^a-z']", "", w.word.lower()), "t": round(w.start, 2)} for s in segs for w in s.words]
    json.dump(out, open(cache, "w")); return out
print(json.dumps([words(w) for w in sys.argv[1:]]))
