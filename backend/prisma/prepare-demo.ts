import {
  ApprovalStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PrismaClient,
  ReservationStatus,
  ReservationType,
  UserRole,
} from '@prisma/client';

const prisma = new PrismaClient();

const IMAGE_URLS = [
  'https://images.unsplash.com/photo-1590674899484-d5640e854abe?w=1200&q=80',
  'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=1200&q=80',
  'https://images.unsplash.com/photo-1573348722427-f1d6819fdf98?w=1200&q=80',
];

const REJECTION_REASON_KEY = 'rejectReasonImages';
const REJECTION_REASON_TEXT = 'Images do not clearly show the parking space.';

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60_000);
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 24 * 60 * 60_000);
}

function demoCode(parts: string[]) {
  return parts.join('-').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
}

async function ensureImages(parkingLocationId: string) {
  const count = await prisma.parkingImage.count({ where: { parkingLocationId } });
  if (count >= 2) return;

  for (let i = count; i < 2; i += 1) {
    await prisma.parkingImage.create({
      data: {
        parkingLocationId,
        imageUrl: IMAGE_URLS[i % IMAGE_URLS.length],
        isPrimary: i === 0 && count === 0,
      },
    });
  }
}

async function ensureNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  isRead?: boolean;
  data?: Prisma.InputJsonObject;
}) {
  const demoKey = String(params.data?.demoKey ?? `${params.type}:${params.userId}`);
  const data: Prisma.InputJsonObject = { ...(params.data ?? {}), demoKey };

  const existing = await prisma.notification.findFirst({
    where: {
      userId: params.userId,
      type: params.type,
      data: { path: ['demoKey'], equals: demoKey },
    },
  });

  if (existing) {
    return prisma.notification.update({
      where: { id: existing.id },
      data: {
        title: params.title,
        body: params.body,
        isRead: params.isRead ?? existing.isRead,
        data,
      },
    });
  }

  return prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      isRead: params.isRead ?? false,
      data,
    },
  });
}

async function ensureReservation(params: {
  driverId: string;
  parkingLocationId: string;
  status: ReservationStatus;
  demoLabel?: string;
  reservationType?: ReservationType;
  startTime: Date;
  endTime: Date;
  totalPrice: number;
}) {
  const label = params.demoLabel ?? params.status.toLowerCase();
  const qrCode = demoCode(['parkpal-demo-qr', params.driverId, label]);
  const ticketCode = demoCode(['DEMO', label.toUpperCase(), params.driverId.slice(0, 8)]);
  const durationMinutes = Math.max(30, Math.round((params.endTime.getTime() - params.startTime.getTime()) / 60_000));
  const chargedHours = Math.max(1, Math.ceil(durationMinutes / 60));

  const reservation = await prisma.reservation.upsert({
    where: { qrCode },
    update: {
      userId: params.driverId,
      parkingLocationId: params.parkingLocationId,
      reservationType: params.reservationType ?? ReservationType.ONE_TIME,
      startTime: params.startTime,
      endTime: params.endTime,
      durationMinutes,
      chargedHours,
      totalPrice: params.totalPrice,
      status: params.status,
      ticketCode,
      entryTime: params.status === ReservationStatus.ACTIVE || params.status === ReservationStatus.COMPLETED ? params.startTime : null,
      exitTime: params.status === ReservationStatus.COMPLETED ? params.endTime : null,
    },
    create: {
      userId: params.driverId,
      parkingLocationId: params.parkingLocationId,
      reservationType: params.reservationType ?? ReservationType.ONE_TIME,
      startTime: params.startTime,
      endTime: params.endTime,
      durationMinutes,
      chargedHours,
      totalPrice: params.totalPrice,
      status: params.status,
      qrCode,
      ticketCode,
      entryTime: params.status === ReservationStatus.ACTIVE || params.status === ReservationStatus.COMPLETED ? params.startTime : null,
      exitTime: params.status === ReservationStatus.COMPLETED ? params.endTime : null,
    },
  });

  const paymentStatus = params.status === ReservationStatus.CANCELLED ? PaymentStatus.REFUNDED : PaymentStatus.PAID;
  await prisma.payment.upsert({
    where: { reservationId: reservation.id },
    update: {
      userId: params.driverId,
      amount: params.totalPrice,
      paymentMethod: PaymentMethod.CARD,
      paymentStatus,
      paidAt: paymentStatus === PaymentStatus.PAID ? new Date() : null,
    },
    create: {
      reservationId: reservation.id,
      userId: params.driverId,
      amount: params.totalPrice,
      paymentMethod: PaymentMethod.CARD,
      paymentStatus,
      transactionReference: demoCode(['DEMO-TXN', reservation.id]),
      paidAt: paymentStatus === PaymentStatus.PAID ? new Date() : null,
    },
  });

  await prisma.qrTicket.upsert({
    where: { reservationId: reservation.id },
    update: {
      ticketData: {
        reservationId: reservation.id,
        ticketCode: reservation.ticketCode,
        qrCode: reservation.qrCode,
        demo: true,
      },
      isUsed: params.status === ReservationStatus.ACTIVE || params.status === ReservationStatus.COMPLETED,
    },
    create: {
      reservationId: reservation.id,
      ticketData: {
        reservationId: reservation.id,
        ticketCode: reservation.ticketCode,
        qrCode: reservation.qrCode,
        demo: true,
      },
      isUsed: params.status === ReservationStatus.ACTIVE || params.status === ReservationStatus.COMPLETED,
    },
  });

  return reservation;
}

