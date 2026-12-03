import { z } from 'zod';

// Error messages are i18n keys under `validation.*` (translated in the UI layer).
export const phoneSchema = z.string().trim().regex(/^(\+66|0)[0-9 -]{8,12}$/, 'validation.phone_invalid');
const passwordSchema = z
  .string()
  .min(8, 'validation.password_min')
  .max(72, 'validation.password_max')
  .regex(/[A-Za-z]/, 'validation.password_letter')
  .regex(/[0-9]/, 'validation.password_digit');

export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, 'validation.required').max(100),
    lastName: z.string().trim().min(1, 'validation.required').max(100),
    email: z.string().trim().toLowerCase().pipe(z.email('validation.email_invalid')),
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'validation.password_mismatch' });
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('validation.email_invalid')),
  password: z.string().min(1, 'validation.required'),
  remember: z.boolean().optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email('validation.email_invalid')) });
export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'validation.password_mismatch' });

export const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'validation.required').max(100),
  lastName: z.string().trim().min(1, 'validation.required').max(100),
  phone: phoneSchema,
  locale: z.enum(['th', 'en']),
});
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'validation.required'), password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'validation.password_mismatch' });
export const changeEmailSchema = forgotPasswordSchema;
