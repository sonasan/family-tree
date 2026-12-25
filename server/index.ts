import { createApp } from "./app.js";

const PORT = Number(process.env.PORT) || 4000;
const { app } = createApp();

app.listen(PORT, () => {
  console.log(`[Samaj API] Family Tree (Samaj · સમાજ) listening on http://localhost:${PORT}`);
});
