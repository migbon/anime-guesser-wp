# Anime Guesser WP

Gioco web multiplayer e single-player ispirato a **Guess the Anime** e **Aniguesser**, integrato come **plugin WordPress custom** (`anime-guesser-wp`) con frontend React/TypeScript/Vite e server WebSocket Node.js + Socket.io.

---

## Architettura del Progetto

```text
anime-guesser-wp/ (root repository GitHub)
├── anime-guesser-wp/          # Plugin WordPress installabile (PHP + frontend compilato)
│   ├── anime-guesser-wp.php   # Entry point plugin, registrazione shortcode [anime_guesser] e REST/AJAX
│   ├── includes/              # Classi PHP (Shortcode, Settings Admin WP, Enqueue Assets)
│   ├── frontend/              # Sorgenti React + TypeScript + Vite
│   ├── data/                  # Dataset JSON locale di fallback (titoli, sinonimi, audio AnimeThemes)
│   └── assets/dist/           # Bundle JS/CSS compilato da Vite (caricato da WordPress)
├── realtime-server/           # Microservizio Node.js + TypeScript + Socket.io (stanze, timer, score)
├── .env.example               # Template variabili d'ambiente
├── .gitattributes             # Normalizzazione fine riga
├── .gitignore                 # Regole ignore per WordPress + Node.js + Vite
└── README.md                  # Documentazione e guida al deploy
```

### Componenti Principali
1. **Plugin WordPress (`anime-guesser-wp`)**
   - Espone lo shortcode `[anime_guesser]` (con parametri opzionali come `mode="all"` o `server_url="..."`).
   - Pagina impostazioni in `WP Admin -> Impostazioni -> Anime Guesser` per configurare l'URL del server Socket.io senza toccare il codice.
   - Carica gli asset Vite solo nelle pagine in cui lo shortcode è presente (zero impatto sulle performance del resto del sito).
2. **Frontend React + TypeScript (Vite)**
   - UI dark/gaming responsive isolata tramite prefissi CSS dedicati per non andare in conflitto con il tema WordPress attivo.
   - Autocomplete multi-lingua (Inglese, Romaji, Giapponese, Abbreviazioni/Sinonimi).
   - 5 modalità Single Player (Immagini progressive, Personaggi, Ending, Opening, Solo Nome/Wordle) + Lobby Multiplayer fino a 8 giocatori.
3. **Database & API**
   - **AniList GraphQL** / **Jikan** per metadati, immagini, personaggi e sinonimi.
   - **AnimeThemes API** + **JSON locale di fallback** per audio OP/ED e test offline.
4. **Realtime Server (`realtime-server`)**
   - Node.js + Socket.io per gestione stanze (codice `ANIME-XXXX`, max 8 giocatori), timer sincronizzati lato server, calcolo punteggi basato sulla velocità e classifica live.

---

## Setup GitHub (Passo-Passo)

Esegui questi comandi dalla cartella root del progetto (`~/anime-guesser-wp`):

### 1. Inizializza il repository locale
```bash
git init -b main
git add .
git commit -m "chore: initial repository structure for anime-guesser-wp"
```

### 2. Collega il repository su GitHub e fai il primo push
```bash
git remote add origin https://github.com/migbon/anime-guesser-wp.git
git push -u origin main
```

---

## Sviluppo Locale

### Frontend (React + Vite)
```bash
cd anime-guesser-wp/frontend
npm install
npm run dev       # Avvio server di sviluppo locale
npm run build     # Compila in anime-guesser-wp/assets/dist/ per WordPress
```

### Backend Multiplayer (Socket.io)
```bash
cd realtime-server
cp ../.env.example .env
npm install
npm run dev       # Avvio con hot-reload su http://localhost:4000
```

---

## Installazione su WordPress e Deploy

### 1. Deploy del Plugin WordPress
1. Esegui `npm run build` dentro `anime-guesser-wp/frontend` per generare i file compilati in `anime-guesser-wp/assets/dist/`.
2. Comprimi in `.zip` la sola cartella interna `anime-guesser-wp/` (escludendo `frontend/node_modules/`).
3. In WordPress vai su **Plugin -> Aggiungi nuovo -> Carica plugin**, seleziona `anime-guesser-wp.zip` e attivalo.
4. Inserisci lo shortcode `[anime_guesser]` in qualsiasi pagina o articolo.

### 2. Deploy del Server Realtime (Multiplayer)
Il server Socket.io richiede un hosting Node.js persistente (WordPress/PHP su hosting condiviso non supporta WebSocket persistenti):
- **Opzioni consigliate:** Railway, Render, Fly.io oppure una VPS con PM2/Docker.
- Imposta le variabili d'ambiente in produzione:
  - `PORT=4000` (o la porta assegnata dal provider)
  - `CORS_ORIGIN=https://iltuodominio.it`
  - `MAX_PLAYERS_PER_ROOM=8`
- Una volta ottenuto l'URL pubblico (es. `https://anime-ws.tuodominio.it`), inseriscilo nelle impostazioni del plugin WordPress (`Impostazioni -> Anime Guesser`) oppure passalo allo shortcode:
  ```text
  [anime_guesser server_url="https://anime-ws.tuodominio.it"]
  ```
