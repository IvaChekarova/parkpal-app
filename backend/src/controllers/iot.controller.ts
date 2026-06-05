import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';

// Simulates hardware IoT actions for MVP demo
// In production, these would communicate with Raspberry Pi Pico W / ESP32

export const openGate = async (req: Request, res: Response) => {
  try {
    const { parkingId, direction } = req.body;
    console.log(`[IoT] Gate open signal sent to parking ${parkingId}, direction: ${direction}`);
    return res.json({ success: true, message: `Gate ${direction} opening`, parkingId, timestamp: new Date() });
  } catch (error) {
    throw new AppError('Gate control failed', 500);
  }
};

export const simulateEntry = async (req: Request, res: Response) => {
  try {
    const { reservationId, ticketCode } = req.body;
    const reservation = await prisma.reservation.findFirst({
      where: { id: reservationId, ticketCode },
      include: { parkingLocation: { select: { name: true } } },
    });

    if (!reservation) return res.status(404).json({ message: 'Invalid ticket' });
    if (reservation.status !== 'UPCOMING') return res.status(400).json({ message: 'Invalid reservation status' });

    const now = new Date();
    const start = new Date(reservation.startTime);
    const windowMs = 15 * 60 * 1000;

    if (now < new Date(start.getTime() - windowMs)) {
      return res.status(400).json({ message: 'Too early for entry' });
    }
    if (now > new Date(reservation.endTime)) {
      return res.status(400).json({ message: 'Reservation has expired' });
    }

    await prisma.reservation.update({
      where: { id: reservationId },
      data: { status: 'ACTIVE', entryTime: now },
    });

    return res.json({
      success: true,
      message: 'Entry validated. Gate opening.',
      parking: reservation.parkingLocation.name,
      entryTime: now,
    });
  } catch (error) {
    throw new AppError('Entry simulation failed', 500);
  }
};

export const simulateExit = async (req: Request, res: Response) => {
  try {
    const { reservationId } = req.body;
    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { parkingLocation: { select: { name: true } } },
    });

    if (!reservation) return res.status(404).json({ message: 'Reservation not found' });
    if (reservation.status !== 'ACTIVE') return res.status(400).json({ message: 'No active session' });

    const exitTime = new Date();
    await prisma.reservation.update({
      where: { id: reservationId },
      data: { status: 'COMPLETED', exitTime },
    });

    return res.json({
      success: true,
      message: 'Exit validated. Gate opening.',
      parking: reservation.parkingLocation.name,
      exitTime,
    });
  } catch (error) {
    throw new AppError('Exit simulation failed', 500);
  }
};

export const simulateAvailability = async (req: Request, res: Response) => {
  try {
    const { parkingId } = req.body;
    const parking = await prisma.parkingLocation.findUnique({
      where: { id: parkingId },
      include: {
        _count: {
          select: {
            reservations: { where: { status: { in: ['UPCOMING', 'ACTIVE'] } } },
          },
        },
      },
    });

    if (!parking) return res.status(404).json({ message: 'Parking not found' });
    const available = parking.totalSpots - parking._count.reservations;

    return res.json({ parkingId, totalSpots: parking.totalSpots, occupied: parking._count.reservations, available });
  } catch (error) {
    throw new AppError('Availability check failed', 500);
  }
};
