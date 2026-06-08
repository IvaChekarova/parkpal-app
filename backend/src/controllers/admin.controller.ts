import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';
import { AuthRequest } from '../middleware/auth.middleware';
import { createNotification } from './notification.controller';

const REJECTION_REASON_FALLBACKS: Record<string, string> = {
  rejectReasonImages: 'Images do not clearly show the parking space.',
  rejectReasonAddress: 'Address could not be verified.',
  rejectReasonDuplicate: 'Duplicate listing.',
  rejectReasonMissingInfo: 'Missing required information.',
};

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true, fullName: true, email: true, role: true, status: true,
        profileImageUrl: true, createdAt: true,
        _count: { select: { reservations: true, parkings: true } },
        reservations: { select: { status: true } },
        parkings: { select: { approvalStatus: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(users.map(u => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      status: u.status,
      profileImageUrl: u.profileImageUrl,
      createdAt: u.createdAt,
      _count: u._count,
      stats: {
        totalReservations: u._count.reservations,
        completedReservations: u.reservations.filter(r => r.status === 'COMPLETED').length,
        cancelledReservations: u.reservations.filter(r => r.status === 'CANCELLED').length,
        totalListings: u._count.parkings,
        approvedListings: u.parkings.filter(p => p.approvalStatus === 'APPROVED').length,
        pendingListings: u.parkings.filter(p => p.approvalStatus === 'PENDING').length,
        rejectedListings: u.parkings.filter(p => p.approvalStatus === 'REJECTED').length,
      },
    })));
  } catch (error) {
    throw new AppError('Failed to get users', 500);
  }
};

export const updateUserStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
      return res.status(400).json({ message: 'Invalid user status' });
    }
    if (id === req.user!.id && status === 'SUSPENDED') {
      return res.status(400).json({ message: 'Admin cannot suspend themselves' });
    }

    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.role === 'ADMIN' && status === 'SUSPENDED') {
      const activeAdmins = await prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
      if (activeAdmins <= 1) {
        return res.status(400).json({ message: 'Cannot suspend the last remaining admin' });
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, fullName: true, email: true, role: true, status: true, profileImageUrl: true, createdAt: true },
    });

    return res.json(updated);
  } catch (error) {
    throw new AppError('Failed to update user status', 500);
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
      data: { isApproved: true, isActive: true, approvalStatus: 'APPROVED', rejectionReason: null },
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
    const submittedReason = req.body.rejectionReason?.trim();
    const submittedReasonKey = req.body.rejectionReasonKey?.trim();
    const rejectionReasonKey = REJECTION_REASON_FALLBACKS[submittedReasonKey] ? submittedReasonKey : undefined;
    const rejectionReason = rejectionReasonKey || submittedReason;
    const notificationReason = rejectionReasonKey ? REJECTION_REASON_FALLBACKS[rejectionReasonKey] : submittedReason;
    if (!rejectionReason) {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    const parking = await prisma.parkingLocation.update({
      where: { id },
      data: { isApproved: false, isActive: false, approvalStatus: 'REJECTED', rejectionReason },
    });
    await prisma.adminAction.create({
      data: { adminId: req.user!.id, action: 'REJECT_PARKING', targetType: 'PARKING', targetId: id, note: rejectionReason },
    });

    if (parking.ownerId) {
      createNotification({
        userId: parking.ownerId,
        parkingName: parking.name,
        reason: notificationReason,
        reasonKey: rejectionReasonKey,
        title: 'Listing rejected',
        body: `Your parking listing was rejected. Reason: ${notificationReason}`,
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
