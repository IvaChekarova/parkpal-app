import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import {
  getNotifications, markRead, markAllRead, deleteNotification, paymentFailed,
} from '../controllers/notification.controller';

const router = Router();
router.use(authenticate);

router.get('/', getNotifications);
router.post('/payment-failed', paymentFailed);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markRead);
router.delete('/:id', deleteNotification);

export default router;