async function main() {
  console.log('Preparing existing ParkPal data for demo...');

  const driver = await prisma.user.findFirst({
    where: { role: UserRole.DRIVER, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
  if (!driver) throw new Error('No existing active DRIVER found. Demo prep will not create users.');

  const owner = await prisma.user.findFirst({
    where: { role: UserRole.OWNER, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
  if (!owner) throw new Error('No existing active OWNER found. Demo prep will not create users.');

  const admin = await prisma.user.findFirst({
    where: { role: UserRole.ADMIN, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });

  const existingParkings = await prisma.parkingLocation.findMany({
    orderBy: [{ ownerId: 'desc' }, { createdAt: 'asc' }],
  });
  if (existingParkings.length < 3) {
    throw new Error('At least 3 existing parking locations are required. Demo prep will not create parking locations.');
  }

  const ownerParkings = existingParkings.filter(p => p.ownerId === owner.id);
  const selectedParkings = [...ownerParkings];
  for (const parking of existingParkings) {
    if (selectedParkings.length >= 3) break;
    if (!selectedParkings.some(p => p.id === parking.id)) selectedParkings.push(parking);
  }

  const [approvedParking, pendingParking, rejectedParking] = selectedParkings;

  await prisma.parkingLocation.update({
    where: { id: approvedParking.id },
    data: {
      ownerId: owner.id,
      approvalStatus: ApprovalStatus.APPROVED,
      isApproved: true,
      isActive: true,
      rejectionReason: null,
      availableSpots: Math.max(2, Math.min(approvedParking.availableSpots ?? approvedParking.totalSpots, approvedParking.totalSpots - 1)),
      amenities: approvedParking.amenities.length ? approvedParking.amenities : ['Covered', 'Security', '24/7 Access'],
    },
  });
  await prisma.parkingLocation.update({
    where: { id: pendingParking.id },
    data: {
      ownerId: owner.id,
      approvalStatus: ApprovalStatus.PENDING,
      isApproved: false,
      isActive: false,
      rejectionReason: null,
      availableSpots: Math.max(1, Math.min(pendingParking.availableSpots ?? pendingParking.totalSpots, pendingParking.totalSpots)),
    },
  });
  await prisma.parkingLocation.update({
    where: { id: rejectedParking.id },
    data: {
      ownerId: owner.id,
      approvalStatus: ApprovalStatus.REJECTED,
      isApproved: false,
      isActive: false,
      rejectionReason: REJECTION_REASON_KEY,
      availableSpots: Math.max(1, Math.min(rejectedParking.availableSpots ?? rejectedParking.totalSpots, rejectedParking.totalSpots)),
    },
  });

  await Promise.all([
    ensureImages(approvedParking.id),
    ensureImages(pendingParking.id),
    ensureImages(rejectedParking.id),
  ]);

  const now = new Date();
  const price = Math.max(approvedParking.pricePerHour, 1);
  const upcoming = await ensureReservation({
    driverId: driver.id,
    parkingLocationId: approvedParking.id,
    status: ReservationStatus.UPCOMING,
    startTime: addDays(now, 1),
    endTime: addMinutes(addDays(now, 1), 120),
    totalPrice: price * 2,
  });
  const active = await ensureReservation({
    driverId: driver.id,
    parkingLocationId: approvedParking.id,
    status: ReservationStatus.ACTIVE,
    startTime: addMinutes(now, -30),
    endTime: addMinutes(now, 90),
    totalPrice: price * 2,
  });
  const completed = await ensureReservation({
    driverId: driver.id,
    parkingLocationId: approvedParking.id,
    status: ReservationStatus.COMPLETED,
    demoLabel: 'completed-reviewed',
    startTime: addDays(now, -2),
    endTime: addMinutes(addDays(now, -2), 120),
    totalPrice: price * 2,
  });
  const reviewReady = await ensureReservation({
    driverId: driver.id,
    parkingLocationId: approvedParking.id,
    status: ReservationStatus.COMPLETED,
    demoLabel: 'completed-review-ready',
    startTime: addDays(now, -1),
    endTime: addMinutes(addDays(now, -1), 90),
    totalPrice: price * 1.5,
  });
  const cancelled = await ensureReservation({
    driverId: driver.id,
    parkingLocationId: approvedParking.id,
    status: ReservationStatus.CANCELLED,
    startTime: addDays(now, -3),
    endTime: addMinutes(addDays(now, -3), 90),
    totalPrice: price * 1.5,
  });

  await prisma.review.upsert({
    where: { reservationId: completed.id },
    update: {
      userId: driver.id,
      parkingLocationId: approvedParking.id,
      rating: 5,
      comment: 'Clean entrance, easy QR access, and helpful signage.',
    },
    create: {
      reservationId: completed.id,
      userId: driver.id,
      parkingLocationId: approvedParking.id,
      rating: 5,
      comment: 'Clean entrance, easy QR access, and helpful signage.',
    },
  });

  await ensureNotification({
    userId: driver.id,
    type: 'RESERVATION_CONFIRMED',
    title: 'Reservation confirmed',
    body: `Your reservation at ${approvedParking.name} has been confirmed.`,
    isRead: false,
    data: { demoKey: `driver-reservation-confirmed-${upcoming.id}`, reservationId: upcoming.id, parkingName: approvedParking.name },
  });
  await ensureNotification({
    userId: driver.id,
    type: 'PAYMENT_SUCCESSFUL',
    title: 'Payment successful',
    body: `Your payment of EUR ${upcoming.totalPrice.toFixed(2)} was successful.`,
    isRead: true,
    data: { demoKey: `driver-payment-successful-${upcoming.id}`, reservationId: upcoming.id, amount: `EUR ${upcoming.totalPrice.toFixed(2)}` },
  });
  await ensureNotification({
    userId: driver.id,
    type: 'QR_TICKET_READY',
    title: 'Ticket ready',
    body: `Your QR ticket for ${approvedParking.name} is ready to use.`,
    isRead: false,
    data: { demoKey: `driver-ticket-ready-${upcoming.id}`, reservationId: upcoming.id, parkingName: approvedParking.name },
  });
  await ensureNotification({
    userId: driver.id,
    type: 'RESERVATION_CANCELLED',
    title: 'Reservation cancelled',
    body: `Your reservation at ${approvedParking.name} was cancelled.`,
    isRead: true,
    data: { demoKey: `driver-reservation-cancelled-${cancelled.id}`, reservationId: cancelled.id, parkingName: approvedParking.name },
  });

  await ensureNotification({
    userId: owner.id,
    type: 'LISTING_APPROVED',
    title: 'Listing approved',
    body: `Your parking listing "${approvedParking.name}" has been approved and is now visible to drivers.`,
    isRead: false,
    data: { demoKey: `owner-listing-approved-${approvedParking.id}`, parkingLocationId: approvedParking.id, parkingName: approvedParking.name },
  });
  await ensureNotification({
    userId: owner.id,
    type: 'LISTING_REJECTED',
    title: 'Listing rejected',
    body: `Your parking listing was rejected. Reason: ${REJECTION_REASON_TEXT}`,
    isRead: false,
    data: {
      demoKey: `owner-listing-rejected-${rejectedParking.id}`,
      parkingLocationId: rejectedParking.id,
      parkingName: rejectedParking.name,
      reason: REJECTION_REASON_TEXT,
      reasonKey: REJECTION_REASON_KEY,
    },
  });
  await ensureNotification({
    userId: owner.id,
    type: 'NEW_RESERVATION',
    title: 'New reservation',
    body: `A driver reserved a spot at "${approvedParking.name}".`,
    isRead: false,
    data: { demoKey: `owner-new-reservation-${upcoming.id}`, reservationId: upcoming.id, parkingLocationId: approvedParking.id, parkingName: approvedParking.name },
  });
  await ensureNotification({
    userId: owner.id,
    type: 'PAYMENT_RECEIVED',
    title: 'Payment received',
    body: `You received EUR ${active.totalPrice.toFixed(2)} from a reservation at "${approvedParking.name}".`,
    isRead: true,
    data: {
      demoKey: `owner-payment-received-${active.id}`,
      reservationId: active.id,
      parkingLocationId: approvedParking.id,
      parkingName: approvedParking.name,
      amount: `EUR ${active.totalPrice.toFixed(2)}`,
    },
  });
  await ensureNotification({
    userId: owner.id,
    type: 'NEW_REVIEW',
    title: 'New review received',
    body: `A driver left a 5-star review for "${approvedParking.name}".`,
    isRead: false,
    data: {
      demoKey: `owner-new-review-${completed.id}`,
      reservationId: completed.id,
      parkingLocationId: approvedParking.id,
      parkingName: approvedParking.name,
      rating: 5,
    },
  });

  if (admin) {
    await ensureNotification({
      userId: admin.id,
      type: 'LISTING_PENDING',
      title: 'New parking submission',
      body: `"${pendingParking.name}" has been submitted for review and is awaiting approval.`,
      isRead: false,
      data: { demoKey: `admin-listing-pending-${pendingParking.id}`, parkingId: pendingParking.id, parkingName: pendingParking.name },
    });
    await ensureNotification({
      userId: admin.id,
      type: 'USER_REGISTERED',
      title: 'New user registered',
      body: `${driver.fullName} (${driver.email}) has created a new account.`,
      isRead: false,
      data: { demoKey: `admin-user-registered-${driver.id}` },
    });
    await ensureNotification({
      userId: admin.id,
      type: 'DISPUTE_REPORTED',
      title: 'Reservation dispute reported',
      body: `${driver.fullName} reported an issue with a recent reservation at ${approvedParking.name}.`,
      isRead: true,
      data: { demoKey: `admin-dispute-reported-${approvedParking.id}`, parkingName: approvedParking.name },
    });
    const existingAction = await prisma.adminAction.findFirst({
      where: {
        adminId: admin.id,
        action: 'REJECT_PARKING',
        targetType: 'PARKING',
        targetId: rejectedParking.id,
        note: REJECTION_REASON_KEY,
      },
    });
    if (!existingAction) {
      await prisma.adminAction.create({
        data: {
          adminId: admin.id,
          action: 'REJECT_PARKING',
          targetType: 'PARKING',
          targetId: rejectedParking.id,
          note: REJECTION_REASON_KEY,
        },
      });
    }
  }

  console.log('Demo data prepared without creating users or parking locations.');
  console.table({
    driver: driver.email,
    owner: owner.email,
    approvedListing: approvedParking.name,
    pendingListing: pendingParking.name,
    rejectedListing: rejectedParking.name,
    reservations: 'UPCOMING, ACTIVE, COMPLETED, CANCELLED',
    review: '5-star real Review record on completed reservation',
    reviewReadyReservation: reviewReady.ticketCode,
  });
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
