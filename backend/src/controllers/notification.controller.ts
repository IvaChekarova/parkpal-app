import { Response } from 'express';
import prisma from '../utils/prisma';
import { AuthRequest } from '../middleware/auth.middleware';

// ── createNotification ────────────────────────────────────────────────────────
// Call from other controllers after key events. Non-critical — failures
// are logged but never bubble up to callers.
// reservationId is stored inside the data JSON so no schema migration is needed.
// deduplicate: true → skips creation if same userId + type + reservationId exists.
export async function createNotification(params: {
  userId: string;
  reservationId?: string;
  parkingLocationId?: string;
  title: string;
  body: string;
  type: string;
  parkingName?: string;
  rating?: number;
  amount?: string;
  reason?: string;
  reasonKey?: string;
  deduplicate?: boolean;
}): Promise<void> {
  try {
    const { userId, reservationId, parkingLocationId, title, body, type, parkingName, rating, amount, reason, reasonKey, deduplicate } = params;

    if (deduplicate && reservationId) {
      const exists = await prisma.notification.count({
        where: {
          userId,
          type,
          data: { path: ['reservationId'], equals: reservationId },
        },
      });
      if (exists > 0) return;
    }

    const data: Record<string, string | number> = {};
    if (reservationId)     data.reservationId     = reservationId;
    if (parkingLocationId) data.parkingLocationId = parkingLocationId;
    if (parkingName)       data.parkingName       = parkingName;
    if (rating)            data.rating            = rating;
    if (amount)            data.amount            = amount;
    if (reason)            data.reason            = reason;
    if (reasonKey)         data.reasonKey         = reasonKey;

    await prisma.notification.create({
      data: {
        userId,
        title,
        body,
        type,
        data: Object.keys(data).length > 0 ? data : undefined,
      },
    });
  } catch (e) {
    console.error('Failed to create notification:', e);
  }
}

// ── Time-based notification check ─────────────────────────────────────────────
// Called on every GET /notifications for the user.
// Checks UPCOMING reservations and creates time-gate notifications once each.
async function checkReservationNotifications(userId: string): Promise<void> {
  try {
    const now = new Date();
    const m = (minutes: number) => minutes * 60 * 1000;

    const upcoming = await prisma.reservation.findMany({
      where: { userId, status: 'UPCOMING' },
      include: { parkingLocation: { select: { name: true } } },
    });

    for (const r of upcoming) {
      const start = r.startTime;
      const pName = r.parkingLocation.name;
      const rid   = r.id;

      const windowOpen  = new Date(start.getTime() - m(15)); // entry window opens
      const windowClose = new Date(start.getTime() + m(15)); // entry window closes / expired
      const expiringAt  = new Date(start.getTime() + m(5));  // 10 min before window closes

      // "Starts in 30 minutes" — only while reservation hasn't started yet
      if (now >= new Date(start.getTime() - m(30)) && now < start) {
        await createNotification({
          userId, reservationId: rid, parkingName: pName,
          title: 'Reservation starts soon',
          body: `Your reservation at ${pName} starts in 30 minutes.`,
          type: 'RESERVATION_STARTS_SOON',
          deduplicate: true,
        });
      }

      // "Entry window open" — only while entry is actually allowed
      if (now >= windowOpen && now < windowClose) {
        await createNotification({
          userId, reservationId: rid, parkingName: pName,
          title: 'Entry window open',
          body: `You can now enter ${pName} using your QR ticket.`,
          type: 'ENTRY_WINDOW_OPEN',
          deduplicate: true,
        });
      }

      // "Entry window expiring" — only in the last 10 min of the entry window
      if (now >= expiringAt && now < windowClose) {
        await createNotification({
          userId, reservationId: rid, parkingName: pName,
          title: 'Entry window expiring',
          body: `Your entry window for ${pName} will expire in 10 minutes.`,
          type: 'ENTRY_WINDOW_EXPIRING',
          deduplicate: true,
        });
      }

      // "Reservation expired" — after entry window has closed
      if (now >= windowClose) {
        await createNotification({
          userId, reservationId: rid, parkingName: pName,
          title: 'Reservation expired',
          body: `Your reservation at ${pName} was not activated on time.`,
          type: 'RESERVATION_EXPIRED',
          deduplicate: true,
        });
      }
    }
  } catch (e) {
    console.error('checkReservationNotifications error:', e);
  }
}

// ── Route handlers ────────────────────────────────────────────────────────────

export const getNotifications = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    // Run time-based check before returning — creates any due notifications
    await checkReservationNotifications(userId);

    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(notifications);
  } catch {
    return res.status(500).json({ message: 'Failed to fetch notifications' });
  }
};

export const markRead = async (req: AuthRequest, res: Response) => {
  try {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.id },
      data: { isRead: true },
    });
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: 'Failed to mark as read' });
  }
};

export const markAllRead = async (req: AuthRequest, res: Response) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: 'Failed to mark all as read' });
  }
};

// Soft-dismiss: keeps the record so deduplication still prevents re-creation.
// Sets dismissed:true inside the data JSON and marks as read.
export const deleteNotification = async (req: AuthRequest, res: Response) => {
  try {
    const notification = await prisma.notification.findFirst({
      where: { id: req.params.id, userId: req.user!.id },
    });
    if (!notification) return res.status(404).json({ message: 'Not found' });

    const current = (notification.data as Record<string, any>) ?? {};
    await prisma.notification.update({
      where: { id: req.params.id },
      data: { isRead: true, data: { ...current, dismissed: true } },
    });
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: 'Failed to dismiss notification' });
  }
};

// Called by frontend when simulated payment fails (backend never sees failed payments)
export const paymentFailed = async (req: AuthRequest, res: Response) => {
  try {
    await createNotification({
      userId: req.user!.id,
      title: 'Payment failed',
      body: 'Your payment could not be completed. Please try another card.',
      type: 'PAYMENT_FAILED',
    });
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ message: 'Failed to create payment-failed notification' });
  }
};
