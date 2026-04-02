import cors from 'cors';
import express from 'express';
import { registerRoutes } from './routes.js';

const PORT = Number(process.env.PORT) || 3847;

const app = express();
app.use(cors());
app.use(express.json());

registerRoutes(app);

app.listen(PORT, () => {
  console.log(`[study-room-server] http://127.0.0.1:${PORT}`);
  console.log(`[study-room-server] health GET /api/health`);
});
