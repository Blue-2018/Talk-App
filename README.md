# Talk Bridge — Voice Translator 🗣️🌉

A friendly two-way voice translator you can install on your phone like a real app.
**No API key. No accounts to wire up. Free to run.**

- **You speak** in your language → it shows simple speech in *their* language, in their script **and in English letters** so you can read/pronounce it, with a **Speak** button to play it aloud.
- **They speak** → it shows you the meaning in **every language you understand**.
- You choose **both** languages from 27 options (Hindi, Tamil, Telugu, Bengali, Marathi, Arabic, Spanish, and more) via the ⚙️ gear.
- Installs to your home screen (PWA) and opens full-screen like a native app.

Built with React + Vite. Translation runs through a free, key-free service via a tiny serverless proxy. Speech uses your phone's built-in voice engine.

---

## What you need
1. A free **GitHub** account — https://github.com
2. A free **Vercel** account — https://vercel.com (sign in with GitHub)

That's it. No API key, no billing.

---

## Deploy in 4 steps

### 1. Put the code on GitHub
Create an empty repo called `talk-bridge` on GitHub, then from this folder:
```bash
git init
git add .
git commit -m "Talk Bridge translator"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/talk-bridge.git
git push -u origin main
```

### 2. Import into Vercel
- Go to https://vercel.com/new
- Select your **talk-bridge** repo → **Import**
- It auto-detects **Vite**. Leave all settings as-is. **No environment variables needed.**

### 3. Deploy
Click **Deploy**. In ~1 minute you get a public URL like
`https://talk-bridge-xxxx.vercel.app`.

### 4. Install on the phone
Open the URL on the phone:
- **Android (Chrome):** menu (⋮) → **Add to Home screen / Install app**
- **iPhone (Safari):** Share → **Add to Home Screen**

It now lives as an icon and opens full-screen like a normal app.

---

## Using it
1. Tap the **⚙️ gear** to choose the two languages (defaults to *English + Tamil ⇄ Hindi*).
2. Tap the **green mic** and speak → they hear it in their language (tap **Speak** to play).
3. Tap the **orange mic** and let them speak → you see it in your language(s).
4. No mic / unsupported language? Tap **type** under either mic.

> Voice input & spoken output use your phone's built-in speech engine — best on **Chrome / Samsung Internet on Android**. If a language isn't supported for voice on your device, typing still works and translation is unaffected.

---

## Run locally (optional)
UI only:
```bash
npm install
npm run dev
```
To also run the `/api/translate` proxy locally:
```bash
npm i -g vercel
vercel dev
```

---

## How it's wired
```
Browser (src/App.jsx)
   │  POST /api/translate { q, sl, tl }
   ▼
Vercel function (api/translate.js)   ← no key needed
   │  forwards to a free translation endpoint
   ▼
translation + romanization → back to the browser
```

## Good to know
- The free translation service is unofficial and may rate-limit under very heavy use. For normal daily household conversation it's plenty.
- Translations are functional and clear (a touch more literal than a paid AI model). For most everyday phrases this is perfectly fine.
- Your text is sent to the translation service to be translated (same as any translator app). Don't use it for secrets.
- **Want a fully private, self-owned engine instead?** You can self-host [LibreTranslate](https://github.com/LibreTranslate/LibreTranslate) and point the proxy at it. Ask and I'll adapt `api/translate.js` for that.
