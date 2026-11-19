# Tinder RT Stock Management Panel — Rebuild

This is a reconstructed starter project based on the previously discussed `tinder-rt-panel` system. It is **not a recovered copy** of the deleted original source tree or database.

## Included
- Next.js 16 / React 19 dark dashboard shell
- Four initial product records
- Supabase server-admin client helper
- RT code list and bulk-import API foundation
- Orders and healthcheck endpoints
- G2A OAuth token endpoint foundation
- Reservation, release, commit, and order-inventory route foundations
- Supabase schema migration for products, RT codes, marketplaces, orders, mappings, reservations, and order items

## Setup
1. Install Node.js 20.9+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in credentials for a Supabase project you control.
4. Review `supabase/migrations/001_schema.sql` before running it. Do not run it against an existing production database without checking current tables first.
5. Run `npm run dev`.

## Important recovery notes
- No real RT codes, passwords, API keys, service-role keys, or `.env.local` file are included.
- The original Supabase project and its records are not recreated by this ZIP. You must regain access to the original project or connect a new Supabase project.
- Marketplace routes are integration foundations and require validation against the current G2A/GAMIVO API contracts before production use.
- The dashboard is a starter UI; authentication, role-based access, audit logs, and production hardening must be completed before public deployment.
