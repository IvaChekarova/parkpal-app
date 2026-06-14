import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';
import { iotState, handleIotEvent, sendToArduino } from '../services/arduino.service';

// ── Existing gate simulation (QR ticket app flow) ─────────────────────────────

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

    if (now < new Date(start.getTime() - windowMs)) return res.status(400).json({ message: 'Too early for entry' });
    if (now > new Date(reservation.endTime)) return res.status(400).json({ message: 'Reservation has expired' });

    await prisma.reservation.update({ where: { id: reservationId }, data: { status: 'ACTIVE', entryTime: now } });

    return res.json({ success: true, message: 'Entry validated. Gate opening.', parking: reservation.parkingLocation.name, entryTime: now });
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
    await prisma.reservation.update({ where: { id: reservationId }, data: { status: 'COMPLETED', exitTime } });

    return res.json({ success: true, message: 'Exit validated. Gate opening.', parking: reservation.parkingLocation.name, exitTime });
  } catch (error) {
    throw new AppError('Exit simulation failed', 500);
  }
};

export const simulateAvailability = async (req: Request, res: Response) => {
  try {
    const { parkingId } = req.body;
    const parking = await prisma.parkingLocation.findUnique({
      where: { id: parkingId },
      include: { _count: { select: { reservations: { where: { status: { in: ['UPCOMING', 'ACTIVE'] } } } } } },
    });

    if (!parking) return res.status(404).json({ message: 'Parking not found' });
    const available = parking.totalSpots - parking._count.reservations;
    return res.json({ parkingId, totalSpots: parking.totalSpots, occupied: parking._count.reservations, available });
  } catch (error) {
    throw new AppError('Availability check failed', 500);
  }
};

// ── Arduino spot-count helpers (legacy simulation buttons) ────────────────────

export const getParkingStatus = (_req: Request, res: Response) => {
  return res.json({
    totalSpots:     iotState.totalSpots,
    availableSpots: iotState.availableSpots,
    occupiedSpots:  iotState.totalSpots - iotState.availableSpots,
    lastEvent:      iotState.lastEvent,
    updatedAt:      iotState.updatedAt,
  });
};

export const arduinoSimulateEntry = async (_req: Request, res: Response) => {
  await handleIotEvent('ENTRY');
  return res.json({ ok: true, message: 'ENTRY simulated', availableSpots: iotState.availableSpots, totalSpots: iotState.totalSpots });
};

export const arduinoSimulateExit = async (_req: Request, res: Response) => {
  await handleIotEvent('EXIT');
  return res.json({ ok: true, message: 'EXIT simulated', availableSpots: iotState.availableSpots, totalSpots: iotState.totalSpots });
};

// ── NEW: Full hardware gate flow ───────────────────────────────────────────────

// GET /iot/status — full Arduino + gate state for monitoring
export const getIotStatus = (_req: Request, res: Response) => {
  return res.json({
    serialConnected:      iotState.serialConnected,
    totalSpots:           iotState.totalSpots,
    availableSpots:       iotState.availableSpots,
    occupiedSpots:        iotState.totalSpots - iotState.availableSpots,
    lastEvent:            iotState.lastEvent,
    updatedAt:            iotState.updatedAt,
    vehicleWaitingEntry:  iotState.vehicleWaitingEntry,
    vehicleWaitingExit:   iotState.vehicleWaitingExit,
  });
};

