import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import prisma from '../utils/prisma';
const router = Router();
router.use(authenticate);
router.get('/me', async (req: any, res) => {
  const payments = await prisma.payment.findMany({ where: { userId: req.user.id }, include: { reservation: { select: { ticketCode: true, parkingLocation: { select: { name: true } } } } }, orderBy: { createdAt: 'desc' } });
  res.json(payments);
});
export default router;
