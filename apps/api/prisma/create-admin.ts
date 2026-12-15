/**
 * Creates a platform admin, or gives an existing one a new password. The password is
 * shown once, so run this yourself and save it.
 *
 *   pnpm --filter @qriodine/api admin:create you@example.com
 */
import { PrismaClient, UserRole } from '@prisma/client';
import { isEmail } from 'class-validator';
import { generateTemporaryPassword } from '../src/common/utils/password.util';
import { hashPassword } from '../src/common/utils/hash.util';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const email = args.find((arg) => !arg.startsWith('--'))?.trim().toLowerCase();
  if (!email || !isEmail(email)) throw new Error('Usage: admin:create <email>');

  const prisma = new PrismaClient();
  try {
    // For use at every server start: never touches a platform that already has an admin.
    if (args.includes('--if-none')) {
      if (await prisma.user.findFirst({ where: { role: UserRole.SUPER_ADMIN } })) return;
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing && existing.role !== UserRole.SUPER_ADMIN) {
      throw new Error(`${email} already signs in to a restaurant. Use another address.`);
    }
    const password = generateTemporaryPassword();
    const data = { passwordHash: await hashPassword(password), isActive: true, deletedAt: null };
    await prisma.$transaction([
      prisma.user.upsert({
        where: { email },
        create: { email, role: UserRole.SUPER_ADMIN, emailVerifiedAt: new Date(), ...data },
        update: data,
      }),
      // Whoever was signed in with the old password no longer is.
      prisma.refreshToken.updateMany({
        where: { user: { email }, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    console.log(`Admin:    ${email}\nPassword: ${password}\nChange it under "My account" after signing in.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
