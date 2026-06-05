import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';

const PARKING_SELECT = {
  id: true, name: true, description: true, address: true, city: true,
  latitude: true, longitude: true, parkingType: true, pricePerHour: true,
  totalSpots: true, availableSpots: true, isActive: true, isApproved: true,
  opensAt: true, closesAt: true, amenities: true, createdAt: true,
  owner: { select: { id: true, fullName: true, profileImageUrl: true } },
  images: { select: { id: true, imageUrl: true, isPrimary: true }, orderBy: { isPrimary: 'desc' as const } },
  _count: { select: { reservations: true, reviews: true } },
  reviews: { select: { rating: true } },
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getAvailableSpots(parking: any, reservations: any[]): number {
  const now = new Date();
  const activeCount = reservations.filter(r =>
    r.parkingLocationId === parking.id &&
    (r.status === 'UPCOMING' || r.status === 'ACTIVE') &&
    new Date(r.startTime) <= now &&
    new Date(r.endTime) >= now
  ).length;
  const base = parking.availableSpots ?? parking.totalSpots;
  return Math.max(0, base - activeCount);
}

function getAvailabilityStatus(available: number): 'FULL' | 'LIMITED' | 'AVAILABLE' {
  if (available === 0) return 'FULL';
  if (available <= 5) return 'LIMITED';
  return 'AVAILABLE';
}

function calcAverageRating(reviews: { rating: number }[]): number | null {
  if (!reviews.length) return null;
  return Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10;
}

function formatParking(p: any, reservations: any[], distanceKm?: number) {
  const availableSpots = getAvailableSpots(p, reservations);
  const result: any = {
    ...p,
    availableSpots,
    availabilityStatus: getAvailabilityStatus(availableSpots),
    averageRating: calcAverageRating(p.reviews),
  };
  if (distanceKm !== undefined) result.distanceKm = Math.round(distanceKm * 10) / 10;
  return result;
}

export const getParkings = async (req: Request, res: Response) => {
  try {
    const parkings = await prisma.parkingLocation.findMany({
      where: { isActive: true, isApproved: true },
      select: PARKING_SELECT,
    });

    const activeReservations = await prisma.reservation.findMany({
      where: { status: { in: ['UPCOMING', 'ACTIVE'] } },
      select: { parkingLocationId: true, startTime: true, endTime: true, status: true },
    });

    return res.json(parkings.map(p => formatParking(p, activeReservations)));
  } catch (error) {
    throw new AppError('Failed to get parkings', 500);
  }
};

export const getNearbyParkings = async (req: Request, res: Response) => {
  try {
    const { lat, lng } = req.query;
    if (!lat || !lng) return res.status(400).json({ message: 'lat and lng are required' });

    const userLat = parseFloat(lat as string);
    const userLng = parseFloat(lng as string);

    const parkings = await prisma.parkingLocation.findMany({
      where: { isActive: true, isApproved: true },
      select: PARKING_SELECT,
    });

    const activeReservations = await prisma.reservation.findMany({
      where: { status: { in: ['UPCOMING', 'ACTIVE'] } },
      select: { parkingLocationId: true, startTime: true, endTime: true, status: true },
    });

    const result = parkings.map(p =>
      formatParking(p, activeReservations, haversineKm(userLat, userLng, p.latitude, p.longitude))
    );

    result.sort((a, b) => a.distanceKm - b.distanceKm);

    return res.json(result);
  } catch (error) {
    throw new AppError('Failed to get nearby parkings', 500);
  }
};

export const searchParkings = async (req: Request, res: Response) => {
  try {
    const { query, type, reservationType, startTime, endTime, lat, lng } = req.query;

    const where: any = { isActive: true, isApproved: true };

    if (type && type !== 'ALL') where.parkingType = type;
    if (reservationType === 'LONG_TERM') where.parkingType = 'PRIVATE';

    if (query) {
      where.OR = [
        { name: { contains: query as string, mode: 'insensitive' } },
        { city: { contains: query as string, mode: 'insensitive' } },
        { address: { contains: query as string, mode: 'insensitive' } },
      ];
    }

    const parkings = await prisma.parkingLocation.findMany({ where, select: PARKING_SELECT });

    let filtered = parkings;
    if (startTime && endTime) {
      const start = new Date(startTime as string);
      const end = new Date(endTime as string);

      const conflictingReservations = await prisma.reservation.findMany({
        where: {
          status: { in: ['UPCOMING', 'ACTIVE'] },
          OR: [{ startTime: { lte: end }, endTime: { gte: start } }],
        },
        select: { parkingLocationId: true },
      });

      const conflictCounts = conflictingReservations.reduce((acc: Record<string, number>, r) => {
        acc[r.parkingLocationId] = (acc[r.parkingLocationId] || 0) + 1;
        return acc;
      }, {});

      filtered = parkings.filter(p => {
        const base = (p as any).availableSpots ?? p.totalSpots;
        return base - (conflictCounts[p.id] || 0) > 0;
      });
    }

    const activeReservations = await prisma.reservation.findMany({
      where: { status: { in: ['UPCOMING', 'ACTIVE'] } },
      select: { parkingLocationId: true, startTime: true, endTime: true, status: true },
    });

    let result = filtered.map(p => {
      const distKm = (lat && lng)
        ? haversineKm(parseFloat(lat as string), parseFloat(lng as string), p.latitude, p.longitude)
        : undefined;
      return formatParking(p, activeReservations, distKm);
    });

    if (lat && lng) result.sort((a, b) => a.distanceKm - b.distanceKm);

    return res.json(result);
  } catch (error) {
    throw new AppError('Search failed', 500);
  }
};

export const getParkingById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const parking = await prisma.parkingLocation.findUnique({
      where: { id },
      select: {
        ...PARKING_SELECT,
        spots: { select: { id: true, spotNumber: true, status: true, isAvailable: true } },
      },
    });

    if (!parking) return res.status(404).json({ message: 'Parking not found' });

    const activeReservations = await prisma.reservation.findMany({
      where: { parkingLocationId: id, status: { in: ['UPCOMING', 'ACTIVE'] } },
      select: { parkingLocationId: true, startTime: true, endTime: true, status: true },
    });

    return res.json(formatParking(parking, activeReservations));
  } catch (error) {
    throw new AppError('Failed to get parking', 500);
  }
};

export const searchSuggestions = async (req: Request, res: Response) => {
  try {
    const { q } = req.query;
    if (!q || (q as string).length < 2) return res.json({ suggestions: [] });

    const parkings = await prisma.parkingLocation.findMany({
      where: {
        isActive: true, isApproved: true,
        OR: [
          { name: { contains: q as string, mode: 'insensitive' } },
          { city: { contains: q as string, mode: 'insensitive' } },
          { address: { contains: q as string, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, address: true, city: true },
      take: 6,
    });

    return res.json({ suggestions: parkings });
  } catch (error) {
    throw new AppError('Suggestions failed', 500);
  }
};
