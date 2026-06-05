import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import prisma from '../utils/prisma';
const router = Router();
router.use(authenticate);
router.patch('/me', async (req: any, res) => {
  const allowed = ['fullName', 'phoneNumber'];
  const data = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  const user = await prisma.user.update({ where: { id: req.user.id }, data, select: { id: true, fullName: true, email: true, role: true, profileImageUrl: true, phoneNumber: true } });
  res.json(user);
});
router.post('/me/profile-image', async (req: any, res) => {
  const { imageUrl } = req.body;
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { profileImageUrl: imageUrl }, select: { id: true, profileImageUrl: true } });
  res.json(user);
});
export default router;
