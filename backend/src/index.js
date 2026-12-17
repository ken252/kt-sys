import './env.js';
import app from './app.js';
import { connectDatabase } from './config/db.js';

const port = Number(process.env.PORT) || 5000;
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is required. Set it in the root .env file.');
}
if (process.env.NODE_ENV === 'production' && Buffer.byteLength(process.env.JWT_SECRET) < 32) {
  throw new Error('JWT_SECRET must be at least 32 bytes in production.');
}

await connectDatabase();
app.listen(port, () => console.log(`QuickKanteen API listening on port ${port}`));
