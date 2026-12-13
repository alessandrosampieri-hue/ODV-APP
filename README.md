# ODV app

Web app (installabile sullo smartphone) per il monitoraggio dei carichi della squadra di pallavolo:
RPE di seduta (pesi e totale), wellness del lunedì, calendario partite, dashboard di squadra.

## Messa in funzione (una volta sola)

### 1. Database (Supabase)
1. Supabase → **SQL Editor** → New query → incolla tutto `supabase/schema.sql` → **Run**.
2. Supabase → **Authentication → Sign In / Providers** → disattiva **"Allow new users to sign up"**
   (le atlete le crei solo tu dall'app).
3. Il tuo utente admin: segui le istruzioni in `supabase/admin_setup.sql`.

### 1b. Aggiornamenti del database
Esegui, in ordine e una sola volta, i file `supabase/migration_00X_*.sql` nel SQL Editor.

### 2. Funzione per creare le atlete
1. Supabase → **Edge Functions** → Deploy a new function → **Via Editor**.
2. Nome: `admin-users`. Incolla il contenuto di `supabase/functions/admin-users/index.ts` → Deploy.
3. Nelle impostazioni della funzione disattiva **"Verify JWT with legacy secret"** (la verifica è fatta nel codice).

### 3. Pubblicazione (Vercel)
1. Vercel → Add New → Project → importa il repository `odv-app` → Deploy (le impostazioni Vite sono automatiche).
2. L'indirizzo sarà tipo `odv-app.vercel.app`.

### 4. Installazione sul telefono
- iPhone: apri il link in Safari → Condividi → **Aggiungi alla schermata Home**.
- Android: apri il link in Chrome → menu ⋮ → **Installa app**.

## Login
Nome utente + codice di 6 cifre. Internamente l'email è `nomeutente@odv.example.com`
(dominio riservato, nessuna email viene mai inviata).

## Indicatori
- sRPE = RPE (CR-10) × durata (min), separato per pesi e seduta totale.
- Carico settimanale = somma lun–dom. Monotonia = media / SD dei 7 giorni (riposo = 0). Strain = carico × monotonia (Foster 1998).
- Wellness: 5 voci 1–5 (adattato da McLean et al. 2010, traduzione non validata); z-score rispetto alla baseline individuale, segnalazione se z ≤ −1 per 2 lunedì consecutivi.
- Le partite sono solo in calendario e non entrano nel carico.
