import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './src/models/User.js';
const password = process.env.CRM_NEW_SECRET;
delete process.env.CRM_NEW_SECRET;
const email = process.env.ADMIN_EMAIL;
try {
  if (!email || !password || password.length < 15 || Buffer.byteLength(password)>72)
    throw Error('Check ADMIN_EMAIL and password (15 characters minimum, 72 UTF-8 bytes maximum)');
  await mongoose.connect(process.env.MONGODB_URI,{autoIndex:false,autoCreate:false});
  const account = await User.findOne({email});
  if (!account) throw Error('Configured admin not found');
  account.passwordHash = await bcrypt.hash(password,12);
  await account.save();
  console.log('CRM password changed. Remove ADMIN_PASSWORD from .env and set SEED_ADMIN=false.');
} catch (error) {
  console.error(error.name === 'Error' && !error.message.includes('://') ? error.message : error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
