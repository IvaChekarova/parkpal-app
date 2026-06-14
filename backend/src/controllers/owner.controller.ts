import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';
import { AuthRequest } from '../middleware/auth.middleware';
import { createNotification } from './notification.controller';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeStr(s: string): string {
  return s.toLowerCase().trim().replace(/\s+/g, ' ');
}

export const createParking = async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { status: true } });
    if (user?.status === 'SUSPENDED') {
      return res.status(403).json({ message: 'Your account is suspended. Please contact support.' });
    }

    const {
      name, description, address, city, latitude, longitude,
      pricePerHour, totalSpots, opensAt, closesAt, amenities, parkingType,
    } = req.body;

    if (!name || !address || !city || !latitude || !longitude || !pricePerHour || !totalSpots) {
      return res.status(400).json({ message: 'Required fields missing' });
    }

    const { images } = req.body;

    // Duplicate detection — check all non-rejected listings
    const existing = await prisma.parkingLocation.findMany({
      where: { approvalStatus: { not: 'REJECTED' } },
      select: { latitude: true, longitude: true, address: true, city: true },
    });

    const normAddr = normalizeStr(address);
    const normCity = normalizeStr(city);
    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);

    for (const p of existing) {
      if (normalizeStr(p.address) === normAddr && normalizeStr(p.city) === normCity) {
        return res.status(409).json({ message: 'A parking listing with this address already exists.' });
      }
      if (haversineMeters(lat, lon, p.latitude, p.longitude) < 50) {
        return res.status(409).json({ message: 'A nearby parking listing already exists. Please check the location.' });
      }
    }

    const parking = await prisma.parkingLocation.create({
      data: {
        ownerId: req.user!.id,
        name, description, address, city,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        parkingType: (parkingType || 'PRIVATE') as any,
        pricePerHour: parseFloat(pricePerHour),
        totalSpots: parseInt(totalSpots),
        opensAt: opensAt || '00:00',
        closesAt: closesAt || '23:59',
        amenities: amenities || [],
        isActive: false,
        isApproved: false,
        approvalStatus: 'PENDING',
      },
    });

    // Save images
    if (images && Array.isArray(images) && images.length > 0) {
      await prisma.parkingImage.createMany({
        data: images.map((url: string, idx: number) => ({
          parkingLocationId: parking.id,
          imageUrl: url,
          isPrimary: idx === 0,
        })),
      });
    }

    // Create individual spots
    const spots = Array.from({ length: parseInt(totalSpots) }, (_, i) => ({
      parkingLocationId: parking.id,
      spotNumber: `A${(i + 1).toString().padStart(2, '0')}`,
    }));
    await prisma.parkingSpot.createMany({ data: spots });

    createNotification({
      userId: req.user!.id,
      parkingName: parking.name,
      title: 'Listing submitted',
      body: 'Your parking listing has been submitted for review.',
      type: 'LISTING_SUBMITTED',
    });

    return res.status(201).json(parking);
  } catch (error) {
    throw new AppError('Failed to create parking', 500);
  }
};

