NHBA FOUNDATION PATCH 01

This patch updates three files in the existing Next.js project.

FILES
- app/api/discord/interactions/route.ts
  Discord /sign autocomplete and validation now read active school names from
  Supabase public.schools. This removes the hardcoded school-list dependency
  from the signing interaction.
- app/api/staff/management/route.ts
  Official school names are protected from direct edits. School deactivation
  is blocked while active signings or coach assignments remain. Staff roster
  data now includes linked player identities for display.
- app/staff/staff-dashboard.tsx
  School editing no longer offers a school-name field. Active roster cards
  display the player's Roblox username (with Discord username fallback)
  instead of only an auth UUID.

NO DATABASE MIGRATION IS REQUIRED FOR THIS PATCH.

APPLY
1. Extract this ZIP into the root of C:\Users\mxz\nhba-website.
2. Allow Windows to merge the app folders and replace the three matching files.
3. In the project terminal run:
   npm.cmd run build

IMPORTANT
- This patch was syntax-checked with the TypeScript transpiler.
- A full Next.js production build and database integration test could not be
  run in this environment because the uploaded archive does not include
  node_modules or your live Supabase credentials.
- Keep the existing .env.local on your computer. Do not upload it.
