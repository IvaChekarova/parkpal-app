import { Router } from 'express';
import { openGate, simulateEntry, simulateExit, simulateAvailability } from '../controllers/iot.controller';
const router = Router();
router.post('/gate/open', openGate);
router.post('/entry', simulateEntry);
router.post('/exit', simulateExit);
router.post('/simulate-availability', simulateAvailability);
export default router;
