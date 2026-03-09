# ClearBudget 💰

Your personal YNAB-replacement budget app, built with React + Vite.

---

## 🚀 Deploy to Netlify (Recommended — Free)

### Option A: Drag & Drop (No account needed for testing)

1. Go to [netlify.com](https://netlify.com) and create a free account
2. Build the project first (see below), then drag the `dist/` folder onto the Netlify dashboard

### Option B: Connect via GitHub (Best for updates)

1. Upload this folder to a GitHub repo (free at github.com)
2. Log in to [netlify.com](https://netlify.com)
3. Click **"Add new site" → "Import an existing project"**
4. Connect your GitHub repo
5. Set build settings:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
6. Click **Deploy** — you'll get a live URL in ~1 minute!

---

## 🛠 Build Locally (requires Node.js)

```bash
# 1. Install Node.js from https://nodejs.org if you haven't already

# 2. Install dependencies
npm install

# 3. Run locally in dev mode (open http://localhost:5173)
npm run dev

# 4. Build for production (creates a dist/ folder)
npm run build
```

---

## 📱 Add to Home Screen

Once deployed, open your URL on your phone:

- **iPhone:** Tap the Share button → "Add to Home Screen"
- **Android:** Tap ⋮ menu → "Add to Home Screen"

The app will work like a native app — no browser bar, full screen!

---

## 📁 Project Structure

```
clearbudget/
├── index.html          # Entry HTML
├── vite.config.js      # Build config
├── netlify.toml        # Netlify routing config
├── package.json        # Dependencies
├── public/
│   ├── manifest.json   # PWA manifest (enables "Add to Home Screen")
│   ├── icon-192.png    # App icon
│   └── icon-512.png    # App icon (large)
└── src/
    ├── main.jsx        # React entry point
    └── App.jsx         # Main application
```

---

## ✨ Features

- **Budget Envelopes** — Allocate income across categories
- **Transaction Tracking** — Log every purchase
- **Spending Goals** — Set and track monthly targets
- **Reports & Charts** — 6-month trends, budget vs actual
- **Persistent Storage** — Data saved in browser localStorage
- **SEK Currency** — Swedish kronor formatting
- **PWA Ready** — Works offline, installable on phone
