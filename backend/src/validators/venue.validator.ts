import { z } from 'zod';

export const createVenueSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Venue name must be at least 2 characters')
    .max(100, 'Venue name cannot exceed 100 characters'),
  collegeName: z
    .string()
    .trim()
    .min(2, 'College name must be at least 2 characters')
    .max(150, 'College name cannot exceed 150 characters')
    .optional()
    .or(z.literal('')),
  building: z
    .string()
    .trim()
    .min(1, 'Building or zone name is required')
    .max(100, 'Building name cannot exceed 100 characters'),
  capacity: z
    .number()
    .int('Capacity must be a whole number')
    .min(1, 'Capacity must be at least 1'),
  amenities: z
    .array(z.string().trim().min(1).max(100))
    .max(50, 'No more than 50 amenities are allowed')
    .optional(),
  contactPerson: z
    .string()
    .trim()
    .max(100, 'Contact person name cannot exceed 100 characters')
    .optional()
    .or(z.literal('')),
});

export type CreateVenueInput = z.infer<typeof createVenueSchema>;
