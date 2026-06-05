import { Response } from 'express';
import prisma from '../utils/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { createNotification } from './notification.controller';

export const createReview = async (req: AuthRequest, res: Response) => {
  try {
    const { reservationId, rating, comment } = req.body;
    const userId = req.user!.id;

    if (!reservationId || !rating) {
      return res.status(400).json({ message: 'Reservation ID and rating are required.' });
    }
    if (rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5.' });
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: {
        review: true,
        parkingLocation: { select: { id: true, name: true, ownerId: true } },
      },
    });

    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    if (reservation.userId !== userId) return res.status(403).json({ message: 'Forbidden.' });
    if (reservation.status !== 'COMPLETED') {
      return res.status(400).json({ message: 'You can only review completed reservations.' });
    }
    if (reservation.review) {
      return res.status(409).json({ message: 'This reservation has already been reviewed.' });
    }

    const review = await prisma.review.create({
      data: {
        userId,
        parkingLocationId: reservation.parkingLocationId,
        reservationId,
        rating,
        comment: comment?.trim() || null,
      },
    });

    const parking = reservation.parkingLocation;
    if (parking.ownerId && parking.ownerId !== userId) {
      createNotification({
        userId: parking.ownerId,
        reservationId,
        parkingLocationId: parking.id,
        parkingName: parking.name,
        rating,
        title: 'New review received',
        body: `A driver left a ${rating}-star review for "${parking.name}".`,
        type: 'NEW_REVIEW',
        deduplicate: true,
      });
    }

    return res.status(201).json(review);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to create review.' });
  }
};

export const getParkingReviews = async (req: AuthRequest, res: Response) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { parkingLocationId: req.params.id },
      include: { user: { select: { fullName: true, profileImageUrl: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return res.json(reviews);
  } catch {
    return res.status(500).json({ message: 'Failed to get reviews.' });
  }
};

export const getOwnerReviews = async (req: AuthRequest, res: Response) => {
  try {
    const parkings = await prisma.parkingLocation.findMany({
      where: { ownerId: req.user!.id },
      select: { id: true },
    });
    const ids = parkings.map(p => p.id);

    const reviews = await prisma.review.findMany({
      where: { parkingLocationId: { in: ids } },
      include: {
        user: { select: { fullName: true, profileImageUrl: true } },
        parkingLocation: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(reviews);
  } catch {
    return res.status(500).json({ message: 'Failed to get reviews.' });
  }
};