// GET /iot/verify-ticket/:ticketCode
// Called when a user scans their QR code with a phone.
// Opens the entry gate only if BOTH ticket is valid AND a vehicle is waiting.
export const verifyTicket = async (req: Request, res: Response) => {
  try {
    const { ticketCode } = req.params;
    console.log(`[IoT] QR scanned — ticketCode: ${ticketCode}`);

    const reservation = await prisma.reservation.findFirst({
      where: { ticketCode },
      include: {
        parkingLocation: { select: { id: true, name: true } },
        qrTicket:        true,
      },
    });

    if (!reservation) {
      console.log('[IoT] Ticket not found');
      return res.status(404).json({ success: false, message: 'Invalid ticket — not found' });
    }

    // Status check
    if (reservation.status !== 'UPCOMING' && reservation.status !== 'ACTIVE') {
      console.log(`[IoT] Ticket rejected — reservation status: ${reservation.status}`);
      return res.status(400).json({ success: false, message: `Reservation is already ${reservation.status.toLowerCase()}` });
    }

    // Already used for entry
    if (reservation.qrTicket?.isUsed && reservation.status === 'ACTIVE') {
      console.log('[IoT] Ticket already used for entry');
      return res.status(400).json({ success: false, message: 'This ticket has already been used for entry' });
    }

    // Time window: allow 30 minutes before start, reject after end
    const now = new Date();
    const windowStart = new Date(reservation.startTime.getTime() - 30 * 60 * 1000);
    if (now < windowStart) {
      const minsUntil = Math.ceil((reservation.startTime.getTime() - now.getTime()) / 60000) - 30;
      return res.status(400).json({ success: false, message: `Too early. Entry window opens in ${minsUntil} min` });
    }
    if (now > reservation.endTime) {
      return res.status(400).json({ success: false, message: 'Reservation has expired' });
    }

    console.log(`[IoT] Ticket valid — parking: ${reservation.parkingLocation.name}`);

    // Vehicle must be at the gate
    if (!iotState.vehicleWaitingEntry) {
      console.log('[IoT] Ticket valid but no vehicle at entry sensor');
      return res.status(400).json({
        success: false,
        message: 'No vehicle detected at the entry gate. Please pull up to the sensor first, then scan.',
      });
    }

    // ── Open the gate ────────────────────────────────────────────────────────
    console.log('[IoT] Opening entry gate');
    sendToArduino('OPEN_ENTRY');
    iotState.vehicleWaitingEntry = false;

    // Mark ticket as used
    if (reservation.qrTicket) {
      await prisma.qrTicket.update({ where: { reservationId: reservation.id }, data: { isUsed: true } });
    }

    // Activate reservation
    await prisma.reservation.update({
      where: { id: reservation.id },
      data:  { status: 'ACTIVE', entryTime: now },
    });

    // Decrement available spots
    await handleIotEvent('ENTRY');
    console.log('[IoT] Available spots updated');

    return res.json({
      success:   true,
      message:   'Gate opening — welcome!',
      parking:   reservation.parkingLocation.name,
      entryTime: now,
    });
  } catch (error) {
    throw new AppError('Ticket verification failed', 500);
  }
};

// POST /iot/simulate-valid-ticket
// Finds the first valid upcoming reservation and runs the full entry flow.
// Useful for testing when a phone or QR scanner is not available.
export const simulateValidTicket = async (_req: Request, res: Response) => {
  try {
    const now = new Date();
    const reservation = await prisma.reservation.findFirst({
      where: {
        status:    { in: ['UPCOMING', 'ACTIVE'] },
        startTime: { lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
      },
      include: { parkingLocation: { select: { id: true, name: true } }, qrTicket: true },
      orderBy:  { startTime: 'asc' },
    });

    if (!reservation) {
      return res.status(404).json({ success: false, message: 'No valid upcoming reservation found' });
    }

    console.log(`[IoT] Simulation: using ticket ${reservation.ticketCode} at ${reservation.parkingLocation.name}`);

    // Force waiting flag for simulation
    iotState.vehicleWaitingEntry = true;
    sendToArduino('OPEN_ENTRY');
    iotState.vehicleWaitingEntry = false;

    if (reservation.qrTicket) {
      await prisma.qrTicket.update({ where: { reservationId: reservation.id }, data: { isUsed: true } });
    }
    await prisma.reservation.update({ where: { id: reservation.id }, data: { status: 'ACTIVE', entryTime: now } });
    await handleIotEvent('ENTRY');

    console.log('[IoT] Simulation complete — entry gate opened, spots updated');

    return res.json({
      success:    true,
      message:    'Simulation complete. Entry gate opened.',
      ticketCode: reservation.ticketCode,
      parking:    reservation.parkingLocation.name,
      verifyUrl:  `/iot/verify-ticket/${reservation.ticketCode}`,
    });
  } catch (error) {
    throw new AppError('Simulation failed', 500);
  }
};

// POST /iot/open-entry — manually open entry gate (no ticket check)
export const openEntryManual = async (_req: Request, res: Response) => {
  try {
    console.log('[IoT] Manual entry gate open');
    sendToArduino('OPEN_ENTRY');
    await handleIotEvent('ENTRY');
    return res.json({ success: true, message: 'Entry gate opened manually', availableSpots: iotState.availableSpots });
  } catch (error) {
    throw new AppError('Manual entry failed', 500);
  }
};

// POST /iot/open-exit — manually open exit gate (no ticket check)
export const openExitManual = async (_req: Request, res: Response) => {
  try {
    console.log('[IoT] Manual exit gate open');
    sendToArduino('OPEN_EXIT');
    await handleIotEvent('EXIT');
    return res.json({ success: true, message: 'Exit gate opened manually', availableSpots: iotState.availableSpots });
  } catch (error) {
    throw new AppError('Manual exit failed', 500);
  }
};
