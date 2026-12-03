import { z } from 'zod';

// Messages are error codes; the form translates them.
export const contactSchema = z.object({
  name: z.string().trim().min(1, 'required').max(100, 'long'),
  email: z.string().trim().min(1, 'required').max(254, 'long').email('invalid'),
  phone: z.string().trim().max(30, 'long').regex(/^[0-9+\-\s()]*$/, 'invalid'),
  message: z.string().trim().min(10, 'short').max(2000, 'long'),
});
export type ContactField = keyof z.infer<typeof contactSchema>;