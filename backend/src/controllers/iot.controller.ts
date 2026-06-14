import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { AppError } from '../middleware/error.middleware';
import { AuthRequest } from '../middleware/auth.middleware';
import { iotState, handleIotEvent, sendToArduino, sendToArduinoRequired } from '../services/arduino.service';

const openingEntryReservations = new Set<string>();
const openingExitReservations = new Set<string>();

async function findTicketReservation(ticketCode: string) {
  return prisma.reservation.findFirst({
    where: {
      OR: [{ ticketCode }, { qrCode: ticketCode }],
    },
    include: {
      parkingLocation: {
        select: { id: true, name: true, totalSpots: true, availableSpots: true },
      },
      qrTicket: true,
    },
  });
}

function entryWindowError(reservation: { startTime: Date; endTime: Date }, now: Date): string | null {
  const windowStart = new Date(reservation.startTime.getTime() - 15 * 60 * 1000);
  const windowEnd = new Date(reservation.startTime.getTime() + 30 * 60 * 1000);

  if (now < windowStart) {
    const minutes = Math.ceil((windowStart.getTime() - now.getTime()) / 60_000);
    return `Too early. Entry window opens in ${minutes} minute${minutes === 1 ? '' : 's'}`;
  }
  if (now > reservation.endTime || now > windowEnd) {
    return 'The entry window has expired';
  }
  return null;
}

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
    vehicleWaitingEntrySince: iotState.vehicleWaitingEntrySince,
    vehicleWaitingExit:   iotState.vehicleWaitingExit,
    vehicleWaitingExitSince: iotState.vehicleWaitingExitSince,
  });
};

// POST /iot/open-entry-gate
// The app explicitly requests entry after Arduino has reported ENTRY_WAITING.
export const openEntryGate = async (req: AuthRequest, res: Response) => {
  const ticketCode = String(req.body.ticketCode ?? '').trim();
  console.log(`[IoT] Open gate requested — ticketCode: ${ticketCode || '(missing)'}`);

  if (!ticketCode) {
    return res.status(400).json({ success: false, message: 'Ticket code is required' });
  }

  try {
    const reservation = await findTicketReservation(ticketCode);
    if (!reservation) {
      console.log('[IoT] Ticket validation failed — ticket not found');
      return res.status(404).json({ success: false, message: 'Invalid ticket code' });
    }

    if (reservation.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      console.log('[IoT] Ticket validation failed — ticket belongs to another user');
      return res.status(403).json({ success: false, message: 'This ticket does not belong to your account' });
    }
    if (iotState.parkingId && reservation.parkingLocation.id !== iotState.parkingId) {
      console.log('[IoT] Ticket validation failed — ticket is for a different parking gate');
      return res.status(400).json({ success: false, message: 'This ticket is for a different parking location' });
    }

    if (reservation.status === 'CANCELLED' || reservation.status === 'COMPLETED') {
      console.log(`[IoT] Ticket validation failed — reservation is ${reservation.status}`);
      return res.status(400).json({ success: false, message: `Reservation is ${reservation.status.toLowerCase()}` });
    }
    if (reservation.status === 'PENDING') {
      return res.status(400).json({ success: false, message: 'Reservation is still awaiting owner approval' });
    }
    if (reservation.status !== 'UPCOMING') {
      return res.status(400).json({ success: false, message: 'This ticket has already been used for entry' });
    }
    if (reservation.entryTime || reservation.qrTicket?.isUsed) {
      console.log('[IoT] Ticket validation failed — entry already used');
      return res.status(400).json({ success: false, message: 'This ticket has already been used for entry' });
    }
    console.log('[IoT] Ticket validated');

    const now = new Date();
    const timeError = entryWindowError(reservation, now);
    if (timeError) {
      console.log(`[IoT] Entry time invalid — ${timeError}`);
      return res.status(400).json({ success: false, message: timeError });
    }
    console.log('[IoT] Entry time valid');

    if (!iotState.vehicleWaitingEntry) {
      console.log('[IoT] Gate blocked — no vehicle waiting at entry');
      return res.status(400).json({
        success: false,
        message: 'No vehicle detected at the entry gate for 4 continuous seconds',
      });
    }
    if (!iotState.serialConnected) {
      return res.status(503).json({ success: false, message: 'Arduino is not connected to the backend' });
    }
    if (openingEntryReservations.has(reservation.id)) {
      return res.status(409).json({ success: false, message: 'Gate opening is already in progress' });
    }

    openingEntryReservations.add(reservation.id);
    try {
      console.log('[IoT] Sending OPEN_ENTRY to Arduino');
      await sendToArduinoRequired('OPEN_ENTRY', 'ENTRY_GATE_OPENED');

      const availableSpots = Math.max(
        0,
        (reservation.parkingLocation.availableSpots ?? reservation.parkingLocation.totalSpots) - 1,
      );

      await prisma.$transaction([
        prisma.reservation.update({
          where: { id: reservation.id },
          data: { status: 'ACTIVE', entryTime: now },
        }),
        prisma.qrTicket.updateMany({
          where: { reservationId: reservation.id },
          data: { isUsed: true },
        }),
        prisma.parkingLocation.update({
          where: { id: reservation.parkingLocation.id },
          data: { availableSpots },
        }),
      ]);

      iotState.vehicleWaitingEntry = false;
      iotState.vehicleWaitingEntrySince = null;
      if (iotState.parkingId === reservation.parkingLocation.id) {
        iotState.availableSpots = availableSpots;
        iotState.lastEvent = 'ENTRY';
        iotState.updatedAt = now;
      }

      console.log('[IoT] Gate opened successfully');
      return res.json({
        success: true,
        message: 'Entry gate opened successfully',
        reservationId: reservation.id,
        parking: reservation.parkingLocation.name,
        entryTime: now,
        availableSpots,
      });
    } finally {
      openingEntryReservations.delete(reservation.id);
    }
  } catch (error: any) {
    console.error(`[IoT] Open entry gate failed: ${error.message}`);
    return res.status(500).json({ success: false, message: error.message || 'Failed to open entry gate' });
  }
};

