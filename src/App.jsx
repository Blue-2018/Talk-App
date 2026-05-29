import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic, Volume2, Loader2, Trash2, Send, AlertCircle, Keyboard, X,
  Sparkles, ArrowLeftRight, Settings, Check,
} from "lucide-react";

/*
  Talk Bridge — a friendly two-way voice translator.
  YOU pick the languages on both sides.
  • You speak  →  it makes simple spoken speech in their language (+ shown in English letters)
  • They speak →  it shows you the meaning in every language YOU understand
  Uses your phone's voice (Web Speech API) + Claude for translation.
*/

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;500;600;700;800&family=Noto+Sans+Tamil:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap');
.f-ui { font-family: 'Baloo 2', system-ui, sans-serif; }
.f-script { font-family: 'Noto Sans Tamil','Noto Sans Devanagari','Baloo 2', system-ui, 'Segoe UI', Roboto, sans-serif; }
@keyframes pulsering { 0%{box-shadow:0 0 0 0 rgba(13,148,136,.45);}70%{box-shadow:0 0 0 18px rgba(13,148,136,0);}100%{box-shadow:0 0 0 0 rgba(13,148,136,0);} }
@keyframes pulseamber { 0%{box-shadow:0 0 0 0 rgba(217,119,6,.45);}70%{box-shadow:0 0 0 18px rgba(217,119,6,0);}100%{box-shadow:0 0 0 0 rgba(217,119,6,0);} }
@keyframes risein { from{opacity:0;transform:translateY(10px);} to{opacity:1;transform:none;} }
@keyframes spin { to { transform: rotate(360deg);} }
.risein { animation: risein .28s ease both; }
`;

// ---- languages you can pick (code = speech/voice code) ----
const LANGUAGES = [
  { code: "en-IN", name: "English",   native: "English" },
  { code: "ta-IN", name: "Tamil",     native: "தமிழ்" },
  { code: "hi-IN", name: "Hindi",     native: "हिन्दी" },
  { code: "te-IN", name: "Telugu",    native: "తెలుగు" },
  { code: "kn-IN", name: "Kannada",   native: "ಕನ್ನಡ" },
  { code: "ml-IN", name: "Malayalam", native: "മലയാളം" },
  { code: "mr-IN", name: "Marathi",   native: "मराठी" },
  { code: "bn-IN", name: "Bengali",   native: "বাংলা" },
  { code: "gu-IN", name: "Gujarati",  native: "ગુજરાતી" },
  { code: "pa-IN", name: "Punjabi",   native: "ਪੰਜਾਬੀ" },
  { code: "ur-PK", name: "Urdu",      native: "اردو" },
  { code: "or-IN", name: "Odia",      native: "ଓଡ଼ିଆ" },
  { code: "ne-NP", name: "Nepali",    native: "नेपाली" },
  { code: "si-LK", name: "Sinhala",   native: "සිංහල" },
  { code: "ar-SA", name: "Arabic",    native: "العربية" },
  { code: "es-ES", name: "Spanish",   native: "Español" },
  { code: "fr-FR", name: "French",    native: "Français" },
  { code: "de-DE", name: "German",    native: "Deutsch" },
  { code: "pt-BR", name: "Portuguese",native: "Português" },
  { code: "ru-RU", name: "Russian",   native: "Русский" },
  { code: "zh-CN", name: "Chinese",   native: "中文" },
  { code: "ja-JP", name: "Japanese",  native: "日本語" },
  { code: "ko-KR", name: "Korean",    native: "한국어" },
  { code: "id-ID", name: "Indonesian",native: "Bahasa Indonesia" },
  { code: "th-TH", name: "Thai",      native: "ไทย" },
  { code: "vi-VN", name: "Vietnamese",native: "Tiếng Việt" },
  { code: "fil-PH",name: "Filipino",  native: "Filipino" },
];
const getLang = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

// common everyday phrases (sent in English, translated to their language)
const QUICK_PHRASES = [
  "Did you have food?",
  "Please sweep and mop the floor",
  "Please wash the dishes",
  "Come tomorrow at 9 o'clock",
  "Don't come today",
  "Take rest for some time",
  "Thank you",
  "Please clean the bathroom",
];

// ---------- free, key-free translation ----------
// Calls our own /api/translate proxy (which uses a free, no-key translation
// service). Falls back to Claude ONLY inside the Claude.ai preview, where auth
// is provided automatically and costs you nothing.
function shortCode(code) {
  const base = code.split("-")[0];
  if (base === "fil") return "tl";
  if (base === "zh") return "zh-CN";
  return base;
}

async function gtranslate(q, sl, tl) {
  // 1) free proxy (this is what runs on Vercel)
  try {
    const r = await fetch("/api/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ q, sl, tl }),
    });
    if (r.ok) {
      const d = await r.json();
      if (d && typeof d.text === "string") return d; // { text, translit, srcTranslit }
    }
  } catch (_) { /* fall through */ }

  // 2) fallback for the Claude.ai preview only
  try {
    const prompt =
      `Translate this text from language code "${sl}" to language code "${tl}". ` +
      `Use simple everyday wording. Return ONLY JSON, no markdown: ` +
      `{"text":"<translation in ${tl} native script>",` +
      `"translit":"<the translation in plain English letters, or empty string if ${tl} already uses Latin letters>",` +
      `"srcTranslit":"<the ORIGINAL text in plain English letters, or empty string if it already uses Latin letters>"}. ` +
      `Text: ${JSON.stringify(q)}`;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 600,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const t = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
      return JSON.parse(t.replace(/```json/g, "").replace(/```/g, "").trim());
    }
  } catch (_) { /* fall through */ }

  throw new Error("translate-failed");
}

// you -> them
async function translateToThem(text, fromCode, toCode) {
  const res = await gtranslate(text, shortCode(fromCode), shortCode(toCode));
  return { target: res.text, roman: res.translit || res.text };
}

// them -> every language you understand
async function translateToMine(text, fromCode, myLangsList) {
  let sourceRoman = "";
  const translations = [];
  for (const l of myLangsList) {
    const res = await gtranslate(text, shortCode(fromCode), shortCode(l.code));
    translations.push({ code: l.code, native: l.native, name: l.name, text: res.text });
    if (!sourceRoman && res.srcTranslit) sourceRoman = res.srcTranslit;
  }
  return { sourceRoman, translations };
}

export default function App() {
  // conversation config (defaults match the original Tamil/English <-> Hindi setup)
  const [theirCode, setTheirCode] = useState("hi-IN");
  const [myCodes, setMyCodes] = useState(["en-IN", "ta-IN"]);
  const [activeMy, setActiveMy] = useState("en-IN");

  const [messages, setMessages] = useState([]);
  const [listening, setListening] = useState(null);
  const [interim, setInterim] = useState("");
  const [typingFor, setTypingFor] = useState(null);
  const [draft, setDraft] = useState("");
  const [voices, setVoices] = useState([]);
  const [banner, setBanner] = useState("");
  const [showPhrases, setShowPhrases] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const recRef = useRef(null);
  const scrollRef = useRef(null);

  const theirLang = getLang(theirCode);
  const myLangs = myCodes.map(getLang);
  const activeMyLang = getLang(activeMy);

  const speechOK = typeof window !== "undefined" && "speechSynthesis" in window;
  const recogOK = typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  useEffect(() => {
    if (!speechOK) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }, [speechOK]);

  useEffect(() => {
    if (!myCodes.includes(activeMy)) setActiveMy(myCodes[0]);
  }, [myCodes, activeMy]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, interim]);

  const speak = useCallback((text, langCode) => {
    if (!speechOK || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = langCode;
    const base = langCode.split("-")[0];
    const v = voices.find((x) => x.lang === langCode) ||
              voices.find((x) => x.lang && x.lang.startsWith(base));
    if (v) u.voice = v;
    u.rate = 0.86;
    window.speechSynthesis.speak(u);
  }, [voices, speechOK]);

  const handleSentence = useCallback(async (side, text, sourceCodeOverride) => {
    const trimmed = (text || "").trim();
    if (!trimmed) return;
    const id = Date.now() + Math.random();

    if (side === "me") {
      const srcCode = sourceCodeOverride || activeMy;
      const srcLang = getLang(srcCode);
      setMessages((m) => [...m, { id, side: "me", original: trimmed, sourceCode: srcCode, loading: true }]);
      try {
        const r = await translateToThem(trimmed, srcCode, theirCode);
        setMessages((m) => m.map((msg) =>
          msg.id === id ? { ...msg, target: r.target, roman: r.roman, targetCode: theirCode, loading: false } : msg));
        if (r.target) setTimeout(() => speak(r.target, theirCode), 150);
      } catch {
        setMessages((m) => m.map((msg) => (msg.id === id ? { ...msg, error: true, loading: false } : msg)));
      }
    } else {
      setMessages((m) => [...m, { id, side: "them", heard: trimmed, heardCode: theirCode, loading: true }]);
      try {
        const r = await translateToMine(trimmed, theirCode, myLangs);
        setMessages((m) => m.map((msg) =>
          msg.id === id ? { ...msg, sourceRoman: r.sourceRoman, translations: r.translations, loading: false } : msg));
      } catch {
        setMessages((m) => m.map((msg) => (msg.id === id ? { ...msg, error: true, loading: false } : msg)));
      }
    }
  }, [activeMy, theirCode, theirLang.name, myLangs, speak]);

  const startListening = (side) => {
    if (!recogOK) {
      setBanner("Voice typing isn't available in this browser — please type instead. (Tip: open in Chrome on Android.)");
      setTypingFor(side);
      return;
    }
    if (listening) { recRef.current?.stop(); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new SR();
    r.lang = side === "them" ? theirCode : activeMy;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.continuous = false;
    let finalText = "";
    r.onresult = (e) => {
      let intr = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else intr += t;
      }
      setInterim(intr);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed")
        setBanner("Microphone permission was blocked. Allow mic access, or type instead.");
      else if (e.error === "no-speech")
        setBanner("Didn't catch that — try again and speak a little louder.");
      else if (e.error === "language-not-supported")
        setBanner(`Your phone can't listen in ${(side === "them" ? theirLang : activeMyLang).name} yet — please type it instead.`);
    };
    r.onend = () => { setListening(null); setInterim(""); if (finalText.trim()) handleSentence(side, finalText); };
    recRef.current = r;
    setBanner(""); setInterim(""); setListening(side);
    try { r.start(); } catch { setListening(null); }
  };

  const sendTyped = () => {
    if (!draft.trim() || !typingFor) return;
    handleSentence(typingFor, draft);
    setDraft("");
  };

  const toggleMyLang = (code) => {
    setMyCodes((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((c) => c !== code) : prev) : [...prev, code]
    );
  };

  return (
    <div className="f-ui" style={{ background: "#fbf7ef", minHeight: "100vh" }}>
      <style>{FONTS}</style>
      <div style={{ maxWidth: 460, margin: "0 auto", display: "flex", flexDirection: "column", height: "100vh", position: "relative" }}>

        {/* Header */}
        <header style={{
          padding: "16px 18px 14px",
          background: "linear-gradient(135deg,#0f766e 0%,#0d9488 55%,#14b8a6 100%)",
          color: "#fff", borderBottomLeftRadius: 22, borderBottomRightRadius: 22,
          boxShadow: "0 6px 18px rgba(13,148,136,.25)",
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <div style={{ width: 38, height: 38, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(255,255,255,.18)", flexShrink: 0 }}>
                <ArrowLeftRight size={20} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 20, lineHeight: 1 }}>Talk Bridge</div>
                <div className="f-script" style={{ fontSize: 12.5, opacity: 0.92, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {myLangs.map((l) => l.native).join(", ")} ⇄ {theirLang.native}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
              {messages.length > 0 && (
                <button onClick={() => setMessages([])} title="Clear chat" style={iconBtn}>
                  <Trash2 size={16} />
                </button>
              )}
              <button onClick={() => setShowSettings(true)} title="Languages" style={iconBtn}>
                <Settings size={16} />
              </button>
            </div>
          </div>
        </header>

        {/* Banner */}
        {banner && (
          <div style={{ margin: "10px 14px 0", padding: "10px 12px", background: "#fef3c7", border: "1px solid #fcd34d", borderRadius: 12, color: "#92400e", fontSize: 13.5, display: "flex", gap: 8, alignItems: "flex-start" }}>
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <span style={{ flex: 1 }}>{banner}</span>
            <button onClick={() => setBanner("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#92400e" }}><X size={16} /></button>
          </div>
        )}

        {/* Conversation */}
        <main ref={scrollRef} style={{ flex: 1, overflowY: "auto", padding: "16px 14px 8px" }}>
          {messages.length === 0 && (
            <div style={{ textAlign: "center", marginTop: 30, color: "#78716c", padding: "0 16px" }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: "#ccfbf1", display: "grid", placeItems: "center", margin: "0 auto 14px" }}>
                <Sparkles size={30} color="#0d9488" />
              </div>
              <div style={{ fontWeight: 700, color: "#44403c", fontSize: 17 }}>Start a conversation</div>
              <p className="f-script" style={{ fontSize: 14, marginTop: 8, lineHeight: 1.5 }}>
                Tap the <b style={{ color: "#0d9488" }}>green mic</b> and speak in {activeMyLang.native}.
                When they reply, tap the <b style={{ color: "#b45309" }}>orange mic</b> and let them speak {theirLang.native}.
              </p>
              <button onClick={() => setShowSettings(true)} style={{ marginTop: 12, background: "#fff", border: "1px solid #e7e5e4", color: "#0d9488", borderRadius: 999, padding: "8px 16px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Settings size={15} /> Change languages
              </button>
            </div>
          )}

          {messages.map((m) => <MessageBubble key={m.id} m={m} speak={speak} />)}

          {interim && listening && (
            <div className="risein" style={{ marginLeft: listening === "me" ? "auto" : 0, maxWidth: "82%", background: "#fff", border: "1px dashed #d6d3d1", borderRadius: 16, padding: "9px 13px", color: "#a8a29e", fontSize: 15, marginBottom: 10 }}>
              {interim}…
            </div>
          )}
        </main>

        {/* Quick phrases */}
        {messages.length === 0 && (
          <div style={{ padding: "0 14px 6px" }}>
            <button onClick={() => setShowPhrases((s) => !s)} style={{ background: "none", border: "none", color: "#0d9488", fontSize: 13, fontWeight: 700, cursor: "pointer", padding: "4px 2px" }}>
              {showPhrases ? "Hide quick phrases" : "Show quick phrases"}
            </button>
            {showPhrases && (
              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6 }}>
                {QUICK_PHRASES.map((p, i) => (
                  <button key={i} onClick={() => handleSentence("me", p, "en-IN")} style={{ whiteSpace: "nowrap", background: "#fff", border: "1px solid #e7e5e4", borderRadius: 999, padding: "8px 14px", fontSize: 13.5, color: "#44403c", cursor: "pointer", fontWeight: 500, flexShrink: 0, boxShadow: "0 1px 2px rgba(0,0,0,.04)" }}>
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Typing box */}
        {typingFor && (
          <div style={{ padding: "8px 14px 0", display: "flex", gap: 8, alignItems: "center" }}>
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendTyped()}
              placeholder={typingFor === "them" ? `Type what they said (${theirLang.native})…` : `Type in ${activeMyLang.native}…`}
              className="f-script"
              style={{ flex: 1, padding: "11px 14px", borderRadius: 14, border: "1.5px solid #d6d3d1", fontSize: 15, outline: "none" }} />
            <button onClick={sendTyped} style={{ background: typingFor === "them" ? "#b45309" : "#0d9488", border: "none", color: "#fff", width: 44, height: 44, borderRadius: 14, display: "grid", placeItems: "center", cursor: "pointer" }}><Send size={19} /></button>
            <button onClick={() => { setTypingFor(null); setDraft(""); }} style={{ background: "#f5f5f4", border: "none", color: "#78716c", width: 44, height: 44, borderRadius: 14, display: "grid", placeItems: "center", cursor: "pointer" }}><X size={19} /></button>
          </div>
        )}

        {/* Bottom controls */}
        <footer style={{ padding: "12px 14px 18px" }}>
          {myLangs.length > 1 && (
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
              <div style={{ display: "inline-flex", gap: 4, background: "#f0ede6", borderRadius: 999, padding: 4, maxWidth: "100%", overflowX: "auto" }}>
                {myLangs.map((l) => (
                  <button key={l.code} onClick={() => setActiveMy(l.code)} className="f-script"
                    style={{ border: "none", borderRadius: 999, padding: "7px 14px", fontSize: 13.5, cursor: "pointer", fontWeight: 700, whiteSpace: "nowrap",
                      background: activeMy === l.code ? "#0d9488" : "transparent", color: activeMy === l.code ? "#fff" : "#78716c" }}>
                    {l.native}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 12 }}>
            <MicButton color="#0d9488" ring="pulsering" active={listening === "me"}
              label={listening === "me" ? "Listening…" : "I'll speak"}
              sub={`${activeMyLang.native} → ${theirLang.native}`}
              onClick={() => startListening("me")} onType={() => setTypingFor("me")} />
            <MicButton color="#b45309" ring="pulseamber" active={listening === "them"}
              label={listening === "them" ? "Listening…" : "They speak"}
              sub={`${theirLang.native} → you`}
              onClick={() => startListening("them")} onType={() => setTypingFor("them")} />
          </div>
        </footer>

        {/* Settings sheet */}
        {showSettings && (
          <SettingsSheet
            theirCode={theirCode} setTheirCode={setTheirCode}
            myCodes={myCodes} toggleMyLang={toggleMyLang}
            onClose={() => setShowSettings(false)}
          />
        )}
      </div>
    </div>
  );
}

const iconBtn = { background: "rgba(255,255,255,.16)", border: "none", color: "#fff", borderRadius: 10, width: 34, height: 34, display: "grid", placeItems: "center", cursor: "pointer" };

function SettingsSheet({ theirCode, setTheirCode, myCodes, toggleMyLang, onClose }) {
  return (
    <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(28,25,23,.45)", display: "flex", alignItems: "flex-end", zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} className="risein" style={{ width: "100%", background: "#fbf7ef", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "18px 18px 26px", maxHeight: "85%", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ fontWeight: 800, fontSize: 19, color: "#1c1917" }}>Conversation languages</div>
          <button onClick={onClose} style={{ background: "#f0ede6", border: "none", borderRadius: 10, width: 34, height: 34, display: "grid", placeItems: "center", cursor: "pointer", color: "#57534e" }}><X size={18} /></button>
        </div>

        <div style={{ fontSize: 13, fontWeight: 700, color: "#b45309", marginBottom: 7, letterSpacing: .3 }}>THE OTHER PERSON SPEAKS</div>
        <select value={theirCode} onChange={(e) => setTheirCode(e.target.value)} className="f-script"
          style={{ width: "100%", padding: "12px 14px", borderRadius: 14, border: "1.5px solid #d6d3d1", fontSize: 15.5, background: "#fff", color: "#1c1917", marginBottom: 22, outline: "none" }}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name} — {l.native}</option>)}
        </select>

        <div style={{ fontSize: 13, fontWeight: 700, color: "#0d9488", marginBottom: 4, letterSpacing: .3 }}>YOU UNDERSTAND / SPEAK</div>
        <div style={{ fontSize: 12.5, color: "#a8a29e", marginBottom: 10 }}>Pick one or more. Their words get shown in all of these.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {LANGUAGES.map((l) => {
            const on = myCodes.includes(l.code);
            return (
              <button key={l.code} onClick={() => toggleMyLang(l.code)} className="f-script"
                style={{ display: "flex", alignItems: "center", gap: 5, border: on ? "1.5px solid #0d9488" : "1.5px solid #e7e5e4",
                  background: on ? "#0d9488" : "#fff", color: on ? "#fff" : "#57534e",
                  borderRadius: 999, padding: "8px 13px", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
                {on && <Check size={14} />}{l.native}
              </button>
            );
          })}
        </div>

        <button onClick={onClose} style={{ marginTop: 22, width: "100%", background: "#0d9488", border: "none", color: "#fff", borderRadius: 14, padding: "13px", fontSize: 16, fontWeight: 800, cursor: "pointer" }}>
          Done
        </button>
      </div>
    </div>
  );
}

function MicButton({ color, ring, active, label, sub, onClick, onType }) {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <button onClick={onClick} style={{ width: "100%", border: "none", borderRadius: 20, cursor: "pointer",
        background: active ? color : "#fff", color: active ? "#fff" : color,
        boxShadow: active ? "none" : `inset 0 0 0 2px ${color}22, 0 3px 10px rgba(0,0,0,.06)`,
        padding: "16px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
        animation: active ? `${ring} 1.4s infinite` : "none" }}>
        <div style={{ width: 50, height: 50, borderRadius: "50%", display: "grid", placeItems: "center", background: active ? "rgba(255,255,255,.22)" : `${color}14` }}>
          <Mic size={26} color={active ? "#fff" : color} />
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.1 }}>{label}</div>
          <div className="f-script" style={{ fontSize: 11.5, opacity: 0.75, marginTop: 2 }}>{sub}</div>
        </div>
      </button>
      <button onClick={onType} style={{ background: "none", border: "none", color: "#a8a29e", fontSize: 11.5, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
        <Keyboard size={13} /> type
      </button>
    </div>
  );
}

function MessageBubble({ m, speak }) {
  const mine = m.side === "me";
  return (
    <div className="risein" style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", marginBottom: 12 }}>
      <div style={{ maxWidth: "86%", background: mine ? "#0d9488" : "#fff", color: mine ? "#fff" : "#1c1917",
        borderRadius: 18, borderBottomRightRadius: mine ? 6 : 18, borderBottomLeftRadius: mine ? 18 : 6,
        padding: "12px 14px", boxShadow: mine ? "0 3px 10px rgba(13,148,136,.25)" : "0 2px 8px rgba(0,0,0,.06)",
        border: mine ? "none" : "1px solid #f0ede6" }}>

        <div style={{ fontSize: 11, fontWeight: 700, opacity: mine ? 0.85 : 0.5, marginBottom: 6, letterSpacing: 0.3 }}>
          {mine ? "YOU" : "THEY SAID"}
        </div>

        {m.loading && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, opacity: 0.85 }}>
            <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> translating…
          </div>
        )}
        {m.error && (
          <div style={{ fontSize: 13.5, color: mine ? "#fff" : "#b91c1c" }}>Couldn't translate — check your connection and try again.</div>
        )}

        {mine && !m.loading && !m.error && (
          <>
            <div className="f-script" dir="auto" style={{ fontSize: 14, opacity: 0.85, marginBottom: 8 }}>{m.original}</div>
            {m.target && (
              <div style={{ background: "rgba(255,255,255,.16)", borderRadius: 12, padding: "9px 11px" }}>
                <div className="f-script" dir="auto" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.45 }}>{m.target}</div>
                <div style={{ fontSize: 13.5, opacity: 0.92, marginTop: 4, fontStyle: "italic" }}>{m.roman}</div>
                <button onClick={() => speak(m.target, m.targetCode)} style={{ marginTop: 9, background: "#fff", color: "#0d9488", border: "none", borderRadius: 999, padding: "7px 14px", fontSize: 13.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <Volume2 size={16} /> Speak
                </button>
              </div>
            )}
          </>
        )}

        {!mine && !m.loading && !m.error && (
          <>
            <div className="f-script" dir="auto" style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.45 }}>{m.heard}</div>
            {m.sourceRoman && <div style={{ fontSize: 13, color: "#a8a29e", fontStyle: "italic", marginTop: 3 }}>{m.sourceRoman}</div>}
            <div style={{ height: 1, background: "#f0ede6", margin: "11px 0" }} />
            {m.translations?.map((t, i) => (
              <div key={t.code} style={{ marginBottom: i < m.translations.length - 1 ? 8 : 0 }}>
                <div className="f-script" style={{ fontSize: 10.5, fontWeight: 700, color: "#0d9488", letterSpacing: 0.3 }}>{t.native}</div>
                <div className="f-script" dir="auto" style={{ fontSize: 15.5, color: "#1c1917", marginTop: 1, lineHeight: 1.45 }}>{t.text}</div>
              </div>
            ))}
            <button onClick={() => speak(m.heard, m.heardCode)} style={{ marginTop: 10, background: "#fafaf9", color: "#78716c", border: "1px solid #e7e5e4", borderRadius: 999, padding: "6px 12px", fontSize: 12.5, fontWeight: 600, display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
              <Volume2 size={14} /> Hear it again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
