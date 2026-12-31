import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PriestsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every family with its parents (and phone numbers) and children. */
  async getFamilies(search?: string) {
    const term = search?.trim();
    const contains = term
      ? { contains: term, mode: 'insensitive' as const }
      : undefined;
    const parentSelect = {
      id: true,
      displayName: true,
      phone: true,
      email: true,
    };

    const families = await this.prisma.family.findMany({
      where: contains
        ? {
            OR: [
              { name: contains },
              {
                father: {
                  OR: [{ displayName: contains }, { phone: contains }],
                },
              },
              {
                mother: {
                  OR: [{ displayName: contains }, { phone: contains }],
                },
              },
              {
                children: { some: { displayName: contains, role: 'student' } },
              },
            ],
          }
        : undefined,
      orderBy: { name: 'asc' },
      take: 200,
      select: {
        id: true,
        name: true,
        father: { select: parentSelect },
        mother: { select: parentSelect },
        children: {
          where: { role: 'student', deletedAt: null },
          orderBy: { firstName: 'asc' },
          select: {
            id: true,
            displayName: true,
            schoolYear: true,
            totalXp: true,
            classMembers: {
              where: {
                role: 'student',
                isActive: true,
                class: { deletedAt: null },
              },
              select: { class: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });

    return families.map((f) => ({
      id: f.id,
      name: f.name,
      father: f.father,
      mother: f.mother,
      children: f.children.map(({ classMembers, ...c }) => ({
        ...c,
        classes: classMembers.map((m) => m.class),
      })),
    }));
  }
}
