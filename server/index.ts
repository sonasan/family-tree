import { createApp } from "./app.js";
import { connectDatabase } from "./database.js";

const PORT = Number(process.env.PORT) || 4000;
const databaseUrl = process.env.DATABASE_URL;
const { app, neon } = createApp({ database: databaseUrl ? connectDatabase(databaseUrl) : undefined });

// The sample families work without the database, so a problem there does not stop the app.
await neon?.prepare().catch(() => {});

app.listen(PORT, () => {
  console.log(`[Samaj API] Family Tree (Samaj · સમાજ) listening on http://localhost:${PORT}`);
  console.log(`[Samaj API] New families are saved in ${neon ? "Neon" : "a file on this computer"}.`);
});
