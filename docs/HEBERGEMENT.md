# L'hébergement de la saison

Depuis le 23 décembre 2026, la base de production est sur Supabase.
Neon garde la base de développement.

| Partie | Où | Offre |
|---|---|---|
| Le site | Vercel, fonctions à Francfort (`fra1`, `nuxt.config.ts`) | Gratuite |
| La base de production | Supabase, projet `LeCollecteurDeDose-saison2`, Francfort | Gratuite |
| La base de développement | Neon, branche `dev-card-sets` | Gratuite |
| Le bot | L'application de bureau, sur le PC d'un admin | |

## Pourquoi Supabase

L'offre gratuite de Neon compte les heures où la base est allumée : 100 CU-heures par mois.
Le bot donne un signe de vie toutes les 10 secondes, donc la base ne s'endort jamais tant qu'il tourne.
Le 23 décembre 2026, le quota partagé entre la production et le développement a été dépassé, et le site s'est arrêté.
L'offre gratuite de Supabase n'a pas de compteur d'heures.
Ses limites : 500 Mo de base (17 Mo utilisés ce jour-là), 5 Go de transfert par mois, deux projets actifs.

## Les adresses

`twitch-bot/database-address.mjs` est le seul endroit qui connaît les hébergeurs.
Il vérifie le certificat de Supabase avec l'autorité de Supabase, valable jusqu'au 26 avril 2031.

- **Le site** (`DATABASE_URL` sur Vercel, Production) : port 6543, mode transaction, avec le rôle du site, qui ne peut pas écrire directement dans les tables des joueurs.
- **Le bot** (réglages de l'application) : port 6543 aussi. Le bot passe de lui-même au port 5432, mode session, pour son verrou et ses notifications.
- **Les migrations et les sauvegardes** : port 5432, mode session, avec le rôle `postgres`.

Les adresses complètes sont dans `.env.production-db.local`, ignoré par Git.
L'adresse directe de Supabase n'existe qu'en IPv6 sur l'offre gratuite : ne pas l'utiliser.

Le schéma `collector` n'est pas exposé par l'API publique de Supabase, et ne doit pas l'être.

## La mise en pause

Supabase met en pause un projet gratuit qui reçoit trop peu de requêtes pendant sept jours.
Sa documentation demande « quelques requêtes par jour » : une seule tous les trois jours ne suffirait pas.

- Vercel appelle `/api/cron/awake` une fois par jour : cinq petites lectures, aucune écriture.
- L'export quotidien lit aussi toutes les tables, quand le PC est allumé.

Supabase prévient par courriel environ une semaine avant une pause.
Un projet en pause se relance depuis son tableau de bord pendant un an, avec ses données.
