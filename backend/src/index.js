import './env.js';
import app from './app.js';
import { connectDatabase } from './config/db.js';

const port = Number(process.env.PORT) || 5000;
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is required. Set it in the root .env file.');
}

await connectDatabase();
app.listen(port, () => console.log(`QuickKanteen API listening on port ${port}`));
