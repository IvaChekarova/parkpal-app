import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';
import { AuthRequest } from '../middleware/auth.middleware';
import { createNotification } from './notification.controller';

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true, fullName: true, email: true, role: true,
        profileImageUrl: true, createdAt: true,
        _count: { select: { reservations: true, parkings: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(users);
  } catch (error) {
    throw new AppError('Failed to get users', 500);
  }
};

export const getParkingsAdmin = async (req: AuthRequest, res: Response) => {
  try {
    const parkings = await prisma.parkingLocation.findMany({
      include: {
        owner: { select: { fullName: true, email: true } },
        images: { select: { imageUrl: true, isPrimary: true }, orderBy: { isPrimary: 'desc' } },
        _count: { select: { reservations: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(parkings);
  } catch (error) {
    throw new AppError('Failed to get parkings', 500);
  }
};

export const approveParking = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const parking = await prisma.parkingLocation.update({
      where: { id },
      data: { isApproved: true, isActive: true, approvalStatus: 'APPROVED' },
    });
    await prisma.adminAction.create({
      data: { adminId: req.user!.id, action: 'APPROVE_PARKING', targetType: 'PARKING', targetId: id },
    });

    if (parking.ownerId) {
      createNotification({
        userId: parking.ownerId,
        parkingName: parking.name,
        title: 'Listing approved',
        body: `Your parking listing "${parking.name}" has been approved and is now visible to drivers.`,
        type: 'LISTING_APPROVED',
      });
    }

    return res.json(parking);
  } catch (error) {
    throw new AppError('Failed to approve parking', 500);
  }
};

export const rejectParking = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { note } = req.body;
    const parking = await prisma.parkingLocation.update({
      where: { id },
      data: { isApproved: false, isActive: false, approvalStatus: 'REJECTED' },
    });
    await prisma.adminAction.create({
      data: { adminId: req.user!.id, action: 'REJECT_PARKING', targetType: 'PARKING', targetId: id, note },
    });

    if (parking.ownerId) {
      const reason = note?.trim() || undefined;
      createNotification({
        userId: parking.ownerId,
        parkingName: parking.name,
        title: 'Listing rejected',
        body: reason
          ? `Your parking listing "${parking.name}" was rejected. Reason: ${reason}`
          : `Your parking listing "${parking.name}" was rejected.`,
        type: 'LISTING_REJECTED',
      });
    }

    return res.json({ message: 'Parking rejected' });
  } catch (error) {
    throw new AppError('Failed to reject parking', 500);
  }
};

export const getAdminStats = async (req: AuthRequest, res: Response) => {
  try {
    const [totalUsers, totalParkings, totalReservations, pendingParkings, payments] = await Promise.all([
      prisma.user.count(),
      prisma.parkingLocation.count(),
      prisma.reservation.count(),
      prisma.parkingLocation.count({ where: { approvalStatus: 'PENDING' } }),
      prisma.payment.findMany({ where: { paymentStatus: 'PAID' }, select: { amount: true } }),
    ]);
    const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0);
    return res.json({ totalUsers, totalParkings, totalReservations, pendingParkings, totalRevenue: Math.round(totalRevenue * 100) / 100 });
  } catch (error) {
    throw new AppError('Failed to get stats', 500);
  }
};
