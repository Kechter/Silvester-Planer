# Urlaubsplaner

Schlanke, gemeinsame Reise- und Gruppenplanungs-App (Angular 19 + Tailwind CSS + Supabase), vorbefüllt für **Silvester 2026/27 (30.12.2026 – 03.01.2027)** und vorbereitet für weitere Gruppenreisen über `trips` + `trip_members`.

## Lokal starten (Demo-Modus)

Solange `supabaseUrl` und `supabaseKey` in `src/environments/environment.ts` leer sind, startet die App automatisch im **Demo-Modus** (`localStorage`) mit vorbefüllten Beispieldaten und Schnell-Login.

```bash
npm install
npm start
```

Die App läuft anschließend unter `http://localhost:4200/`.

## Supabase einrichten

1. Neues Projekt bei [Supabase](https://supabase.com/) anlegen.
2. Im **SQL Editor** den kompletten Inhalt von `supabase/schema.sql` ausführen (legt Tabellen, Trigger, RLS-Policies, RPCs, Realtime-Publikation und den initialen Silvester-Seed an).
3. Optional für die Admin-Nutzerverwaltung (Passwort zurücksetzen, Rollen ändern, Nutzer löschen) die Edge Function deployen:
   ```bash
   supabase functions deploy admin-user-actions
   ```
4. `supabaseUrl` und `supabaseKey` (Anon-Key) in `src/environments/environment.ts` und `src/environments/environment.prod.ts` eintragen.
5. Der **erste registrierte Account** erhält automatisch Admin-Rechte (`role = 'admin'`). Alle weiteren Nutzer registrieren sich mit dem Einladungscode (Standard im Seed: `silvester26`, im Admin-Bereich änderbar) oder über den WhatsApp-Einladungslink.

## Deployment (GitHub Pages)

- In `.github/workflows/build-deploy.yml` wird automatisch über `npm run build:prod` (`--base-href=/Silvester-Planer/`) gebaut und auf `gh-pages` deployed. Falls dein GitHub-Repo anders heißt, passe `--base-href` in `package.json` entsprechend an.
- Für `.github/workflows/keep-alive.yml` in den GitHub Repository Secrets `SUPABASE_URL` und `SUPABASE_KEY` hinterlegen, damit das kostenlose Supabase-Projekt nicht nach Inaktivität pausiert.
