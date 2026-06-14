import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import parkingRoutes from './routes/parking.routes';
import reservationRoutes from './routes/reservation.routes';
import paymentRoutes from './routes/payment.routes';
import ownerRoutes from './routes/owner.routes';
import adminRoutes from './routes/admin.routes';
import iotRoutes from './routes/iot.routes';
import notificationRoutes from './routes/notification.routes';
import reviewRoutes from './routes/review.routes';
import { errorHandler } from './middleware/error.middleware';
import { initArduinoService } from './services/arduino.service';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization'] }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static files for uploads
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Routes
app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/parkings', parkingRoutes);
app.use('/reservations', reservationRoutes);
app.use('/payments', paymentRoutes);
app.use('/owner', ownerRoutes);
app.use('/admin', adminRoutes);
app.use('/iot', iotRoutes);
app.use('/api/iot', iotRoutes);
app.use('/notifications', notificationRoutes);
app.use('/reviews', reviewRoutes);

// Health check
app.get('/health', (_, res) => res.json({ status: 'ok', service: 'ParkPal API', version: '1.0.0' }));

// Error handling
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 ParkPal API running on port ${PORT}`);
  console.log(`📍 Environment: ${process.env.NODE_ENV}`);
  initArduinoService(); // non-blocking — safe if Arduino is not connected
});

export default app;
