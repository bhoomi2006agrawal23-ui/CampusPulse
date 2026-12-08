import { Router, Request, Response } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import healthRoutes from './health.routes.js';
import eventRoutes from './event.routes.js';
import registrationRoutes from './registration.routes.js';
import schedulesRoutes from './schedules.routes.js';
import volunteerRoutes from './volunteer.routes.js';
import judgeRoutes from './judge.routes.js';
import resultRoutes from './result.routes.js';
import certificateRoutes from './certificate.routes.js';
import announcementRoutes from './announcement.routes.js';
import notificationRoutes from './notification.routes.js';
import reportRoutes from './report.routes.js';
import auditRoutes from './audit.routes.js';
import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { Venue } from '../models/Venue.js';
import { isDbConnected } from '../config/db.js';
import { SEED_CATEGORIES, SEED_VENUES } from '../services/seed.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireOrganizerOrAdmin } from '../middleware/rbac.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { createVenueSchema } from '../validators/venue.validator.js';
import { escapeRegExp } from '../utils/regex.js';

const router = Router();

// Core Phase 2, Phase 3, Phase 4 & Phase 5 Routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/health', healthRoutes);
router.use('/events', eventRoutes);
router.use('/registrations', registrationRoutes);
router.use('/schedules', schedulesRoutes);
router.use('/volunteers', volunteerRoutes);
router.use('/judges', judgeRoutes);
router.use('/results', resultRoutes);
router.use('/certificates', certificateRoutes);
router.use('/announcements', announcementRoutes);
router.use('/notifications', notificationRoutes);
router.use('/reports', reportRoutes);
router.use('/audit-logs', auditRoutes);

// Public Category Directory
router.get('/categories', async (_req: Request, res: Response) => {
  if (isDbConnected()) {
    const categories = await Category.find({ isActive: true });
    sendSuccess(res, { categories });
  } else {
    sendSuccess(res, { categories: SEED_CATEGORIES });
  }
});

// Public Venue Directory (with optional collegeName filter)
router.get('/venues', async (req: Request, res: Response) => {
  const rawCollegeName = typeof req.query.collegeName === 'string' ? req.query.collegeName.trim().slice(0, 150) : '';
  if (isDbConnected()) {
    const query: Record<string, unknown> = { isActive: true };
    if (rawCollegeName) {
      query.collegeName = { $regex: new RegExp(`^${escapeRegExp(rawCollegeName)}$`, 'i') };
    }
    const venues = await Venue.find(query);
    sendSuccess(res, { venues });
  } else {
    let venues = SEED_VENUES as any[];
    if (rawCollegeName) {
      const normalized = rawCollegeName.toLowerCase();
      venues = venues.filter(
        (v) => (v.collegeName || 'CampusPulse Institute of Technology').toLowerCase() === normalized
      );
    }
    sendSuccess(res, { venues });
  }
});

// Add New Venue endpoint (Protected: Organizer or Admin only)
router.post(
  '/venues',
  authenticate,
  requireOrganizerOrAdmin,
  validateBody(createVenueSchema),
  async (req: Request, res: Response) => {
    try {
      const { name, collegeName, building, capacity, amenities, contactPerson } = req.body;

      if (isDbConnected()) {
        const newVenue = await Venue.create({
          name,
          collegeName,
          building,
          capacity,
          amenities: amenities || [],
          contactPerson,
          isActive: true,
        });
        sendSuccess(res, { venue: newVenue }, 201, 'Venue created successfully');
      } else {
        const id = new mongoose.Types.ObjectId().toString();
        const newVenue = {
          _id: id,
          id,
          name,
          collegeName,
          building,
          capacity,
          amenities: amenities || [],
          contactPerson,
          isActive: true,
        };
        SEED_VENUES.push(newVenue as any);
        sendSuccess(res, { venue: newVenue }, 201, 'Venue created successfully');
      }
    } catch (err: unknown) {
      const isDuplicate =
        typeof err === 'object' &&
        err !== null &&
        ((err as { code?: number }).code === 11000 ||
          (err instanceof Error && err.message.includes('E11000')));
      if (isDuplicate) {
        res.status(409).json({
          success: false,
          error: { code: 'DUPLICATE_VENUE', message: 'A venue with this name already exists' },
        });
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      res.status(400).json({ success: false, error: { code: 'VENUE_ERROR', message: msg } });
    }
  }
);

// Return structured JSON 404 for unmatched API endpoints
router.use((_req: Request, res: Response) => {
  sendError(res, 'NOT_FOUND', 'API endpoint not found', 404);
});

export default router;
