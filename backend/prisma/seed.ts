import { PrismaClient, UserRole, ParkingType, ReservationStatus, PaymentStatus, PaymentMethod } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  await prisma.payment.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.parkingLocation.deleteMany();

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const owner = await prisma.user.upsert({
    where: { email: 'owner@parkpal.app' },
    update: {},
    create: { email: 'owner@parkpal.app', passwordHash, fullName: 'Marko Petrovski', role: UserRole.OWNER },
  });

  const driver = await prisma.user.upsert({
    where: { email: 'driver@parkpal.app' },
    update: {},
    create: { email: 'driver@parkpal.app', passwordHash, fullName: 'Ana Nikolovska', role: UserRole.DRIVER },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@parkpal.app' },
    update: {},
    create: { email: 'admin@parkpal.app', passwordHash, fullName: 'Admin User', role: UserRole.ADMIN },
  });

  await prisma.user.upsert({
    where: { email: 'driver2@parkpal.app' },
    update: {},
    create: { email: 'driver2@parkpal.app', passwordHash, fullName: 'Stefan Trajkovski', role: UserRole.DRIVER },
  });

  console.log('✅ Users created');

  const parkingData = [
    {
      name: 'Parking Beko',
      address: 'Boulevard Goce Delcev',
      city: 'Skopje',
      latitude: 41.9981,
      longitude: 21.4362,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.65,
      totalSpots: 180,
      availableSpots: 95,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: null,
    },
    {
      name: 'Parking Zelen Pazar',
      address: '11 Oktomvri',
      city: 'Skopje',
      latitude: 41.9928,
      longitude: 21.4317,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.60,
      totalSpots: 120,
      availableSpots: 48,
      opensAt: '06:00',
      closesAt: '22:00',
      ownerId: null,
    },
    {
      name: 'Parking City Gallery',
      address: 'Kej 13 Noemvri',
      city: 'Skopje',
      latitude: 41.9969,
      longitude: 21.4315,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.70,
      totalSpots: 140,
      availableSpots: 82,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: null,
    },
    {
      name: 'Parking Capitol Mall',
      address: 'Jane Sandanski',
      city: 'Skopje',
      latitude: 41.9877,
      longitude: 21.4697,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.80,
      totalSpots: 220,
      availableSpots: 130,
      opensAt: '08:00',
      closesAt: '22:00',
      ownerId: null,
    },
    {
      name: 'Parking Ramstore Mall',
      address: 'Sv. Kiril i Metodij',
      city: 'Skopje',
      latitude: 41.9897,
      longitude: 21.4252,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.75,
      totalSpots: 200,
      availableSpots: 110,
      opensAt: '07:00',
      closesAt: '23:00',
      ownerId: null,
    },
    {
      name: 'Parking East Gate Mall',
      address: 'Belasica',
      city: 'Skopje',
      latitude: 41.9995,
      longitude: 21.4659,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.90,
      totalSpots: 500,
      availableSpots: 290,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: null,
    },
    {
      name: 'Parking Skopje City Mall',
      address: 'Ljubljanska',
      city: 'Skopje',
      latitude: 42.0058,
      longitude: 21.3925,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.85,
      totalSpots: 350,
      availableSpots: 180,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: null,
    },
    {
      name: 'Parking TC Biser',
      address: 'Jane Sandanski',
      city: 'Skopje',
      latitude: 41.9860,
      longitude: 21.4668,
      parkingType: ParkingType.PUBLIC,
      pricePerHour: 0.55,
      totalSpots: 90,
      availableSpots: 35,
      opensAt: '08:00',
      closesAt: '21:00',
      ownerId: null,
    },
    {
      name: 'Private Garage Debar Maalo',
      address: 'Orce Nikolov',
      city: 'Skopje',
      latitude: 42.0017,
      longitude: 21.4178,
      parkingType: ParkingType.PRIVATE,
      pricePerHour: 1.20,
      totalSpots: 20,
      availableSpots: 8,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: owner.id,
    },
    {
      name: 'Private Parking Karposh',
      address: 'Partizanski Odredi',
      city: 'Skopje',
      latitude: 42.0050,
      longitude: 21.3900,
      parkingType: ParkingType.PRIVATE,
      pricePerHour: 1.00,
      totalSpots: 35,
      availableSpots: 22,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: owner.id,
    },
    {
      name: 'Private Spot Aerodrom',
      address: 'Vasil Gjorgov',
      city: 'Skopje',
      latitude: 41.9835,
      longitude: 21.4690,
      parkingType: ParkingType.PRIVATE,
      pricePerHour: 0.95,
      totalSpots: 28,
      availableSpots: 4,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: owner.id,
    },
    {
      name: 'Private Garage Centar',
      address: 'Dame Gruev',
      city: 'Skopje',
      latitude: 41.9948,
      longitude: 21.4259,
      parkingType: ParkingType.PRIVATE,
      pricePerHour: 1.10,
      totalSpots: 18,
      availableSpots: 3,
      opensAt: '00:00',
      closesAt: '23:59',
      ownerId: owner.id,
    },
  ];

  for (const p of parkingData) {
    const slug = p.name.toLowerCase().replace(/\s+/g, '-');
    await prisma.parkingLocation.upsert({
      where: { id: slug },
      update: { availableSpots: p.availableSpots } as any,
      create: {
        id: slug,
        name: p.name,
        address: p.address,
        city: p.city,
        latitude: p.latitude,
        longitude: p.longitude,
        parkingType: p.parkingType,
        pricePerHour: p.pricePerHour,
        totalSpots: p.totalSpots,
        availableSpots: p.availableSpots,
        opensAt: p.opensAt,
        closesAt: p.closesAt,
        ownerId: p.ownerId,
        isActive: true,
        isApproved: true,
        approvalStatus: 'APPROVED',
        amenities: [],
      } as any,
    });
  }

  console.log(`✅ ${parkingData.length} parking locations created`);

  // ─── Parking Images ─────────────────────────────────────────────────────────
  await prisma.parkingImage.deleteMany();

  const IMAGES = [
    'https://images.unsplash.com/photo-1590674899484-d5640e854abe?w=800&q=80',
    'https://images.unsplash.com/photo-1573348722427-f1d6819fdf98?w=800&q=80',
    'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=800&q=80',
    'https://images.unsplash.com/photo-1580273916550-e323be2ae537?w=800&q=80',
    'https://images.unsplash.com/photo-1486006920555-c77dcf18193c?w=800&q=80',
    'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=800&q=80',
    'https://images.unsplash.com/photo-1612198188060-c7c2a3b66eae?w=800&q=80',
    'https://images.unsplash.com/photo-1565043589221-1a6fd9ae45c7?w=800&q=80',
    'https://images.unsplash.com/photo-1614850523459-c2f4c699c52e?w=800&q=80',
    'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800&q=80',
    'https://images.unsplash.com/photo-1553413077-190dd305871c?w=800&q=80',
    'https://images.unsplash.com/photo-1588421357574-87938a86fa28?w=800&q=80',
  ];

  const allParkings = await prisma.parkingLocation.findMany({ select: { id: true } });
  for (let i = 0; i < allParkings.length; i++) {
    await prisma.parkingImage.create({
      data: {
        parkingLocationId: allParkings[i].id,
        imageUrl: IMAGES[i % IMAGES.length],
        isPrimary: true,
      },
    });
  }

  console.log(`✅ ${allParkings.length} parking images added`);

  // Sample reservations for driver
  const parkingsList = await prisma.parkingLocation.findMany({ take: 2 });

  if (parkingsList.length >= 2) {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400000);

    const res1 = await prisma.reservation.create({
      data: {
        userId: driver.id,
        parkingLocationId: parkingsList[0].id,
        reservationType: 'ONE_TIME',
        startTime: new Date(new Date(tomorrow).setHours(10, 0, 0, 0)),
        endTime: new Date(new Date(tomorrow).setHours(12, 0, 0, 0)),
        durationMinutes: 120,
        totalPrice: Number((parkingsList[0].pricePerHour * 2).toFixed(2)),
        status: ReservationStatus.UPCOMING,
        ticketCode: 'TKT-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
        qrCode: 'QR-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
      },
    });

    await prisma.payment.create({
      data: {
        reservationId: res1.id,
        userId: driver.id,
        amount: res1.totalPrice,
        currency: 'EUR',
        paymentMethod: PaymentMethod.CARD,
        paymentStatus: PaymentStatus.PAID,
        transactionReference: 'TXN-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        paidAt: new Date(),
      },
    });

    const res2Start = new Date(now.getTime() - 3 * 86400000);
    const res2End = new Date(res2Start.getTime() + 3600000);
    const res2 = await prisma.reservation.create({
      data: {
        userId: driver.id,
        parkingLocationId: parkingsList[1].id,
        reservationType: 'ONE_TIME',
        startTime: res2Start,
        endTime: res2End,
        durationMinutes: 60,
        totalPrice: Number(parkingsList[1].pricePerHour.toFixed(2)),
        status: ReservationStatus.COMPLETED,
        ticketCode: 'TKT-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
        qrCode: 'QR-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        entryTime: res2Start,
        exitTime: res2End,
      },
    });

    await prisma.payment.create({
      data: {
        reservationId: res2.id,
        userId: driver.id,
        amount: res2.totalPrice,
        currency: 'EUR',
        paymentMethod: PaymentMethod.CARD,
        paymentStatus: PaymentStatus.PAID,
        transactionReference: 'TXN-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        paidAt: res2Start,
      },
    });

    console.log('✅ Sample reservations created');
  }

  // ─── Admin Notifications ─────────────────────────────────────────────────────
  const adminNotifications = [
    {
      userId: admin.id,
      title: 'New parking submission',
      body: 'Private Garage Centar has been submitted for review and is awaiting approval.',
      type: 'LISTING_PENDING',
      isRead: false,
      data: { parkingId: 'private-garage-centar' },
    },
    {
      userId: admin.id,
      title: 'New user registered',
      body: 'Stefan Trajkovski (driver2@parkpal.app) has created a new account.',
      type: 'USER_REGISTERED',
      isRead: false,
      data: {},
    },
    {
      userId: admin.id,
      title: 'Reservation dispute reported',
      body: 'Ana Nikolovska reported an issue with a recent reservation at Parking Beko.',
      type: 'DISPUTE_REPORTED',
      isRead: true,
      data: {},
    },
  ];

  for (const n of adminNotifications) {
    await prisma.notification.create({ data: n });
  }

  console.log(`✅ ${adminNotifications.length} admin notifications created`);

  console.log('\n🎉 Seed complete!\n');
  console.log('Test accounts (password: Password123!)');
  console.log('  Admin:   admin@parkpal.app');
  console.log('  Owner:   owner@parkpal.app');
  console.log('  Driver:  driver@parkpal.app');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
