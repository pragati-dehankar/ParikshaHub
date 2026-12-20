import { prisma } from '@/domain/prisma.js';

const districts = ['Nagpur', 'Pune', 'Chandrapur', 'Thane'];

async function main() {
  for (const d of districts) {
    for (let i = 1; i <= 2; i++) {
      const id = `${d.slice(0, 3).toUpperCase()}-${i}`;
      await prisma.centre.upsert({
        where: { id },
        update: {},
        create: { id, district: d, capacity: 3, isAccessible: true },
      });
    }
  }
  console.log('seeded centres');
}

main().finally(() => prisma.$disconnect());
