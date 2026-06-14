import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../utils/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { createNotification } from './notification.controller';

const PARKING_LOCATION_SELECT = {
  name: true, address: true, city: true,
  latitude: true, longitude: true, pricePerHour: true,
};

function generateTicketCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function generateTransactionRef(): string {
  return `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
}

export const createReservation = async (req: AuthRequest, res: Response) => {
  try {
    const { parkingLocationId, reservationType, startTime, endTime, cardBrand, cardLast4 } = req.body;
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (user?.status === 'SUSPENDED') {
      return res.status(403).json({ message: 'Your account is suspended. Please contact support.' });
    }

    if (!parkingLocationId || !reservationType || !startTime || !endTime) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    const now = new Date();

    if (start < now) return res.status(400).json({ message: 'Cannot create reservation in the past' });
    if (end <= start) return res.status(400).json({ message: 'End time must be after start time' });

    const durationMinutes = Math.round((end.getTime() - start.getTime()) / 60000);

    if (reservationType === 'ONE_TIME') {
      if (durationMinutes < 30) {
        return res.status(400).json({ message: 'Reservation must be at least 30 minutes' });
      }
      if (durationMinutes > 360) {
        return res.status(400).json({ message: 'One-time reservations cannot exceed 6 hours' });
      }
      // Bookings can be made at most 5 days in advance
      const maxAdvance = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
      if (start > maxAdvance) {
        return res.status(400).json({ message: 'Bookings can be made at most 5 days in advance' });
      }
    }

    if (reservationType === 'LONG_TERM') {
      if (durationMinutes < 1440) {
        return res.status(400).json({ message: 'Long-term reservation must be at least 1 day' });
      }
      if (durationMinutes > 43200) {
        return res.status(400).json({ message: 'Long-term reservations cannot exceed 30 days' });
      }
    }

    const parking = await prisma.parkingLocation.findUnique({
      where: { id: parkingLocationId },
      select: {
        isActive: true, isApproved: true, parkingType: true,
        totalSpots: true, pricePerHour: true, ownerId: true,
        name: true, address: true, city: true, latitude: true, longitude: true,
      },
    });
    if (!parking) return res.status(404).json({ message: 'Parking not found' });
    if (!parking.isActive || !parking.isApproved) {
      return res.status(400).json({ message: 'Parking is not available' });
    }
    if (reservationType === 'LONG_TERM' && parking.parkingType !== 'PRIVATE') {
      return res.status(400).json({ message: 'Long-term parking is available only for private parking' });
    }

    const conflicts = await prisma.reservation.count({
      where: {
        parkingLocationId,
        status: { in: ['PENDING', 'UPCOMING', 'ACTIVE'] },
        OR: [{ startTime: { lt: end }, endTime: { gt: start } }],
      },
    });
    if (conflicts >= parking.totalSpots) {
      return res.status(409).json({ message: 'No spots available for this time period' });
    }

    const userConflict = await prisma.reservation.count({
      where: {
        userId, reservationType,
        status: { in: ['PENDING', 'UPCOMING', 'ACTIVE'] },
        OR: [{ startTime: { lt: end }, endTime: { gt: start } }],
      },
    });
    if (userConflict > 0) {
      return res.status(409).json({ message: 'You already have an overlapping reservation' });
    }

    // ONE_TIME: charge per started hour (ceil). LONG_TERM: days × dailyPrice.
    let totalPrice: number;
    let chargedHours: number | null = null;
    if (reservationType === 'LONG_TERM') {
      const days = Math.round(durationMinutes / (24 * 60));
      totalPrice = days * parking.pricePerHour * 8;
    } else {
      chargedHours = Math.ceil(durationMinutes / 60);
      totalPrice = chargedHours * parking.pricePerHour;
    }

    const ticketCode = generateTicketCode();
    const reservationId = uuidv4();
    const pName = parking.name;

    const qrPayload = {
      reservationId,
      parkingId: parkingLocationId,
      userId,
      reservationType,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      ticketCode,
    };

    // Long-term bookings on someone else's private parking require owner approval.
    // These are created as PENDING with no payment — the card is charged only
    // once the owner approves (see approveReservation in owner.controller).
    const requiresApproval =
      reservationType === 'LONG_TERM' && !!parking.ownerId && parking.ownerId !== userId;

    if (requiresApproval) {
      if (!cardBrand || !cardLast4 || !/^\d{4}$/.test(String(cardLast4))) {
        return res.status(400).json({ message: 'A valid payment card is required for long-term requests' });
      }

      const reservation = await prisma.reservation.create({
        data: {
          id: reservationId,
          userId,
          parkingLocationId,
          reservationType: reservationType as any,
          startTime: start,
          endTime: end,
          durationMinutes,
          chargedHours,
          totalPrice,
          status: 'PENDING',
          qrCode: reservationId,
          ticketCode,
          // Payment intent — records which card will be charged on approval,
          // but no money is taken yet (paymentStatus PENDING, paidAt null).
          payment: {
            create: {
              userId,
              amount: totalPrice,
              currency: 'EUR',
              paymentMethod: 'CARD',
              paymentStatus: 'PENDING',
              transactionReference: generateTransactionRef(),
              cardBrand: cardBrand ?? null,
              cardLast4: cardLast4 ?? null,
            },
          },
          qrTicket: { create: { ticketData: qrPayload } },
        },
        include: {
          parkingLocation: { select: PARKING_LOCATION_SELECT },
          payment: true,
          qrTicket: true,
        },
      });

      const dateStr = start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      // Driver: request received
      createNotification({
        userId, reservationId, parkingName: pName,
        title: 'Reservation requested',
        body: `Your long-term request for ${pName} is awaiting owner approval.`,
        type: 'RESERVATION_PENDING',
      });
      // Owner: approval needed
      createNotification({
        userId: parking.ownerId!, reservationId, parkingName: pName,
        amount: `€${totalPrice.toFixed(2)}`,
        title: 'Approval needed',
        body: `A driver requested a long-term spot at "${pName}" from ${dateStr}. Review and approve.`,
        type: 'RESERVATION_APPROVAL_NEEDED',
      });

      return res.status(201).json(reservation);
    }

    // Standard flow — immediate payment & confirmation
    const reservation = await prisma.reservation.create({
      data: {
        id: reservationId,
        userId,
        parkingLocationId,
        reservationType: reservationType as any,
        startTime: start,
        endTime: end,
        durationMinutes,
        chargedHours,
        totalPrice,
        status: 'UPCOMING',
        qrCode: reservationId,
        ticketCode,
        payment: {
          create: {
            userId,
            amount: totalPrice,
            currency: 'EUR',
            paymentMethod: 'CARD',
            paymentStatus: 'PAID',
            transactionReference: generateTransactionRef(),
            cardBrand: cardBrand ?? null,
            cardLast4: cardLast4 ?? null,
            paidAt: new Date(),
          },
        },
        qrTicket: {
          create: { ticketData: qrPayload },
        },
      },
      include: {
        parkingLocation: { select: PARKING_LOCATION_SELECT },
        payment: true,
        qrTicket: true,
      },
    });

    // Fire-and-forget notifications — driver
    const rid = reservation.id;
    createNotification({ userId, reservationId: rid, parkingName: pName, title: 'Reservation confirmed', body: `Your reservation at ${pName} has been confirmed.`, type: 'RESERVATION_CONFIRMED' });
    createNotification({ userId, reservationId: rid, amount: `€${totalPrice.toFixed(2)}`, title: 'Payment successful', body: `Your payment of €${totalPrice.toFixed(2)} was successful.`, type: 'PAYMENT_SUCCESSFUL' });
    createNotification({ userId, reservationId: rid, parkingName: pName, title: 'Ticket ready', body: `Your QR ticket for ${pName} is ready to use.`, type: 'QR_TICKET_READY' });

    // Fire-and-forget notifications — owner (only for parkings with an owner who is not the driver)
    if (parking.ownerId && parking.ownerId !== userId) {
      const dateStr = start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      createNotification({
        userId: parking.ownerId, reservationId: rid, parkingName: pName,
        title: 'New reservation',
        body: `A driver reserved a spot at "${pName}" on ${dateStr}.`,
        type: 'NEW_RESERVATION',
      });
      createNotification({
        userId: parking.ownerId, reservationId: rid, parkingName: pName,
        amount: `€${totalPrice.toFixed(2)}`,
        title: 'Payment received',
        body: `You received €${totalPrice.toFixed(2)} from a reservation at "${pName}".`,
        type: 'PAYMENT_RECEIVED',
      });
    }

    return res.status(201).json(reservation);
  } catch (error: any) {
    console.error('createReservation error:', error?.message || error);
    return res.status(500).json({ message: error?.message || 'Failed to create reservation' });
  }
};

export const getUserReservations = async (req: AuthRequest, res: Response) => {
  try {
    // Lazily complete any UPCOMING reservations whose end time has passed.
    // This avoids needing a background scheduler for MVP.
    await prisma.reservation.updateMany({
      where: {
        userId: req.user!.id,
        status: 'UPCOMING',
        endTime: { lt: new Date() },
      },
      data: { status: 'COMPLETED' },
    });

    const reservations = await prisma.reservation.findMany({
      where: { userId: req.user!.id },
      include: {
        parkingLocation: {
          select: { ...PARKING_LOCATION_SELECT, images: { take: 1, select: { imageUrl: true } } },
        },
        payment: true,
        qrTicket: true,
        review: { select: { id: true, rating: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(reservations);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to get reservations' });
  }
};

export const getReservationById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: {
        parkingLocation: {
          select: { ...PARKING_LOCATION_SELECT, images: { take: 1, select: { imageUrl: true } } },
        },
        payment: true,
        qrTicket: true,
      },
    });
    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    return res.json(reservation);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to get reservation' });
  }
};

export const cancelReservation = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { payment: true, parkingLocation: { select: { name: true, ownerId: true } } },
    });

    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.userId !== req.user!.id) return res.status(403).json({ message: 'Forbidden' });

    if (reservation.status === 'ACTIVE') {
      return res.status(400).json({ message: 'This reservation is already active.' });
    }
    if (reservation.status === 'COMPLETED') {
      return res.status(400).json({ message: 'This reservation has already been completed.' });
    }
    if (reservation.status === 'CANCELLED') {
      return res.status(400).json({ message: 'This reservation is already cancelled.' });
    }

    // PENDING (awaiting owner approval) — no payment taken yet, cancel freely.
    if (reservation.status === 'PENDING') {
      await prisma.$transaction([
        prisma.reservation.update({ where: { id }, data: { status: 'CANCELLED' } }),
        prisma.payment.updateMany({
          where: { reservationId: id, paymentStatus: 'PENDING' },
          data: { paymentStatus: 'FAILED' },
        }),
      ]);
      if (reservation.parkingLocation.ownerId && reservation.parkingLocation.ownerId !== reservation.userId) {
        createNotification({
          userId: reservation.parkingLocation.ownerId,
          reservationId: id,
          parkingName: reservation.parkingLocation.name,
          title: 'Request withdrawn',
          body: `A driver withdrew their long-term request for "${reservation.parkingLocation.name}".`,
          type: 'OWNER_RESERVATION_CANCELLED',
        });
      }
      return res.json({ message: 'Reservation cancelled successfully' });
    }

    const minutesUntilStart = (new Date(reservation.startTime).getTime() - Date.now()) / 60000;
    const minNotice = reservation.reservationType === 'LONG_TERM' ? 1440 : 30;

    if (minutesUntilStart < minNotice) {
      return res.status(400).json({
        message: reservation.reservationType === 'LONG_TERM'
          ? 'Long-term reservation can no longer be cancelled.'
          : 'Cancellation period has expired.',
      });
    }

    await prisma.$transaction([
      prisma.reservation.update({ where: { id }, data: { status: 'CANCELLED' } }),
      ...(reservation.payment
        ? [prisma.payment.update({ where: { reservationId: id }, data: { paymentStatus: 'REFUNDED' } })]
        : []),
    ]);

    // Driver notification
    createNotification({
      userId: reservation.userId,
      reservationId: id,
      parkingName: reservation.parkingLocation.name,
      title: 'Reservation cancelled',
      body: `Your reservation at ${reservation.parkingLocation.name} was cancelled.`,
      type: 'RESERVATION_CANCELLED',
    });

    // Owner notification
    if (reservation.parkingLocation.ownerId && reservation.parkingLocation.ownerId !== reservation.userId) {
      createNotification({
        userId: reservation.parkingLocation.ownerId,
        reservationId: id,
        parkingName: reservation.parkingLocation.name,
        title: 'Reservation cancelled',
        body: `A driver cancelled a reservation at "${reservation.parkingLocation.name}".`,
        type: 'OWNER_RESERVATION_CANCELLED',
      });
    }

    return res.json({ message: 'Reservation cancelled successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to cancel reservation' });
  }
};

export const validateEntry = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { parkingLocation: { select: { name: true } } },
    });
    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.status !== 'UPCOMING') {
      return res.status(400).json({ message: 'Invalid reservation status for entry' });
    }

    const now = new Date();
    const start = new Date(reservation.startTime);
    const earliest = new Date(start.getTime() - 15 * 60 * 1000);
    const latest   = new Date(start.getTime() + 30 * 60 * 1000);

    if (now < earliest || now > latest) {
      return res.status(400).json({ message: 'Entry window has expired.' });
    }

    const updated = await prisma.reservation.update({
      where: { id },
      data: { status: 'ACTIVE', entryTime: now },
    });

    createNotification({
      userId: reservation.userId,
      reservationId: id,
      parkingName: reservation.parkingLocation.name,
      title: 'Entry registered',
      body: `Welcome to ${reservation.parkingLocation.name}. Your parking session is now active.`,
      type: 'VEHICLE_ENTERED',
    });

    return res.json({ message: 'Entry validated. Gate opening.', reservation: updated });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to validate entry' });
  }
};

export const validateExit = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { parkingLocation: { select: { name: true } } },
    });
    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.status !== 'ACTIVE') {
      return res.status(400).json({ message: 'Reservation is not currently active' });
    }

    const now = new Date();
    const end = new Date(reservation.endTime);
    const grace = new Date(end.getTime() + 15 * 60 * 1000);

    if (now > grace) {
      return res.status(400).json({ message: 'Reservation has expired.' });
    }

    const updated = await prisma.reservation.update({
      where: { id },
      data: { status: 'COMPLETED', exitTime: now },
    });

    createNotification({
      userId: reservation.userId,
      reservationId: id,
      title: 'Exit registered',
      body: 'Thank you for using ParkPal.',
      type: 'VEHICLE_EXITED',
    });

    return res.json({ message: 'Exit validated. Gate opening.', reservation: updated });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to validate exit' });
  }
};