export const getOwnerParkings = async (req: AuthRequest, res: Response) => {
  try {
    const parkings = await prisma.parkingLocation.findMany({
      where: { ownerId: req.user!.id },
      include: {
        images: { select: { imageUrl: true, isPrimary: true } },
        _count: { select: { reservations: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(parkings);
  } catch (error) {
    throw new AppError('Failed to get parkings', 500);
  }
};

export const updateParking = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const parking = await prisma.parkingLocation.findUnique({ where: { id } });
    if (!parking) return res.status(404).json({ message: 'Parking not found' });
    if (parking.ownerId !== req.user!.id) return res.status(403).json({ message: 'Forbidden' });

    const { images, ...rest } = req.body;

    const updated = await prisma.parkingLocation.update({
      where: { id },
      data: rest,
    });

    // Replace images if provided
    if (images && Array.isArray(images)) {
      await prisma.parkingImage.deleteMany({ where: { parkingLocationId: id } });
      if (images.length > 0) {
        await prisma.parkingImage.createMany({
          data: images.map((url: string, idx: number) => ({
            parkingLocationId: id,
            imageUrl: url,
            isPrimary: idx === 0,
          })),
        });
      }
    }

    return res.json(updated);
  } catch (error) {
    throw new AppError('Failed to update parking', 500);
  }
};

export const toggleParkingActive = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const parking = await prisma.parkingLocation.findUnique({ where: { id } });
    if (!parking) return res.status(404).json({ message: 'Parking not found' });
    if (parking.ownerId !== req.user!.id) return res.status(403).json({ message: 'Forbidden' });
    if (!parking.isApproved) return res.status(400).json({ message: 'Parking must be approved first' });

    const updated = await prisma.parkingLocation.update({
      where: { id },
      data: { isActive: !parking.isActive },
    });
    return res.json(updated);
  } catch (error) {
    throw new AppError('Failed to toggle parking', 500);
  }
};

export const getOwnerReservations = async (req: AuthRequest, res: Response) => {
  try {
    const parkings = await prisma.parkingLocation.findMany({
      where: { ownerId: req.user!.id },
      select: { id: true },
    });
    const parkingIds = parkings.map(p => p.id);

    const reservations = await prisma.reservation.findMany({
      where: { parkingLocationId: { in: parkingIds } },
      include: {
        user: { select: { fullName: true, email: true, profileImageUrl: true } },
        parkingLocation: { select: { name: true, address: true } },
        payment: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(reservations);
  } catch (error) {
    throw new AppError('Failed to get reservations', 500);
  }
};

// Owner approves a PENDING long-term reservation — charges the card now.
export const approveReservation = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { parkingLocation: { select: { name: true, ownerId: true } }, payment: true },
    });

    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.parkingLocation.ownerId !== req.user!.id && req.user!.role !== 'ADMIN') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (reservation.status !== 'PENDING') {
      return res.status(400).json({ message: 'This reservation is no longer awaiting approval.' });
    }

    const transactionReference = `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Charge now (simulated) and confirm. The card was chosen at request time and
    // stored on the PENDING payment intent — flip it to PAID. Fall back to creating
    // one if an older pending reservation has no payment record.
    await prisma.$transaction([
      prisma.reservation.update({ where: { id }, data: { status: 'UPCOMING' } }),
      reservation.payment
        ? prisma.payment.update({
            where: { reservationId: id },
            data: { paymentStatus: 'PAID', paidAt: new Date() },
          })
        : prisma.payment.create({
            data: {
              reservationId: id,
              userId: reservation.userId,
              amount: reservation.totalPrice,
              currency: 'EUR',
              paymentMethod: 'CARD',
              paymentStatus: 'PAID',
              transactionReference,
              paidAt: new Date(),
            },
          }),
    ]);

    const pName = reservation.parkingLocation.name;
    createNotification({ userId: reservation.userId, reservationId: id, parkingName: pName, title: 'Reservation approved', body: `Your long-term reservation at ${pName} was approved and confirmed.`, type: 'RESERVATION_CONFIRMED' });
    createNotification({ userId: reservation.userId, reservationId: id, amount: `€${reservation.totalPrice.toFixed(2)}`, title: 'Payment successful', body: `Your payment of €${reservation.totalPrice.toFixed(2)} was successful.`, type: 'PAYMENT_SUCCESSFUL' });
    createNotification({ userId: reservation.userId, reservationId: id, parkingName: pName, title: 'Ticket ready', body: `Your QR ticket for ${pName} is ready to use.`, type: 'QR_TICKET_READY' });
    createNotification({
      userId: reservation.parkingLocation.ownerId!,
      reservationId: id,
      parkingName: pName,
      amount: `€${reservation.totalPrice.toFixed(2)}`,
      title: 'Payment received',
      body: `You received €${reservation.totalPrice.toFixed(2)} from a reservation at "${pName}".`,
      type: 'PAYMENT_RECEIVED',
    });

    return res.json({ message: 'Reservation approved' });
  } catch (error) {
    throw new AppError('Failed to approve reservation', 500);
  }
};

// Owner rejects a PENDING long-term reservation — no charge was made.
export const rejectReservation = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { parkingLocation: { select: { name: true, ownerId: true } } },
    });

    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.parkingLocation.ownerId !== req.user!.id && req.user!.role !== 'ADMIN') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (reservation.status !== 'PENDING') {
      return res.status(400).json({ message: 'This reservation is no longer awaiting approval.' });
    }

    // Cancel and void the pending payment intent (no money was taken)
    await prisma.$transaction([
      prisma.reservation.update({ where: { id }, data: { status: 'CANCELLED' } }),
      prisma.payment.updateMany({ where: { reservationId: id, paymentStatus: 'PENDING' }, data: { paymentStatus: 'FAILED' } }),
    ]);

    const pName = reservation.parkingLocation.name;
    createNotification({
      userId: reservation.userId, reservationId: id, parkingName: pName,
      title: 'Reservation declined',
      body: `Your long-term request for ${pName} was declined by the owner. You were not charged.`,
      type: 'RESERVATION_REJECTED',
    });

    return res.json({ message: 'Reservation rejected' });
  } catch (error) {
    throw new AppError('Failed to reject reservation', 500);
  }
};

export const getOwnerStats = async (req: AuthRequest, res: Response) => {
  try {
    const parkings = await prisma.parkingLocation.findMany({
      where: { ownerId: req.user!.id },
      select: { id: true, isActive: true, isApproved: true, approvalStatus: true },
    });
    const parkingIds = parkings.map(p => p.id);

    const [totalReservations, completedPayments, reviews] = await Promise.all([
      prisma.reservation.count({
        where: { parkingLocationId: { in: parkingIds }, status: { not: 'CANCELLED' } },
      }),
      prisma.payment.findMany({
        where: { reservation: { parkingLocationId: { in: parkingIds } }, paymentStatus: 'PAID' },
        select: { amount: true },
      }),
      prisma.review.findMany({
        where: { parkingLocationId: { in: parkingIds } },
        select: { rating: true },
      }),
    ]);

    const totalEarnings = completedPayments.reduce((sum, p) => sum + p.amount, 0);
    const avgRating = reviews.length > 0
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
      : null;

    return res.json({
      totalListings:   parkings.length,
      activeListings:  parkings.filter(p => p.isApproved && p.isActive).length,
      pendingListings: parkings.filter(p => p.approvalStatus === 'PENDING').length,
      totalReservations,
      totalEarnings:   Math.round(totalEarnings * 100) / 100,
      avgRating,
    });
  } catch (error) {
    throw new AppError('Failed to get stats', 500);
  }
};
