/**
 * Secure Production Administrator Provisioning Script
 *
 * Usage (Run once against production MongoDB via Render Shell or secure operator machine):
 *   MONGODB_URI="<atlas-uri>" ADMIN_NAME="Lead Admin" ADMIN_EMAIL="admin@institution.edu" ADMIN_PASSWORD="<strong-password>" npx tsx scripts/provision-admin.ts
 *
 * Security guarantees:
 * - Reads all inputs from environment variables (never hardcoded defaults).
 * - Never prints passwords, hashes, or MongoDB connection strings.
 * - Never overwrites an existing user's password or role.
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { User } from '../backend/src/models/User.js';
import { ROLES } from '../backend/src/constants/roles.js';
import { hashPassword } from '../backend/src/utils/crypto.js';

dotenv.config();

async function provisionAdmin() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const collegeName = process.env.ADMIN_COLLEGE?.trim() || 'CampusPulse Institute of Technology';

  if (!mongoUri) {
    throw new Error('MONGODB_URI environment variable is required.');
  }
  if (!name || name.length < 2) {
    throw new Error('ADMIN_NAME environment variable (min 2 chars) is required.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Valid ADMIN_EMAIL environment variable is required.');
  }
  if (!password || password.length < 10 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters and include an uppercase letter and a number.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  try {
    const existing = await User.findOne({ email });
    if (existing) {
      throw new Error(`An account with email "${email}" already exists. Existing accounts are never overwritten.`);
    }

    const passwordHash = await hashPassword(password);
    await User.create({
      name,
      email,
      passwordHash,
      role: ROLES.ADMIN,
      collegeName,
      status: 'Active',
      mustChangePassword: false,
      profileInfo: {
        department: 'Administration',
        collegeName,
      },
    });

    console.log(`[CampusPulse Provision] Production administrator provisioned for ${email}.`);
  } finally {
    await mongoose.disconnect();
  }
}

provisionAdmin().catch((err: unknown) => {
  const raw = err instanceof Error ? err.message : String(err);
  const safe = raw.replace(/(mongodb(?:\+srv)?:\/\/)([^@\s]+)@/gi, '$1***:***@');
  console.error('[CampusPulse Provision] Failed:', safe);
  process.exit(1);
});
