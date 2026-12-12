"""Check one synthesized narration take: does Whisper hear exactly the intended words?

  python check_take.py <take.wav> "<intended text>"   -> prints JSON {ok, first_prob, match, heard}

ok = every intended word heard in order, no extra words before the first one, and the first word
heard with probability >= 0.6 (a weak "Step" onset fails this).
"""
import json, re, sys


def transcribe(wav):
    """Whisper large-v3-turbo with word timestamps -> (text, [{word, probability}]).
    mlx_whisper on macOS (Apple GPU); faster-whisper elsewhere (CUDA if available, else CPU)."""
    if sys.platform == "darwin":
        import mlx_whisper
        r = mlx_whisper.transcribe(wav, path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language="en", word_timestamps=True)
        return r["text"], [w for s in r["segments"] for w in s.get("words", [])]
    import ctranslate2
    from faster_whisper import WhisperModel
    cuda = ctranslate2.get_cuda_device_count() > 0
    model = WhisperModel("large-v3-turbo", device="cuda" if cuda else "cpu", compute_type="float16" if cuda else "int8")
    segments, _ = model.transcribe(wav, language="en", word_timestamps=True)
    segments = list(segments)
    words = [{"word": w.word, "probability": w.probability} for s in segments for w in (s.words or [])]
    return "".join(s.text for s in segments), words


wav, text = sys.argv[1], sys.argv[2]
def norm(s):
    words = re.sub(r"[^a-z0-9 ]", " ", s.lower().replace("-", " ")).split()
    out = []  # spelled-out letters ("e r a") count as one word ("era")
    for w in words:
        if len(w) == 1 and w.isalpha() and w not in ("a", "i") and out and out[-1].isalpha() and getattr(norm, "_letters", False):
            out[-1] += w
        else:
            out.append(w)
        norm._letters = len(w) == 1 and w.isalpha() and w not in ("a", "i")
    return out
NUM = {"1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six"}
text_heard, words = transcribe(wav)
heard = [NUM.get(t, t) for w in words for t in norm(w["word"])]
want = [NUM.get(t, t) for t in norm(text)]
# share of intended words found in order
i = 0
for h in heard:
    if i < len(want) and h == want[i]:
        i += 1
match = i / max(1, len(want))
lead = 0
while lead < len(heard) and heard[lead] != want[0]:
    lead += 1
first_prob = next((w["probability"] for w in words if NUM.get(norm(w["word"])[0] if norm(w["word"]) else "", "") == want[0] or (norm(w["word"]) or [""])[0] == want[0]), 0.0)
ok = match >= 0.9 and lead == 0 and first_prob >= 0.6
print(json.dumps({"ok": ok, "first_prob": round(first_prob, 2), "match": round(match, 2), "lead": lead, "heard": text_heard.strip()}))