// POST /iot/open-exit-gate
// The app explicitly requests exit after Arduino has reported EXIT_WAITING.
export const openExitGate = async (req: AuthRequest, res: Response) => {
  const ticketCode = String(req.body.ticketCode ?? '').trim();
  console.log(`[IoT] Open exit gate requested — ticketCode: ${ticketCode || '(missing)'}`);

  if (!ticketCode) {
    return res.status(400).json({ success: false, message: 'Ticket code is required' });
  }

  try {
    const reservation = await findTicketReservation(ticketCode);
    if (!reservation) {
      return res.status(404).json({ success: false, message: 'Invalid ticket code' });
    }
    if (reservation.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'This ticket does not belong to your account' });
    }
    if (iotState.parkingId && reservation.parkingLocation.id !== iotState.parkingId) {
      return res.status(400).json({ success: false, message: 'This ticket is for a different parking location' });
    }
    if (reservation.status !== 'ACTIVE' || !reservation.entryTime || reservation.exitTime) {
      return res.status(400).json({
        success: false,
        message: reservation.status === 'COMPLETED'
          ? 'This ticket has already been used for exit'
          : 'Reservation is not currently active',
      });
    }
    console.log('[IoT] Active reservation validated for exit');

    if (!iotState.vehicleWaitingExit) {
      console.log('[IoT] Exit blocked — no vehicle waiting at exit');
      return res.status(400).json({
        success: false,
        message: 'No vehicle detected at the exit gate for 4 continuous seconds',
      });
    }
    if (!iotState.serialConnected) {
      return res.status(503).json({ success: false, message: 'Arduino is not connected to the backend' });
    }
    if (openingExitReservations.has(reservation.id)) {
      return res.status(409).json({ success: false, message: 'Exit gate opening is already in progress' });
    }

    openingExitReservations.add(reservation.id);
    try {
      console.log('[IoT] Sending OPEN_EXIT to Arduino');
      await sendToArduinoRequired('OPEN_EXIT', 'EXIT_GATE_OPENED');

      const now = new Date();
      const availableSpots = Math.min(
        reservation.parkingLocation.totalSpots,
        (reservation.parkingLocation.availableSpots ?? 0) + 1,
      );

      await prisma.$transaction([
        prisma.reservation.update({
          where: { id: reservation.id },
          data: { status: 'COMPLETED', exitTime: now },
        }),
        prisma.parkingLocation.update({
          where: { id: reservation.parkingLocation.id },
          data: { availableSpots },
        }),
      ]);

      iotState.vehicleWaitingExit = false;
      iotState.vehicleWaitingExitSince = null;
      if (iotState.parkingId === reservation.parkingLocation.id) {
        iotState.availableSpots = availableSpots;
        iotState.lastEvent = 'EXIT';
        iotState.updatedAt = now;
      }

      console.log('[IoT] Exit gate opened successfully');
      return res.json({
        success: true,
        message: 'Exit gate opened successfully',
        reservationId: reservation.id,
        parking: reservation.parkingLocation.name,
        exitTime: now,
        availableSpots,
      });
    } finally {
      openingExitReservations.delete(reservation.id);
    }
  } catch (error: any) {
    console.error(`[IoT] Open exit gate failed: ${error.message}`);
    return res.status(500).json({ success: false, message: error.message || 'Failed to open exit gate' });
  }
};

// GET /iot/verify-ticket/:ticketCode
// Legacy validation endpoint. It no longer opens hardware; opening requires the
// authenticated POST /iot/open-entry-gate action.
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

    return res.json({
      success:   true,
      message:   'Ticket is valid. Use the Open Gate button when the vehicle is at the sensor.',
      parking:   reservation.parkingLocation.name,
      vehicleWaitingEntry: iotState.vehicleWaitingEntry,
    });
  } catch (error) {
    throw new AppError('Ticket verification failed', 500);
  }
};

// POST /iot/simulate-valid-ticket
// Finds the first valid upcoming reservation and runs the full entry flow.
// Useful for testing when a phone or QR scanner is not available.
export const simulateValidTicket = async (_req: Request, res: Response) => {
  return res.status(410).json({
    success: false,
    message: 'Entry simulation is disabled. Use POST /api/iot/open-entry-gate with a valid ticket.',
  });
};

// Legacy manual entry is intentionally disabled so OPEN_ENTRY can only be sent
// through the fully validated openEntryGate endpoint.
export const openEntryManual = async (_req: Request, res: Response) => {
  return res.status(410).json({
    success: false,
    message: 'Manual entry is disabled. Use POST /api/iot/open-entry-gate with a valid ticket.',
  });
};

// Legacy manual exit is disabled so OPEN_EXIT requires an active reservation.
export const openExitManual = async (_req: Request, res: Response) => {
  return res.status(410).json({
    success: false,
    message: 'Manual exit is disabled. Use POST /api/iot/open-exit-gate with an active ticket.',
  });
};
